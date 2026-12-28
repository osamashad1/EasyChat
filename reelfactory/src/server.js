// ReelDesk: a small web app to make branded reel batches for clients (coaching centres, agencies, your own pages).
import express from "express";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { existsSync, createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { writeCards, demoMode, writeVideo, planMonth, writeOverlay, editTalk, writeMotion, speakable, teachLessons } from "./content.js";
import { learnFrom, lessonsText, learnedStyle, rows as learnRows } from "./learn.js";
import { writeHooks, hookLine, HOOKS } from "./hooks.js";
import { editFootage } from "./editor.js";
import { guessTopic, guessTopicLocally } from "./topicguess.js";
import { scanMarket, VIRAL_FORMATS } from "./trends.js";
import { reviewVideo, improveLoop } from "./selfreview.js";
import { parseTimeline, travelStats, renderTravelMap } from "./travelmap.js";
import { topicStyle } from "./playbook.js";
import { finalCheck, replaceAll } from "./finalcheck.js";
import { aiShotsConfig, aiSpend, VIDEO_MODELS, AI_MODES, videoProvider } from "./genvideo.js";
import { writeCarousel, renderCarousel } from "./carousel.js";
import * as longvid from "./longvideo.js";
import { topicTheme, renderMotion, noteUsage, motionNarration, THEME_INFO } from "./motion.js";

// The fixed look of each kind of video: by group, cartoon stories their own; the brand can change any of them.
export const GROUP_LOOK = { "Abroad & Germany": "diagonal", "Money & career": "gold", "Tech & AI": "neon", Learning: "paper", "Stories & entertainment": "sunset", Life: "aurora", "For a business": "midnight", "My own types": "midnight" };
export function lookOf(brand, topic) {
  const t = topicOf(topic), own = brand?.looks?.[topic];
  // the brand's own choice wins; else every kind of video has its own look (colours + editing elements)
  const theme = THEME_INFO[own] ? own : t.format === "cartoon" ? "pop" : topicTheme(topic, topicStyle(topic));
  return { theme, transition: THEME_INFO[theme][3] };
}
import { transcribe as speechToText, transcribeProvider, listen, speechParts } from "./transcribe.js";
import { aiEditVoice } from "./voiceedit.js";
import { replyToComments } from "./dm.js";
import { checkVideo } from "./qa.js";
import { systemCheck } from "./health.js";
import { updatePlanStats, winners as topVideos } from "./stats.js";
import * as telegram from "./notify.js";
import { syncDrive, loadKnowledge, saveKnowledge, relevant as driveRelevant, overview as driveOverview, folderIdFrom, driveMode } from "./drive.js";
import { TOPICS, topicOf, isTopic, allTopics, CUSTOM, makeCustom, GROUPS, FORMAT_NAMES, STYLES, LANGS, hasNumbers } from "./formats.js";
import { PLATFORMS, connected, mergeSocial, publishTo } from "./publish.js";
import { renderReel, renderOverlay, cleanBrand, overlayNarration, videoNarration } from "./render.js";
import { narration, voiceProvider, duration, EN_VOICES, enVoice, speak, isElVoice, elevenVoices, elevenQuota } from "./voice.js";
import { createKeys } from "./keys.js";
import { sceneTexts, splitVoice, cleanVoice, removeFiles } from "./voiceover.js";
import { pickSceneFootage, listLibrary, addToLibrary, scanLibrary, removeFromLibrary, creditsFor, onlineSources, libraryDir, libraryVersion, footageUsage, noteFootage } from "./broll.js";
import os from "node:os";
import { PACKS, packOf } from "./packs.js";
import { slug } from "./cli.js";
import { createAuth, readCookie } from "./auth.js";

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const id = () => crypto.randomBytes(8).toString("hex");
// Cover picture for a video (phones show it before playing). Never fails the job.
const thumb = (mp4, at = 2.5) => run("ffmpeg", ["-loglevel", "error", "-y", "-ss", String(at), "-i", mp4, "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "4", mp4.replace(/\.mp4$/, ".jpg")]).catch(() => {});

export function createApp({ dataDir = process.env.DATA_DIR || path.join(here, "../data"), token = process.env.ADMIN_TOKEN, render = renderReel, cards = writeCards, videos = writeVideo, planner = planMonth, publish = publishTo, overlays = writeOverlay, overlayRender = renderOverlay, motions = writeMotion, motionRender = renderMotion, footageAI = undefined, talk = editTalk, stt = speechToText, hear = listen, polish = speakable, teach = teachLessons, hooker = writeHooks, editor = editFootage, market = scanMarket, reviewer = reviewVideo, travelRender = renderTravelMap, aiFetch = fetch, aiWait, review, carousels = writeCarousel, carouselRender = renderCarousel, longs = longvid.writeLong, longKit = longvid, dmReply = replyToComments, qa = checkVideo, health = systemCheck, statsFn = updatePlanStats, notifier = telegram, driveFetch = fetch, publicUrl = process.env.PUBLIC_URL || "", postTz = process.env.POST_TZ || "Europe/Berlin" } = {}) {
  const app = express();
  app.set("trust proxy", "loopback, uniquelocal"); // behind Caddy/HTTPS proxy: real client IP and https flag
  app.disable("x-powered-by");
  app.use((req, res, next) => { res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", "X-Frame-Options": "DENY" }); next(); });
  app.use(express.json({ limit: "3mb" }));
  app.use(express.static(path.join(here, "../public")));
  const auth = createAuth(dataDir, { ownerPassword: token });
  const keys = createKeys(dataDir);
  app.ready = keys.load().catch((e) => console.error("keys:", e.message));
  const COOKIE = "rd_session";
  const clientsFile = path.join(dataDir, "clients.json");
  const batchDir = (b) => path.join(dataDir, "batches", b);
  let queue = Promise.resolve();

  const ok = (t) => token && typeof t === "string" && t.length === token.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(token));
  const readJson = async (f, d) => { try { return JSON.parse(await fs.readFile(f, "utf8")); } catch { return d; } };
  const writeJson = async (f, v) => { await fs.mkdir(path.dirname(f), { recursive: true }); const tmp = f + ".tmp"; await fs.writeFile(tmp, JSON.stringify(v, null, 1)); await fs.rename(tmp, f); };
  const clients = () => readJson(clientsFile, []);

  // Activity log per brand: what the harness did, newest last (shown on the Results page).
  const activityFile = (cid) => path.join(dataDir, "activity", `${cid}.jsonl`);
  async function log(cid, text, kind = "info") {
    if (!cid) return;
    try {
      await fs.mkdir(path.dirname(activityFile(cid)), { recursive: true });
      await fs.appendFile(activityFile(cid), JSON.stringify({ at: new Date().toISOString(), kind, text: String(text).slice(0, 300) }) + "\n");
    } catch { /* logging never stops the work */ }
  }
  // Telegram: the brand's own bot, or one bot for the whole server (TELEGRAM_BOT_TOKEN) with the brand's chat id.
  const tgCfg = (c) => ({ botToken: c?.notify?.botToken || process.env.TELEGRAM_BOT_TOKEN || "", chatId: c?.notify?.chatId || "" });
  async function tell(c, html, opts = {}) {
    const cfg = tgCfg(c);
    if (!telegram.telegramReady(cfg)) return false;
    try {
      if (opts.video) await notifier.sendVideo(cfg, await fs.readFile(opts.video), html, { buttons: opts.buttons || [] });
      else await notifier.sendText(cfg, html, { buttons: opts.buttons || [] });
      return true;
    } catch (e) { await log(c.id, `Telegram message failed: ${e.message}`, "warn"); return false; }
  }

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

  // ---------- the owner's own kinds of video
  const customFile = path.join(dataDir, "custom-topics.json");
  const customReady = fs.readFile(customFile, "utf8").then((t) => { for (const [k, v] of Object.entries(JSON.parse(t))) if (/^my_[a-z0-9]+$/.test(k)) { try { CUSTOM[k] = makeCustom(v); } catch {} } }).catch(() => {});
  app.use("/api", async (req, res, next) => { await customReady; next(); });
  const saveCustom = () => fs.mkdir(dataDir, { recursive: true }).then(() => fs.writeFile(customFile, JSON.stringify(CUSTOM, null, 1)));
  app.post("/api/topics", async (req, res) => {
    let t;
    try { t = makeCustom(req.body || {}); } catch (err) { return res.status(400).json({ error: err.message }); }
    const key = req.body?.id && Object.hasOwn(CUSTOM, req.body.id) ? req.body.id : "my_" + crypto.randomBytes(4).toString("hex");
    CUSTOM[key] = t; await saveCustom();
    res.json({ id: key, ...t });
  });
  app.delete("/api/topics/:id", async (req, res) => {
    if (!Object.hasOwn(CUSTOM, req.params.id)) return res.status(404).json({ error: "not found" });
    delete CUSTOM[req.params.id]; await saveCustom();
    res.json({ ok: true });
  });
  app.get("/api/clients/:id/ai-video", async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    res.json({ ...aiShotsConfig(c.brand), saved: c.brand?.aiVideo || null, ...(await aiSpend(dataDir, c.id)), models: Object.fromEntries(Object.entries(VIDEO_MODELS).map(([k, m]) => [k, { label: m.label, price: m.price, secs: m.secs }])), modes: AI_MODES });
  });
  app.get("/api/status", async (req, res) => res.json({ aiVideo: videoProvider(), aiModels: Object.fromEntries(Object.entries(VIDEO_MODELS).map(([k, m]) => [k, [m.label, m.price, m.secs]])), aiModes: AI_MODES, topics: Object.fromEntries(Object.entries(allTopics()).map(([k, t]) => [k, { label: t.label, review: t.review, group: t.group, e: t.e, short: t.short, format: t.format, custom: Boolean(t.custom), brief: t.custom ? t.brief : undefined }])), groups: GROUPS, formats: FORMAT_NAMES, platforms: Object.fromEntries(Object.entries(PLATFORMS).map(([k, p]) => [k, p.label])), styles: STYLES, langs: LANGS, themes: THEME_INFO, hooks: Object.fromEntries(Object.entries(HOOKS).map(([k, v]) => [k, [v[0], v[2]]])), looks: Object.fromEntries(Object.keys(allTopics()).map((k) => [k, lookOf({}, k).theme])), enVoices: Object.fromEntries(Object.entries(EN_VOICES).map(([k, v]) => [k, v[0]])), stt: await transcribeProvider(), publicUrl: Boolean(publicUrl), postTz, demo: demoMode(), voiceProvider: voiceProvider(), online: onlineSources(), packs: Object.fromEntries(Object.entries(PACKS).map(([k, p]) => [k, p.label])) }));

  const safe = (c) => { const { social, notify, ...rest } = c; return { ...rest, connected: { ...connected(social), telegram: telegram.telegramReady(tgCfg(c)) }, notifyChat: notify?.chatId ? String(notify.chatId).replace(/.(?=.{3})/g, "•") : "" }; };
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
  // AI detection over the whole library (clips added before, or everything again with ?all=1)
  const scans = {};
  // A picture (still) or the video of one library item, to preview it in the footage page.
  app.get("/api/clients/:id/broll/:name/:what(still|clip)", async (req, res) => {
    if (!/^[a-f0-9]{16}$/.test(req.params.id) || !/^[a-z0-9-]+\.mp4$/.test(req.params.name)) return res.status(404).end();
    const f = req.params.what === "still" ? libraryVersion(dataDir, req.params.id, req.params.name, "still") : path.join(libraryDir(dataDir, req.params.id), req.params.name);
    if (!f || !existsSync(f)) return res.status(404).end();
    res.set("cache-control", "private, max-age=86400"); res.sendFile(f);
  });
  app.get("/api/clients/:id/broll/scan", (req, res) => res.json(scans[req.params.id] || { state: "idle" }));
  app.post("/api/clients/:id/broll/scan", async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    if (demoMode()) return res.status(400).json({ error: "AI footage detection needs the Anthropic API key (System check)" });
    if (scans[c.id]?.state === "running") return res.json(scans[c.id]);
    const sc = scans[c.id] = { state: "running", done: 0, total: 0, started: new Date().toISOString() };
    scanLibrary(dataDir, c.id, { force: req.query.all === "1", describe: footageAI, onProgress: (p) => Object.assign(sc, p) })
      .then(async (r) => { Object.assign(sc, r, { state: "done" }); await log(c.id, `AI looked at ${r.scanned} clips${r.failed ? ` (${r.failed} failed)` : ""}`, "drive"); })
      .catch((err) => Object.assign(sc, { state: "failed", error: String(err.message || err).slice(0, 200) }));
    res.status(202).json(sc);
  });
  // Uploads stream to disk (4K phone videos are big), up to 1 GB a file.
  app.post("/api/clients/:id/broll", async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) { req.resume(); return res.status(404).json({ error: "not found" }); }
    // browsers often send iPhone photos (HEIC) and some videos without a type: the file name decides then
    const name = String(req.query.name || "").slice(0, 120);
    let type = String(req.get("content-type") || "");
    if (!/^(video|image)\//.test(type)) type = /\.(heic|heif|jpe?g|png|webp)$/i.test(name) ? "image/x" : /\.(mov|mp4|m4v|webm|mkv|avi|3gp)$/i.test(name) ? "video/x" : type;
    if (!/^(video|image)\//.test(type)) { req.resume(); return res.status(400).json({ error: "upload a video or a picture" }); }
    const tmp = path.join(os.tmpdir(), `broll-${id()}`);
    let size = 0;
    try {
      await pipeline(req, async function* (src) { for await (const chunk of src) { size += chunk.length; if (size > 1024 ** 3) throw new Error("too big"); yield chunk; } }, createWriteStream(tmp));
    } catch { await fs.rm(tmp, { force: true }); return res.status(413).json({ error: "The file is too big (1 GB at most)" }); }
    if (size < 1000) { await fs.rm(tmp, { force: true }); return res.status(400).json({ error: "empty file" }); }
    try { res.status(201).json(await addToLibrary(dataDir, c.id, tmp, String(req.query.tag || "clip"), { image: type.startsWith("image/"), from: name, describe: footageAI })); }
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
  // a long (landscape, 8-15 min) video only fits YouTube; everything else goes everywhere that is switched on
  const platsFor = (pl, it) => pl.platforms.filter((x) => AUTO_PLATFORMS.includes(x) && (it.video?.style !== "long" || x === "youtube"));

  app.get("/api/clients/:id/plans", async (req, res) => {
    const root = path.join(dataDir, "plans");
    const ids = existsSync(root) ? await fs.readdir(root) : [];
    const all = (await Promise.all(ids.map((p) => readJson(planFile(p), null)))).filter((x) => x && x.client === req.params.id);
    res.json(all.sort((a, b) => b.created.localeCompare(a.created)));
  });
  app.get("/api/plans/:id", async (req, res) => { const pl = await loadPlan(req.params.id); return pl ? res.json(pl) : res.status(404).json({ error: "not found" }); });

  // Telegram alerts (owner only). Empty fields keep the saved value; "remove" deletes.
  app.put("/api/clients/:id/notify", ownerOnly, async (req, res) => {
    const list = await clients(), c = list.find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    const b = req.body || {};
    if (b.remove) delete c.notify;
    else {
      c.notify ||= {};
      if (String(b.botToken || "").trim()) c.notify.botToken = String(b.botToken).trim().slice(0, 200);
      if (String(b.chatId || "").trim()) c.notify.chatId = String(b.chatId).trim().replace(/[^\d-]/g, "").slice(0, 30);
    }
    await writeJson(clientsFile, list); res.json(safe(c));
  });
  app.post("/api/clients/:id/notify/test", async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    if (!telegram.telegramReady(tgCfg(c))) return res.status(400).json({ error: "Add the bot token and chat ID first" });
    try { await notifier.sendText(tgCfg(c), `✅ <b>ReelDesk</b> is connected for <b>${telegram.tgEscape(c.name)}</b>. You will get videos to approve and posting news here.`); res.json({ ok: true }); }
    catch (e) { res.status(400).json({ error: e.message }); }
  });

  // System check: every part of the harness, with what to fix. Cached for 30 s (live checks call each service).
  const healthCache = new Map();
  app.get("/api/clients/:id/health", async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    const hit = healthCache.get(c.id);
    if (hit && Date.now() - hit.t < 30e3 && !req.query.fresh) return res.json(hit.v);
    const k = await loadKnowledge(dataDir, c.id);
    const v = await health({ dataDir, client: { ...c, notify: tgCfg(c) }, publicUrl, knowledge: k });
    healthCache.set(c.id, { t: Date.now(), v });
    res.json(v);
  });

  app.get("/api/clients/:id/activity", async (req, res) => {
    if (!/^[a-f0-9]{16}$/.test(req.params.id)) return res.status(404).json({ error: "not found" });
    const lines = (await fs.readFile(activityFile(req.params.id), "utf8").catch(() => "")).trim().split("\n").filter(Boolean);
    res.json(lines.slice(-150).reverse().map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean));
  });

  const clientPlans = async (cid) => {
    const root = path.join(dataDir, "plans");
    const all = await Promise.all((existsSync(root) ? await fs.readdir(root) : []).map((p) => loadPlan(p)));
    return all.filter((p) => p && p.client === cid);
  };
  // Results: totals, per platform, best videos, what is waiting.
  app.get("/api/clients/:id/results", async (req, res) => {
    if (!/^[a-f0-9]{16}$/.test(req.params.id)) return res.status(404).json({ error: "not found" });
    const plans = await clientPlans(req.params.id), items = plans.flatMap((p) => p.items.map((it) => ({ ...it, plan: p.id })));
    const sum = (k, pf) => items.reduce((t, it) => t + Number((pf ? it.stats?.[pf]?.[k] : it.stats?.[k]) || 0), 0);
    const today = nowIn(postTz).slice(0, 10);
    res.json({
      totals: { views: sum("views"), likes: sum("likes"), comments: sum("comments"), posted: items.filter((x) => x.state === "posted").length,
        waiting: items.filter((x) => x.state === "needs_review").length, scheduled: items.filter((x) => x.state === "ready" && x.date >= today).length,
        failed: items.filter((x) => x.state === "failed" || Object.values(x.posts || {}).some((p) => p.status === "failed")).length,
        dms: items.reduce((t, x) => t + (x.dm?.log || []).filter((l) => l.ok).length, 0) },
      platforms: Object.fromEntries(["youtube", "instagram", "facebook"].map((pf) => [pf, { views: sum("views", pf), likes: sum("likes", pf), comments: sum("comments", pf) }])),
      best: topVideos(plans, 5),
      next: items.filter((x) => (x.state === "ready" || x.state === "needs_review") && x.date >= today).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)).slice(0, 5)
        .map((x) => ({ plan: x.plan, n: x.n, date: x.date, time: x.time, title: x.video?.title || x.title, state: x.state })),
    });
  });

  // ---------- Google Drive source folder
  const publicKnowledge = (k) => ({ link: k.link, status: k.status, error: k.error, progress: k.progress || "", syncedAt: k.syncedAt, mode: driveMode(),
    files: k.files.map(({ id: fid, name, path: p, kind, state, error, chars, library }) => ({ id: fid, name, path: p, kind, state, error, chars: chars || 0, library: library || "" })) });
  app.get("/api/clients/:id/drive", async (req, res) => {
    if (!/^[a-f0-9]{16}$/.test(req.params.id)) return res.status(404).json({ error: "not found" });
    res.json(publicKnowledge(await loadKnowledge(dataDir, req.params.id)));
  });
  let driveQueue = Promise.resolve();
  const driveBusy = new Set();
  async function startDriveSync(c, link, quiet = false) {
    const k = await loadKnowledge(dataDir, c.id);
    if (driveBusy.has(c.id)) return k;
    driveBusy.add(c.id);
    const prev = k.status;
    if (!quiet) { k.status = "syncing"; k.progress = "Waiting"; k.error = ""; }
    if (link !== undefined) k.link = link;
    await saveKnowledge(dataDir, c.id, k);
    driveQueue = driveQueue.then(async () => {
      try {
        const r = await syncDrive(dataDir, c.id, { link: k.link, fetchImpl: driveFetch,
          addMedia: (file, o) => addToLibrary(dataDir, c.id, file, o.tag, { image: o.image, source: "drive", credit: `Google Drive: ${o.name}`, from: o.name, describe: footageAI }),
          removeMedia: (name) => removeFromLibrary(dataDir, c.id, name),
          onProgress: async (t) => { const kk = await loadKnowledge(dataDir, c.id); kk.progress = t; await saveKnowledge(dataDir, c.id, kk); } });
        if (!quiet || r.added || r.removed || r.failed) await log(c.id, `Google Drive ${quiet ? "checked" : "synced"}: ${r.newNames.length ? `new or changed: ${r.newNames.slice(0, 6).join(", ")}${r.newNames.length > 6 ? ` +${r.newNames.length - 6} more` : ""}. ` : ""}${r.removed ? `${r.removed} removed. ` : ""}Now ${r.docs} documents for facts, ${r.media} clips/photos for footage${r.failed ? `, ${r.failed} could not be read` : ""}`, "drive");
      } catch (e) {
        // the files read before stay in use; a person is told once, not every few minutes
        const kk = await loadKnowledge(dataDir, c.id); kk.status = "failed"; kk.error = String(e.message || e).slice(0, 300); kk.progress = ""; kk.syncedAt = new Date().toISOString(); await saveKnowledge(dataDir, c.id, kk);
        if (prev !== "failed") { await log(c.id, `Google Drive check failed: ${kk.error}`, "error"); await tell(c, `⚠️ <b>Google Drive folder can't be read</b> for ${telegram.tgEscape(c.name)}: ${telegram.tgEscape(kk.error)}\nThe files read before are still used.`); }
      } finally { driveBusy.delete(c.id); }
    }).catch(() => {});
    return k;
  }
  app.put("/api/clients/:id/drive", async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    const link = String(req.body?.link || "").trim().slice(0, 500);
    if (!folderIdFrom(link)) return res.status(400).json({ error: "Paste a Google Drive folder link, like https://drive.google.com/drive/folders/…" });
    res.status(202).json(publicKnowledge(await startDriveSync(c, link)));
  });
  app.post("/api/clients/:id/drive/sync", async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    const k = await loadKnowledge(dataDir, c.id);
    if (!k.link) return res.status(400).json({ error: "Add a Google Drive folder link first" });
    res.status(202).json(publicKnowledge(await startDriveSync(c)));
  });
  app.delete("/api/clients/:id/drive", async (req, res) => {
    if (!/^[a-f0-9]{16}$/.test(req.params.id)) return res.status(404).json({ error: "not found" });
    if (driveBusy.has(req.params.id)) return res.status(409).json({ error: "Wait until the sync is finished" });
    const k = await loadKnowledge(dataDir, req.params.id);
    if (req.query.keepFootage !== "1") for (const f of k.files) for (const n of f.shots || (f.library ? [f.library] : [])) await removeFromLibrary(dataDir, req.params.id, n).catch(() => {});
    await fs.rm(path.join(dataDir, "knowledge", req.params.id), { recursive: true, force: true });
    await log(req.params.id, "Google Drive folder removed", "drive");
    res.json({ ok: true });
  });
  // The parts of the brand's files that fit one video (empty when there is no folder).
  async function sourcesFor(cid, query) {
    try { const text = await driveRelevant(dataDir, cid, query); return { text, files: [...new Set([...text.matchAll(/^\[(.+?)\]$/gm)].map((m) => m[1]))] }; }
    catch { return { text: "", files: [] }; }
  }

  // Plan ideas for `count` days starting at `start` and append them to the plan (used for new plans and "keep going").
  async function planIdeas(pl, c, count, start) {
    const plans = await clientPlans(c.id);
    const sources = await driveOverview(dataDir, c.id).catch(() => "");
    const learned = await readJson(learnedFile(c.id), null);
    const taught = lessonsText(learned);
    const ideas = await planner({ topics: pl.topics, count, sources, notes: [pl.notes || "", taught].filter(Boolean).join("\n\n"), avoid: [...(c.usedIdeas || []), ...(learned?.avoid || []), ...plans.flatMap((p) => p.items.map((x) => x.title)), ...(pl.topics.some((k) => topicOf(k).format === "cartoon") ? (await readJson(storiesFile(c.id), [])).map((x) => `${x.title}: ${x.logline}`) : [])].slice(-260), winners: topVideos(plans, 5) });
    const first = pl.items.length;
    ideas.slice(0, count).forEach((x, i) => {
      const d = new Date(start + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + i);
      pl.items.push({ n: first + i, date: d.toISOString().slice(0, 10), time: pl.time, topic: x.topic, title: String(x.title).slice(0, 90), angle: String(x.angle || "").slice(0, 200), state: "idea", posts: {}, style: pl.style === "mix" && !["vocab", "cartoon"].includes(topicOf(x.topic).format) ? learnedStyle(learned, first + i, styleFor(pl, x.topic, first + i)) : styleFor(pl, x.topic, first + i), ...(pl.autoTime && learned?.apply?.hour ? { time: `${learned.apply.hour.padStart(2, "0")}:00` } : {}) });
    });
    return ideas.length;
  }

  app.post("/api/clients/:id/plans", async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    const b = req.body || {};
    const topics = [...new Set((Array.isArray(b.topics) ? b.topics : []).filter((t) => isTopic(t)))];
    if (!topics.length) return res.status(400).json({ error: "Choose at least one kind of video" });
    const days = Math.min(31, Math.max(1, Number(b.days) || 30));
    const start = /^\d{4}-\d{2}-\d{2}$/.test(b.start || "") ? b.start : new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    const time = /^\d{2}:\d{2}$/.test(b.time || "") ? b.time : "19:00";
    const platforms = (Array.isArray(b.platforms) ? b.platforms : []).filter((x) => PLATFORMS[x]);
    const pl = { id: id(), client: c.id, created: new Date().toISOString(), by: req.user.username, status: "planning", progress: "AI is planning the month", error: null,
      topics, days, start, time, platforms, lang: LANGS[b.lang] ? b.lang : "bn", aiVoice: enVoice(b.aiVoice), style: STYLES[b.style] ? b.style : "motion", dm: b.dm !== false, voice: b.voice === "none" ? "none" : "ai", series: String(b.series || "").trim().slice(0, 30), notes: String(b.notes || "").trim().slice(0, 800),
      auto: Boolean(b.auto), continuous: Boolean(b.continuous), background: ["auto", "library", "stock", "animated"].includes(b.background) ? b.background : "auto", items: [] };
    await savePlan(pl);
    planQueue = planQueue.then(async () => {
      try {
        await planIdeas(pl, c, days, start);
        pl.status = "review-ideas"; pl.progress = "Check the ideas, then press Make all videos";
        await log(c.id, `Planned ${pl.items.length} days from ${start}`, "plan");
      } catch (err) { pl.status = "failed"; pl.error = String(err.message || err).slice(0, 300); await log(c.id, `Planning failed: ${pl.error}`, "error"); }
      await savePlan(pl);
    }).catch(() => {});
    res.status(202).json(pl);
  });

  // ⚡ Quick video: one idea → one finished video now (no month plan needed). It lands in the brand's
  // "Quick videos" plan, so it can be watched, changed, approved and posted like any other day.
  const QUICK_STYLES = ["motion", "overlay", "classic", "cartoon", "carousel", "image", "long"];
  // Adds one video to the brand's "Quick videos" plan and starts making it. Returns { pl, it } or { status, error }.
  async function quickAdd(c, b, by) {
    const idea = String(b.idea || "").trim().slice(0, 300);
    if (idea.length < 3) return { status: 400, error: "Write what the video is about" };
    const plans = await clientPlans(c.id);
    let pl = plans.find((p) => p.quick);
    const lib = await listLibrary(dataDir, c.id).catch(() => []);
    const clipsWanted = (Array.isArray(b.clips) ? b.clips : []).map(String).filter((n) => lib.some((x) => x.name === n)).slice(0, 40);
    // the kind of video: the one asked for, else the one the idea is about (AI, or word matching), else the brand's most used
    const used = plans.flatMap((p) => p.topics || []);
    const guess = isTopic(b.topic) ? null : await guessTopic(idea, allTopics()).catch(() => null);
    const topic = isTopic(b.topic) ? b.topic : guess && isTopic(guess) ? guess : used.sort((a, z) => used.filter((x) => x === z).length - used.filter((x) => x === a).length)[0] || "life_hacks";
    const today = nowIn(postTz).slice(0, 10), last = plans.find((p) => !p.quick);
    if (!pl) {
      pl = { id: id(), client: c.id, created: new Date().toISOString(), by, quick: true, status: "scheduled", progress: "Quick videos: made one by one", error: null,
        topics: [topic], days: 0, start: today, time: last?.time || "19:00", platforms: last?.platforms || [], lang: last?.lang || "bn", aiVoice: last?.aiVoice || "", style: "motion", dm: true,
        voice: last?.voice || "ai", series: "", notes: "", auto: false, continuous: false, background: "auto", items: [] };
    }
    if (pl.items.length >= 400) return { status: 400, error: "The quick videos list is full: delete old ones" };
    if (!pl.topics.includes(topic)) pl.topics.push(topic);
    if (LANGS[b.lang]) pl.lang = b.lang;
    const it = { n: pl.items.length, date: /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : today, time: /^\d{2}:\d{2}$/.test(b.time || "") ? b.time : pl.time, topic, title: idea.slice(0, 90),
      angle: String(b.angle || "").slice(0, 200) || (idea.length > 90 ? idea.slice(90) : ""), state: "writing", posts: {}, style: QUICK_STYLES.includes(b.style) ? b.style : TOPICS[topic]?.format === "cartoon" ? "cartoon" : "motion", quick: true,
      ...(clipsWanted.length ? { useClips: clipsWanted } : {}), ...(String(b.words || "").trim() ? { myText: String(b.words).trim().slice(0, 4000) } : {}) };
    if (TOPICS[topic]?.format === "vocab") it.style = "classic";
    pl.items.push(it);
    pl.days = pl.items.length;
    await savePlan(pl);
    await log(c.id, `${b.fromIdeas ? "💡 Approved idea" : "⚡ Quick video"}: "${it.title}"${clipsWanted.length ? ` from ${clipsWanted.length} chosen clips` : ""}`, "make");
    if (!b.later) planQueue = planQueue.then(() => remakeOne(pl.id, it.n)).catch(() => {});
    return { pl, it };
  }
  app.post("/api/clients/:id/quick", async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    const r = await quickAdd(c, req.body || {}, req.user.username);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.status(202).json({ plan: r.pl.id, n: r.it.n, item: r.it });
  });

  // ---------- 🌍 Travel map reel from a Google Maps Timeline export ----------
  // The file is read, the stats are answered at once, the video is made in the background and lands in Quick videos,
  // locked as final and waiting for your OK (a Timeline shows where you go). The location file itself is not kept.
  const travelFile = (cid) => path.join(dataDir, "clients", cid, "travelmap.json");
  app.get("/api/clients/:id/travelmap", async (req, res) => {
    if (!/^[a-f0-9]{16}$/.test(req.params.id)) return res.status(404).json({ error: "not found" });
    res.json(await readJson(travelFile(req.params.id), {}));
  });
  app.post("/api/clients/:id/travelmap", express.raw({ type: () => true, limit: "500mb" }), async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    let data;
    try { data = JSON.parse(Buffer.isBuffer(req.body) ? req.body.toString("utf8") : JSON.stringify(req.body || null)); }
    catch { return res.status(400).json({ error: "This is not a Timeline file (JSON). In Google Maps choose Export Timeline data, then upload the file it makes." }); }
    const lang = req.query.lang === "bn" ? "bn" : "en", hideHome = req.query.hideHome !== "0";
    let stats;
    try { const parsed = parseTimeline(data); stats = travelStats(parsed, { hideHome }); stats.format = parsed.format; }
    catch (e) { return res.status(400).json({ error: String(e.message || e) }); }
    const { home, stops, ...shown } = stats; // no coordinates leave the server or get saved
    const title = lang === "bn" ? `${stats.years} বছর। ${stats.km.toLocaleString("en")} কিমি। একটা ভিডিও।` : `${stats.years} years. ${stats.km.toLocaleString("en")} km. One video.`;
    const q = await quickAdd(c, { idea: title, topic: "europe_travel", style: "motion", later: true }, req.user.username);
    if (q.error) return res.status(q.status).json({ error: q.error });
    const { pl, it } = q;
    Object.assign(it, { state: "making", travel: true, angle: `${stats.countries.length} countries · ${stats.flights} flights · ${stats.places} places` });
    await savePlan(pl);
    await writeJson(travelFile(c.id), { at: new Date().toISOString(), stats: shown, lang, hideHome, plan: pl.id, n: it.n, state: "making" });
    res.status(202).json({ stats: shown, plan: pl.id, n: it.n });
    planQueue = planQueue.then(async () => {
      const P = await loadPlan(pl.id), I = P.items[it.n];
      const name = `${String(I.n + 1).padStart(2, "0")}-travel-map`, file = path.join(planDir(P.id), `${name}.mp4`);
      try {
        await travelRender(data, file, { brand: c.brand, lang, hideHome });
        data = null;
        const T = lang === "bn" ? { cap: `${title}\n\n${stats.countries.length}টি দেশ · ${stats.flights}টি ফ্লাইট · পৃথিবী ${stats.aroundEarth} বার ঘোরা 🌍\n\nআপনার টাইমলাইন কত বছরের? 👇` }
          : { cap: `${title}\n\n${stats.countries.length} countries · ${stats.flights} flights · ${stats.aroundEarth}× around the Earth 🌍\n\nHow many years of Timeline do you have? 👇` };
        I.video = { title, caption: T.cap, hashtags: ["GoogleMaps", "Timeline", "Travel", "TravelReels", "DataVisualization"], sources: [], style: "travelmap", has_numbers: false,
          review_note: "Check the map before you post: a Timeline shows where you go (your home area is hidden)." };
        if (stats.topCities?.length) I.video.caption = T.cap = T.cap.replace("\n\n", `\n\n📍 ${stats.topCities.slice(0, 6).join(" · ")}\n`);
        I.script = [title, `${stats.km.toLocaleString("en")} km · ${stats.countries.join(", ")}`, ...(stats.topCities?.length ? [`📍 ${stats.topCities.join(" · ")}`] : [])];
        await finishItem(P, I, file, name, "", null);
        I.state = "needs_review"; I.final = { at: new Date().toISOString(), by: "travel map", score: null };
        await writeJson(travelFile(c.id), { at: new Date().toISOString(), stats: shown, lang, hideHome, plan: P.id, n: I.n, state: "ready", file: I.file });
        await log(c.id, `🌍 Travel map reel made: ${title}`, "make");
      } catch (e) {
        I.state = "failed"; I.error = String(e.message || e).slice(0, 300);
        await writeJson(travelFile(c.id), { at: new Date().toISOString(), stats: shown, plan: P.id, n: I.n, state: "failed", error: I.error });
      }
      await savePlan(P);
    }).catch(() => {});
  });

  // ---------- 💡 Ideas for you: the AI suggests, you tick and approve ----------
  // Ideas come from the brand's kinds of videos, its Google Drive notes, its own footage, what worked before
  // (learned) and what was already made (never twice). Approved ideas are made at once and put one per day.
  const suggestFile = (cid) => path.join(dataDir, "clients", cid, "suggestions.json");
  async function suggestIdeas(c, count = 10) {
    const plans = await clientPlans(c.id);
    const learned = await readJson(learnedFile(c.id), null);
    const usedTopics = plans.flatMap((p) => p.topics || []).filter((t) => isTopic(t) && !t.startsWith("vocab"));
    const best = (learned?.lifts?.topic || []).filter((x) => x.x >= 1.15 && isTopic(x.value)).map((x) => x.value).slice(0, 3); // kinds that did best here
    const brandTopics = (await Promise.all(String(c.topics || "").split(/[,;\n]/).map((t) => t.trim()).filter(Boolean).slice(0, 6).map((t) => guessTopic(t, allTopics(), { ai: false })))).filter(Boolean);
    let topics = [...new Set([...best, ...usedTopics, ...brandTopics])].slice(0, 6);
    if (!topics.length) topics = ["life_hacks", "germany_life", "money_tips", "europe_travel"];
    const lib = await listLibrary(dataDir, c.id).catch(() => []);
    const footage = lib.filter((x) => x.source !== "pexels" && x.source !== "pixabay").slice(0, 40).map((x) => x.description || x.tag).filter(Boolean);
    const sources = await driveOverview(dataDir, c.id).catch(() => "");
    const old = await readJson(suggestFile(c.id), { ideas: [], rejected: [] });
    const notes = [c.topics ? `The page is about: ${c.topics}` : "", footage.length ? `The brand has its own footage of: ${[...new Set(footage)].slice(0, 25).join("; ")}. Some ideas should show these places and moments.` : "", lessonsText(learned)].filter(Boolean).join("\n\n");
    const ideas = await planner({ topics, count, sources, notes, avoid: [...(c.usedIdeas || []), ...(learned?.avoid || []), ...plans.flatMap((p) => p.items.map((x) => x.title)), ...(old.rejected || []), ...old.ideas.map((x) => x.title)].slice(-400) });
    const styleOf = (t) => (TOPICS[t]?.format === "cartoon" ? "cartoon" : learned?.apply?.style && STYLES[learned.apply.style] && !["mix"].includes(learned.apply.style) ? learned.apply.style : TOPICS[t]?.format === "explainer" ? "overlay" : "motion");
    const out = ideas.slice(0, count).map((x, i) => ({ id: `${Date.now().toString(36)}${i}`, topic: x.topic, title: String(x.title).slice(0, 90), angle: String(x.angle || "").slice(0, 200), style: styleOf(x.topic),
      why: best.includes(x.topic) ? "This kind did best on your page" : footage.length && footage.some((f) => String(x.title + " " + x.angle).toLowerCase().split(/\W+/).some((w) => w.length > 3 && f.toLowerCase().includes(w))) ? "Fits your own footage" : sources ? "From your Google Drive notes and your kinds of videos" : "Fits your kinds of videos" }));
    const saved = { at: new Date().toISOString(), ideas: [...old.ideas.filter((x) => x.format), ...out].slice(0, 30), rejected: (old.rejected || []).slice(-200) };
    await fs.mkdir(path.dirname(suggestFile(c.id)), { recursive: true });
    await writeJson(suggestFile(c.id), saved);
    return saved;
  }
  const suggesting = {};
  app.get("/api/clients/:id/suggest", async (req, res) => {
    if (!/^[a-f0-9]{16}$/.test(req.params.id)) return res.status(404).json({ error: "not found" });
    res.json({ ...(await readJson(suggestFile(req.params.id), { ideas: [] })), busy: Boolean(suggesting[req.params.id]) });
  });
  app.post("/api/clients/:id/suggest", async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    if (suggesting[c.id]) return res.status(409).json({ error: "The AI is already thinking of ideas" });
    // "show others": the ideas on screen that weren't chosen are not suggested again
    if (req.body?.fresh) { const old = await readJson(suggestFile(c.id), { ideas: [], rejected: [] }); old.rejected = [...(old.rejected || []), ...old.ideas.map((x) => x.title)].slice(-200); old.ideas = []; await fs.mkdir(path.dirname(suggestFile(c.id)), { recursive: true }); await writeJson(suggestFile(c.id), old); }
    suggesting[c.id] = true;
    try { res.json(await suggestIdeas(c, Math.min(20, Math.max(3, Number(req.body?.count) || 10)))); }
    catch (e) { res.status(500).json({ error: `Could not suggest ideas: ${String(e.message || e).slice(0, 200)}` }); }
    finally { delete suggesting[c.id]; }
  });
  // 🔥 market scan: which kinds of videos get the most views now; its ideas join "Ideas for you", ranked by viral score
  const marketFile = (cid) => path.join(dataDir, "clients", cid, "market.json");
  const scanning = {};
  app.get("/api/clients/:id/market", async (req, res) => {
    if (!/^[a-f0-9]{16}$/.test(req.params.id)) return res.status(404).json({ error: "not found" });
    res.json({ ...(await readJson(marketFile(req.params.id), {})), busy: Boolean(scanning[req.params.id]), formatsKnown: VIRAL_FORMATS.length });
  });
  app.post("/api/clients/:id/market", async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    if (scanning[c.id]) return res.status(409).json({ error: "The market scan is already running" });
    scanning[c.id] = true;
    try {
      const plans = await clientPlans(c.id);
      let topics = [...new Set(plans.flatMap((p) => p.topics || []).filter((t) => isTopic(t) && !t.startsWith("vocab")))];
      const brandTopics = String(c.topics || "").split(/[,;\n]/).map((t) => guessTopicLocally(t, allTopics())).filter(Boolean);
      topics = [...new Set([...topics, ...brandTopics])].slice(0, 6);
      if (!topics.length) topics = ["life_hacks", "money_tips", "ai_tools", "germany_life"];
      const sug = await readJson(suggestFile(c.id), { ideas: [], rejected: [] });
      const avoid = [...(c.usedIdeas || []), ...plans.flatMap((p) => p.items.map((x) => x.title)), ...(sug.rejected || []), ...sug.ideas.map((x) => x.title)];
      const scan = await market({ topics, audience: c.topics || "", lang: plans.find((p) => !p.quick)?.lang || "bn", count: Math.min(15, Math.max(4, Number(req.body?.count) || 10)), avoid, log: (m) => log(c.id, m, "error") });
      await writeJson(marketFile(c.id), scan);
      // the market's ideas go on top of the list to tick and approve
      const styleOf = (f, t) => (TOPICS[t]?.format === "cartoon" ? "cartoon" : VIRAL_FORMATS.find((x) => x.id === f)?.style || "motion");
      const fresh = scan.ideas.map((x, i) => ({ id: `m${Date.now().toString(36)}${i}`, topic: x.topic, title: String(x.title).slice(0, 90), angle: String(x.angle || "").slice(0, 200), style: styleOf(x.format, x.topic),
        format: x.format, score: x.score, why: `🔥 ${x.why}` }));
      sug.ideas = [...fresh, ...sug.ideas.filter((x) => !x.format)].slice(0, 30); sug.at = scan.at;
      await writeJson(suggestFile(c.id), sug);
      await log(c.id, `🔥 Market scan: ${scan.formats.slice(0, 3).map((f) => f.name).join(", ")} are working best (${scan.by})`, "plan");
      res.json({ ...scan, suggestions: sug.ideas.length });
    } catch (e) { res.status(500).json({ error: `Market scan failed: ${String(e.message || e).slice(0, 200)}` }); }
    finally { delete scanning[c.id]; }
  });
  // body: { picks: [{ id, style?, title? }], when: "daily" | "today", auto: bool }
  app.post("/api/clients/:id/suggest/approve", async (req, res) => {
    const c = (await clients()).find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    const saved = await readJson(suggestFile(c.id), { ideas: [] });
    const picks = (Array.isArray(req.body?.picks) ? req.body.picks : []).map((p) => [p, saved.ideas.find((x) => x.id === p?.id)]).filter(([, x]) => x).slice(0, 31);
    if (!picks.length) return res.status(400).json({ error: "Tick at least one idea" });
    // one per day after the last day already planned in Quick videos (from tomorrow), or all today
    const qp = (await clientPlans(c.id)).find((p) => p.quick);
    const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    const lastDay = (qp?.items || []).map((x) => x.date).filter((d) => d >= tomorrow).sort().at(-1);
    const start = new Date((lastDay ? lastDay : tomorrow) + "T12:00:00Z"); if (lastDay) start.setUTCDate(start.getUTCDate() + 1);
    const made = [];
    for (const [k, [p, x]] of picks.entries()) {
      const d = new Date(start); d.setUTCDate(d.getUTCDate() + k);
      const r = await quickAdd(c, { idea: String(p.title || x.title).trim().slice(0, 90) || x.title, angle: x.angle, topic: x.topic, style: QUICK_STYLES.includes(p.style) ? p.style : x.style,
        date: req.body?.when === "today" ? nowIn(postTz).slice(0, 10) : d.toISOString().slice(0, 10), fromIdeas: true, later: true }, req.user.username);
      if (r.error) return res.status(r.status).json({ error: r.error, made });
      made.push({ plan: r.pl.id, n: r.it.n, title: r.it.title, date: r.it.date });
    }
    if (req.body?.auto !== undefined && made.length) { const pl = await loadPlan(made[0].plan); pl.auto = Boolean(req.body.auto); await savePlan(pl); }
    // all are added first, then made one after the other (so no save of one drops another)
    for (const x of made) planQueue = planQueue.then(() => remakeOne(x.plan, x.n)).catch(() => {});
    // approved ideas leave the list; the others stay to choose from later
    const chosen = new Set(picks.map(([, x]) => x.id));
    saved.ideas = saved.ideas.filter((x) => !chosen.has(x.id));
    await writeJson(suggestFile(c.id), saved);
    res.status(202).json({ made, plan: made[0]?.plan });
  });

  // ---------- 🎬 Final cut: change a finished video, check it again, save it as final ----------
  // Cut seconds off the start or end without making the video again. The untouched render stays as NAME.full.mp4.
  async function applyTrim(pl, it, file, fresh = false) {
    const full = file.replace(/\.mp4$/, ".full.mp4");
    if (fresh || !existsSync(full)) await fs.copyFile(file, full);
    const len = await duration(full);
    const a = Math.max(0, it.trim?.start || 0), z = Math.max(a + 3, len - Math.max(0, it.trim?.end || 0));
    if (!a && z >= len - 0.05) { await fs.copyFile(full, file); return len; }
    const tmp = file.replace(/\.mp4$/, ".cut.mp4");
    await run("ffmpeg", ["-v", "error", "-y", "-ss", a.toFixed(2), "-to", z.toFixed(2), "-i", full, "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k",
      "-af", `afade=t=in:d=0.08,afade=t=out:st=${Math.max(0, z - a - 0.15).toFixed(2)}:d=0.15`, "-movflags", "+faststart", tmp]);
    await fs.rename(tmp, file);
    return z - a;
  }
  const textOf = (it) => ({ title: it.title, videoTitle: it.video?.title || "", hook: it.hook?.text || "", script: it.script || [], caption: it.caption || "", style: it.style, lang: "" });
  const cutItem = async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it) { res.status(404).json({ error: "not found" }); return [null, null]; }
    if (["writing", "making"].includes(it.state)) { res.status(409).json({ error: "It is being made right now: wait a moment" }); return [null, null]; }
    return [pl, it];
  };

  // body: caption (the post text), trim {start,end} seconds, shot {i, name|""} (another clip for scene i),
  // fixes [{from,to}] (corrections in the words: on screen, voice, caption). Video changes are made at once.
  app.post("/api/plans/:id/items/:n/cut", async (req, res) => {
    const [pl, it] = await cutItem(req, res); if (!pl) return;
    if (it.final) return res.status(409).json({ error: "This video is saved as final: unlock it first" });
    const b = req.body || {}, c = (await clients()).find((x) => x.id === pl.client);
    let remake = false, changed = [];
    if (typeof b.caption === "string" && b.caption.trim() && b.caption !== it.caption) { it.ownCaption = it.caption = b.caption.trim().slice(0, 2200); changed.push("caption"); }
    if (b.caption === null) { delete it.ownCaption; changed.push("caption reset"); }
    if (b.shot && Number.isInteger(b.shot.i) && b.shot.i >= 0 && b.shot.i < 20) {
      const lib = await listLibrary(dataDir, c.id).catch(() => []);
      it.shotFix ||= {};
      if (b.shot.name && lib.some((x) => x.name === b.shot.name)) it.shotFix[b.shot.i] = b.shot.name; else delete it.shotFix[b.shot.i];
      remake = true; changed.push(`shot ${b.shot.i + 1}`);
    }
    for (const f of (Array.isArray(b.fixes) ? b.fixes : []).slice(0, 20)) {
      const from = String(f?.from || "").slice(0, 300), to = String(f?.to ?? "").slice(0, 300);
      if (!from || from === to) continue;
      let n = 0, k;
      if (it.draft) { [it.draft, k] = replaceAll(it.draft, from, to); n += k; }
      if (it.draft && k) remake = true;
      for (const key of ["title", "caption", "ownCaption"]) if (typeof it[key] === "string") { [it[key], k] = replaceAll(it[key], from, to); n += k; }
      if (it.video) { [it.video, k] = replaceAll(it.video, from, to); n += k; }
      if (it.hook) { [it.hook, k] = replaceAll(it.hook, from, to); n += k; }
      [it.script, k] = replaceAll(it.script || [], from, to); n += k;
      if (n) changed.push(`“${from}” → “${to}”`);
    }
    if (b.trim && typeof b.trim === "object" && it.file && !it.images?.length) {
      it.trim = { start: Math.max(0, Math.min(30, Number(b.trim.start) || 0)), end: Math.max(0, Math.min(60, Number(b.trim.end) || 0)) };
      if (!remake) { const len = await applyTrim(pl, it, path.join(planDir(pl.id), it.file)); it.seconds = Math.round(len); await thumbFor(pl, it).catch(() => {}); it.qa = await qa(path.join(planDir(pl.id), it.file), { long: it.style === "long" }).catch(() => it.qa); }
      changed.push(`trim ${it.trim.start}s / ${it.trim.end}s`);
    }
    if (!changed.length) return res.status(400).json({ error: "Nothing to change" });
    delete it.check;
    it.cuts = [...(it.cuts || []), { at: new Date().toISOString(), by: req.user.username, changed }].slice(-30);
    if (remake) it.state = "making"; // same look (same seed): only the changed part differs
    await savePlan(pl);
    await log(c.id, `🎬 Day ${it.n + 1} final cut: ${changed.join(", ")}`, "make");
    if (remake) planQueue = planQueue.then(() => remakeOne(pl.id, it.n)).catch(() => {});
    else if (pl.status === "scheduled") await packPlan(pl);
    res.json({ item: it, remake, changed });
  });
  async function thumbFor(pl, it) {
    const f = path.join(planDir(pl.id), it.file);
    await run("ffmpeg", ["-v", "error", "-y", "-ss", String(Math.min(2.5, Math.max(0.5, (it.seconds || 4) * 0.4))), "-i", f, "-frames:v", "1", "-q:v", "3", f.replace(/\.mp4$/, ".jpg")]);
  }

  // Check everything again: picture and sound, then the words (rules, and the AI editor with a key).
  app.post("/api/plans/:id/items/:n/recheck", async (req, res) => {
    const [pl, it] = await cutItem(req, res); if (!pl) return;
    if (!it.file) return res.status(400).json({ error: "Make the video first" });
    const file = path.join(planDir(pl.id), it.file);
    it.qa = await qa(file, { long: it.style === "long" }).catch((e) => ({ ok: false, issues: [`Quality check could not run: ${e.message}`], fixed: [] }));
    it.check = await finalCheck({ ...textOf(it), lang: pl.lang }, { qa: it.qa, ...(review ? { review } : {}) });
    await savePlan(pl);
    res.json({ item: it, check: it.check });
  });

  // Save as final (approved, locked: no automatic remakes or edits) or unlock it again.
  app.post("/api/plans/:id/items/:n/final", async (req, res) => {
    const [pl, it] = await cutItem(req, res); if (!pl) return;
    if (!it.file) return res.status(400).json({ error: "Make the video first" });
    const c = (await clients()).find((x) => x.id === pl.client);
    if (req.body?.on === false) { delete it.final; await savePlan(pl); await log(c.id, `🔓 Day ${it.n + 1} unlocked for changes`, "make"); return res.json({ item: it }); }
    if (!it.check || it.check.at < (it.cuts?.at(-1)?.at || "")) it.check = await finalCheck({ ...textOf(it), lang: pl.lang }, { qa: it.qa, ...(review ? { review } : {}) });
    if (it.qa && it.qa.ok === false && !req.body?.anyway) return res.status(409).json({ error: `The quality check found problems: ${it.qa.issues.join("; ")}. Fix them, or save anyway.`, check: it.check });
    it.final = { at: new Date().toISOString(), by: req.user.username, score: it.check?.score ?? null };
    if (it.state === "needs_review" || it.state === "ready") { it.state = "ready"; it.approvedBy = req.user.username; it.approvedAt = it.final.at; }
    await savePlan(pl);
    await log(c.id, `🔒 Day ${it.n + 1} saved as final${it.check ? ` (score ${it.check.score}/10)` : ""}`, "make");
    if (pl.status === "scheduled") await packPlan(pl);
    res.json({ item: it });
  });

  // Edit one day: new title, other topic, other date/time, or skip it.
  app.put("/api/plans/:id/items/:n", async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it) return res.status(404).json({ error: "not found" });
    const b = req.body || {};
    if (it.final && ["title", "topic", "style", "hook", "myText", "aiVoice", "videoTitle"].some((k) => b[k] !== undefined)) return res.status(409).json({ error: "This video is saved as final: unlock it first (Final cut → Unlock)" });
    const drop = () => { delete it.draft; delete it.approvedAt; it.script = []; if (it.voice) { for (const f of new Set([it.voice.file, it.voice.raw].filter(Boolean))) fs.rm(path.join(planDir(pl.id), f), { force: true }).catch(() => {}); delete it.voice; } };
    if (b.title !== undefined && String(b.title).trim() && String(b.title).trim().slice(0, 90) !== it.title) { it.rejected = [...(it.rejected || []), it.title].slice(-5); delete it.hookPick; it.title = String(b.title).trim().slice(0, 90); drop(); if (it.state !== "idea") { it.state = "idea"; delete it.video; } }
    if (isTopic(b.topic) && b.topic !== it.topic) { it.topic = b.topic; drop(); if (it.state !== "idea" && !it.clip) { it.state = "idea"; delete it.video; } }
    if (/^\d{4}-\d{2}-\d{2}$/.test(b.date || "")) it.date = b.date;
    if (/^\d{2}:\d{2}$/.test(b.time || "")) it.time = b.time;
    if (["overlay", "classic", "motion", "cartoon", "carousel", "image", "long"].includes(b.style)) { if (it.style !== b.style && !it.clip) { drop(); if (it.state !== "idea") { it.state = "idea"; delete it.video; } } it.style = b.style; }
    // another English AI voice for this day: made again from the same script (no new writing)
    if (b.aiVoice !== undefined && (EN_VOICES[b.aiVoice] || isElVoice(b.aiVoice)) && b.aiVoice !== it.aiVoice) { it.aiVoice = b.aiVoice; if (it.file && it.draft && !it.voice && !["writing", "making"].includes(it.state)) { it.state = "making"; var remake = true; } }
    if (b.clipText !== undefined) it.clipText = String(b.clipText).slice(0, 5000);
    // the owner writes the words themselves: the AI keeps them and builds the scenes around them
    // a long video: pick one of the 3 title options (no new script or video needed)
    if (b.videoTitle !== undefined && it.draft?.kind === "long" && it.draft.v.titles.includes(String(b.videoTitle))) { it.draft.v.title = String(b.videoTitle); if (it.video) it.video.title = it.draft.v.title; }
    if (b.hook !== undefined && String(b.hook).trim().slice(0, 120) !== (it.hookPick || "")) {
      it.hookPick = String(b.hook).trim().slice(0, 120); drop(); if (it.state !== "idea" && !it.clip) { it.state = "idea"; delete it.video; }
    }
    if (b.myText !== undefined && String(b.myText).trim() !== (it.myText || "")) { it.myText = String(b.myText).trim().slice(0, 4000); drop(); if (it.state !== "idea" && !it.clip) { it.state = "idea"; delete it.video; } }
    if (b.dm && typeof b.dm === "object") {
      it.dm ||= {};
      if (b.dm.keyword !== undefined) it.dm.keyword = String(b.dm.keyword).replace(/[^\p{L}\p{N}]/gu, "").toUpperCase().slice(0, 16);
      if (b.dm.text !== undefined) it.dm.text = String(b.dm.text).slice(0, 1000);
      if (b.dm.off !== undefined) it.dm.off = Boolean(b.dm.off);
    }
    if (b.skip !== undefined) it.state = b.skip ? "skipped" : it.video ? (needsReview(it) ? "needs_review" : "ready") : "idea";
    await savePlan(pl);
    if (remake) planQueue = planQueue.then(() => remakeOne(pl.id, it.n)).catch(() => {});
    res.json(pl);
  });

  app.put("/api/plans/:id", async (req, res) => {
    const pl = await loadPlan(req.params.id);
    if (!pl) return res.status(404).json({ error: "not found" });
    if (req.body?.auto !== undefined) pl.auto = Boolean(req.body.auto);
    if (req.body?.dm !== undefined) pl.dm = Boolean(req.body.dm);
    if (req.body?.continuous !== undefined) pl.continuous = Boolean(req.body.continuous);
    if (req.body?.autoTime !== undefined) { pl.autoTime = Boolean(req.body.autoTime); if (pl.autoTime) await applyLearned(pl, await readJson(learnedFile(pl.client), null)); }
    if (req.body?.aiVoice !== undefined) pl.aiVoice = enVoice(req.body.aiVoice);
    if (Array.isArray(req.body?.platforms)) pl.platforms = req.body.platforms.filter((x) => PLATFORMS[x]);
    await savePlan(pl); res.json(pl);
  });

  // Make every video that is still an idea (or failed). Rules/law videos wait for a person's approval.
  app.post("/api/plans/:id/make", async (req, res) => {
    const pl = await loadPlan(req.params.id);
    if (!pl) return res.status(404).json({ error: "not found" });
    if (pl.status === "making" || pl.status === "planning") return res.status(409).json({ error: "Already working on it" });
    for (const it of pl.items) if (it.state === "failed") it.tries = 0; // a person pressed the button: try again
    pl.status = "making"; pl.progress = "Waiting"; await savePlan(pl);
    planQueue = planQueue.then(() => makePlan(pl.id)).catch(() => {});
    res.status(202).json(pl);
  });

  // Which style a day gets: "mix" alternates (info-reel style first), word-of-the-day reels keep their own style.
  const styleFor = (pl, topic, i) => (topicOf(topic).format === "vocab" ? "classic" : topicOf(topic).format === "cartoon" ? "cartoon" : ["classic", "overlay", "motion", "cartoon", "carousel", "image", "long"].includes(pl.style) ? pl.style : ["motion", "overlay", "classic"][i % 3]);
  // Rules/laws topics and any video with money, tax, salary, visa or law numbers wait for a person.
  const needsReview = (it) => Boolean(topicOf(it.topic).review || it.video?.has_numbers || (it.qa && !it.qa.ok));
  // ---------- YouTube long videos ----------
  // With your camera recording: cleaned, cut, cards added. With only your voice: your voice over slides.
  // With neither: the AI voice over slides. Then a thumbnail, chapters in the description and 3 Shorts.
  async function makeLong(pl, c, it, file, work) {
    const v = it.draft.v, theme = lookOf(c.brand, it.topic).theme, dir = planDir(pl.id);
    let made;
    if (it.longRec) {
      const cutaways = await editorPick(c, it, v.chapters.map((x) => `${x.title}: ${x.say}`), "wide");
      made = await longKit.editRecording(path.join(dir, it.longRec), v, file, { brand: c.brand, theme, lang: pl.lang, workDir: work, cutaways,
        hear: (f, lang) => stt(f, { lang, text: longvid.longLines(v).join(" "), workDir: work }) });
      it.longEdit = { before: Math.round(made.before), after: Math.round(made.seconds), retakes: made.retakes, fillers: made.fillers, isolated: made.isolated };
    } else if (it.voice) {
      const wav = path.join(dir, it.voice.useRaw && it.voice.raw ? it.voice.raw : it.voice.file);
      const broll = await editorPick(c, it, [`${v.title} ${v.hook}`, ...v.chapters.map((x) => `${x.title}: ${x.say}`), ""], "wide");
      made = await longKit.renderFaceless(v, file, { brand: c.brand, theme, lang: pl.lang, workDir: work, voiceFile: wav, words: it.voice.useRaw ? [] : it.voice.words || [], broll });
      delete it.longEdit;
    } else {
      const broll = await editorPick(c, it, [`${v.title} ${v.hook}`, ...v.chapters.map((x) => `${x.title}: ${x.say}`), ""], "wide");
      made = await longKit.renderFaceless(v, file, { brand: c.brand, theme, lang: pl.lang, workDir: work, voiceId: c.brand?.voiceId || "", broll });
      delete it.longEdit;
    }
    const name = path.basename(file, ".mp4");
    const frame = it.longRec ? path.join(work, "frame.jpg") : "";
    if (frame) await run("ffmpeg", ["-v", "error", "-y", "-ss", String(Math.max(1, made.seconds * 0.3).toFixed(1)), "-i", file, "-frames:v", "1", frame]).catch(() => {});
    await longKit.renderThumb(v, path.join(dir, `${name}-thumb.jpg`), { brand: c.brand, theme, frame: frame && existsSync(frame) ? frame : "" });
    it.thumb = `${name}-thumb.jpg`;
    it.chapters = v.chapters.map((x, i) => ({ title: x.title, at: made.starts[i] }));
    it.video = { title: v.title, titles: v.titles, caption: longvid.describe(v, made.starts), hashtags: v.tags || [], sources: v.sources || [], review_note: v.review_note || "", has_numbers: Boolean(v.has_numbers), style: "long", script: v };
    // the Shorts: new days in the plan, one per day after the long video
    const segs = longvid.shortSegments(v, made.starts, made.seconds);
    const old = pl.items.filter((x) => x.fromLong === it.n);
    for (const [k, s] of segs.entries()) {
      let sh = old[k];
      if (!sh) { sh = { n: pl.items.length, fromLong: it.n, posts: {} }; pl.items.push(sh); }
      if (sh.state === "posted") continue;
      const day = new Date(`${it.date}T12:00:00Z`); day.setUTCDate(day.getUTCDate() + k + 1);
      Object.assign(sh, { date: day.toISOString().slice(0, 10), time: it.time, topic: it.topic, title: s.title, angle: `Short from day ${it.n + 1}`, style: "overlay", state: "making" });
      const sname = `${String(sh.n + 1).padStart(2, "0")}-short-${slug(s.title).slice(0, 34) || "clip"}`;
      const sfile = path.join(dir, `${sname}.mp4`);
      await longKit.cutShort(file, s.from, s.to, sfile, { fit: !it.longRec });
      sh.video = { title: s.title, caption: `${s.title}\n\n▶ Full video on our channel: ${v.title}`, hashtags: (v.tags || []).slice(0, 6), sources: [], review_note: "", has_numbers: Boolean(v.has_numbers), style: "short" };
      await finishItem(pl, sh, sfile, sname, "");
    }
    return made;
  }
  // The editor picks your own footage for parts of a video. kind: "wide" (16:9), "still" (photo) or "" (vertical).
  // scenes: text per part, or "" for a part that keeps the designed background. Returns a file (or "") per part.
  // Your shot fixes from the final cut (scene number → library clip) replace the editor's choice.
  function shotFiles(c, it, files) {
    return (files || []).map((f, i) => {
      const n = it.shotFix?.[i];
      if (n && /^[a-z0-9-]+\.mp4$/.test(n)) { const p = path.join(libraryDir(dataDir, c.id), n); if (existsSync(p)) return p; }
      return f;
    });
  }
  // AI-generated shots for one video, as the brand set them (none for "only these clips" videos)
  const aiFor = (c, it) => { const cfg = aiShotsConfig(c.brand); return cfg.mode === "off" || it.useClips?.length || it.noAi ? null : { cfg, place: c.brand?.place || "", fetchImpl: aiFetch, wait: aiWait, log: (t) => log(c.id, `Day ${it.n + 1}: ${t}`, "make").catch(() => {}) }; };
  async function editorPick(c, it, scenes, kind = "") {
    let lib = await listLibrary(dataDir, c.id).catch(() => []);
    if (it.useClips?.length) { const only = lib.filter((x) => it.useClips.includes(x.name)); if (only.length) lib = only; }
    if (kind) lib = lib.filter((x) => libraryVersion(dataDir, c.id, x.name, kind));
    const want = scenes.map((t, i) => ({ t, i })).filter((x) => x.t);
    if (!lib.length || !want.length) return scenes.map(() => "");
    const r = await editor(want.map((x) => ({ text: x.t })), lib, { usage: await footageUsage(dataDir, c.id), title: it.title, fillAll: Boolean(it.useClips?.length) }).catch(() => ({ picks: [] }));
    const out = scenes.map(() => "");
    it.footage = [];
    want.forEach((x, k) => { const n = r.picks?.[k]; if (n) { out[x.i] = kind ? libraryVersion(dataDir, c.id, n, kind) : path.join(libraryDir(dataDir, c.id), n); it.footage.push({ part: x.i, name: n, why: r.why?.[k] || "" }); } });
    await noteFootage(dataDir, c.id, it.footage.map((f) => f.name)).catch(() => {});
    return out;
  }
  function setCarouselVideo(it, v) {
    const cta = v.slides.find((x) => x.type === "cta" && x.keyword);
    it.video = { title: v.title, caption: v.caption, hashtags: v.hashtags || [], sources: v.sources || [], review_note: v.review_note || "", has_numbers: Boolean(v.has_numbers), style: v.single ? "image" : "carousel", script: v };
    if (cta) it.dm = { ...(it.dm || {}), keyword: it.dm?.keyword || String(cta.keyword).toUpperCase(), text: it.dm?.text || v.dm_text || "" };
  }
  function setOverlayVideo(it, v) {
    it.video = { title: v.title, caption: v.caption, hashtags: v.hashtags || [], sources: v.sources || [], review_note: v.review_note || "", has_numbers: Boolean(v.has_numbers), style: "overlay", script: v };
    if (v.cta_keyword) it.dm = { ...(it.dm || {}), keyword: it.dm?.keyword || v.cta_keyword, text: it.dm?.text || v.dm_text || "" };
  }

  function setMotionVideo(it, v) {
    it.video = { title: v.title, caption: v.caption || v.title, hashtags: v.hashtags || [], sources: v.sources || [], review_note: v.review_note || "", has_numbers: Boolean(v.has_numbers), style: "motion", script: v };
    if (v.cta_keyword) it.dm = { ...(it.dm || {}), keyword: it.dm?.keyword || v.cta_keyword, text: it.dm?.text || v.dm_text || "" };
  }

  // Add one more day to a plan (for example for a talking-head clip).
  app.post("/api/plans/:id/items", async (req, res) => {
    const pl = await loadPlan(req.params.id);
    if (!pl) return res.status(404).json({ error: "not found" });
    if (pl.items.length >= 400) return res.status(400).json({ error: "This plan is full: start a new plan" });
    const b = req.body || {};
    const last = pl.items[pl.items.length - 1];
    const d = new Date((last?.date || pl.start) + "T12:00:00Z"); if (last) d.setUTCDate(d.getUTCDate() + 1);
    const it = { n: pl.items.length, date: /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : d.toISOString().slice(0, 10), time: /^\d{2}:\d{2}$/.test(b.time || "") ? b.time : pl.time,
      topic: isTopic(b.topic) ? b.topic : pl.topics[0], title: String(b.title || "My own video").trim().slice(0, 90), angle: "", state: "idea", posts: {}, style: ["classic", "motion", "cartoon"].includes(b.style) ? b.style : "overlay" };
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

  // A YouTube long video: upload your camera recording of the script. ReelDesk edits it (no AI writing cost).
  app.post("/api/plans/:id/items/:n/recording", express.raw({ type: () => true, limit: "4gb" }), async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it) return res.status(404).json({ error: "not found" });
    if (it.draft?.kind !== "long") return res.status(400).json({ error: "This day is not a YouTube long video" });
    if (!/^video\//.test(String(req.get("content-type") || ""))) return res.status(400).json({ error: "Upload a video file" });
    if (!Buffer.isBuffer(req.body) || req.body.length < 2000) return res.status(400).json({ error: "The file is empty" });
    if (pl.status === "making" || pl.status === "planning" || ["writing", "making"].includes(it.state)) return res.status(409).json({ error: "Wait until the current videos are finished" });
    const name = `rec-${String(it.n + 1).padStart(2, "0")}-${id().slice(0, 6)}.upload`;
    await fs.writeFile(path.join(planDir(pl.id), name), req.body);
    try { await duration(path.join(planDir(pl.id), name)); } catch { await fs.rm(path.join(planDir(pl.id), name), { force: true }); return res.status(400).json({ error: "Could not read this video" }); }
    if (it.longRec && it.longRec !== name) await fs.rm(path.join(planDir(pl.id), it.longRec), { force: true });
    it.longRec = name; it.state = "making"; it.error = null;
    await savePlan(pl);
    planQueue = planQueue.then(() => remakeOne(pl.id, it.n)).catch(() => {});
    res.status(202).json(pl);
  });
  app.delete("/api/plans/:id/items/:n/recording", async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it?.longRec) return res.status(404).json({ error: "not found" });
    if (["writing", "making"].includes(it.state)) return res.status(409).json({ error: "Busy: wait a moment" });
    await fs.rm(path.join(planDir(pl.id), it.longRec), { force: true });
    delete it.longRec; delete it.longEdit; it.state = "script"; delete it.video;
    await savePlan(pl); res.json(pl);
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
      const made = await overlayRender(v, file, { brand: c.brand, clip: src, words: heard.words });
      setOverlayVideo(it, v);
      if (!heard.words.length) it.video.review_note = (it.video.review_note ? it.video.review_note + " " : "") + "No speech-to-text is set up, so there are no word captions: type what you say and upload again, or add AZURE_SPEECH_KEY / faster-whisper.";
      await finishItem(pl, it, file, name, pl.series ? `${pl.series} · Day ${it.n + 1}` : "", made?.fit);
      await log(c.id, `Own clip for day ${it.n + 1} edited (${heard.provider === "none" ? "no captions" : heard.words.length + " words captioned"})`, "make");
    } catch (err) { it.state = "failed"; it.error = String(err.message || err).slice(0, 300); await log(c.id, `Own clip for day ${it.n + 1} failed: ${it.error}`, "error"); }
    await savePlan(pl);
    await packPlan(pl);
  }

  // ---------- script first, then the video (so a person can read it out before the video is made)
  async function writeDraft(pl, c, it) {
    const t = topicOf(it.topic);
    delete it.speak; // a new script: the old easier-to-say version no longer fits
    if (t.format === "vocab") { const [card] = await cards({ pack: t.pack, words: [it.title] }); it.draft = { kind: "vocab", card }; }
    else {
      const src = await sourcesFor(c.id, `${it.title} ${it.angle} ${t.label}`); it.sources = src.files;
      const own = it.myText ? `\n\nThe creator wrote the words for this video themselves. Keep their words and order (only fix obvious typos), split them over the scenes as the narration, and build the on-screen text from them:\n<creator_script>\n${it.myText}\n</creator_script>` : "";
      const learned = await readJson(learnedFile(c.id), null), taught = lessonsText(learned);
      // viral hook: several hooks in different patterns, scored; the best (or the one you picked) opens the video
      const format = ["carousel", "image"].includes(it.style) ? "carousel" : it.style === "long" ? "long" : "reel";
      if (!it.myText) {
        if (!it.hooks?.length || it.hooksFor !== it.title) {
          try { it.hooks = (await hooker({ title: it.title, angle: it.angle, topic: it.topic, lang: pl.lang, learned, format })).slice(0, 6); it.hooksFor = it.title; }
          catch (e) { it.hooks = []; await log(c.id, `Hooks for day ${it.n + 1} skipped: ${String(e.message).slice(0, 120)}`, "warn"); }
        }
        it.hook = (it.hookPick && (it.hooks.find((h) => h.text === it.hookPick) || { pattern: "own", text: it.hookPick, total: 0 })) || it.hooks[0] || null;
      } else it.hook = null;
      const args = { topic: it.topic, idea: `${it.title}. ${it.angle}${pl.notes ? `\nWhat the creator wants: ${pl.notes}` : ""}${taught ? `\n${taught}` : ""}${hookLine(it.hook, format)}${own}${it.fixNotes ? `\nAn editor watched the last version of this video. Make the new version better by fixing exactly this: ${it.fixNotes}` : ""}`, lang: pl.lang, series: pl.series, sources: src.text };
      if (it.style === "motion" || it.style === "cartoon") {
        const footage = (await listLibrary(dataDir, c.id).catch(() => [])).filter((x) => !it.useClips?.length || it.useClips.includes(x.name)).slice(0, 80).map((x) => ({ name: x.name, text: [x.description, x.tag, x.ai?.good_for?.length ? `good for ${x.ai.good_for.join(", ")}` : "", x.ai?.has_text ? "HAS ON-SCREEN TEXT" : "", x.ai?.watermark ? "HAS WATERMARK" : "", x.ai ? `quality ${x.ai.quality}/5, ${x.ai.mood}` : ""].filter(Boolean).join("; ").slice(0, 300) }));
        const cartoon = it.style === "cartoon" || t.format === "cartoon";
        const pastStories = cartoon ? await readJson(storiesFile(c.id), []) : [];
        it.draft = { kind: "motion", v: await motions({ ...args, footage, cartoon, pastStories }) };
        if (it.draft.v.cartoon) await rememberStory(c.id, it.draft.v, it);
      } else if (it.style === "long") it.draft = { kind: "long", v: await longs(args) };
      else if (it.style === "carousel" || it.style === "image") it.draft = { kind: "carousel", v: await carousels({ ...args, single: it.style === "image" }) };
      else it.draft = it.style === "overlay" ? { kind: "overlay", v: await overlays(args) } : { kind: "classic", v: await videos(args) };
    }
    it.script = scriptLines(pl, it);
    return it.draft;
  }
  // ---------- learning: from results and from what the owner does ----------
  const learnedFile = (cid) => path.join(dataDir, "clients", cid, "learned.json");
  const learnNext = new Set();
  async function applyLearned(pl, learned) {
    // the best posting hour for days that are not posted yet (only when the owner switched it on)
    if (!pl.autoTime || !learned?.apply?.hour) return 0;
    const time = `${learned.apply.hour.padStart(2, "0")}:00`;
    let k = 0;
    for (const it of pl.items) if (!["posted", "skipped"].includes(it.state) && !Object.values(it.posts || {}).some((x) => x.status === "posted") && it.time !== time) { it.time = time; k++; }
    return k;
  }
  async function relearn(cid) {
    const plans = await clientPlans(cid);
    const old = await readJson(learnedFile(cid), null);
    const L = learnFrom(plans, { tz: postTz });
    // the AI's own reading of the numbers, at most once a day
    const fresh = old?.aiAt && Date.now() - Date.parse(old.aiAt) < 20 * 3600e3 && old.videos === L.videos;
    if (fresh) Object.assign(L, { ai: old.ai, aiAt: old.aiAt });
    else if (L.ready) {
      try { L.ai = await teach({ rows: learnRows(plans, postTz), lessons: L.lessons, skipped: L.avoid }); L.aiAt = new Date().toISOString(); }
      catch (e) { L.ai = old?.ai || []; await log(cid, `AI lessons skipped: ${e.message}`, "warn"); }
    }
    await writeJson(learnedFile(cid), L);
    let moved = 0;
    for (const pl of plans) { const k = await applyLearned(pl, L); if (k) { moved += k; await savePlan(pl); } }
    const newOnes = L.lessons.filter((x) => !(old?.lessons || []).some((o) => o.text === x.text));
    if (newOnes.length || moved) await log(cid, `🧠 Learned from ${L.videos} videos${newOnes.length ? `: ${newOnes[0].text}` : ""}${moved ? ` · ${moved} days moved to the best time ${L.apply.hour}:00` : ""}`, "learn");
    return L;
  }
  app.get("/api/clients/:id/learned", async (req, res) => {
    const L = await readJson(learnedFile(req.params.id), null);
    res.json(L || { videos: 0, lessons: [], ai: [], ready: false });
  });
  app.post("/api/clients/:id/learn", async (req, res) => {
    if (!(await clients()).some((x) => x.id === req.params.id)) return res.status(404).json({ error: "not found" });
    try { res.json(await relearn(req.params.id)); } catch (err) { res.status(500).json({ error: String(err.message || err).slice(0, 200) }); }
  });

  // Every cartoon story a brand has had (title, logline, twist, cast, places), so new ones never repeat them.
  const storiesFile = (cid) => path.join(dataDir, "clients", cid, "stories.json");
  async function rememberStory(cid, v, it) {
    const all = await readJson(storiesFile(cid), []);
    const lines = (v.scenes || []).map((s) => s.line?.text).filter(Boolean);
    all.push({ at: new Date().toISOString(), plan: it ? `${it.n}` : "", title: String(v.title || "").slice(0, 90),
      logline: String(v.story?.logline || lines.slice(0, 2).join(" / ")).slice(0, 200), twist: String(v.story?.twist || "").slice(0, 120),
      cast: (v.cast || []).map((c) => c.preset && c.preset !== "custom" ? c.preset : c.name || c.id).slice(0, 5),
      places: [...new Set((v.scenes || []).map((s) => s.place).filter(Boolean))] });
    await writeJson(storiesFile(cid), all.slice(-300));
  }
  // What is said in each scene (shown on the day's card to read out).
  function scriptLines(pl, it) {
    const d = it.draft;
    if (!d) return [];
    if (Array.isArray(it.speak) && it.speak.length) return it.speak;
    if (d.kind === "long") return longvid.longLines(d.v);
    if (d.kind === "carousel") return d.v.slides.map((x) => [x.title, x.stat, ...(x.items || []), x.body].filter(Boolean).join(" · "));
    const narr = d.kind === "vocab" ? narration(d.card, packOf(topicOf(it.topic).pack)) : d.kind === "overlay" ? overlayNarration(d.v) : d.kind === "motion" ? motionNarration(d.v) : videoNarration(d.v);
    return sceneTexts(narr);
  }
  async function renderDraft(pl, c, it, file, badge) {
    const d = it.draft, t = topicOf(it.topic);
    const aiVoice = enVoice(it.aiVoice || pl.aiVoice);
    const voice = pl.voice === "ai" || Boolean(it.voice);
    const work = await fs.mkdtemp(path.join(planDir(pl.id), ".vo-"));
    try {
      let audioFiles = null;
      if (it.voice && d.kind !== "long") { // your recording, cut into one piece per scene
        const wav = path.join(planDir(pl.id), it.voice.file);
        const texts = scriptLines(pl, it);
        const raw = it.voice.useRaw && it.voice.raw ? path.join(planDir(pl.id), it.voice.raw) : "";
        const src = raw || wav;
        // the AI edit already knows where every word is; otherwise listen to the file that is used
        const heard = !raw && it.voice.words?.length ? { words: it.voice.words, provider: it.voice.edit?.provider || "ai-edit" }
          : await stt(src, { lang: pl.lang, text: texts.join(" "), workDir: work });
        audioFiles = await splitVoice(src, texts, heard.words, raw ? it.voice.rawSeconds || it.voice.seconds : it.voice.seconds, work);
        it.voice.provider = heard.provider;
      }
      let made;
      if (d.kind === "vocab") {
        const broll = await pickSceneFootage(d.card, { dataDir, clientId: c.id, mode: pl.background, editor, prefer: it.useClips || [], ai: aiFor(c, it) });
        made = await render(d.card, file, { brand: c.brand, pack: packOf(t.pack), voice, badge, broll, audioFiles, aiVoice });
        it.video = { title: `${d.card.word}: ${d.card.meaning_en}`, caption: d.card.caption, hashtags: d.card.hashtags || [], sources: [], review_note: "" };
      } else if (d.kind === "motion") {
        // the brand's own footage (Google Drive + uploads), used differently in every video
        const usageFile = path.join(dataDir, "clients", c.id, "motion-usage.json");
        const mem = JSON.parse(await fs.readFile(usageFile, "utf8").catch(() => "{}"));
        const clips = [];
        for (const x of await listLibrary(dataDir, c.id).catch(() => [])) {
          if (it.useClips?.length && !it.useClips.includes(x.name)) continue; // "make it from these clips"
          const file = path.join(libraryDir(dataDir, c.id), x.name);
          mem.len ||= {};
          if (mem.len[x.name] === undefined) mem.len[x.name] = await duration(file).catch(() => 0);
          if (mem.len[x.name] > 0.8) clips.push({ ...x, file, seconds: mem.len[x.name] });
        }
        // the editor (and the AI video models, if on) chooses a shot for every scene; your fixes in the final cut win
        const sc = d.v.scenes || [];
        if (sc.length && pl.background !== "animated") {
          const files = await pickSceneFootage({ title: d.v.title, queries: sc.map((x) => x.footage || x.title || it.title) }, { dataDir, clientId: c.id, mode: pl.background, scenes: sc.length, editor, prefer: it.useClips || [], ai: aiFor(c, it),
            texts: sc.map((x) => [x.title, x.say].filter(Boolean).join(" · ")) }).catch(() => []);
          const fixed = shotFiles(c, it, files);
          for (const [i, f] of fixed.entries()) {
            if (!f || !sc[i]) continue;
            const n = path.basename(f);
            if (it.shotFix?.[i] || !sc[i].clip || !clips.some((x) => x.name === sc[i].clip)) sc[i].clip = n;
            if (!clips.some((x) => x.name === n)) clips.push({ name: n, file: f, seconds: await duration(f).catch(() => 6) });
          }
        }
        it.shots = sc.map((x) => x.clip || "");
        made = await motionRender({ ...d.v, ...lookOf(c.brand, it.topic), lookSeed: it.topic, seed: `${pl.id}|${it.n}|${it.remakes || 0}` }, file, { brand: c.brand, clips, usage: mem.usage || {}, recent: mem.recent || [], voice, audioFiles, aiVoice });
        mem.usage ||= {};
        mem.recent = noteUsage(mem.usage, made.used || [], mem.recent, { theme: made.theme, frames: made.frames });
        await fs.mkdir(path.dirname(usageFile), { recursive: true });
        await fs.writeFile(usageFile, JSON.stringify(mem));
        setMotionVideo(it, d.v);
      } else if (d.kind === "long") {
        made = await makeLong(pl, c, it, file, work);
      } else if (d.kind === "carousel") {
        // slides as pictures (for Instagram/Facebook) + a swipe video (YouTube Shorts, TikTok, preview)
        for (const f of it.images || []) await fs.rm(path.join(planDir(pl.id), f), { force: true });
        // your photos behind the cover (and a quote or big-number slide), chosen by the editor
        const photoParts = d.v.slides.map((x, k) => (k === 0 || (["quote", "stat"].includes(x.type) && k < 6) ? `${x.title} ${x.body || ""}` : ""));
        const photos = await editorPick(c, it, photoParts, "still");
        made = await carouselRender(d.v, file.replace(/\.mp4$/, ""), { brand: c.brand, theme: lookOf(c.brand, it.topic).theme, photos });
        it.images = made.images.map((f) => path.basename(f));
        setCarouselVideo(it, d.v);
      } else if (d.kind === "overlay") {
        const v = d.v;
        const [bg] = v.layout === "ui" && !v.broll && !it.useClips?.length ? [null] : await pickSceneFootage({ title: v.title, broll: v.broll || it.title }, { dataDir, clientId: c.id, mode: pl.background, scenes: 1, editor, prefer: it.useClips || [], texts: [`${v.title} ${it.title} ${it.angle || ""}`] });
        made = await overlayRender(v, file, { brand: c.brand, voice, broll: bg, audioFiles, aiVoice });
        setOverlayVideo(it, v);
      } else {
        const v = d.v;
        const broll = await pickSceneFootage(v, { dataDir, clientId: c.id, mode: pl.background, scenes: Math.min(6, v.beats.length) + 2, editor, prefer: it.useClips || [], ai: aiFor(c, it),
          texts: [v.hook || v.title, ...v.beats.slice(0, 6).map((b) => b.text || b.say || ""), v.ending || v.cta || v.title] });
        const shots = shotFiles(c, it, broll);
        it.shots = shots.map((f) => (f ? path.basename(f) : ""));
        made = await render(null, file, { brand: c.brand, voice, badge, broll: shots, video: v, audioFiles, aiVoice });
        it.video = { title: v.title, caption: v.caption, hashtags: v.hashtags || [], sources: v.sources || [], review_note: v.review_note || "", has_numbers: hasNumbers(v), script: v };
      }
      await removeFiles(audioFiles);
      return made;
    } finally { await fs.rm(work, { recursive: true, force: true }); }
  }

  // Write only the script of one day (to read it out before the video is made).
  app.post("/api/plans/:id/items/:n/script", async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it) return res.status(404).json({ error: "not found" });
    if (it.clip) return res.status(400).json({ error: "This day uses your own clip" });
    if (["writing", "making"].includes(it.state) || pl.status === "making") return res.status(409).json({ error: "Busy: wait a moment" });
    if (it.draft && !req.body?.again) return res.json(pl);
    const c = (await clients()).find((x) => x.id === pl.client);
    it.state = "writing"; await savePlan(pl);
    planQueue = planQueue.then(async () => {
      const fresh = await loadPlan(pl.id), x = fresh.items[it.n];
      try { if (req.body?.again) { x.draft = null; x.rewrites = (x.rewrites || 0) + 1; } await writeDraft(fresh, c, x); x.state = x.file && x.video ? (needsReview(x) ? "needs_review" : "ready") : "script"; x.error = null; }
      catch (err) { x.state = x.file && x.video ? "ready" : "idea"; x.error = String(err.message || err).slice(0, 300); }
      await savePlan(fresh);
    }).catch(() => {});
    res.status(202).json(pl);
  });

  // Your voiceover for one day: upload or record it; the video is (re)made with it.
  app.post("/api/plans/:id/items/:n/voice", express.raw({ type: () => true, limit: "60mb" }), async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it) return res.status(404).json({ error: "not found" });
    if (!it.draft) return res.status(400).json({ error: "Make the script first (press 📝 Show script)" });
    if (["writing", "making"].includes(it.state) || pl.status === "making") return res.status(409).json({ error: "Busy: wait a moment" });
    if (!Buffer.isBuffer(req.body) || req.body.length < 2000) return res.status(400).json({ error: "The recording is empty" });
    if (!/^(audio|video)\//.test(String(req.get("content-type") || ""))) return res.status(400).json({ error: "Upload a sound file (mp3, m4a, wav…)" });
    const raw = path.join(planDir(pl.id), `.voice-${it.n}-${id()}`), wavName = `voice-${it.n + 1}-${id().slice(0, 6)}.wav`;
    await fs.writeFile(raw, req.body);
    try { await cleanVoice(raw, path.join(planDir(pl.id), wavName)); }
    catch { return res.status(400).json({ error: "Can't read this sound file" }); }
    finally { await fs.rm(raw, { force: true }); }
    const seconds = await duration(path.join(planDir(pl.id), wavName));
    if (seconds < 2) { await fs.rm(path.join(planDir(pl.id), wavName), { force: true }); return res.status(400).json({ error: "The recording is too short or silent" }); }
    if (seconds > 170) { await fs.rm(path.join(planDir(pl.id), wavName), { force: true }); return res.status(400).json({ error: "Keep the voiceover under 2½ minutes" }); }
    for (const f of [it.voice?.file, it.voice?.raw]) if (f) await fs.rm(path.join(planDir(pl.id), f), { force: true });
    it.voice = { file: wavName, raw: wavName, seconds: Number(seconds.toFixed(1)), rawSeconds: Number(seconds.toFixed(1)), at: new Date().toISOString(), by: req.user.username, editing: true };
    it.state = "making"; await savePlan(pl);
    await log(pl.client, `Voiceover recorded for day ${it.n + 1} (${Math.round(seconds)} s): AI edit, then the video`, "make");
    planQueue = planQueue.then(() => editVoice(pl.id, it.n)).then(() => remakeOne(pl.id, it.n)).catch(() => {});
    res.status(202).json(pl);
  });
  // AI edit of a voiceover: clean the sound, keep the last take of every line, cut fillers and long pauses.
  async function editVoice(planId, n) {
    const pl = await loadPlan(planId), it = pl?.items[n];
    if (!it?.voice?.raw) return;
    const dir = planDir(pl.id), src = path.join(dir, it.voice.raw), name = it.voice.raw.replace(/\.wav$/, "-ai.wav");
    try {
      const r = await aiEditVoice(src, scriptLines(pl, it).join(" "), path.join(dir, name), { lang: pl.lang, hear: (f, lang) => hear(f, lang, { workDir: dir }), speechParts });
      const x = await loadPlan(planId), v = x.items[n].voice;
      if (!v || v.raw !== it.voice.raw) { await fs.rm(path.join(dir, name), { force: true }); return; } // re-recorded meanwhile
      Object.assign(v, { file: name, seconds: Number(r.seconds.toFixed(1)), words: r.words, editing: false,
        edit: { retakes: r.retakes, fillers: r.fillers, cut: Number(r.cut.toFixed(1)), isolated: r.isolated, provider: r.provider, before: Number(r.before.toFixed(1)) } });
      await savePlan(x);
      await log(pl.client, `Voiceover day ${n + 1}: AI edit${r.retakes ? `, ${r.retakes} retake(s) removed` : ""}${r.fillers ? `, ${r.fillers} filler(s)` : ""}, ${Math.round(r.cut)} s shorter${r.isolated ? ", background noise removed" : ""}`, "make");
    } catch (err) {
      const x = await loadPlan(planId), v = x.items[n].voice;
      if (v) { v.editing = false; v.editError = String(err.message || err).slice(0, 200); await savePlan(x); }
    }
  }
  // Use the edited voice (default) or the original recording
  app.put("/api/plans/:id/items/:n/voice", async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it?.voice) return res.status(404).json({ error: "not found" });
    if (["writing", "making"].includes(it.state) || pl.status === "making") return res.status(409).json({ error: "Busy: wait a moment" });
    const useRaw = Boolean(req.body?.useRaw);
    if (useRaw === Boolean(it.voice.useRaw)) return res.json(pl);
    it.voice.useRaw = useRaw; it.state = "making"; await savePlan(pl);
    planQueue = planQueue.then(() => remakeOne(pl.id, it.n)).catch(() => {});
    res.status(202).json(pl);
  });
  // AI makes the script easier to say out loud (short sentences, natural spoken language), then you read it
  app.post("/api/plans/:id/items/:n/speakable", async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it?.draft) return res.status(400).json({ error: "Make the script first (press 📝 Show the script)" });
    if (["writing", "making"].includes(it.state) || pl.status === "making") return res.status(409).json({ error: "Busy: wait a moment" });
    const lines = scriptLines(pl, it);
    try {
      const out = await polish({ lines, lang: pl.lang, topic: it.topic });
      if (!Array.isArray(out) || out.length !== lines.length) throw new Error("The AI changed the number of parts: try again");
      it.speak = out.map((x, i) => (lines[i] ? String(x || lines[i]).trim().slice(0, 600) : ""));
      it.script = it.speak; // what the day panel and the teleprompter show
      // the AI voice says the same polished words (motion and cartoon videos)
      if (it.draft.kind === "motion") it.draft.v.scenes.forEach((sc, i) => { if (sc.say && it.speak[i]) { sc.say = it.speak[i]; if (sc.type === "story" && sc.line) sc.line.text = it.speak[i]; } });
      await savePlan(pl);
      res.json(pl);
    } catch (err) { res.status(400).json({ error: String(err.message || err).slice(0, 200) }); }
  });
  app.delete("/api/plans/:id/items/:n/voice", async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it?.voice) return res.status(404).json({ error: "not found" });
    if (["writing", "making"].includes(it.state)) return res.status(409).json({ error: "Busy: wait a moment" });
    for (const f of new Set([it.voice.file, it.voice.raw].filter(Boolean))) await fs.rm(path.join(planDir(pl.id), f), { force: true });
    delete it.voice;
    const again = Boolean(it.draft && it.file);
    if (again) it.state = "making";
    await savePlan(pl);
    if (again) planQueue = planQueue.then(() => remakeOne(pl.id, it.n)).catch(() => {});
    res.json(pl);
  });
  // Hear one sound file of a plan (your voiceover)
  app.get("/api/plans/:id/voice/:name", async (req, res) => {
    if (!/^[a-f0-9]{16}$/.test(req.params.id) || !/^voice-\d+-[a-f0-9]{6}(-ai)?\.wav$/.test(req.params.name)) return res.status(404).end();
    const f = path.join(planDir(req.params.id), req.params.name);
    return existsSync(f) ? res.sendFile(f) : res.status(404).end();
  });
  // Hear an AI voice before choosing it (English presets, or any ElevenLabs voice in the plan's language).
  const SAMPLE = { en: "Hi! This is how your videos will sound. Comment GERMANY and I'll send you the full guide.", bn: "হ্যালো! আপনার ভিডিওগুলো এমন শোনাবে। কমেন্টে GERMANY লিখুন, পুরো গাইড পাঠিয়ে দেবো।", de: "Hallo! So klingen deine Videos. Schreib GERMANY in die Kommentare und ich schicke dir den Guide." };
  app.get("/api/voices/:id/sample", async (req, res) => {
    const vid = req.params.id;
    if (!EN_VOICES[vid] && !isElVoice(vid)) return res.status(404).end();
    const lang = (isElVoice(vid) || voiceProvider() === "elevenlabs") && SAMPLE[req.query.lang] ? req.query.lang : "en";
    try { const s = await speak(SAMPLE[lang], lang, { voiceId: vid }); if (!s) return res.status(400).json({ error: "No AI voice yet: add an ElevenLabs or Azure key on Settings → Keys" }); res.type("audio/wav").sendFile(s.file); }
    catch (e) { res.status(400).json({ error: e.message }); }
  });
  // The voices in the owner's ElevenLabs account (their own clones first)
  app.get("/api/voices/eleven", async (req, res) => {
    if (!process.env.ELEVENLABS_API_KEY) return res.json({ voices: [], ready: false });
    try { res.json({ voices: await elevenVoices(), ready: true }); } catch (e) { res.status(400).json({ error: e.message }); }
  });

  // Service keys pasted in the app (owner only). Values never come back, only whether set and the last 4 characters.
  app.get("/api/keys", ownerOnly, async (req, res) => res.json({ keys: await keys.list() }));
  app.put("/api/keys", ownerOnly, async (req, res) => {
    try { await keys.save(req.body?.values || {}); res.json({ keys: await keys.list(), voiceProvider: voiceProvider(), demo: demoMode() }); }
    catch (e) { res.status(e.status || 500).json({ error: e.message }); }
  });

  // Make one day again from its saved script (new voiceover or other AI voice). No new writing, no AI cost.
  // 🔁 self-improve: watch, score, fix, remake; the best version stays at `file`
  async function selfImprove(pl, c, it, file, badge, made) {
    const cfg = c?.brand?.improve || { rounds: 2, target: 8 };
    if (!["motion", "overlay", "classic"].includes(it.draft?.kind) || it.voice || it.final) return made;
    const review = (f) => reviewer(f, { title: it.video?.title || it.title, script: scriptLines(pl, it), style: it.style, lang: pl.lang });
    const tries = [];
    try {
      const { best, rounds } = await improveLoop({
        first: { file, made, draft: it.draft, script: it.script, hook: it.hook }, rounds: cfg.rounds ?? 2, target: cfg.target ?? 8, review,
        log: (m) => log(c.id, `Day ${it.n + 1}: ${m}`, "make").catch(() => {}),
        make: async (k, notes) => {
          const keep = { draft: it.draft, script: it.script, hook: it.hook };
          it.fixNotes = notes.slice(0, 900); delete it.draft;
          try {
            await writeDraft(pl, c, it);
            const f = file.replace(/\.mp4$/, `.try${k}.mp4`); tries.push(f);
            return { file: f, made: await renderDraft(pl, c, it, f, badge), draft: it.draft, script: it.script, hook: it.hook };
          } finally { delete it.fixNotes; Object.assign(it, keep); }
        },
      });
      Object.assign(it, { draft: best.draft, script: best.script, hook: best.hook });
      if (best.file !== file) await fs.rename(best.file, file);
      it.review = { score: best.r.score, parts: { hook: best.r.hook, readability: best.r.readability, design: best.r.design, headline_match: best.r.headline_match, pacing: best.r.pacing }, issues: best.r.issues, rounds, at: new Date().toISOString() };
      if (rounds.length > 1) await log(c.id, `Day ${it.n + 1}: self-improve ${rounds.map((r) => r.score).join(" → ")} /10, kept the best (${best.r.score})`, "make");
      return best.made;
    } catch (e) { await log(c.id, `Day ${it.n + 1}: self-review skipped: ${String(e.message || e).slice(0, 140)}`, "warn"); return made; }
    finally { for (const f of tries) await fs.rm(f, { force: true }); }
  }

  async function remakeOne(planId, n) {
    const pl = await loadPlan(planId), it = pl.items[n];
    if (it.travel && !it.final) return; // a travel map is made only from its Timeline file
    if (it.final) { if (it.state === "making") { it.state = "ready"; await savePlan(pl); } return; } // a final video is never changed by itself
    const c = (await clients()).find((x) => x.id === pl.client);
    try {
      if (!it.draft) await writeDraft(pl, c, it);
      const name = it.file ? it.file.replace(/\.mp4$/, "") : `${String(it.n + 1).padStart(2, "0")}-${slug(it.title).slice(0, 40) || "video"}`;
      const file = path.join(planDir(pl.id), `${name}.mp4`), badge = pl.series ? `${pl.series} · Day ${it.n + 1}` : "";
      let made = await renderDraft(pl, c, it, file, badge);
      if (!it.approvedAt) made = await selfImprove(pl, c, it, file, badge, made);
      // same script, already approved: only the voice changed, so the approval stays (unless the quality check fails)
      await finishItem(pl, it, file, name, badge, made?.fit, Boolean(it.approvedAt));
    } catch (err) { it.state = "failed"; it.error = String(err.message || err).slice(0, 300); await log(c?.id, `Day ${it.n + 1} remake failed: ${it.error}`, "error"); }
    await savePlan(pl);
    if (pl.status === "scheduled") await packPlan(pl);
  }

  async function makePlan(planId) {
    const pl = await loadPlan(planId);
    const c = (await clients()).find((x) => x.id === pl.client);
    const todo = pl.items.filter((x) => (x.state === "idea" || x.state === "script" || (x.state === "failed" && (x.tries || 0) < 3)) && !x.clip && !x.travel);
    for (const [k, it] of todo.entries()) {
      try {
        const t = topicOf(it.topic);
        const name = `${String(it.n + 1).padStart(2, "0")}-${slug(it.title).slice(0, 40) || "video"}`;
        const file = path.join(planDir(pl.id), `${name}.mp4`);
        const badge = pl.series ? `${pl.series} · Day ${it.n + 1}` : "";
        if (!it.draft) { pl.progress = `Writing ${k + 1} of ${todo.length}: ${it.title}`; it.state = "writing"; await savePlan(pl); await writeDraft(pl, c, it); }
        pl.progress = `Making video ${k + 1} of ${todo.length}${it.voice ? " with your voice" : ""}`; it.state = "making"; await savePlan(pl);
        let made = await renderDraft(pl, c, it, file, badge);
        pl.progress = `Checking video ${k + 1} of ${todo.length} (AI review)`; await savePlan(pl);
        made = await selfImprove(pl, c, it, file, badge, made);
        await finishItem(pl, it, file, name, badge, made?.fit);
      } catch (err) {
        it.state = "failed"; it.tries = (it.tries || 0) + 1; it.fails = (it.fails || 0) + 1; it.error = String(err.message || err).slice(0, 300); await log(c.id, `Day ${it.n + 1} failed: ${it.error}`, "error");
        // self-repair: after two failures (button presses and automatic retries) a heavy style switches to the simplest one
        if (it.fails >= 2 && ["motion", "classic"].includes(it.style) && !["vocab", "cartoon"].includes(topicOf(it.topic).format) && !it.voice) {
          it.style = "overlay"; delete it.draft; it.script = [];
          await log(c.id, `Day ${it.n + 1}: switched to the headline + list style so the video still gets made`, "warn");
        }
      }
      await savePlan(pl);
    }
    await packPlan(pl);
    const done = todo.filter((x) => x.file && (x.state === "ready" || x.state === "needs_review")).length, wait = todo.filter((x) => x.state === "needs_review").length;
    if (todo.length) {
      await log(c.id, `Made ${done} of ${todo.length} videos${wait ? `, ${wait} wait for a check` : ""}`, "make");
      await tell(c, `🎬 <b>${done} new videos ready</b> for ${telegram.tgEscape(c.name)}${wait ? `\n⚠️ ${wait} need your check (sent separately)` : ""}${pl.auto ? "" : "\nAutomatic posting is off: switch it on in ReelDesk."}`);
    }
  }

  // Shared by all video kinds: cover picture, caption file, review gate.
  async function finishItem(pl, it, file, name, badge, fit = null, keepApproval = false) {
    const tags = it.video.hashtags.map((h) => "#" + String(h).replace(/^#/, "").replace(/\s+/g, "")).join(" ");
    const src = it.video.sources.length ? `\n\nSources: ${it.video.sources.map((x) => x.url).join(" ")}` : "";
    const kw = it.dm?.keyword && !it.video.caption.toUpperCase().includes(it.dm.keyword) ? `\n\n💬 Comment "${it.dm.keyword}"` : "";
    // info-reels: the cover shows the finished list (late frame), other videos the hook
    await thumb(file, it.video.style === "overlay" || it.video.style === "motion" ? Math.max(1, ((await duration(file).catch(() => 4)) * 0.8)).toFixed(2) : 2.5);
    it.caption = it.ownCaption || `${badge ? badge + "\n" : ""}${it.video.caption}${kw}${src}\n\n${tags}`;
    it.file = `${name}.mp4`;
    // the final cut's trim: kept from the full render, done again after every remake
    await fs.rm(path.join(planDir(pl.id), `${name}.full.mp4`), { force: true });
    if (it.trim && !it.images?.length) await applyTrim(pl, it, file, true).catch(() => {});
    it.seconds = Math.round(await duration(file).catch(() => 0));
    await fs.writeFile(path.join(planDir(pl.id), `${name}.txt`), `${it.video.title}\n\n${it.caption}\n`);
    // automatic quality check: anything wrong → a person looks first
    try { it.qa = await qa(file, { fit, long: it.video.style === "long" }); } catch (e) { it.qa = { ok: false, issues: [`Quality check could not run: ${e.message}`], fixed: [] }; }
    it.state = needsReview(it) && !(keepApproval && it.qa?.ok) ? "needs_review" : "ready"; it.error = null;
    if (it.state === "needs_review") {
      const c = (await clients()).find((x) => x.id === pl.client);
      const why = [it.qa && !it.qa.ok ? `Quality check: ${it.qa.issues.join("; ")}` : "", it.video.review_note || ""].filter(Boolean).join("\n");
      const src = (it.video.sources || []).slice(0, 3).map((x) => `🔗 ${telegram.tgEscape(x.url)}`).join("\n");
      await tell(c, `🔎 <b>Please check: Day ${it.n + 1} · ${telegram.tgEscape(it.date)} ${telegram.tgEscape(it.time)}</b>\n${telegram.tgEscape(it.video.title)}\n\n${telegram.tgEscape(why)}${src ? "\n" + src : ""}`,
        { video: file, buttons: [["✅ Approve", `ok:${pl.id}:${it.n}`], ["⏭ Skip this day", `skip:${pl.id}:${it.n}`]] });
    }
  }

  async function packPlan(pl) {
    const list = await clients(), cc = list.find((x) => x.id === pl.client);
    if (cc) { cc.usedIdeas = [...new Set([...(cc.usedIdeas || []), ...pl.items.map((x) => x.title)])].slice(-500); await writeJson(clientsFile, list); }
    const dir = planDir(pl.id), made = pl.items.filter((x) => x.file);
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    await fs.writeFile(path.join(dir, "calendar.csv"), "\ufeffdate,time,kind,title,video,caption\n" + made.map((x) => [x.date, x.time, topicOf(x.topic).label, x.video.title, x.file, x.caption].map(q).join(",")).join("\n") + "\n");
    await fs.rm(path.join(dir, "videos.zip"), { force: true });
    if (made.length) await run("zip", ["-q", "-j", path.join(dir, "videos.zip"), ...made.flatMap((x) => [path.join(dir, x.file), path.join(dir, x.file.replace(/\.mp4$/, ".txt")), ...(x.images || []).map((f) => path.join(dir, f)), ...(x.thumb ? [path.join(dir, x.thumb)] : [])]), path.join(dir, "calendar.csv")]);
    pl.status = "scheduled"; pl.progress = pl.auto ? "Posting automatically on each day" : "Ready: turn on automatic posting or download"; await savePlan(pl);
  }

  // A person checks a rules/law video (or any video) and approves it for posting.
  app.post("/api/plans/:id/items/:n/approve", async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it?.file) return res.status(404).json({ error: "not found" });
    it.state = "ready"; it.approvedBy = req.user.username; it.approvedAt = new Date().toISOString();
    await savePlan(pl); await log(pl.client, `Day ${it.n + 1} approved by ${req.user.username}`, "approve"); res.json(pl);
  });

  app.post("/api/plans/:id/items/:n/post-now", async (req, res) => {
    const pl = await loadPlan(req.params.id), it = pl?.items[Number(req.params.n)];
    if (!it?.file || !it.video) return res.status(404).json({ error: "Make this video first" });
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
    if (!/^[a-f0-9]{16}$/.test(plan) || !/^[\w.-]+\.(mp4|jpg)$/.test(name) || !(exp > Date.now()) || sig.length !== 32
      || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(pubSig(plan, name, exp)))) return res.status(404).end();
    const f = path.join(planDir(plan), name);
    return existsSync(f) ? res.sendFile(f) : res.status(404).end();
  });

  async function postItem(pl, it) {
    if (!it.file || !it.video) return; // not made (yet)
    const c = (await clients()).find((x) => x.id === pl.client);
    const file = path.join(planDir(pl.id), it.file);
    const post = { title: it.video.title, caption: it.caption, hashtags: it.video.hashtags, long: it.video.style === "long", thumb: it.thumb ? path.join(planDir(pl.id), it.thumb) : "" };
    const before = Object.fromEntries(Object.entries(it.posts || {}).map(([p, r]) => [p, r.status === "posted" ? "posted" : r.status === "failed" ? "failed:" + r.tries : ""]).filter(([, v]) => v));
    const exp = Date.now() + 3 * 3600e3;
    const link = publicUrl ? `${publicUrl.replace(/\/$/, "")}/pub/${pl.id}/${it.file}?e=${exp}&s=${pubSig(pl.id, it.file, exp)}` : "";
    for (const p of platsFor(pl, it)) {
      if (it.posts[p]?.status === "posted") continue;
      if (!connected(c?.social)[p]) { it.posts[p] = { status: "not-connected", at: new Date().toISOString() }; continue; }
      const imgs = it.images?.length && ["instagram", "facebook"].includes(p) ? it.images : null;
      const imageUrls = imgs && publicUrl ? imgs.map((f) => `${publicUrl.replace(/\/$/, "")}/pub/${pl.id}/${f}?e=${exp}&s=${pubSig(pl.id, f, exp)}`) : null;
      try { const r = await publish(p, c.social[p], { file, publicUrl: link, post, images: imgs && imgs.map((f) => path.join(planDir(pl.id), f)), imageUrls }); it.posts[p] = { status: "posted", url: r.url, id: r.id, at: new Date().toISOString() }; }
      catch (err) { it.posts[p] = { status: "failed", error: String(err.message || err).slice(0, 300), at: new Date().toISOString(), tries: (it.posts[p]?.tries || 0) + 1 }; }
    }
    const results = platsFor(pl, it).map((p) => it.posts[p]?.status);
    if (results.length && results.every((x) => x === "posted")) it.state = "posted";
    const okNow = Object.entries(it.posts).filter(([p, r]) => r.status === "posted" && !before[p]).map(([p]) => PLATFORMS[p]?.label || p);
    const badNow = Object.entries(it.posts).filter(([p, r]) => r.status === "failed" && before[p] !== "failed:" + r.tries).map(([p, r]) => `${PLATFORMS[p]?.label || p}: ${r.error}`);
    if (okNow.length) { await log(c?.id, `Day ${it.n + 1} posted to ${okNow.join(", ")}`, "post"); await tell(c, `✅ <b>Posted</b> day ${it.n + 1}: ${telegram.tgEscape(it.video.title)}\n${okNow.join(", ")}`); }
    if (badNow.length) {
      await log(c?.id, `Day ${it.n + 1} posting failed: ${badNow.join(" | ")}`, "error");
      const last = Object.values(it.posts).some((r) => r.status === "failed" && r.tries >= 3);
      await tell(c, `⚠️ <b>Posting failed</b> day ${it.n + 1}: ${telegram.tgEscape(it.video.title)}\n${telegram.tgEscape(badNow.join("\n"))}${last ? "\nTried 3 times: fix the connection in ReelDesk (step 5), then press Post now." : "\nReelDesk tries again in a minute."}`);
    }
  }

  // Local date+time in the posting time zone, e.g. "2026-12-23 19:00".
  const nowIn = (tz) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`; };
  let ticking = false;
  let lastDm = 0, lastStats = 0;
  const tgOffset = new Map(), driveTried = new Map();
  const DRIVE_EVERY = Math.max(1, Number(process.env.DRIVE_EVERY_MIN) || 5) * 60e3;
  // A press on ✅ Approve / ⏭ Skip in Telegram.
  async function telegramButtons() {
    const done = new Set();
    for (const c of await clients()) {
      const cfg = tgCfg(c);
      if (!telegram.telegramReady(cfg) || done.has(cfg.botToken + cfg.chatId)) continue;
      done.add(cfg.botToken + cfg.chatId);
      let r;
      try { r = await notifier.readButtons(cfg, tgOffset.get(cfg.botToken) || 0); } catch { continue; }
      tgOffset.set(cfg.botToken, r.offset);
      for (const a of r.actions) {
        const pl = await loadPlan(a.plan), it = pl?.items[a.n];
        if (!it || pl.client !== c.id) { await notifier.answerButton(cfg, a.id, "Not found"); continue; }
        if (a.action === "ok" && it.state === "needs_review") { it.state = "ready"; it.approvedBy = `${a.from} (Telegram)`; it.approvedAt = new Date().toISOString(); }
        else if (a.action === "skip" && it.state !== "posted") it.state = "skipped";
        else { await notifier.answerButton(cfg, a.id, `Already ${it.state}`); continue; }
        await savePlan(pl);
        await log(c.id, `Day ${it.n + 1} ${a.action === "ok" ? "approved" : "skipped"} by ${a.from} in Telegram`, "approve");
        await notifier.answerButton(cfg, a.id, a.action === "ok" ? "Approved ✅ It will post on its day." : "Skipped ⏭");
      }
    }
  }
  // "Keep going": when fewer than 7 days are left, plan and make the next 14 (approval rules still apply).
  async function keepGoing(pl) {
    const today = nowIn(postTz).slice(0, 10);
    const left = pl.items.filter((x) => x.date >= today && !["posted", "skipped"].includes(x.state)).length;
    if (left >= 7) return false;
    const c = (await clients()).find((x) => x.id === pl.client);
    if (!c) return false;
    const last = pl.items.map((x) => x.date).sort().pop();
    const d = new Date((last && last >= today ? last : today) + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1);
    pl.status = "planning"; pl.progress = "Planning the next 2 weeks"; await savePlan(pl);
    planQueue = planQueue.then(async () => {
      const fresh = await loadPlan(pl.id);
      try {
        const n = await planIdeas(fresh, c, 14, d.toISOString().slice(0, 10));
        fresh.days = fresh.items.length; fresh.status = "making"; await savePlan(fresh);
        await log(c.id, `Keep going: planned ${n} more days from ${d.toISOString().slice(0, 10)}`, "plan");
        await tell(c, `📅 <b>Next 2 weeks planned</b> for ${telegram.tgEscape(c.name)}: making the videos now.`);
        await makePlan(fresh.id);
      } catch (err) { fresh.status = "scheduled"; fresh.error = String(err.message || err).slice(0, 300); await savePlan(fresh); await log(c.id, `Keep going failed: ${fresh.error}`, "error"); }
    }).catch(() => {});
    return true;
  }

  app.tick = async () => {
    if (ticking) return; ticking = true;
    try {
      const root = path.join(dataDir, "plans"), now = nowIn(postTz);
      for (const p of existsSync(root) ? await fs.readdir(root) : []) {
        const pl = await loadPlan(p);
        if (!pl?.auto) continue;
        if (pl.continuous && pl.status === "scheduled" && (await keepGoing(pl))) continue;
        // a video that failed to make is tried again automatically (twice), as long as its day hasn't passed
        if (pl.status === "scheduled" && pl.items.some((x) => x.state === "failed" && !x.clip && (x.tries || 0) < 3 && x.date >= now.slice(0, 10))) {
          pl.status = "making"; pl.progress = "Trying the failed videos again"; await savePlan(pl);
          await log(pl.client, "Trying failed videos again", "make");
          planQueue = planQueue.then(() => makePlan(pl.id)).catch(() => {});
          continue;
        }
        let changed = false;
        for (const it of pl.items) {
          if (it.state !== "ready" || `${it.date} ${it.time}` > now) continue;
          const retry = platsFor(pl, it).some((x) => it.posts[x]?.status !== "posted" && (it.posts[x]?.tries || 0) < 3);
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
      try { await telegramButtons(); } catch (e) { console.error("telegram:", e.message); }
      // Google Drive folders: checked every few minutes (DRIVE_EVERY_MIN, default 5): new files are picked up, removed ones dropped.
      for (const c of await clients()) {
        const k = await loadKnowledge(dataDir, c.id);
        // listing a folder is one cheap request; only new or changed files are downloaded
        if (k.link && k.status !== "syncing" && Date.now() - Date.parse(k.syncedAt || 0) > DRIVE_EVERY && Date.now() - (driveTried.get(c.id) || 0) > DRIVE_EVERY) { driveTried.set(c.id, Date.now()); await startDriveSync(c, undefined, true); }
      }
      // Results from the platforms every 6 hours.
      if (Date.now() - lastStats >= 6 * 3600e3) {
        lastStats = Date.now();
        for (const p of existsSync(root) ? await fs.readdir(root) : []) {
          const pl = await loadPlan(p);
          if (!pl?.items.some((it) => it.state === "posted" || Object.values(it.posts || {}).some((x) => x.status === "posted"))) continue;
          const c = (await clients()).find((x) => x.id === pl.client);
          try { if (await statsFn(c?.social || {}, pl.items)) { await savePlan(pl); learnNext.add(pl.client); } } catch (e) { await log(c?.id, `Reading results failed: ${e.message}`, "warn"); }
        }
        // then learn from the new numbers, once per brand
        for (const cid of learnNext) await relearn(cid).catch((e) => log(cid, `Learning failed: ${e.message}`, "warn"));
        learnNext.clear();
      }
    } finally { ticking = false; }
  };

  // After a restart: carry on with what was being made (nothing is lost).
  app.resume = async () => {
    const root = path.join(dataDir, "plans");
    for (const p of existsSync(root) ? await fs.readdir(root) : []) {
      const pl = await loadPlan(p);
      if (!pl) continue;
      const clipsBusy = pl.items.filter((it) => it.clip && ["writing", "making"].includes(it.state));
      if (pl.status === "making" || clipsBusy.length) {
        for (const it of pl.items) if (!it.clip && (it.state === "writing" || it.state === "making")) { if (it.travel) { it.state = "failed"; it.error = "The server restarted while making it: upload the Timeline file again"; } else it.state = "idea"; }
        if (pl.status === "making") pl.progress = "Carrying on after a restart";
        await savePlan(pl);
        if (pl.status === "making") planQueue = planQueue.then(() => makePlan(pl.id)).catch(() => {});
        for (const it of clipsBusy) planQueue = planQueue.then(() => makeClip(pl.id, it.n)).catch(() => {});
        await log(pl.client, "Server restarted: carrying on with the videos that were being made", "info");
      } else if (pl.status === "planning") {
        const c = (await clients()).find((x) => x.id === pl.client);
        if (!c) continue;
        planQueue = planQueue.then(async () => {
          const fresh = await loadPlan(pl.id);
          try { if (!fresh.items.length) await planIdeas(fresh, c, fresh.days, fresh.start); fresh.status = "review-ideas"; fresh.progress = "Check the ideas, then press Make all videos"; }
          catch (err) { fresh.status = "failed"; fresh.error = String(err.message || err).slice(0, 300); }
          await savePlan(fresh);
        }).catch(() => {});
      }
    }
  };

  app.whenIdle = () => Promise.all([queue, planQueue, driveQueue]);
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
  const app = createApp({ dataDir });
  await app.ready;
  await app.resume();
  setInterval(() => app.tick().catch((e) => console.error("posting:", e.message)), 60_000);
  app.listen(port, "0.0.0.0", () => console.log(`ReelDesk on port ${port}${demoMode() ? " (DEMO: sample words, no AI)" : ""}`));
}
