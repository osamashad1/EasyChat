// The pipeline: questions -> AI answers -> who was recommended -> website check -> fixes -> scores.
import { buildQuestions } from "./questions.js";
import { askAsCustomer, extractMentions, writeFixes, demoMode, normalize } from "./ai.js";
import { auditWebsite } from "./audit.js";
import { jsonLd, listingChecklist } from "./listings.js";
import { parseClient, parseRun } from "./db.js";
import crypto from "node:crypto";

export const positionPoints = (p) => (p === 1 ? 100 : p === 2 ? 80 : p === 3 ? 65 : p >= 4 && p <= 5 ? 50 : p > 5 ? 30 : 0);

export function summarize(answers, biz = {}) {
  const self = normalize(biz.name);
  const asked = answers.length;
  const ok = answers.filter((a) => !a.error);
  const mentioned = ok.filter((a) => a.position > 0).length;
  const aiScore = ok.length ? Math.round(ok.reduce((s, a) => s + positionPoints(a.position), 0) / ok.length) : 0;
  const freq = new Map();
  for (const a of ok) for (const n of a.businesses) {
    const k = n.trim();
    const nk = normalize(k);
    if (!nk || (self && (nk.includes(self) || (nk.length > 3 && self.includes(nk))))) continue; // skip the client itself
    freq.set(k, (freq.get(k) || 0) + 1);
  }
  const competitors = [...freq.entries()].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([name, count]) => ({ name, count }));
  return { asked, answered: ok.length, mentioned, aiScore, competitors };
}

export const overallScore = (aiScore, siteScore) => Math.round(aiScore * 0.6 + siteScore * 0.4);

async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

export function startRun(db, clientId, kind = "full") {
  const client = parseClient(db.prepare("SELECT * FROM clients WHERE id = ?").get(clientId));
  if (!client) throw Object.assign(new Error("client not found"), { status: 404 });
  const { lastInsertRowid } = db.prepare("INSERT INTO runs (client_id, kind, demo, progress, share) VALUES (?, ?, ?, ?, ?)").run(clientId, kind, demoMode() ? 1 : 0, "Starting", crypto.randomBytes(16).toString("hex"));
  const runId = Number(lastInsertRowid);
  const done = runCheck(db, runId, client, kind).catch((err) => {
    db.prepare("UPDATE runs SET status='failed', error=?, finished_at=datetime('now') WHERE id=?").run(String(err.message || err), runId);
  });
  return { runId, done };
}

async function runCheck(db, runId, biz, kind) {
  const progress = (p) => db.prepare("UPDATE runs SET progress=? WHERE id=?").run(p, runId);
  const questions = buildQuestions(biz, { max: kind === "mini" ? 5 : 15 });
  let n = 0;
  const answers = await pool(questions, 3, async (q) => {
    try {
      const answer = await askAsCustomer(q, biz);
      const { businesses, position } = await extractMentions(answer, biz);
      return { question: q.text, lang: q.lang, answer, businesses, position };
    } catch (err) {
      return { question: q.text, lang: q.lang, error: String(err.message || err), businesses: [], position: 0 };
    } finally {
      progress(`Asked AI ${++n} of ${questions.length} customer questions`);
    }
  });
  const summary = summarize(answers, biz);
  if (!summary.answered) throw new Error(`No AI answers: ${answers[0]?.error || "unknown error"}`);

  progress("Checking the website");
  const audit = await auditWebsite(biz);
  const result = {
    business: biz, kind, checked_at: new Date().toISOString(), answers, summary,
    audit, scores: { ai: summary.aiScore, website: audit.score, overall: overallScore(summary.aiScore, audit.score) },
  };

  if (kind === "full") {
    progress("Writing fixes");
    result.fixes = await writeFixes(biz, audit, summary);
    result.jsonld = jsonLd(biz);
    result.listings = listingChecklist(biz);
    const prev = db.prepare("SELECT result FROM runs WHERE client_id=? AND kind='full' AND status='done' AND id<? ORDER BY id DESC LIMIT 1").get(biz.id, runId);
    if (prev) {
      const p = JSON.parse(prev.result);
      result.previous = { checked_at: p.checked_at, scores: p.scores, mentioned: p.summary.mentioned, asked: p.summary.asked };
    }
  }
  db.prepare("UPDATE runs SET status='done', progress='Done', result=?, finished_at=datetime('now') WHERE id=?").run(JSON.stringify(result), runId);
  return result;
}

export function getRun(db, id) {
  return parseRun(db.prepare("SELECT * FROM runs WHERE id = ?").get(id));
}

// Monthly re-test for clients on the care plan: one full run per client older than `days`.
export async function retestDue(db, { days = 30 } = {}) {
  const due = db.prepare(`
    SELECT c.id FROM clients c WHERE c.plan = 'care' AND NOT EXISTS (
      SELECT 1 FROM runs r WHERE r.client_id = c.id AND r.kind = 'full' AND r.created_at > datetime('now', ?))`).all(`-${days} days`);
  for (const { id } of due) await startRun(db, id, "full").done;
  return due.length;
}
