// ReelDesk: a small web app to make branded reel batches for clients (coaching centres, agencies, your own pages).
import express from "express";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { writeCards, demoMode } from "./content.js";
import { renderReel, cleanBrand } from "./render.js";
import { PACKS, packOf } from "./packs.js";
import { slug } from "./cli.js";

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const id = () => crypto.randomBytes(8).toString("hex");

export function createApp({ dataDir = process.env.DATA_DIR || path.join(here, "../data"), token = process.env.ADMIN_TOKEN, render = renderReel, cards = writeCards } = {}) {
  const app = express();
  app.use(express.json({ limit: "3mb" }));
  app.use(express.static(path.join(here, "../public")));
  const clientsFile = path.join(dataDir, "clients.json");
  const batchDir = (b) => path.join(dataDir, "batches", b);
  let queue = Promise.resolve();

  const ok = (t) => token && typeof t === "string" && t.length === token.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(token));
  const readJson = async (f, d) => { try { return JSON.parse(await fs.readFile(f, "utf8")); } catch { return d; } };
  const writeJson = async (f, v) => { await fs.mkdir(path.dirname(f), { recursive: true }); const tmp = f + ".tmp"; await fs.writeFile(tmp, JSON.stringify(v, null, 1)); await fs.rename(tmp, f); };
  const clients = () => readJson(clientsFile, []);

  // Downloads use ?t= because <video> and <a download> can't send headers.
  app.get("/files/:batch/:name", async (req, res) => {
    if (!ok(req.query.t)) return res.status(401).send("token required");
    const { batch, name } = req.params;
    if (!/^[a-f0-9]{16}$/.test(batch) || !/^[a-z0-9-]+\.(mp4|txt|csv|zip)$/.test(name)) return res.status(404).send("not found");
    const f = path.join(batchDir(batch), name);
    if (!existsSync(f)) return res.status(404).send("not found");
    res.sendFile(f);
  });

  app.use("/api", (req, res, next) => (ok(req.get("x-admin-token")) ? next() : res.status(401).json({ error: "admin token required" })));

  app.get("/api/status", (req, res) => res.json({ demo: demoMode(), packs: Object.fromEntries(Object.entries(PACKS).map(([k, p]) => [k, p.label])) }));

  app.get("/api/clients", async (req, res) => res.json(await clients()));

  const cleanClient = (body, old = {}) => ({
    ...old,
    name: String(body.name ?? old.name ?? "").trim().slice(0, 80),
    pack: PACKS[body.pack] ? body.pack : old.pack || "de",
    brand: cleanBrand({ ...(old.brand || {}), ...(body.brand || {}), name: body.brand?.name ?? body.name ?? old.brand?.name }),
    topics: String(body.topics ?? old.topics ?? "").slice(0, 500),
  });

  app.post("/api/clients", async (req, res) => {
    const c = cleanClient(req.body || {});
    if (!c.name) return res.status(400).json({ error: "name required" });
    const list = await clients();
    const item = { id: id(), used: [], created: new Date().toISOString(), ...c };
    list.push(item); await writeJson(clientsFile, list);
    res.status(201).json(item);
  });

  app.put("/api/clients/:id", async (req, res) => {
    const list = await clients(), i = list.findIndex((c) => c.id === req.params.id);
    if (i < 0) return res.status(404).json({ error: "not found" });
    list[i] = cleanClient(req.body || {}, list[i]);
    if (!list[i].name) return res.status(400).json({ error: "name required" });
    await writeJson(clientsFile, list); res.json(list[i]);
  });

  app.get("/api/clients/:id/batches", async (req, res) => {
    const root = path.join(dataDir, "batches");
    const ids = existsSync(root) ? await fs.readdir(root) : [];
    const metas = (await Promise.all(ids.map((b) => readJson(path.join(batchDir(b), "meta.json"), null)))).filter((m) => m && m.client === req.params.id);
    res.json(metas.sort((a, b) => b.created.localeCompare(a.created)));
  });

  app.get("/api/batches/:id", async (req, res) => {
    if (!/^[a-f0-9]{16}$/.test(req.params.id)) return res.status(404).json({ error: "not found" });
    const m = await readJson(path.join(batchDir(req.params.id), "meta.json"), null);
    return m ? res.json(m) : res.status(404).json({ error: "not found" });
  });

  app.post("/api/clients/:id/batches", async (req, res) => {
    const list = await clients(), c = list.find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    const words = Array.isArray(req.body?.words) ? req.body.words.map((w) => String(w).trim().slice(0, 60)).filter(Boolean).slice(0, 30) : [];
    const topic = String(req.body?.topic || c.topics || "").slice(0, 200);
    const count = words.length || Math.min(30, Math.max(1, Number(req.body?.count) || 7));
    const start = /^\d{4}-\d{2}-\d{2}$/.test(req.body?.start || "") ? req.body.start : new Date().toISOString().slice(0, 10);
    const time = /^\d{2}:\d{2}$/.test(req.body?.time || "") ? req.body.time : "19:00";
    const meta = { id: id(), client: c.id, created: new Date().toISOString(), status: "queued", progress: "Waiting", total: count, done: 0, demo: demoMode(), start, time, items: [], error: null };
    await writeJson(path.join(batchDir(meta.id), "meta.json"), meta);
    queue = queue.then(() => runBatch(meta, c, { words, topic, count })).catch(() => {});
    res.status(202).json(meta);
  });

  async function runBatch(meta, client, { words, topic, count }) {
    const save = () => writeJson(path.join(batchDir(meta.id), "meta.json"), meta);
    const dir = batchDir(meta.id);
    try {
      meta.status = "running"; meta.progress = "AI is writing the cards"; await save();
      const all = [];
      if (words.length) for (let i = 0; i < words.length; i += 10) all.push(...(await cards({ pack: client.pack, words: words.slice(i, i + 10) })));
      else for (let left = count; left > 0; left -= 10) all.push(...(await cards({ pack: client.pack, topic, count: Math.min(10, left), avoid: [...(client.used || []), ...all.map((x) => x.word)] })));
      const pack = packOf(client.pack), seen = new Set();
      for (const [i, card] of all.slice(0, count).entries()) {
        let name = `${String(i + 1).padStart(2, "0")}-${slug(card.word)}`;
        while (seen.has(name)) name += "-2";
        seen.add(name);
        meta.progress = `Rendering reel ${i + 1} of ${Math.min(count, all.length)}`; await save();
        await render(card, path.join(dir, `${name}.mp4`), { brand: client.brand, pack });
        const caption = `${card.caption}\n\n${(card.hashtags || []).map((h) => "#" + String(h).replace(/^#/, "").replace(/\s+/g, "")).join(" ")}`;
        await fs.writeFile(path.join(dir, `${name}.txt`), caption + "\n");
        const d = new Date(meta.start + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + i);
        meta.items.push({ name, word: card.word, meaning: card.meaning_bn, date: d.toISOString().slice(0, 10), caption });
        meta.done = i + 1; await save();
      }
      const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
      await fs.writeFile(path.join(dir, "calendar.csv"), "\ufeffdate,time,video,word,caption\n" + meta.items.map((x) => [x.date, meta.time, `${x.name}.mp4`, x.word, x.caption].map(q).join(",")).join("\n") + "\n");
      await run("zip", ["-q", "-j", path.join(dir, "reels.zip"), ...meta.items.flatMap((x) => [path.join(dir, `${x.name}.mp4`), path.join(dir, `${x.name}.txt`)]), path.join(dir, "calendar.csv")]);
      const list = await clients(), c = list.find((x) => x.id === client.id);
      if (c) { c.used = [...(c.used || []), ...meta.items.map((x) => x.word)].slice(-500); await writeJson(clientsFile, list); }
      meta.status = "done"; meta.progress = "Done";
    } catch (err) {
      meta.status = "failed"; meta.error = String(err.message || err).slice(0, 300); meta.progress = "Failed";
    }
    await save();
  }

  app.whenIdle = () => queue;
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.ADMIN_TOKEN) { console.error("Set ADMIN_TOKEN first."); process.exit(1); }
  const port = Number(process.env.PORT || 3200);
  createApp().listen(port, () => console.log(`ReelDesk on http://localhost:${port}${demoMode() ? " (DEMO: sample words, no AI)" : ""}`));
}
