// Ties logic, storage and channels together: run reminders, handle replies, mark payments.
import { decide, localParts, daysBetween, agingBucket } from "./schedule.js";
import { renderMessage, STEPS } from "./templates.js";
import { sendWhatsAppTemplate, sendEmail, alertOwner } from "./channels.js";
import { classifyReply } from "./classify.js";
import { addEvent, getSetting } from "./db.js";

export async function runReminders(db, now = new Date()) {
  const business = getSetting(db, "business_name", "Your business");
  const rows = db.prepare(`
    SELECT i.*, c.name AS c_name, c.phone, c.email, c.lang, c.tz, c.weekend_days, c.whatsapp_consent, c.opted_out
    FROM invoices i JOIN customers c ON c.id = i.customer_id
    WHERE i.status = 'open'`).all();
  const results = [];

  for (const r of rows) {
    const customer = { id: r.customer_id, name: r.c_name, phone: r.phone, email: r.email, lang: r.lang, tz: r.tz, weekend_days: r.weekend_days };
    const d = decide(r, customer, now);

    if (d.action === "escalate") {
      db.prepare("UPDATE invoices SET status = 'escalated' WHERE id = ?").run(r.id);
      addEvent(db, r.id, "escalated", "Final reminder sent 7+ days ago and still unpaid. Decide: call, pause work, formal letter or licensed collection partner.");
      await alertOwner(`Invoice ${r.number} needs a decision`, `${r.c_name} has not paid invoice ${r.number} after the final reminder.`);
      results.push({ invoice: r.id, action: "escalated" });
      continue;
    }
    if (d.action !== "send") { results.push({ invoice: r.id, action: "wait", reason: d.reason }); continue; }

    const useWhatsApp = r.phone && r.whatsapp_consent && !r.opted_out;
    const msg = renderMessage({ stepKey: d.stepKey, customer, business, invoice: r, channel: useWhatsApp ? "whatsapp" : "email" });
    let sent;
    if (useWhatsApp) {
      sent = await sendWhatsAppTemplate({ to: r.phone, stepKey: d.stepKey, lang: msg.lang, values: msg.values });
      if (sent.status === "failed" && r.email) sent = await sendEmail({ to: r.email, subject: msg.subject, text: msg.body });
    } else if (r.email) {
      sent = await sendEmail({ to: r.email, subject: msg.subject, text: msg.body });
    } else {
      sent = { status: "failed", channel: "none", error: "No WhatsApp consent/phone and no email" };
    }

    db.prepare(`INSERT INTO messages(invoice_id, customer_id, direction, channel, step, body, status, meta)
                VALUES(?, ?, 'out', ?, ?, ?, ?, ?)`)
      .run(r.id, r.customer_id, sent.channel, d.stepKey, msg.body, sent.status, JSON.stringify({ id: sent.id, error: sent.error }));

    if (sent.status !== "failed") {
      db.prepare("UPDATE invoices SET last_step = ?, last_sent_at = ?, promise_date = NULL WHERE id = ?").run(d.stepIndex, now.toISOString(), r.id);
      if (d.stepKey === "firm") {
        addEvent(db, r.id, "call_customer", `${r.c_name} is 14 days overdue on ${r.number}. A short friendly call works best now.`);
        await alertOwner(`Call ${r.c_name}`, `Invoice ${r.number} is 14 days overdue.`);
      }
    } else {
      addEvent(db, r.id, "send_failed", sent.error || "unknown error");
    }
    results.push({ invoice: r.id, action: "sent", step: d.stepKey, channel: sent.channel, status: sent.status });
  }
  return results;
}

export function findInvoiceForReply(db, customerId) {
  return db.prepare(`SELECT * FROM invoices WHERE customer_id = ? AND status IN ('open','escalated')
                     ORDER BY (last_sent_at IS NULL), last_sent_at DESC, due_date ASC LIMIT 1`).get(customerId);
}

