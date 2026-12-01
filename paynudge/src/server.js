import express from "express";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Stripe from "stripe";
import { openDb, getSetting, setSetting } from "./db.js";
import { runReminders, handleReply, markPaid, summary } from "./engine.js";
import { LANGS } from "./templates.js";

const here = path.dirname(fileURLToPath(import.meta.url));

export function createApp(db = openDb()) {
  const app = express();

  // Raw bodies for webhook signature checks.
  app.use("/webhooks", express.raw({ type: "*/*", limit: "1mb" }));
  app.use(express.json({ limit: "200kb" }));
  app.use(express.static(path.join(here, "..", "public")));

  // ---- admin auth for the dashboard API ----
  const adminToken = process.env.ADMIN_TOKEN;
  app.use("/api", (req, res, next) => {
    if (!adminToken) return res.status(503).json({ error: "Set ADMIN_TOKEN in the environment to use the API." });
    const given = req.get("x-admin-token") || "";
    const ok = given.length === adminToken.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(adminToken));
    if (!ok) return res.status(401).json({ error: "Wrong or missing admin token." });
    next();
  });

  const nowFrom = (req) => (req.query.now ? new Date(String(req.query.now)) : new Date());
  const bad = (res, msg) => res.status(400).json({ error: msg });

  app.get("/api/meta", (req, res) => res.json({ langs: LANGS, business_name: getSetting(db, "business_name", "") }));
  app.post("/api/settings", (req, res) => {
    const name = String(req.body?.business_name || "").trim();
    if (!name) return bad(res, "business_name is required");
    setSetting(db, "business_name", name.slice(0, 80));
    res.json({ ok: true });
  });

  app.get("/api/summary", (req, res) => res.json(summary(db, nowFrom(req))));

  app.get("/api/customers", (req, res) => res.json(db.prepare("SELECT * FROM customers ORDER BY name").all()));
  app.post("/api/customers", (req, res) => {
    const b = req.body || {};
    if (!b.name) return bad(res, "name is required");
    if (!b.phone && !b.email) return bad(res, "phone or email is required");
    if (b.lang && !LANGS[b.lang]) return bad(res, "unknown language");
    if (b.tz) { try { new Intl.DateTimeFormat("en", { timeZone: b.tz }); } catch { return bad(res, "unknown time zone"); } }
    const phone = b.phone ? String(b.phone).replace(/[^\d]/g, "") : null;
    const info = db.prepare(`INSERT INTO customers(name, phone, email, lang, tz, weekend_days, whatsapp_consent)
                             VALUES(?, ?, ?, ?, ?, ?, ?)`)
      .run(String(b.name).slice(0, 120), phone, b.email || null, b.lang || "en", b.tz || "Europe/Berlin",
        Array.isArray(b.weekend_days) ? JSON.stringify(b.weekend_days) : null, b.whatsapp_consent ? 1 : 0);
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  app.get("/api/invoices", (req, res) => res.json(db.prepare(`
    SELECT i.*, c.name AS customer_name, c.lang, c.phone, c.email FROM invoices i JOIN customers c ON c.id = i.customer_id
    ORDER BY CASE i.status WHEN 'paid' THEN 1 WHEN 'cancelled' THEN 2 ELSE 0 END, i.due_date`).all()));

  app.post("/api/invoices", (req, res) => {
    const b = req.body || {};
    const customer = db.prepare("SELECT id FROM customers WHERE id = ?").get(Number(b.customer_id));
    if (!customer) return bad(res, "customer_id not found");
    if (!b.number) return bad(res, "number is required");
    const amount = Math.round(Number(b.amount) * 100);
    if (!Number.isFinite(amount) || amount <= 0) return bad(res, "amount must be a positive number");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.due_date || "")) return bad(res, "due_date must be YYYY-MM-DD");
    if (b.payment_url && !/^https:\/\//.test(b.payment_url)) return bad(res, "payment_url must start with https://");
    const info = db.prepare(`INSERT INTO invoices(customer_id, number, amount_cents, currency, issue_date, due_date, payment_url)
                             VALUES(?, ?, ?, ?, ?, ?, ?)`)
      .run(customer.id, String(b.number).slice(0, 60), amount, String(b.currency || "EUR").toUpperCase().slice(0, 3),
        b.issue_date || new Date().toISOString().slice(0, 10), b.due_date, b.payment_url || null);
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  app.post("/api/invoices/:id/:action", (req, res) => {
    const id = Number(req.params.id);
    const inv = db.prepare("SELECT * FROM invoices WHERE id = ?").get(id);
    if (!inv) return res.status(404).json({ error: "invoice not found" });
    const status = { pause: "paused", resume: "open", cancel: "cancelled" }[req.params.action];
    if (req.params.action === "paid") markPaid(db, id, nowFrom(req));
    else if (status) {
      db.prepare("UPDATE invoices SET status = ?, promise_date = CASE WHEN ? = 'open' THEN NULL ELSE promise_date END WHERE id = ?").run(status, status, id);
      if (status === "open") db.prepare("UPDATE events SET done = 1 WHERE invoice_id = ? AND type IN ('redirect','plan','dispute','claimed_paid','escalated')").run(id);
    } else return bad(res, "unknown action");
    res.json({ ok: true });
  });

  app.get("/api/invoices/:id/messages", (req, res) =>
    res.json(db.prepare("SELECT * FROM messages WHERE invoice_id = ? ORDER BY created_at, id").all(Number(req.params.id))));

  app.post("/api/events/:id/done", (req, res) => {
    db.prepare("UPDATE events SET done = 1 WHERE id = ?").run(Number(req.params.id));
    res.json({ ok: true });
  });

  app.post("/api/run-reminders", async (req, res) => res.json(await runReminders(db, nowFrom(req))));

  // Test a customer reply without WhatsApp (also useful for email replies you paste in).
  app.post("/api/replies", async (req, res) => {
    const b = req.body || {};
    if (!b.customer_id || !b.text) return bad(res, "customer_id and text are required");
    res.json(await handleReply(db, { customerId: Number(b.customer_id), invoiceId: b.invoice_id ? Number(b.invoice_id) : undefined, text: String(b.text), channel: "manual", now: nowFrom(req) }));
  });

  // ---- WhatsApp Cloud API webhook ----
  app.get("/webhooks/whatsapp", (req, res) => {
    if (req.query["hub.mode"] === "subscribe" && req.query["hub.verify_token"] === process.env.WA_VERIFY_TOKEN && process.env.WA_VERIFY_TOKEN) {
      return res.status(200).send(String(req.query["hub.challenge"]));
    }
    res.sendStatus(403);
  });

  app.post("/webhooks/whatsapp", async (req, res) => {
    const secret = process.env.WA_APP_SECRET;
    if (!secret) return res.status(503).send("WA_APP_SECRET not set");
    const sig = req.get("x-hub-signature-256") || "";
    const expected = "sha256=" + crypto.createHmac("sha256", secret).update(req.body).digest("hex");
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return res.sendStatus(401);
    res.sendStatus(200); // acknowledge fast; process after
    let payload;
    try { payload = JSON.parse(req.body.toString("utf8")); } catch { return; }
    for (const entry of payload.entry || []) for (const change of entry.changes || []) {
      for (const m of change.value?.messages || []) {
        const text = m.text?.body || m.button?.text || m.interactive?.button_reply?.title;
        if (!text) continue;
        const customer = db.prepare("SELECT id FROM customers WHERE phone = ?").get(String(m.from));
        if (!customer) { console.log("[whatsapp] reply from unknown number"); continue; }
        try { await handleReply(db, { customerId: customer.id, text, channel: "whatsapp" }); }
        catch (err) { console.error("[whatsapp] reply handling failed:", err.message); }
      }
    }
  });

  // ---- Stripe webhook: mark invoices paid automatically ----
  // Create Stripe Payment Links with client_reference_id or metadata.paynudge_invoice_id = invoice id.
  app.post("/webhooks/stripe", (req, res) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) return res.status(503).send("STRIPE_WEBHOOK_SECRET not set");
    let event;
    try {
      event = Stripe.webhooks.constructEvent(req.body, req.get("stripe-signature") || "", secret);
    } catch (err) {
      return res.status(400).send(`Webhook error: ${err.message}`);
    }
    if (event.type === "checkout.session.completed") {
      const s = event.data.object;
      const id = Number(s.metadata?.paynudge_invoice_id || s.client_reference_id);
      if (id && s.payment_status === "paid") markPaid(db, id);
    }
    res.json({ received: true });
  });

  return app;
}

// Start the server + reminder loop when run directly.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const db = openDb();
  const app = createApp(db);
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => console.log(`PayNudge running on http://localhost:${port}${process.env.DRY_RUN ? " (DRY_RUN: nothing is really sent)" : ""}`));
  const everyMin = Number(process.env.REMINDER_INTERVAL_MINUTES || 15);
  const tick = () => runReminders(db).then((r) => {
    const sent = r.filter((x) => x.action === "sent").length;
    if (sent) console.log(`[reminders] ${sent} sent`);
  }).catch((e) => console.error("[reminders] failed:", e.message));
  setInterval(tick, everyMin * 60 * 1000);
  tick();
}
