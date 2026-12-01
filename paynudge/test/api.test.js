import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.DRY_RUN = "1";
process.env.ADMIN_TOKEN = "test-token";
process.env.WA_APP_SECRET = "app-secret";
process.env.PAYNUDGE_AI = "off";
const { openDb } = await import("../src/db.js");
const { createApp } = await import("../src/server.js");

let server, base;
const H = { "content-type": "application/json", "x-admin-token": "test-token" };
const api = async (method, p, body) => {
  const r = await fetch(base + p, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json() };
};

before(async () => {
  const app = createApp(openDb(":memory:"));
  await new Promise((ok) => { server = app.listen(0, ok); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test("rejects requests without the admin token", async () => {
  const r = await fetch(base + "/api/summary");
  assert.equal(r.status, 401);
});

test("full flow: invoice -> reminder -> reply -> paid", async () => {
  await api("POST", "/api/settings", { business_name: "Lena Design" });
  const c = await api("POST", "/api/customers", { name: "Rahim Traders", phone: "+880 1711-000000", lang: "bn", tz: "Asia/Dhaka", whatsapp_consent: true });
  assert.equal(c.status, 201);
  const bad = await api("POST", "/api/invoices", { customer_id: c.json.id, number: "X", amount: -5, due_date: "2026-12-10" });
  assert.equal(bad.status, 400);
  const i = await api("POST", "/api/invoices", { customer_id: c.json.id, number: "1045", amount: 85000, currency: "BDT", due_date: "2026-12-10", payment_url: "https://pay.example/b29T" });
  assert.equal(i.status, 201);

  const run = await api("POST", "/api/run-reminders?now=2026-12-17T05:00:00Z", {}); // 11:00 in Dhaka, 7 days overdue
  const sent = run.json.find((x) => x.invoice === i.json.id);
  assert.deepEqual([sent.action, sent.step, sent.status], ["sent", "clear", "dry_run"]);

  const again = await api("POST", "/api/run-reminders?now=2026-12-17T06:00:00Z", {});
  assert.equal(again.json[0].action, "wait");

  const msgs = await api("GET", `/api/invoices/${i.json.id}/messages`);
  assert.match(msgs.json[0].body, /৮৫,০০০|85,000|৮৫০০০/);

  // Signed WhatsApp webhook reply: promise date
  const payload = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from: "8801711000000", text: { body: "I will pay on 2026-12-24" } }] } }] }] });
  const sig = "sha256=" + crypto.createHmac("sha256", "app-secret").update(payload).digest("hex");
  const wh = await fetch(base + "/webhooks/whatsapp", { method: "POST", headers: { "content-type": "application/json", "x-hub-signature-256": sig }, body: payload });
  assert.equal(wh.status, 200);
  await new Promise((r) => setTimeout(r, 50));
  const list = await api("GET", "/api/invoices");
  assert.equal(list.json[0].promise_date, "2026-12-24");

  const forged = await fetch(base + "/webhooks/whatsapp", { method: "POST", headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=00" }, body: payload });
  assert.equal(forged.status, 401);

  const reply = await api("POST", "/api/replies", { customer_id: c.json.id, text: "পেমেন্ট করেছি" });
  assert.equal(reply.json.intent, "paid");
  let s = await api("GET", "/api/summary?now=2026-12-20T05:00:00Z");
  assert.ok(s.json.todo.some((e) => e.type === "claimed_paid"));

  await api("POST", `/api/invoices/${i.json.id}/paid?now=2026-12-20T05:00:00Z`, {});
  s = await api("GET", "/api/summary?now=2026-12-20T05:00:00Z");
  assert.equal(s.json.open_count, 0);
  assert.equal(s.json.paid_count, 1);
  assert.equal(s.json.todo.length, 0);
});
