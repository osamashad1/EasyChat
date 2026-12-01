import { test } from "node:test";
import assert from "node:assert/strict";
import { decide, localParts, daysBetween, addDays, agingBucket } from "../src/schedule.js";
import { classifyByRules, parsePromiseDate } from "../src/classify.js";
import { renderMessage, rawTemplate, LANGS, STEPS, PLACEHOLDERS } from "../src/templates.js";

const cust = { name: "Sarah", tz: "Europe/Berlin", lang: "en" };
const inv = (o = {}) => ({ status: "open", due_date: "2026-12-10", last_step: -1, last_sent_at: null, promise_date: null, number: "A-1", amount_cents: 125000, currency: "EUR", payment_url: "https://pay.example/x", ...o });
const at = (iso) => new Date(iso);

test("date helpers", () => {
  assert.equal(daysBetween("2026-12-10", "2026-12-17"), 7);
  assert.equal(addDays("2026-12-30", 3), "2027-01-02");
  assert.equal(localParts(at("2026-12-10T22:30:00Z"), "Asia/Dhaka").date, "2026-12-11");
  assert.equal(agingBucket(45), "31-60");
});

test("too early and pre-due step", () => {
  assert.equal(decide(inv(), cust, at("2026-12-05T10:00:00Z")).reason, "too_early");
  const d = decide(inv(), cust, at("2026-12-07T10:00:00Z"));
  assert.deepEqual([d.action, d.stepKey], ["send", "pre_due"]);
});

test("added late: sends only the current step, not missed ones", () => {
  const d = decide(inv(), cust, at("2026-12-18T10:00:00Z")); // 8 days overdue
  assert.equal(d.stepKey, "clear");
});

test("quiet hours, weekend and min gap", () => {
  assert.equal(decide(inv(), cust, at("2026-12-10T21:00:00Z")).reason, "quiet_hours"); // 22:00 Berlin
  const dubai = { ...cust, tz: "Asia/Dubai" };
  assert.equal(decide(inv(), dubai, at("2026-12-11T08:00:00Z")).reason, "weekend"); // Friday in Dubai
  const recent = inv({ last_step: 1, last_sent_at: "2026-12-12T09:00:00Z" });
  assert.equal(decide(recent, cust, at("2026-12-13T10:00:00Z")).reason, "min_gap");
});

test("promise pauses, status stops, final escalates", () => {
  assert.equal(decide(inv({ promise_date: "2026-12-20" }), cust, at("2026-12-18T10:00:00Z")).reason, "promised");
  assert.equal(decide(inv({ status: "paid" }), cust, at("2026-12-18T10:00:00Z")).action, "wait");
  const done = inv({ last_step: 5, last_sent_at: "2027-01-09T09:00:00Z" });
  assert.equal(decide(done, cust, at("2027-01-17T10:00:00Z")).action, "escalate");
});

test("reply rules in several languages", () => {
  const t = "2026-12-18";
  assert.equal(classifyByRules("Paid yesterday, thanks", t).intent, "paid");
  assert.equal(classifyByRules("Habe heute überwiesen", t).intent, "paid");
  assert.equal(classifyByRules("বিকাশে পেমেন্ট করেছি", t).intent, "paid");
  assert.equal(classifyByRules("تم", t).intent, "paid");
  assert.equal(classifyByRules("STOP", t).intent, "stop");
  assert.equal(classifyByRules("The amount is wrong", t).intent, "dispute");
  assert.equal(classifyByRules("Please ask our accounts department", t).intent, "redirect");
  assert.equal(classifyByRules("Can we pay in two parts?", t).intent, "plan");
  const p = classifyByRules("I will pay next Friday", t);
  assert.deepEqual([p.intent, p.promise_date], ["promise", "2026-12-25"]);
  assert.equal(parsePromiseDate("bis 05.01.", t), "2027-01-05");
  assert.equal(parsePromiseDate("আগামীকাল দেব", t), "2026-12-19");
  assert.equal(classifyByRules("ok", t).intent, "other");
});

test("every language has every step and all placeholders", () => {
  for (const lang of Object.keys(LANGS)) for (const s of STEPS) {
    const raw = rawTemplate(lang, s.key);
    assert.ok(raw, `${lang}/${s.key} missing`);
    for (const ph of ["customer", "business", "number", "amount", "link"]) assert.ok(raw.includes(`{${ph}}`), `${lang}/${s.key} lacks {${ph}}`);
  }
  const m = renderMessage({ stepKey: "clear", customer: { ...cust, lang: "de" }, business: "Lena Design", invoice: inv(), channel: "whatsapp" });
  assert.match(m.body, /1\.250,00\s€/);
  assert.match(m.body, /STOP/);
  assert.equal(Object.keys(m.values).join(), PLACEHOLDERS.join());
});