export async function handleReply(db, { customerId, invoiceId, text, channel = "whatsapp", now = new Date() }) {
  const customer = db.prepare("SELECT * FROM customers WHERE id = ?").get(customerId);
  if (!customer) return { error: "unknown customer" };
  const invoice = invoiceId ? db.prepare("SELECT * FROM invoices WHERE id = ?").get(invoiceId) : findInvoiceForReply(db, customerId);
  const today = localParts(now, customer.tz || "UTC").date;
  const c = await classifyReply(text, today);

  db.prepare(`INSERT INTO messages(invoice_id, customer_id, direction, channel, body, status, intent, meta)
              VALUES(?, ?, 'in', ?, ?, 'received', ?, ?)`)
    .run(invoice?.id ?? null, customerId, channel, String(text).slice(0, 4000), c.intent, JSON.stringify({ source: c.source, summary: c.summary }));

  if (c.intent === "stop") {
    db.prepare("UPDATE customers SET opted_out = 1 WHERE id = ?").run(customerId);
    if (invoice) addEvent(db, invoice.id, "opt_out", `${customer.name} opted out of WhatsApp. Email reminders continue only if allowed.`);
    return { intent: c.intent };
  }
  if (!invoice) { await alertOwner(`Reply from ${customer.name}`, String(text)); return { intent: c.intent, note: "no open invoice" }; }

  const set = (status) => db.prepare("UPDATE invoices SET status = ? WHERE id = ?").run(status, invoice.id);
  switch (c.intent) {
    case "paid":
      set("claimed_paid");
      addEvent(db, invoice.id, "claimed_paid", `${customer.name} says ${invoice.number} is paid. Check your account, then mark it paid.`);
      break;
    case "promise":
      db.prepare("UPDATE invoices SET promise_date = ? WHERE id = ?").run(c.promise_date, invoice.id);
      addEvent(db, invoice.id, "promise", `${customer.name} promised to pay ${invoice.number} by ${c.promise_date}. Reminders pause until then.`);
      break;
    case "dispute":
      set("disputed");
      addEvent(db, invoice.id, "dispute", `${customer.name} disputes ${invoice.number}: "${String(text).slice(0, 200)}"`);
      await alertOwner(`Dispute on ${invoice.number}`, String(text));
      break;
    case "redirect":
      set("paused");
      addEvent(db, invoice.id, "redirect", `${customer.name} says to contact someone else: "${String(text).slice(0, 200)}". Add the new contact, then resume.`);
      break;
    case "plan":
      set("paused");
      addEvent(db, invoice.id, "plan", `${customer.name} asks to pay ${invoice.number} in parts. Agree a plan, then resume or close.`);
      await alertOwner(`Payment plan request on ${invoice.number}`, String(text));
      break;
    default:
      addEvent(db, invoice.id, "unclear_reply", `${customer.name}: "${String(text).slice(0, 200)}"${c.summary ? ` (${c.summary})` : ""}`);
  }
  return { intent: c.intent, promise_date: c.promise_date, invoice: invoice.id };
}

export function markPaid(db, invoiceId, now = new Date()) {
  const inv = db.prepare("SELECT * FROM invoices WHERE id = ?").get(invoiceId);
  if (!inv) return false;
  db.prepare("UPDATE invoices SET status = 'paid', paid_at = ? WHERE id = ?").run(now.toISOString(), invoiceId);
  db.prepare("UPDATE events SET done = 1 WHERE invoice_id = ?").run(invoiceId);
  addEvent(db, invoiceId, "paid", `Invoice ${inv.number} paid.`);
  db.prepare("UPDATE events SET done = 1 WHERE invoice_id = ? AND type = 'paid'").run(invoiceId);
  return true;
}

export function summary(db, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const open = db.prepare(`SELECT i.*, c.name AS customer_name FROM invoices i JOIN customers c ON c.id = i.customer_id
                           WHERE i.status IN ('open','claimed_paid','disputed','paused','escalated')`).all();
  const buckets = { not_due: 0, "1-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
  const byCurrency = {};
  for (const i of open) {
    const days = daysBetween(i.due_date, today);
    buckets[agingBucket(days)] += i.amount_cents;
    byCurrency[i.currency] = (byCurrency[i.currency] || 0) + i.amount_cents;
  }
  const paid = db.prepare("SELECT due_date, issue_date, created_at, paid_at, amount_cents FROM invoices WHERE status = 'paid' AND paid_at IS NOT NULL").all();
  const avgDaysToPay = paid.length
    ? Math.round(paid.reduce((s, p) => s + daysBetween((p.issue_date || p.created_at).slice(0, 10), p.paid_at.slice(0, 10)), 0) / paid.length)
    : null;
  const month = today.slice(0, 7);
  const collectedThisMonth = paid.filter((p) => p.paid_at.startsWith(month)).reduce((s, p) => s + p.amount_cents, 0);
  const todo = db.prepare(`SELECT e.*, i.number, c.name AS customer_name FROM events e
                           JOIN invoices i ON i.id = e.invoice_id JOIN customers c ON c.id = i.customer_id
                           WHERE e.done = 0 AND e.type IN ('call_customer','claimed_paid','dispute','redirect','plan','unclear_reply','escalated','send_failed','opt_out')
                           ORDER BY e.created_at DESC LIMIT 50`).all();
  return {
    open_count: open.length,
    open_by_currency: byCurrency,
    aging_cents: buckets,
    avg_days_to_pay: avgDaysToPay,
    collected_this_month_cents: collectedThisMonth,
    paid_count: paid.length,
    todo,
    steps: STEPS.map((s) => s.key),
  };
}
