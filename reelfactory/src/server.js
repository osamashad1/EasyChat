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
import { narration, voiceProvider, duration } from "./voice.js";
import { pickSceneFootage, listLibrary, addToLibrary, removeFromLibrary, creditsFor, onlineSources } from "./broll.js";
import os from "node:os";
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
    if (!/^[a-f0-9]{16}$/.test(batch) || !/^[a-z0-9-]+\.(mp4|txt|csv|zip|wav)$/.test(name)) return res.status(404).send("not found");
    const f = path.join(batchDir(batch), name);
    if (!existsSync(f)) return res.status(404).send("not found");
    res.sendFile(f);
  });

  app.use("/api", (req, res, next) => (ok(req.get("x-admin-token")) ? next() : res.status(401).json({ error: "admin token required" })));

  app.get("/api/status", (req, res) => res.json({ demo: demoMode(), voiceProvider: voiceProvider(), online: onlineSources(), packs: Object.fromEntries(Object.entries(PACKS).map(([k, p]) => [k, p.label])) }));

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

  const metaFile = (b) => path.join(batchDir(b), "meta.json");
  const VOICES = ["ai", "own", "none"];

  app.post("/api/clients/:id/batches", async (req, res) => {
    const list = await clients(), c = list.find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    const words = Array.isArray(req.body?.words) ? req.body.words.map((w) => String(w).trim().slice(0, 60)).filter(Boolean).slice(0, 30) : [];
    const topic = String(req.body?.topic || c.topics || "").slice(0, 200);
    const count = words.length || Math.min(30, Math.max(1, Number(req.body?.count) || 7));
    const start = /^\d{4}-\d{2}-\d{2}$/.test(req.body?.start || "") ? req.body.start : new Date().toISOString().slice(0, 10);
    const time = /^\d{2}:\d{2}$/.test(req.body?.time || "") ? req.body.time : "19:00";
    const voice = VOICES.includes(req.body?.voice) ? req.body.voice : "ai";
    const background = ["auto", "library", "stock", "animated"].includes(req.body?.background) ? req.body.background : "auto";
    const series = String(req.body?.series || "").trim().slice(0, 30);
    const seriesStart = Math.max(1, Math.min(999, Number(req.body?.seriesStart) || 1));
    const meta = { id: id(), client: c.id, created: new Date().toISOString(), status: "queued", progress: "Waiting", total: count, done: 0, demo: demoMode(), voice, voiceProvider: voice === "ai" ? voiceProvider() : voice, background, series, seriesStart, start, time, items: [], error: null };
    await writeJson(metaFile(meta.id), meta);
    queue = queue.then(() => writeScripts(meta, c, { words, topic, count })).catch(() => {});
    res.status(202).json(meta);
  });

  // Phase 1: the AI writes every reel's script. Own-voice batches stop here and wait for recordings.
  async function writeScripts(meta, client, { words, topic, count }) {
    const save = () => writeJson(metaFile(meta.id), meta);
    try {
      meta.status = "running"; meta.progress = "AI is writing the scripts"; await save();
      const all = [];
      if (words.length) for (let i = 0; i < words.length; i += 10) all.push(...(await cards({ pack: client.pack, words: words.slice(i, i + 10) })));
      else for (let left = count; left > 0; left -= 10) all.push(...(await cards({ pack: client.pack, topic, count: Math.min(10, left), avoid: [...(client.used || []), ...all.map((x) => x.word)] })));
      const pack = packOf(client.pack), seen = new Set();
      meta.items = all.slice(0, count).map((card, i) => {
        let name = `${String(i + 1).padStart(2, "0")}-${slug(card.word)}`;
        while (seen.has(name)) name += "-2";
        seen.add(name);
        const d = new Date(meta.start + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + i);
        const caption = `${meta.series ? `${meta.series} · Day ${(meta.seriesStart || 1) + i}\n` : ""}${card.caption}\n\n${(card.hashtags || []).map((h) => "#" + String(h).replace(/^#/, "").replace(/\s+/g, "")).join(" ")}`;
        return { name, word: card.word, meaning: card.meaning_bn, date: d.toISOString().slice(0, 10), caption, card, script: narration(card, pack), recorded: narration(card, pack).map(() => false), rendered: false };
      });
      meta.total = meta.items.length;
      if (meta.voice === "own") { meta.status = "script"; meta.progress = "Record your voice, then press Make videos"; await save(); return; }
      await renderAll(meta, client);
    } catch (err) {
      meta.status = "failed"; meta.error = String(err.message || err).slice(0, 300); meta.progress = "Failed"; await save();
    }
  }

  // Phase 2: render every reel (AI voice, the owner's recordings, or silent), then ZIP + calendar.
  async function renderAll(meta, client) {
    const save = () => writeJson(metaFile(meta.id), meta);
    const dir = batchDir(meta.id), pack = packOf(client.pack);
    meta.status = "running"; meta.done = 0; await save();
    const usedFootage = [];
    for (const [i, it] of meta.items.entries()) {
      meta.progress = `Making video ${i + 1} of ${meta.items.length}`; await save();
      const badge = meta.series ? `${meta.series} · Day ${(meta.seriesStart || 1) + i}` : "";
      meta.progress = `Finding footage for video ${i + 1}`; await save();
      const broll = await pickSceneFootage(it.card, { dataDir, clientId: client.id, mode: meta.background || "auto" });
      usedFootage.push(broll);
      meta.progress = `Making video ${i + 1} of ${meta.items.length}`; await save();
      const opts = { brand: client.brand, pack, voice: meta.voice === "ai", badge, broll };
      if (meta.voice === "own") {
        opts.voice = false;
        opts.audioFiles = await Promise.all(it.recorded.map(async (r, s) => {
          if (!r) return null;
          const file = path.join(dir, `rec-${i}-${s}.wav`);
          return existsSync(file) ? { file, seconds: await duration(file) } : null;
        }));
      }
      await render(it.card, path.join(dir, `${it.name}.mp4`), opts);
      await fs.writeFile(path.join(dir, `${it.name}.txt`), it.caption + "\n");
      it.rendered = true; meta.done = i + 1; await save();
    }
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    await fs.writeFile(path.join(dir, "calendar.csv"), "\ufeffdate,time,video,word,caption\n" + meta.items.map((x) => [x.date, meta.time, `${x.name}.mp4`, x.word, x.caption].map(q).join(",")).join("\n") + "\n");
    const credits = await creditsFor(dataDir, client.id, usedFootage);
    meta.credits = credits;
    const extra = [];
    if (credits.length) { await fs.writeFile(path.join(dir, "credits.txt"), "Stock footage used (free licences, edited):\n" + credits.join("\n") + "\n"); extra.push(path.join(dir, "credits.txt")); }
    await fs.rm(path.join(dir, "reels.zip"), { force: true });
    await run("zip", ["-q", "-j", path.join(dir, "reels.zip"), ...meta.items.flatMap((x) => [path.join(dir, `${x.name}.mp4`), path.join(dir, `${x.name}.txt`)]), path.join(dir, "calendar.csv"), ...extra]);
    const list = await clients(), c = list.find((x) => x.id === client.id);
    if (c) { c.used = [...new Set([...(c.used || []), ...meta.items.map((x) => x.word)])].slice(-500); await writeJson(clientsFile, list); }
    meta.status = "done"; meta.progress = "Done"; await save();
  }

  const loadBatch = async (b) => (/^[a-f0-9]{16}$/.test(b) ? readJson(metaFile(b), null) : null);

  // Upload one recording: the raw audio from the browser (webm/ogg/mp4/wav), converted to WAV.
  app.post("/api/batches/:id/items/:n/scenes/:s/audio", express.raw({ type: () => true, limit: "15mb" }), async (req, res) => {
    const meta = await loadBatch(req.params.id), n = Number(req.params.n), sc = Number(req.params.s);
    if (!meta || meta.voice !== "own" || !meta.items[n] || !(Number.isInteger(sc) && sc >= 0 && sc < meta.items[n].script.length)) return res.status(404).json({ error: "not found" });
    if (meta.status === "running" || meta.status === "queued") return res.status(409).json({ error: "videos are being made, wait until done" });
    if (!Buffer.isBuffer(req.body) || req.body.length < 500) return res.status(400).json({ error: "recording is empty" });
    const dir = batchDir(meta.id), raw = path.join(dir, `rec-${n}-${sc}.upload`), wav = path.join(dir, `rec-${n}-${sc}.wav`);
    await fs.writeFile(raw, req.body);
    try {
      // Clean up the take: mono, trim silence at both ends, gentle loudness fix.
      await run("ffmpeg", ["-y", "-i", raw, "-ac", "1", "-ar", "24000", "-af", "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-16:TP=-1.5", "-t", "60", wav]);
    } catch { await fs.rm(raw, { force: true }); return res.status(400).json({ error: "could not read this recording" }); }
    await fs.rm(raw, { force: true });
    const seconds = await duration(wav);
    if (seconds < 0.2) return res.status(400).json({ error: "recording is silent" });
    const fresh = await loadBatch(meta.id);
    fresh.items[n].recorded[sc] = true;
    if (fresh.status === "done") { fresh.status = "script"; fresh.progress = "Recordings changed: press Make videos again"; }
    await writeJson(metaFile(meta.id), fresh);
    res.json({ ok: true, seconds: Number(seconds.toFixed(1)) });
  });

  app.delete("/api/batches/:id/items/:n/scenes/:s/audio", async (req, res) => {
    const meta = await loadBatch(req.params.id), n = Number(req.params.n), sc = Number(req.params.s);
    if (!meta || !meta.items[n] || !(Number.isInteger(sc) && sc >= 0 && sc < meta.items[n].script.length)) return res.status(404).json({ error: "not found" });
    await fs.rm(path.join(batchDir(meta.id), `rec-${n}-${sc}.wav`), { force: true });
    meta.items[n].recorded[sc] = false; await writeJson(metaFile(meta.id), meta);
    res.json({ ok: true });
  });

  app.post("/api/batches/:id/render", async (req, res) => {
    const meta = await loadBatch(req.params.id);
    if (!meta) return res.status(404).json({ error: "not found" });
    if (meta.status === "running" || meta.status === "queued") return res.status(409).json({ error: "already working" });
    const c = (await clients()).find((x) => x.id === meta.client);
    if (!c) return res.status(404).json({ error: "client not found" });
    meta.status = "queued"; meta.progress = "Waiting"; await writeJson(metaFile(meta.id), meta);
    queue = queue.then(() => renderAll(meta, c).catch(async (err) => { meta.status = "failed"; meta.error = String(err.message || err).slice(0, 300); await writeJson(metaFile(meta.id), meta); })).catch(() => {});
    res.status(202).json({ ok: true });
  });

  // B-roll library: the client's own clips or pictures (European scenes, characters, classroom), used behind the text.
  app.get("/api/clients/:id/broll", async (req, res) => {
    if (!/^[a-f0-9]{16}$/.test(req.params.id)) return res.status(404).json({ error: "not found" });
    res.json(await listLibrary(dataDir, req.params.id));
  });
  app.post("/api/clients/:id/broll", express.raw({ type: () => true, limit: "200mb" }), async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    if (!Buffer.isBuffer(req.body) || req.body.length < 1000) return res.status(400).json({ error: "empty file" });
    const type = String(req.get("content-type") || "");
    if (!/^(video|image)\//.test(type)) return res.status(400).json({ error: "upload a video or a picture" });
    const tmp = path.join(os.tmpdir(), `broll-${id()}`);
    await fs.writeFile(tmp, req.body);
    try { res.status(201).json(await addToLibrary(dataDir, c.id, tmp, String(req.query.tag || "clip"), { image: type.startsWith("image/") })); }
    catch { res.status(400).json({ error: "could not read this file" }); }
    finally { await fs.rm(tmp, { force: true }); }
  });
  app.delete("/api/clients/:id/broll/:name", async (req, res) => {
    if (!/^[a-f0-9]{16}$/.test(req.params.id)) return res.status(404).json({ error: "not found" });
    res.json({ ok: await removeFromLibrary(dataDir, req.params.id, req.params.name) });
  });

  app.whenIdle = () => queue;
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.ADMIN_TOKEN) { console.error("Set ADMIN_TOKEN first."); process.exit(1); }
  const port = Number(process.env.PORT || 3200);
  createApp().listen(port, () => console.log(`ReelDesk on http://localhost:${port}${demoMode() ? " (DEMO: sample words, no AI)" : ""}`));
}
