// Pure reminder-decision logic. No I/O here, so it is easy to test.
import { STEPS } from "./templates.js";

export const QUIET_START = 20; // no messages from 20:00 ...
export const QUIET_END = 8;    // ... until 08:00 in the customer's time zone
export const MIN_GAP_HOURS = 60; // at most one reminder per invoice every ~3 days
export const ESCALATE_AFTER_FINAL_DAYS = 7;

const GULF_TZ = ["Asia/Riyadh", "Asia/Dubai", "Asia/Qatar", "Asia/Kuwait", "Asia/Bahrain", "Asia/Muscat"];

export function defaultWeekendDays(tz) {
  // 0 = Sunday ... 6 = Saturday. Gulf weekend: Friday (+ Saturday).
  return GULF_TZ.includes(tz) ? [5] : [];
}

export function localParts(now, tz) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short",
  });
  const p = Object.fromEntries(fmt.formatToParts(now).map((x) => [x.type, x.value]));
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), weekday };
}

export function daysBetween(fromIso, toIso) {
  const a = Date.UTC(...fromIso.split("-").map((n, i) => (i === 1 ? n - 1 : +n)));
  const b = Date.UTC(...toIso.split("-").map((n, i) => (i === 1 ? n - 1 : +n)));
  return Math.round((b - a) / 86400000);
}

export function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/**
 * Decide what to do for one invoice right now.
 * Returns { action: "send", stepIndex, stepKey } | { action: "escalate" } | { action: "wait", reason }
 */
export function decide(invoice, customer, now = new Date()) {
  if (invoice.status !== "open") return { action: "wait", reason: `status:${invoice.status}` };

  const tz = customer.tz || "UTC";
  const local = localParts(now, tz);
  const daysSinceDue = daysBetween(invoice.due_date, local.date);

  if (invoice.promise_date && local.date <= invoice.promise_date) return { action: "wait", reason: "promised" };

  let target = -1;
  STEPS.forEach((s, i) => { if (s.offsetDays <= daysSinceDue) target = i; });
  if (target < 0) return { action: "wait", reason: "too_early" };

  const last = invoice.last_step ?? -1;
  if (target <= last) {
    if (last === STEPS.length - 1 && daysSinceDue >= STEPS[last].offsetDays + ESCALATE_AFTER_FINAL_DAYS) {
      return { action: "escalate" };
    }
    return { action: "wait", reason: "up_to_date" };
  }

  if (local.hour < QUIET_END || local.hour >= QUIET_START) return { action: "wait", reason: "quiet_hours" };
  const weekend = customer.weekend_days ? JSON.parse(customer.weekend_days) : defaultWeekendDays(tz);
  if (weekend.includes(local.weekday)) return { action: "wait", reason: "weekend" };

  if (invoice.last_sent_at) {
    const hours = (now - new Date(invoice.last_sent_at)) / 3600000;
    if (hours < MIN_GAP_HOURS) return { action: "wait", reason: "min_gap" };
  }

  // Skip steps that were missed (e.g. invoice added late): send only the current one.
  return { action: "send", stepIndex: target, stepKey: STEPS[target].key };
}

export function agingBucket(daysOverdue) {
  if (daysOverdue <= 0) return "not_due";
  if (daysOverdue <= 30) return "1-30";
  if (daysOverdue <= 60) return "31-60";
  if (daysOverdue <= 90) return "61-90";
  return "90+";
}
