import express from "express";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openDb, parseClient, parseRun } from "./db.js";
import { startRun, getRun, retestDue } from "./engine.js";
import { renderReport } from "./report.js";
import { demoMode } from "./ai.js";
import { CATEGORIES } from "./questions.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const LANGS = ["de", "en", "bn", "ar", "tr", "ur", "hi"];

export function validateClient(body) {
  const s = (v, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const c = {
    name: s(body.name, 120), city: s(body.city, 80), district: s(body.district, 80), category: s(body.category, 20),
    specialty: s(body.specialty, 80), website: s(body.website, 300), address: s(body.address), postcode: s(body.postcode, 10),
    phone: s(body.phone, 40), hours: s(body.hours, 500), owner_lang: LANGS.includes(body.owner_lang) ? body.owner_lang : "en",
    customer_langs: Array.isArray(body.customer_langs) ? body.customer_langs.filter((l) => LANGS.includes(l)) : [],
    languages: Array.isArray(body.languages) ? body.languages.map((l) => s(l, 30)).filter(Boolean).slice(0, 8) : [],
    country: "DE",
  };
  if (!c.name || !c.city) return { error: "Business name and city are required" };
  if (!CATEGORIES[c.category]) c.category = "other";
  if (c.website && !/^(https?:\/\/)?[a-z0-9.-]+\.[a-z0-9-]+(:\d{2,5})?(\/\S*)?$/i.test(c.website)) return { error: "Website looks wrong" };
  return { client: c };
}

export function createApp(db) {
  const app = express();
  app.use(express.json({ limit: "100kb" }));
  app.use(express.static(path.join(here, "../public")));

  // Public report link: random token, no login, not indexed.
  app.get("/r/:share", (req, res) => {
    if (!/^[a-f0-9]{32}$/.test(req.params.share)) return res.status(404).send("Not found");
    const run = parseRun(db.prepare("SELECT * FROM runs WHERE share = ? AND status = 'done'").get(req.params.share));
    if (!run) return res.status(404).send("Not found");
    res.set("X-Robots-Tag", "noindex").set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'").type("html").send(renderReport(run));
  });

  const token = process.env.ADMIN_TOKEN;
  app.use("/api", (req, res, next) => {
    const given = req.get("x-admin-token") || "";
    const ok = token && given.length === token.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(token));
    return ok ? next() : res.status(401).json({ error: "admin token required" });
  });

  app.get("/api/status", (req, res) => res.json({ demo: demoMode(), categories: CATEGORIES }));

  app.get("/api/clients", (req, res) => {
    const rows = db.prepare("SELECT * FROM clients ORDER BY id DESC").all().map(parseClient);
    const last = db.prepare("SELECT id, kind, status, progress, demo, share, created_at, result FROM runs WHERE client_id = ? ORDER BY id DESC LIMIT 1");
    res.json(rows.map((c) => {
      const r = parseRun(last.get(c.id));
      return { ...c, last_run: r && { id: r.id, kind: r.kind, status: r.status, progress: r.progress, demo: r.demo, share: r.share, created_at: r.created_at, scores: r.result?.scores, mentioned: r.result?.summary?.mentioned, asked: r.result?.summary?.answered } };
    }));
  });

  app.post("/api/clients", (req, res) => {
    const { client, error } = validateClient(req.body || {});
    if (error) return res.status(400).json({ error });
    const { lastInsertRowid } = db.prepare("INSERT INTO clients (data) VALUES (?)").run(JSON.stringify(client));
    res.status(201).json({ id: Number(lastInsertRowid), ...client });
  });

  app.patch("/api/clients/:id", (req, res) => {
    const plan = req.body?.plan;
    if (!["check", "fix", "care"].includes(plan)) return res.status(400).json({ error: "plan must be check, fix or care" });
    const r = db.prepare("UPDATE clients SET plan = ? WHERE id = ?").run(plan, Number(req.params.id));
    res.status(r.changes ? 200 : 404).json({ ok: !!r.changes });
  });

  app.delete("/api/clients/:id", (req, res) => {
    const r = db.prepare("DELETE FROM clients WHERE id = ?").run(Number(req.params.id));
    res.status(r.changes ? 200 : 404).json({ ok: !!r.changes });
  });

  app.post("/api/clients/:id/runs", (req, res) => {
    const kind = req.body?.kind === "mini" ? "mini" : "full";
    const busy = db.prepare("SELECT 1 FROM runs WHERE client_id = ? AND status = 'running'").get(Number(req.params.id));
    if (busy) return res.status(409).json({ error: "a check is already running for this business" });
    try {
      const { runId } = startRun(db, Number(req.params.id), kind);
      res.status(202).json({ run_id: runId });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  });

  app.get("/api/runs/:id", (req, res) => {
    const run = getRun(db, Number(req.params.id));
    if (!run) return res.status(404).json({ error: "not found" });
    res.json({ id: run.id, status: run.status, progress: run.progress, error: run.error, demo: run.demo, share: run.share, scores: run.result?.scores });
  });

  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.ADMIN_TOKEN) { console.error("Set ADMIN_TOKEN first."); process.exit(1); }
  const db = openDb();
  db.prepare("UPDATE runs SET status='failed', error='server restarted' WHERE status='running'").run();
  const port = Number(process.env.PORT || 3100);
  createApp(db).listen(port, () => console.log(`Sichtbar on http://localhost:${port}${demoMode() ? " (DEMO mode: no AI calls)" : ""}`));
  // Daily: re-test clients on the monthly care plan.
  setInterval(() => retestDue(db).catch((err) => console.error("[retest]", err.message)), 24 * 3600 * 1000);
}
