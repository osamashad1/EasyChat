// ReelDesk: a small web app to make branded reel batches for clients (coaching centres, agencies, your own pages).
import express from "express";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { writeCards, demoMode, writeVideo, planMonth, writeOverlay, editTalk } from "./content.js";
import { transcribe as speechToText, transcribeProvider } from "./transcribe.js";
import { replyToComments } from "./dm.js";
import { TOPICS, topicOf, STYLES, LANGS, hasNumbers } from "./formats.js";
import { PLATFORMS, connected, mergeSocial, publishTo } from "./publish.js";
import { renderReel, renderOverlay, cleanBrand } from "./render.js";
import { narration, voiceProvider, duration } from "./voice.js";
import { pickSceneFootage, listLibrary, addToLibrary, removeFromLibrary, creditsFor, onlineSources } from "./broll.js";
import os from "node:os";
import { PACKS, packOf } from "./packs.js";
import { slug } from "./cli.js";
import { createAuth, readCookie } from "./auth.js";

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const id = () => crypto.randomBytes(8).toString("hex");
// Cover picture for a video (phones show it before playing). Never fails the job.
const thumb = (mp4, at = 2.5) => run("ffmpeg", ["-loglevel", "error", "-y", "-ss", String(at), "-i", mp4, "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "4", mp4.replace(/\.mp4$/, ".jpg")]).catch(() => {});

export function createApp({ dataDir = process.env.DATA_DIR || path.join(here, "../data"), token = process.env.ADMIN_TOKEN, render = renderReel, cards = writeCards, videos = writeVideo, planner = planMonth, publish = publishTo, overlays = writeOverlay, overlayRender = renderOverlay, talk = editTalk, stt = speechToText, dmReply = replyToComments, publicUrl = process.env.PUBLIC_URL || "", postTz = process.env.POST_TZ || "Europe/Berlin" } = {}) {
  const app = express();
  app.set("trust proxy", "loopback, uniquelocal"); // behind Caddy/HTTPS proxy: real client IP and https flag
  app.disable("x-powered-by");
  app.use((req, res, next) => { res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", "X-Frame-Options": "DENY" }); next(); });
  app.use(express.json({ limit: "3mb" }));
  app.use(express.static(path.join(here, "../public")));
  const auth = createAuth(dataDir, { ownerPassword: token });
  const COOKIE = "rd_session";
  const clientsFile = path.join(dataDir, "clients.json");
  const batchDir = (b) => path.join(dataDir, "batches", b);
  let queue = Promise.resolve();

  const ok = (t) => token && typeof t === "string" && t.length === token.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(token));
  const readJson = async (f, d) => { try { return JSON.parse(await fs.readFile(f, "utf8")); } catch { return d; } };
  const writeJson = async (f, v) => { await fs.mkdir(path.dirname(f), { recursive: true }); const tmp = f + ".tmp"; await fs.writeFile(tmp, JSON.stringify(v, null, 1)); await fs.rename(tmp, f); };
  const clients = () => readJson(clientsFile, []);

  // Who is calling: a logged-in family member (cookie), or a script with the admin token.
  async function whoIs(req) {
    const u = await auth.userForToken(readCookie(req, COOKIE));
    if (u) return u;
    if (ok(req.get("x-admin-token")) || ok(req.query.t)) return { id: "admin", username: "owner", name: "Owner", role: "owner" };
    return null;
  }

  // Login / logout (no session needed)
  app.post("/api/login", async (req, res) => {
    try {
      const { token: t, user } = await auth.login(req.body?.username, req.body?.password, req.ip);
      res.cookie(COOKIE, t, { httpOnly: true, sameSite: "lax", secure: req.secure, maxAge: 30 * 864e5, path: "/" });
      res.json(user);
    } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
  });
  app.post("/api/logout", async (req, res) => {
    await auth.logout(readCookie(req, COOKIE));
    res.clearCookie(COOKIE, { path: "/" }); res.json({ ok: true });
  });

  // Videos, recordings and ZIPs: logged-in users only (the cookie travels with <video> and downloads).
  app.get("/files/:batch/:name", async (req, res) => {
    if (!(await whoIs(req))) return res.status(401).send("login required");
    const { batch, name } = req.params;
    if (!/^[a-f0-9]{16}$/.test(batch) || !/^[a-z0-9-]+\.(mp4|txt|csv|zip|wav|jpg)$/.test(name)) return res.status(404).send("not found");
    const f = path.join(batchDir(batch), name);
    if (!existsSync(f)) return res.status(404).send("not found");
    res.sendFile(f);
  });

  app.use("/api", async (req, res, next) => {
    const u = await whoIs(req);
    if (!u) return res.status(401).json({ error: "login required" });
    req.user = u; next();
  });
  const ownerOnly = (req, res, next) => (req.user?.role === "owner" ? next() : res.status(403).json({ error: "only the owner can do this" }));

  // Accounts: everyone sees who they are; the owner manages family members.
  app.get("/api/me", (req, res) => res.json(req.user));
  app.put("/api/me/password", async (req, res) => {
    if (req.user.id === "admin") return res.status(400).json({ error: "log in with a username to change a password" });
    try { await auth.setPassword(req.user.id, req.body?.password); res.json({ ok: true }); } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
  });
  app.get("/api/users", ownerOnly, async (req, res) => res.json(await auth.users()));
  app.post("/api/users", ownerOnly, async (req, res) => {
    try { res.status(201).json(await auth.addUser({ ...req.body, role: req.body?.role === "owner" ? "owner" : "member" })); }
    catch (e) { res.status(e.status || 500).json({ error: e.message }); }
  });
  app.delete("/api/users/:id", ownerOnly, async (req, res) => {
    if (req.params.id === req.user.id) return res.status(400).json({ error: "you can't remove yourself" });
    try { res.json({ ok: await auth.removeUser(req.params.id) }); } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
  });

  app.get("/api/status", async (req, res) => res.json({ topics: Object.fromEntries(Object.entries(TOPICS).map(([k, t]) => [k, { label: t.label, review: t.review }])), platforms: Object.fromEntries(Object.entries(PLATFORMS).map(([k, p]) => [k, p.label])), styles: STYLES, langs: LANGS, stt: await transcribeProvider(), publicUrl: Boolean(publicUrl), postTz, demo: demoMode(), voiceProvider: voiceProvider(), online: onlineSources(), packs: Object.fromEntries(Object.entries(PACKS).map(([k, p]) => [k, p.label])) }));

  const safe = (c) => { const { social, ...rest } = c; return { ...rest, connected: connected(social) }; };
  app.get("/api/clients", async (req, res) => res.json((await clients()).map(safe)));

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
    res.status(201).json(safe(item));
  });

  app.put("/api/clients/:id", async (req, res) => {
    const list = await clients(), i = list.findIndex((c) => c.id === req.params.id);
    if (i < 0) return res.status(404).json({ error: "not found" });
    list[i] = cleanClient(req.body || {}, list[i]);
    if (!list[i].name) return res.status(400).json({ error: "name required" });
    await writeJson(clientsFile, list); res.json(safe(list[i]));
  });

  // Social accounts for automatic posting (owner only). Empty fields keep the saved value.
  app.put("/api/clients/:id/social", ownerOnly, async (req, res) => {
    const list = await clients(), c = list.find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    c.social = mergeSocial(c.social, req.body || {});
    await writeJson(clientsFile, list); res.json(safe(c));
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
      await thumb(path.join(dir, `${it.name}.mp4`));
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


  // ------------------------------------------------------------------------------------------
  // 30-day autopilot: AI plans ideas → you edit → it makes every video → posts each on its day.
  const planDir = (p) => path.join(dataDir, "plans", p);
  const planFile = (p) => path.join(planDir(p), "plan.json");
  const loadPlan = async (p) => (/^[a-f0-9]{16}$/.test(p) ? readJson(planFile(p), null) : null);
  const savePlan = (pl) => writeJson(planFile(pl.id), pl);
  let planQueue = Promise.resolve();
  const AUTO_PLATFORMS = ["youtube", "facebook", "instagram"];

  app.get("/api/clients/:id/plans", async (req, res) => {
    const root = path.join(dataDir, "plans");
    const ids = existsSync(root) ? await fs.readdir(root) : [];
    const all = (await Promise.all(ids.map((p) => readJson(planFile(p), null)))).filter((x) => x && x.client === req.params.id);
    res.json(all.sort((a, b) => b.created.localeCompare(a.created)));
  });
  app.get("/api/plans/:id", async (req, res) => { const pl = await loadPlan(req.params.id); return pl ? res.json(pl) : res.status(404).json({ error: "not found" }); });

  app.post("/api/clients/:id/plans", async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    const b = req.body || {};
    const topics = (Array.isArray(b.topics) ? b.topics : []).filter((t) => TOPICS[t]);
    if (!topics.length) return res.status(400).json({ error: "Choose at least one kind of video" });
    const days = Math.min(31, Math.max(1, Number(b.days) || 30));
    const start = /^\d{4}-\d{2}-\d{2}$/.test(b.start || "") ? b.start : new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    const time = /^\d{2}:\d{2}$/.test(b.time || "") ? b.time : "19:00";
    const platforms = (Array.isArray(b.platforms) ? b.platforms : []).filter((x) => PLATFORMS[x]);
    const pl = { id: id(), client: c.id, created: new Date().toISOString(), by: req.user.username, status: "planning", progress: "AI is planning the month", error: null,
      topics, days, start, time, platforms, lang: LANGS[b.lang] ? b.lang : "bn", style: STYLES[b.style] ? b.style : "mix", dm: b.dm !== false, voice: b.voice === "none" ? "none" : "ai", series: String(b.series || "").trim().slice(0, 30),
      auto: Boolean(b.auto), background: ["auto", "library", "stock", "animated"].includes(b.background) ? b.background : "auto", items: [] };
    await savePlan(pl);
    planQueue = planQueue.then(async () => {
      try {
        const ideas = await planner({ topics, count: days, avoid: (c.usedIdeas || []).slice(-150) });
        pl.items = ideas.slice(0, days).map((x, i) => {
          const d = new Date(start + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + i);
          return { n: i, date: d.toISOString().slice(0, 10), time, topic: x.topic, title: String(x.title).slice(0, 90), angle: String(x.angle || "").slice(0, 200), state: "idea", posts: {}, style: styleFor(pl, x.topic, i) };
        });
        pl.status = "review-ideas"; pl.progress = "Check the ideas, then press Make all videos";
      } catch (err) { pl.status = "failed"; pl.error = String(err.message || err).slice(0, 300); }
      await savePlan(pl);
    }).catch(() => {});
    res.status(202).json(pl);
  });

  // Edit one day: new title, other topic, other date/time, or skip it.
  app.put("/api/plans/:id/items/:n", async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it) return res.status(404).json({ error: "not found" });
    const b = req.body || {};
    if (b.title !== undefined && String(b.title).trim()) { it.title = String(b.title).trim().slice(0, 90); if (it.state !== "idea") { it.state = "idea"; delete it.video; } }
    if (TOPICS[b.topic]) it.topic = b.topic;
    if (/^\d{4}-\d{2}-\d{2}$/.test(b.date || "")) it.date = b.date;
    if (/^\d{2}:\d{2}$/.test(b.time || "")) it.time = b.time;
    if (b.style === "overlay" || b.style === "classic") { if (it.style !== b.style && it.state !== "idea" && !it.clip) { it.state = "idea"; delete it.video; } it.style = b.style; }
    if (b.clipText !== undefined) it.clipText = String(b.clipText).slice(0, 5000);
    if (b.dm && typeof b.dm === "object") {
      it.dm ||= {};
      if (b.dm.keyword !== undefined) it.dm.keyword = String(b.dm.keyword).replace(/[^\p{L}\p{N}]/gu, "").toUpperCase().slice(0, 16);
      if (b.dm.text !== undefined) it.dm.text = String(b.dm.text).slice(0, 1000);
      if (b.dm.off !== undefined) it.dm.off = Boolean(b.dm.off);
    }
    if (b.skip !== undefined) it.state = b.skip ? "skipped" : it.video ? (needsReview(it) ? "needs_review" : "ready") : "idea";
    await savePlan(pl); res.json(pl);
  });

  app.put("/api/plans/:id", async (req, res) => {
    const pl = await loadPlan(req.params.id);
    if (!pl) return res.status(404).json({ error: "not found" });
    if (req.body?.auto !== undefined) pl.auto = Boolean(req.body.auto);
    if (req.body?.dm !== undefined) pl.dm = Boolean(req.body.dm);
    if (Array.isArray(req.body?.platforms)) pl.platforms = req.body.platforms.filter((x) => PLATFORMS[x]);
    await savePlan(pl); res.json(pl);
  });

  // Make every video that is still an idea (or failed). Rules/law videos wait for a person's approval.
  app.post("/api/plans/:id/make", async (req, res) => {
    const pl = await loadPlan(req.params.id);
    if (!pl) return res.status(404).json({ error: "not found" });
    if (pl.status === "making" || pl.status === "planning") return res.status(409).json({ error: "Already working on it" });
    pl.status = "making"; pl.progress = "Waiting"; await savePlan(pl);
    planQueue = planQueue.then(() => makePlan(pl.id)).catch(() => {});
    res.status(202).json(pl);
  });

  // Which style a day gets: "mix" alternates (info-reel style first), word-of-the-day reels keep their own style.
  const styleFor = (pl, topic, i) => (topicOf(topic).format === "vocab" ? "classic" : pl.style === "classic" ? "classic" : pl.style === "overlay" ? "overlay" : i % 2 ? "classic" : "overlay");
  // Rules/laws topics and any video with money, tax, salary, visa or law numbers wait for a person.
  const needsReview = (it) => Boolean(topicOf(it.topic).review || it.video?.has_numbers);
  function setOverlayVideo(it, v) {
    it.video = { title: v.title, caption: v.caption, hashtags: v.hashtags || [], sources: v.sources || [], review_note: v.review_note || "", has_numbers: Boolean(v.has_numbers), style: "overlay", script: v };
    if (v.cta_keyword) it.dm = { ...(it.dm || {}), keyword: it.dm?.keyword || v.cta_keyword, text: it.dm?.text || v.dm_text || "" };
  }

  // Add one more day to a plan (for example for a talking-head clip).
  app.post("/api/plans/:id/items", async (req, res) => {
    const pl = await loadPlan(req.params.id);
    if (!pl) return res.status(404).json({ error: "not found" });
    if (pl.items.length >= 62) return res.status(400).json({ error: "This plan is full" });
    const b = req.body || {};
    const last = pl.items[pl.items.length - 1];
    const d = new Date((last?.date || pl.start) + "T12:00:00Z"); if (last) d.setUTCDate(d.getUTCDate() + 1);
    const it = { n: pl.items.length, date: /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : d.toISOString().slice(0, 10), time: /^\d{2}:\d{2}$/.test(b.time || "") ? b.time : pl.time,
      topic: TOPICS[b.topic] ? b.topic : pl.topics[0], title: String(b.title || "My own video").trim().slice(0, 90), angle: "", state: "idea", posts: {}, style: b.style === "classic" ? "classic" : "overlay" };
    pl.items.push(it);
    await savePlan(pl); res.status(201).json(pl);
  });

  // The person's own clip (talking head or screen recording): speech to text → AI adds headline, callouts, captions → video.
  app.post("/api/plans/:id/items/:n/clip", express.raw({ type: () => true, limit: "300mb" }), async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it) return res.status(404).json({ error: "not found" });
    if (!/^video\//.test(String(req.get("content-type") || ""))) return res.status(400).json({ error: "Upload a video file" });
    if (!Buffer.isBuffer(req.body) || req.body.length < 2000) return res.status(400).json({ error: "The file is empty" });
    if (pl.status === "making" || pl.status === "planning" || ["writing", "making"].includes(it.state)) return res.status(409).json({ error: "Wait until the current videos are finished" });
    const name = `clip-${String(it.n + 1).padStart(2, "0")}-${id().slice(0, 6)}.upload`;
    await fs.writeFile(path.join(planDir(pl.id), name), req.body);
    try { await duration(path.join(planDir(pl.id), name)); } catch { await fs.rm(path.join(planDir(pl.id), name), { force: true }); return res.status(400).json({ error: "Could not read this video" }); }
    if (it.clip && it.clip !== name) await fs.rm(path.join(planDir(pl.id), it.clip), { force: true });
    it.clip = name; it.style = "overlay"; it.state = "writing"; it.error = null; delete it.video;
    await savePlan(pl);
    planQueue = planQueue.then(() => makeClip(pl.id, it.n)).catch(() => {});
    res.status(202).json(pl);
  });

  async function makeClip(planId, n) {
    const pl = await loadPlan(planId), it = pl.items[n];
    const c = (await clients()).find((x) => x.id === pl.client);
    try {
      const src = path.join(planDir(pl.id), it.clip);
      const heard = await stt(src, { lang: pl.lang, text: it.clipText || "", workDir: planDir(pl.id) });
      it.stt = heard.provider;
      const v = await talk({ words: heard.words, seconds: heard.seconds, lang: pl.lang, topic: it.topic, note: it.title });
      it.state = "making"; await savePlan(pl);
      const name = `${String(it.n + 1).padStart(2, "0")}-${slug(v.title || it.title).slice(0, 40) || "clip"}`;
      const file = path.join(planDir(pl.id), `${name}.mp4`);
      await overlayRender(v, file, { brand: c.brand, clip: src, words: heard.words });
      setOverlayVideo(it, v);
      if (!heard.words.length) it.video.review_note = (it.video.review_note ? it.video.review_note + " " : "") + "No speech-to-text is set up, so there are no word captions: type what you say and upload again, or add AZURE_SPEECH_KEY / faster-whisper.";
      await finishItem(pl, it, file, name, pl.series ? `${pl.series} · Day ${it.n + 1}` : "");
    } catch (err) { it.state = "failed"; it.error = String(err.message || err).slice(0, 300); }
    await savePlan(pl);
    await packPlan(pl);
  }

  async function makePlan(planId) {
    const pl = await loadPlan(planId);
    const c = (await clients()).find((x) => x.id === pl.client);
    const todo = pl.items.filter((x) => (x.state === "idea" || x.state === "failed") && !x.clip);
    for (const [k, it] of todo.entries()) {
      try {
        const t = topicOf(it.topic);
        pl.progress = `Writing ${k + 1} of ${todo.length}: ${it.title}`; it.state = "writing"; await savePlan(pl);
        const name = `${String(it.n + 1).padStart(2, "0")}-${slug(it.title).slice(0, 40) || "video"}`;
        const file = path.join(planDir(pl.id), `${name}.mp4`);
        const badge = pl.series ? `${pl.series} · Day ${it.n + 1}` : "";
        if (t.format === "vocab") {
          const [card] = await cards({ pack: t.pack, words: [it.title] });
          pl.progress = `Making video ${k + 1} of ${todo.length}`; it.state = "making"; await savePlan(pl);
          const broll = await pickSceneFootage(card, { dataDir, clientId: c.id, mode: pl.background });
          await render(card, file, { brand: c.brand, pack: packOf(t.pack), voice: pl.voice === "ai", badge, broll });
          it.video = { title: `${card.word}: ${card.meaning_en}`, caption: card.caption, hashtags: card.hashtags || [], sources: [], review_note: "" };
        } else if (it.style === "overlay") {
          const v = await overlays({ topic: it.topic, idea: `${it.title}. ${it.angle}`, lang: pl.lang, series: pl.series });
          pl.progress = `Making video ${k + 1} of ${todo.length}`; it.state = "making"; await savePlan(pl);
          const [bg] = v.layout === "ui" && !v.broll ? [null] : await pickSceneFootage({ title: v.title, broll: v.broll || it.title }, { dataDir, clientId: c.id, mode: pl.background, scenes: 1 });
          await overlayRender(v, file, { brand: c.brand, voice: pl.voice === "ai", broll: bg });
          setOverlayVideo(it, v);
        } else {
          const v = await videos({ topic: it.topic, idea: `${it.title}. ${it.angle}`, lang: pl.lang, series: pl.series });
          pl.progress = `Making video ${k + 1} of ${todo.length}`; it.state = "making"; await savePlan(pl);
          const broll = await pickSceneFootage(v, { dataDir, clientId: c.id, mode: pl.background, scenes: Math.min(6, v.beats.length) + 2 });
          await render(null, file, { brand: c.brand, voice: pl.voice === "ai", badge, broll, video: v });
          it.video = { title: v.title, caption: v.caption, hashtags: v.hashtags || [], sources: v.sources || [], review_note: v.review_note || "", has_numbers: hasNumbers(v), script: v };
        }
        await finishItem(pl, it, file, name, badge);
      } catch (err) { it.state = "failed"; it.error = String(err.message || err).slice(0, 300); }
      await savePlan(pl);
    }
    await packPlan(pl);
  }

  // Shared by all video kinds: cover picture, caption file, review gate.
  async function finishItem(pl, it, file, name, badge) {
    const tags = it.video.hashtags.map((h) => "#" + String(h).replace(/^#/, "").replace(/\s+/g, "")).join(" ");
    const src = it.video.sources.length ? `\n\nSources: ${it.video.sources.map((x) => x.url).join(" ")}` : "";
    const kw = it.dm?.keyword && !it.video.caption.toUpperCase().includes(it.dm.keyword) ? `\n\n💬 Comment "${it.dm.keyword}"` : "";
    // info-reels: the cover shows the finished list (late frame), other videos the hook
    await thumb(file, it.video.style === "overlay" ? Math.max(1, ((await duration(file).catch(() => 4)) * 0.8)).toFixed(2) : 2.5);
    it.caption = `${badge ? badge + "\n" : ""}${it.video.caption}${kw}${src}\n\n${tags}`;
    it.file = `${name}.mp4`;
    await fs.writeFile(path.join(planDir(pl.id), `${name}.txt`), `${it.video.title}\n\n${it.caption}\n`);
    it.state = needsReview(it) ? "needs_review" : "ready"; it.error = null;
  }

  async function packPlan(pl) {
    const list = await clients(), cc = list.find((x) => x.id === pl.client);
    if (cc) { cc.usedIdeas = [...new Set([...(cc.usedIdeas || []), ...pl.items.map((x) => x.title)])].slice(-500); await writeJson(clientsFile, list); }
    const dir = planDir(pl.id), made = pl.items.filter((x) => x.file);
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    await fs.writeFile(path.join(dir, "calendar.csv"), "\ufeffdate,time,kind,title,video,caption\n" + made.map((x) => [x.date, x.time, topicOf(x.topic).label, x.video.title, x.file, x.caption].map(q).join(",")).join("\n") + "\n");
    await fs.rm(path.join(dir, "videos.zip"), { force: true });
    if (made.length) await run("zip", ["-q", "-j", path.join(dir, "videos.zip"), ...made.flatMap((x) => [path.join(dir, x.file), path.join(dir, x.file.replace(/\.mp4$/, ".txt"))]), path.join(dir, "calendar.csv")]);
    pl.status = "scheduled"; pl.progress = pl.auto ? "Posting automatically on each day" : "Ready: turn on automatic posting or download"; await savePlan(pl);
  }

  // A person checks a rules/law video (or any video) and approves it for posting.
  app.post("/api/plans/:id/items/:n/approve", async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it?.file) return res.status(404).json({ error: "not found" });
    it.state = "ready"; it.approvedBy = req.user.username; it.approvedAt = new Date().toISOString();
    await savePlan(pl); res.json(pl);
  });

  app.post("/api/plans/:id/items/:n/post-now", async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it?.file) return res.status(404).json({ error: "not found" });
    if (it.state === "needs_review") return res.status(409).json({ error: "Approve this video first: it has rules, laws or money numbers" });
    await postItem(pl, it); await savePlan(pl); res.json(pl);
  });

  app.get("/pfiles/:plan/:name", async (req, res) => {
    if (!(await whoIs(req))) return res.status(401).send("Log in first");
    if (!/^[a-f0-9]{16}$/.test(req.params.plan) || !/^[\w.-]+\.(mp4|txt|csv|zip|jpg)$/.test(req.params.name)) return res.status(404).end();
    const f = path.join(planDir(req.params.plan), req.params.name);
    return existsSync(f) ? res.sendFile(f) : res.status(404).end();
  });

  // Temporary public link for Instagram (it downloads the video itself). Signed, valid 3 hours.
  const pubKey = crypto.createHash("sha256").update(`pub|${token || "x"}`).digest();
  const pubSig = (plan, name, exp) => crypto.createHmac("sha256", pubKey).update(`${plan}/${name}/${exp}`).digest("hex").slice(0, 32);
  app.get("/pub/:plan/:name", (req, res) => {
    const { plan, name } = req.params, exp = Number(req.query.e), sig = String(req.query.s || "");
    if (!/^[a-f0-9]{16}$/.test(plan) || !/^[\w.-]+\.mp4$/.test(name) || !(exp > Date.now()) || sig.length !== 32
      || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(pubSig(plan, name, exp)))) return res.status(404).end();
    const f = path.join(planDir(plan), name);
    return existsSync(f) ? res.sendFile(f) : res.status(404).end();
  });

  async function postItem(pl, it) {
    const c = (await clients()).find((x) => x.id === pl.client);
    const file = path.join(planDir(pl.id), it.file);
    const post = { title: it.video.title, caption: it.caption, hashtags: it.video.hashtags };
    const exp = Date.now() + 3 * 3600e3;
    const link = publicUrl ? `${publicUrl.replace(/\/$/, "")}/pub/${pl.id}/${it.file}?e=${exp}&s=${pubSig(pl.id, it.file, exp)}` : "";
    for (const p of pl.platforms.filter((x) => AUTO_PLATFORMS.includes(x))) {
      if (it.posts[p]?.status === "posted") continue;
      if (!connected(c?.social)[p]) { it.posts[p] = { status: "not-connected", at: new Date().toISOString() }; continue; }
      try { const r = await publish(p, c.social[p], { file, publicUrl: link, post }); it.posts[p] = { status: "posted", url: r.url, id: r.id, at: new Date().toISOString() }; }
      catch (err) { it.posts[p] = { status: "failed", error: String(err.message || err).slice(0, 300), at: new Date().toISOString(), tries: (it.posts[p]?.tries || 0) + 1 }; }
    }
    const results = pl.platforms.filter((x) => AUTO_PLATFORMS.includes(x)).map((p) => it.posts[p]?.status);
    if (results.length && results.every((x) => x === "posted")) it.state = "posted";
  }

  // Local date+time in the posting time zone, e.g. "2026-12-23 19:00".
  const nowIn = (tz) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`; };
  let ticking = false;
  let lastDm = 0;
  app.tick = async () => {
    if (ticking) return; ticking = true;
    try {
      const root = path.join(dataDir, "plans"), now = nowIn(postTz);
      for (const p of existsSync(root) ? await fs.readdir(root) : []) {
        const pl = await loadPlan(p);
        if (!pl?.auto) continue;
        let changed = false;
        for (const it of pl.items) {
          if (it.state !== "ready" || `${it.date} ${it.time}` > now) continue;
          const retry = pl.platforms.some((x) => AUTO_PLATFORMS.includes(x) && it.posts[x]?.status !== "posted" && (it.posts[x]?.tries || 0) < 3);
          if (!retry) continue;
          await postItem(pl, it); changed = true;
        }
        if (changed) await savePlan(pl);
      }
      // Comment → private message, every 5 minutes, for videos posted to Instagram in the last 7 days.
      if (Date.now() - lastDm >= 5 * 60e3) {
        lastDm = Date.now();
        for (const p of existsSync(root) ? await fs.readdir(root) : []) {
          const pl = await loadPlan(p);
          if (!pl || pl.dm === false) continue;
          const c = (await clients()).find((x) => x.id === pl.client);
          if (!connected(c?.social).instagram) continue;
          let changed = false;
          for (const it of pl.items) {
            const at = Date.parse(it.posts?.instagram?.at || 0);
            if (it.posts?.instagram?.status !== "posted" || !it.dm?.keyword || !it.dm?.text || it.dm.off || Date.now() - at > 7 * 864e5) continue;
            try { await dmReply(c.social.instagram, it); } catch (err) { it.dm.error = String(err.message || err).slice(0, 200); }
            changed = true;
          }
          if (changed) await savePlan(pl);
        }
      }
    } finally { ticking = false; }
  };

  app.whenIdle = () => Promise.all([queue, planQueue]);
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.ADMIN_TOKEN || process.env.ADMIN_TOKEN.length < 10) { console.error("Set ADMIN_TOKEN (at least 10 characters): it becomes the password of the 'owner' account."); process.exit(1); }
  const port = Number(process.env.PORT || 3200);
  const dataDir = process.env.DATA_DIR || path.join(here, "../data");
  // Batches that were running when the server stopped can't finish: mark them so they can be made again.
  const root = path.join(dataDir, "batches");
  if (existsSync(root)) for (const b of await fs.readdir(root)) {
    const f = path.join(root, b, "meta.json");
    try { const m = JSON.parse(await fs.readFile(f, "utf8")); if (m.status === "running" || m.status === "queued") { m.status = m.voice === "own" && m.items?.length ? "script" : "failed"; m.error = m.status === "failed" ? "Server restarted: make the batch again" : null; m.progress = "Stopped by restart"; await fs.writeFile(f, JSON.stringify(m, null, 1)); } } catch {}
  }
  const pr = path.join(dataDir, "plans");
  if (existsSync(pr)) for (const p of await fs.readdir(pr)) {
    const f = path.join(pr, p, "plan.json");
    try { const m = JSON.parse(await fs.readFile(f, "utf8")); if (m.status === "making" || m.status === "planning") { m.status = m.items?.length ? "review-ideas" : "failed"; m.progress = "Stopped by restart: press Make all videos again"; for (const it of m.items || []) if (it.state === "writing" || it.state === "making") it.state = "idea"; await fs.writeFile(f, JSON.stringify(m, null, 1)); } } catch {}
  }
  const app = createApp({ dataDir });
  setInterval(() => app.tick().catch((e) => console.error("posting:", e.message)), 60_000);
  app.listen(port, "0.0.0.0", () => console.log(`ReelDesk on port ${port}${demoMode() ? " (DEMO: sample words, no AI)" : ""}`));
}
