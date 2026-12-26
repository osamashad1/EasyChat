// System check: is every part of the harness working? Each check says ok / warn / off / fail and how to fix it.
// Live checks call each service once (cheap, read-only): no video is posted.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import Anthropic from "@anthropic-ai/sdk";
import { demoMode } from "./content.js";
import { voiceProvider, elevenQuota, voiceFallbacks, backupProviders } from "./voice.js";
import { transcribeProvider } from "./transcribe.js";
import { GRAPH, ok } from "./publish.js";
import { telegramReady, checkBot } from "./notify.js";

const run = promisify(execFile);
const require = createRequire(import.meta.url);
const row = (id, label, state, detail, fix = "") => ({ id, label, state, detail, fix });
const short = (e) => String(e?.message || e).slice(0, 160);

export async function systemCheck({ dataDir, client = null, publicUrl = "", fetchImpl = fetch, live = true, knowledge = null } = {}) {
  const out = [];
  const add = async (fn) => { try { out.push(await fn()); } catch (e) { out.push(row("x", "Check", "fail", short(e))); } };

  await add(async () => {
    try { const { stdout } = await run("ffmpeg", ["-version"]); return row("ffmpeg", "Video engine (ffmpeg)", "ok", stdout.split("\n")[0].slice(0, 60)); }
    catch { return row("ffmpeg", "Video engine (ffmpeg)", "fail", "ffmpeg is missing", "Use the Docker setup (it installs ffmpeg) or: apt install ffmpeg"); }
  });
  await add(async () => {
    try { const { chromium } = require("playwright"); const b = await chromium.launch(); await b.close(); return row("browser", "Text renderer (Chromium)", "ok", "starts"); }
    catch (e) { return row("browser", "Text renderer (Chromium)", "fail", short(e), "Use the Docker setup, or run: npx playwright install chromium"); }
  });
  await add(async () => {
    const s = await fs.statfs(dataDir).catch(() => null);
    if (!s) return row("disk", "Free disk space", "warn", "unknown");
    const gb = (s.bavail * s.bsize) / 1e9;
    return row("disk", "Free disk space", gb < 2 ? "fail" : gb < 8 ? "warn" : "ok", `${gb.toFixed(1)} GB free`, gb < 8 ? "Delete old plans (Download ZIP first) or get a bigger disk" : "");
  });
  await add(async () => {
    if (demoMode()) return row("ai", "AI writer (Claude)", "off", "No key: sample scripts only", "Add ANTHROPIC_API_KEY in .env (console.anthropic.com), then restart");
    if (!live) return row("ai", "AI writer (Claude)", "ok", "key set");
    try { await new Anthropic().models.list({ limit: 1 }); return row("ai", "AI writer (Claude)", "ok", "key works"); }
    catch (e) { return row("ai", "AI writer (Claude)", "fail", short(e), "Check ANTHROPIC_API_KEY and your credit balance"); }
  });
  await add(async () => {
    const v = voiceProvider();
    if (v === "none") return row("voice", "AI voice", "off", "No voice", "Add an ElevenLabs key on Settings → Keys for natural Bangla/German/English voices");
    if (v === "espeak") return row("voice", "AI voice", "warn", "Robotic test voice (espeak)", "Add an ElevenLabs key on Settings → Keys for natural voices");
    if (v === "elevenlabs") {
      if (!live) return row("voice", "AI voice", "ok", "ElevenLabs");
      try {
        const q = await elevenQuota({ fetchImpl });
        const left = q.limit ? q.limit - q.used : 0;
        return left < 2000 ? row("voice", "AI voice", "warn", `ElevenLabs ${q.tier}: only ${left} characters left this month`, "One reel needs about 400–700 characters. Top up or upgrade at elevenlabs.io")
          : row("voice", "AI voice", "ok", `ElevenLabs ${q.tier}: ${left.toLocaleString("en")} characters left (≈ ${Math.floor(left / 600)} reels)`);
      } catch (e) { return row("voice", "AI voice", "fail", `ElevenLabs: ${short(e)}`, "Check the ElevenLabs key on Settings → Keys"); }
    }
    if (v === "azure" && live) {
      const r = await fetchImpl(`https://${process.env.AZURE_SPEECH_REGION}.api.cognitive.microsoft.com/sts/v1.0/issueToken`, { method: "POST", headers: { "Ocp-Apim-Subscription-Key": process.env.AZURE_SPEECH_KEY, "content-length": "0" } });
      return r.ok ? row("voice", "AI voice", "ok", "Azure key works") : row("voice", "AI voice", "fail", `Azure answered ${r.status}`, "Check AZURE_SPEECH_KEY and AZURE_SPEECH_REGION (e.g. westeurope)");
    }
    return row("voice", "AI voice", "ok", v);
  });
  // self-repair: is there a backup voice, and did it have to step in?
  await add(async () => {
    const v = voiceProvider();
    if (v === "none" || v === "espeak") return row("repair", "Self-repair", "ok", "Failed videos are tried again 3 times; after 2 failures a heavy style switches to the simplest one");
    const backup = backupProviders(v);
    if (voiceFallbacks.count) return row("repair", "Self-repair", "warn", `The backup voice stepped in ${voiceFallbacks.count}× since the last restart: ${voiceFallbacks.last}`, "Check the main voice (credit, key)");
    return backup.length ? row("repair", "Self-repair", "ok", `Backup voice ready (${backup.join(", ")}); failed videos are tried again and simplified when needed`)
      : row("repair", "Self-repair", "warn", "No backup voice: if the main voice fails, that video waits", "Install espeak-ng on the server (deploy/setup.sh does it) or add an Azure key");
  });
  await add(async () => {
    const p = await transcribeProvider();
    return p === "typed" ? row("stt", "Speech-to-text (own clips)", "warn", "Only typed text", "Set WHISPER=1 (free, on the server) or add AZURE_SPEECH_KEY")
      : row("stt", "Speech-to-text (own clips)", "ok", p === "azure" ? "Azure" : "faster-whisper on the server");
  });
  await add(async () => {
    const keys = [process.env.PEXELS_API_KEY && "Pexels", process.env.PIXABAY_API_KEY && "Pixabay"].filter(Boolean);
    if (!keys.length) return row("footage", "Free stock footage", "warn", "No key: your own clips or animated backgrounds", "Add PEXELS_API_KEY (free at pexels.com/api) for real footage behind the text");
    if (live && process.env.PEXELS_API_KEY) {
      const r = await fetchImpl("https://api.pexels.com/videos/search?query=city&per_page=1", { headers: { authorization: process.env.PEXELS_API_KEY } });
      if (!r.ok) return row("footage", "Free stock footage", "fail", `Pexels answered ${r.status}`, "Check PEXELS_API_KEY");
    }
    return row("footage", "Free stock footage", "ok", keys.join(" + "));
  });
  await add(async () => {
    if (!publicUrl) return row("public", "Public address (for Instagram)", "warn", "PUBLIC_URL not set", "Set PUBLIC_URL=https://your-address in .env (setup.sh does this)");
    if (!live) return row("public", "Public address (for Instagram)", "ok", publicUrl);
    try { const r = await fetchImpl(`${publicUrl.replace(/\/$/, "")}/manifest.webmanifest`); return r.ok ? row("public", "Public address (for Instagram)", "ok", publicUrl) : row("public", "Public address (for Instagram)", "fail", `${publicUrl} answered ${r.status}`, "Check DOMAIN/PUBLIC_URL and that ports 80/443 are open"); }
    catch (e) { return row("public", "Public address (for Instagram)", "fail", `${publicUrl} can't be reached`, "Check DOMAIN/PUBLIC_URL and that ports 80/443 are open"); }
  });

  if (knowledge) await add(async () => {
    const k = knowledge, docs = k.files.filter((f) => f.kind === "doc" && f.state === "ok").length, media = k.files.filter((f) => f.library).length, bad = k.files.filter((f) => f.state === "failed").length;
    if (!k.link) return row("drive", "Google Drive source folder", "off", "No folder", "Google Drive sources page: paste a folder link so the AI uses your own files");
    if (k.status === "failed") return row("drive", "Google Drive source folder", "fail", k.error, "Share the folder as 'Anyone with the link can view'; for big files add GOOGLE_API_KEY");
    if (k.status === "syncing") return row("drive", "Google Drive source folder", "ok", "Reading the folder now");
    const detail = `${docs} documents (facts), ${media} clips/photos (footage)${bad ? `, ${bad} unreadable` : ""}${process.env.GOOGLE_API_KEY ? "" : " · no Google API key"}`;
    return row("drive", "Google Drive source folder", bad || !process.env.GOOGLE_API_KEY ? "warn" : "ok", detail, bad ? "Open the Google Drive sources page to see which files failed and why" : !process.env.GOOGLE_API_KEY ? "Add GOOGLE_API_KEY (free) to read subfolders and big files reliably" : "");
  });

  if (client) {
    const s = client.social || {};
    const plat = async (id, label, cfg, test, fix) => {
      if (!cfg) return row(id, label, "off", "Not connected", fix);
      if (!live) return row(id, label, "ok", "connected");
      try { return row(id, label, "ok", await test(cfg)); } catch (e) { return row(id, label, "fail", short(e), fix); }
    };
    await add(() => plat("youtube", "YouTube Shorts", s.youtube, async (c) => {
      const t = await ok(await fetchImpl("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, refresh_token: c.refreshToken, grant_type: "refresh_token" }) }), "YouTube login");
      const ch = await ok(await fetchImpl("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { authorization: `Bearer ${t.access_token}` } }), "YouTube channel");
      return `channel: ${ch.items?.[0]?.snippet?.title || "?"}`;
    }, "Accounts & alerts page: paste a new refresh token (it stops working if the Google app is in testing mode for over 7 days)"));
    await add(() => plat("facebook", "Facebook Reels", s.facebook, async (c) => {
      const p = await ok(await fetchImpl(`${GRAPH}/${c.pageId}?fields=name&access_token=${encodeURIComponent(c.pageToken)}`), "Facebook page");
      return `page: ${p.name}`;
    }, "Accounts & alerts page: paste a fresh long-lived Page token"));
    await add(() => plat("instagram", "Instagram Reels + comment replies", s.instagram, async (c) => {
      const p = await ok(await fetchImpl(`${GRAPH}/${c.igUserId}?fields=username&access_token=${encodeURIComponent(c.pageToken)}`), "Instagram account");
      return `@${p.username}`;
    }, "Accounts & alerts page: check the Instagram business account ID and Page token"));
    await add(async () => {
      const n = client.notify || {};
      if (!telegramReady(n)) return row("telegram", "Telegram alerts", "off", "Not set up", "Accounts & alerts page: make a bot with @BotFather and paste its token and your chat ID");
      if (!live) return row("telegram", "Telegram alerts", "ok", "set");
      try { return row("telegram", "Telegram alerts", "ok", `bot @${await checkBot(n, { fetchImpl })}`); } catch (e) { return row("telegram", "Telegram alerts", "fail", short(e), "Check the bot token; send /start to your bot once"); }
    });
  }
  const worst = out.some((x) => x.state === "fail") ? "fail" : out.some((x) => x.state === "warn" || x.state === "off") ? "warn" : "ok";
  return { state: worst, checks: out, at: new Date().toISOString() };
}
