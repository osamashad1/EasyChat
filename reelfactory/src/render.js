// Step 2: card in, 1080x1920 MP4 out, built for retention ("watch time") and sharing:
//   1 HOOK (0-2 s): one of 7 hook styles, flash + camera shake, emoji pop, open loop ("bonus at the end"), series badge
//   2 QUIZ: the word pops in, "guess the meaning" with a ticking 3-2-1 countdown (viewers stay to see if they were right)
//   3 REVEAL: flash + "ding", meaning pops, green tick
//   4 EXAMPLE: the word highlighted inside a real sentence
//   5 TIP: the bonus that was promised in the hook (closes the open loop)
//   6 ENGAGE: a comment question, follow + save, "replay" so the video loops
// Throughout: a progress bar, moving background (client B-roll, stock B-roll or animated brand gradient),
// varied transitions, and sound effects (whoosh, pop, tick, ding) synthesised here, so no music licence is needed.
// Text is laid out as HTML (correct Bangla shaping), cut out per line by Chromium, then animated by ffmpeg.
import { createRequire } from "node:module";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { packOf } from "./packs.js";
import { narration, sceneAudio, voiceProvider, duration } from "./voice.js";
import { FIT_SCRIPT } from "./qa.js";

const run = promisify(execFile);
const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const font = (pkg, file) => pathToFileURL(path.join(here, "..", "node_modules", "@fontsource", pkg, "files", file)).href;

const W = 1080, H = 1920, FADE = 0.4, FPS = 30;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Client branding. Everything is checked, because it ends up inside HTML and ffmpeg filters.
const HEX = /^#[0-9a-f]{6}$/i;
const LOOK_THEMES = ["midnight", "neon", "gold", "paper", "sunset", "pop", "aurora", "diagonal"];
export function cleanBrand(b = {}) {
  const pick = (v, d) => (HEX.test(String(v || "")) ? v : d);
  const logo = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(String(b.logo || "")) && b.logo.length < 1_500_000 ? b.logo : "";
  return {
    name: String(b.name || "Deutsch Shikhi").slice(0, 60),
    primary: pick(b.primary, "#0b5d3b"), secondary: pick(b.secondary, "#111827"), accent: pick(b.accent, "#ffce00"),
    contact: String(b.contact || "").slice(0, 70), cta: String(b.cta || "Follow · প্রতিদিন একটি নতুন শব্দ").slice(0, 60), logo,
    // the fixed design of each kind of video the brand changed (type id → theme), and how characters are drawn
    looks: Object.fromEntries(Object.entries(b.looks && typeof b.looks === "object" ? b.looks : {}).filter(([k, v]) => /^[a-z0-9_]{2,40}$/.test(k) && LOOK_THEMES.includes(v)).slice(0, 80)),
    toon: b.toon === "2d" ? "2d" : "3d",
    // AI-generated shots (top video models): when, which model, animate my photos, monthly limit in US$
    aiVideo: { mode: ["off", "gaps", "hook", "all"].includes(b.aiVideo?.mode) ? b.aiVideo.mode : "off", model: ["kling", "seedance", "hailuo", "veo", "wan"].includes(b.aiVideo?.model) ? b.aiVideo.model : "kling",
      animatePhotos: b.aiVideo?.animatePhotos !== false, keyframe: b.aiVideo?.keyframe !== false, budget: Math.max(0, Math.min(2000, Math.round(Number(b.aiVideo?.budget ?? 30)) || 0)) },
    // self-improve: the AI watches every finished video, scores it and remakes it with fixes until it reaches the target
    improve: { rounds: Math.max(0, Math.min(3, Math.round(Number(b.improve?.rounds ?? 2)))), target: Math.max(5, Math.min(10, Number(b.improve?.target ?? 8))) },
  };
}

// Wrap the learned word inside the example sentence so it can be highlighted.
export function highlight(sentence, word) {
  const s = esc(sentence);
  const core = String(word || "").replace(/^(der|die|das|the|a|an|to)\s+/i, "").split(/\s+/)[0].trim();
  if (core.length < 2) return s;
  const re = new RegExp(`(${esc(core).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[\\p{L}]*)`, "iu");
  return s.replace(re, "<mark>$1</mark>");
}

// Scene 4: a real-life scenario (place + 2-line chat) when the AI wrote one, else the example sentence.
function scenarioScene(c) {
  const sc = c.scenario, lines = Array.isArray(sc?.lines) ? sc.lines.slice(0, 2) : [];
  if (!lines.length) {
    return { d: 4.2, sfx: [[0.15, "pop"]], els: [["label", "উদাহরণ · Example", 0, "up"], ["ex", highlight(c.example ?? c.example_de, c.word), 0.15, "up"], ["exbn", esc(c.example_bn), 0.65, "up"],
      ...(c.example_en ? [["small", esc(c.example_en), 0.95, "up"]] : [])] };
  }
  const bubble = (l, side, delay) => [`bubble ${side}`, `<b class="who">${esc(l.who_bn)}</b><span class="say">${highlight(l.text, c.word)}</span><span class="tr">${esc(l.text_bn)}</span>`, delay, "up"];
  return { d: 5.2, sfx: [[0.05, "pop"], [0.4, "pop"], [1.6, "pop"]],
    els: [["place", esc(sc.place_bn || "📍 বাস্তব জীবনে"), 0.05, "pop"], bubble(lines[0], "left", 0.4), ...(lines[1] ? [bubble(lines[1], "right", 1.6)] : [])] };
}

// Seven hook styles. The AI picks one per reel and varies them; each has a fallback line.
export const HOOKS = {
  curiosity: "এই শব্দ না জানলে বিপদে পড়বেন",
  mistake: "অনেকেই এই শব্দ ভুল বলে",
  quiz: "৩ সেকেন্ডে বলুন তো, মানে কী?",
  pov: "POV: জার্মানিতে আপনার প্রথম দিন",
  versus: "এই দুটোর পার্থক্য জানেন?",
  challenge: "১০০% সঠিক বললে আপনি জিনিয়াস",
  story: "এই এক শব্দে আমার দিন বেঁচে গেল",
};

// A scene = base seconds + elements + effects.
// Element: [class, html, delay seconds, animation, optional [from,to] window].
// Animations: up (slide up + fade), drop (fall in), pop (zoom punch), bounce (pop then keeps bobbing), none.
// Effects: flash (white flash at start), shake (camera shake at start), sfx: [[local seconds, whoosh|pop|tick|ding]].
export function scenes(c, brandIn = {}, pack = packOf("de")) {
  const b = cleanBrand(typeof brandIn === "string" ? { name: brandIn } : brandIn);
  const word = esc(c.word), hook = c.hook_bn || HOOKS[c.hook_style] || pack.hook[0];
  const sub = c.hook_sub || "শেষে একটা বোনাস টিপ আছে";
  const question = c.question_bn || "কমেন্টে এই শব্দ দিয়ে একটা বাক্য লিখুন";
  return [
    { d: 2.3, flash: true, shake: true, sfx: [[0, "whoosh"], [0.08, "pop"], [0.5, "pop"]],
      els: [["emoji", esc(c.emoji || "🤔"), 0.5, "bounce"], ["hook", esc(hook), 0.05, "pop"], ["hooksub", esc(sub), 0.9, "up"]] },
    { d: 3.7, sfx: [[0.1, "pop"], [1.2, "tick"], [1.85, "tick"], [2.5, "tick"]],
      els: [["part", esc(c.part), 0, "up"], ["word", word, 0.1, "pop"], ["pron", `উচ্চারণ: ${esc(c.pron_bn)}`, 0.45, "up"], ["ask", "মানে কী? অনুমান করুন 👇", 0.8, "up"],
        ["count", "3", 1.2, "pop", [1.2, 1.85]], ["count", "2", 1.85, "pop", [1.85, 2.5]], ["count", "1", 2.5, "pop", [2.5, 3.7]]] },
    { d: 2.8, flash: true, sfx: [[0.02, "ding"], [0.05, "pop"]],
      els: [["word sm", word, 0, "none"], ["mean", esc(c.meaning_bn), 0.05, "pop"], ["small", esc(c.meaning_en), 0.4, "up"], ["tick", "✓ সঠিক উত্তর", 0.7, "pop"]] },
    scenarioScene(c),
    { d: 3.2, sfx: [[0.1, "pop"]],
      els: [["label", "🎁 বোনাস টিপ", 0, "pop"], ["tip", esc(c.tip_bn), 0.15, "up"]] },
    { d: 3.0, sfx: [[0.1, "pop"], [0.8, "pop"]],
      els: [["question", `💬 ${esc(question)}`, 0.05, "pop"], ["cta", esc(b.cta), 0.7, "drop"], ["small", "Save করুন · ↻ আবার দেখুন", 1.1, "up"]] },
  ].map((s) => ({ ...s, brand: b }));
}

// Any-topic videos (tips, steps, explainer, story, documentary): hook, one scene per beat, ending.
export function videoScenes(v, brandIn = {}) {
  const b = cleanBrand(typeof brandIn === "string" ? { name: brandIn } : brandIn);
  const beats = (Array.isArray(v.beats) ? v.beats : []).slice(0, 6);
  const fmt = v.format || "tips";
  const len = (t) => Math.min(5.2, 2.6 + String(t || "").length / 28);
  const beat = (x, i) => {
    const head = fmt === "documentary" ? ["year", esc(x.label), 0, "drop"]
      : fmt === "story" ? ["place", esc(x.label), 0, "pop"]
      : fmt === "explainer" ? ["label", `⚖️ ${esc(x.label)}`, 0, "pop"]
      : ["num", esc(x.label || `${i + 1}`), 0, "pop"];
    const quote = /^[„"“«]/.test(String(x.text || "").trim());
    return { d: len(x.text) + (x.sub ? 0.6 : 0), flash: i === 0, sfx: [[0.05, "pop"], [0.35, "pop"]],
      els: [head, [quote ? "bubble left btextq" : "btext", quote ? `<span class="say">${esc(x.text)}</span>` : esc(x.text), 0.25, "up"],
        ...(x.sub ? [["bsub", esc(x.sub), 0.7, "up"]] : [])] };
  };
  const src = (v.sources || []).slice(0, 2).map((x) => esc(x.title || x.url)).join(" · ");
  const end = [["question", `💬 ${esc(v.question_bn || "আপনার মতামত কমেন্টে লিখুন")}`, 0.05, "pop"], ["cta", esc(v.cta_bn || b.cta), 0.7, "drop"]];
  if (src) end.push(["srcline", `সূত্র: ${src}`, 1.0, "up"]);
  if (fmt === "explainer") end.push(["srcline", "আইনি পরামর্শ নয় · নিজের ক্ষেত্রে অফিসিয়াল পেজ দেখুন", 1.2, "up"]);
  return [
    { d: 2.4, flash: true, shake: true, sfx: [[0, "whoosh"], [0.08, "pop"], [0.5, "pop"]],
      els: [["emoji", esc(v.emoji || "👀"), 0.5, "bounce"], ["hook", esc(v.hook_bn || v.title), 0.05, "pop"], ...(v.hook_sub ? [["hooksub", esc(v.hook_sub), 0.9, "up"]] : [])] },
    ...beats.map(beat),
    { d: 3.2, sfx: [[0.1, "pop"], [0.8, "pop"]], els: end },
  ].map((x) => ({ ...x, brand: b }));
}

// What the narrator says per scene of an any-topic video.
export function videoNarration(v) {
  const L = v.lang === "en" ? "en" : "bn";
  return [[[L, v.hook_bn || v.title]], ...(v.beats || []).slice(0, 6).map((x) => [[L, x.say || x.text]]), [[L, v.question_bn || ""]]];
}

const FONTS = `@font-face{font-family:Inter;font-weight:400;src:url(${font("inter", "inter-latin-400-normal.woff2")})}
@font-face{font-family:Inter;font-weight:800;src:url(${font("inter", "inter-latin-800-normal.woff2")})}
@font-face{font-family:NotoBn;font-weight:400;src:url(${font("noto-sans-bengali", "noto-sans-bengali-bengali-400-normal.woff2")})}
@font-face{font-family:NotoBn;font-weight:700;src:url(${font("noto-sans-bengali", "noto-sans-bengali-bengali-700-normal.woff2")})}
*{box-sizing:border-box;margin:0}
html,body{width:${W}px;height:${H}px;background:transparent}`;

function page(scene) {
  const b = scene.brand;
  const body = scene.els.map(([cls, html]) => `<div class="el ${cls}">${html}</div>`).join("");
  return `<!doctype html><meta charset="utf-8"><style>${FONTS}
body{color:#fff;font-family:Inter,NotoBn,"Noto Color Emoji",sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:300px 80px 380px;gap:30px;position:relative}
.el{max-width:920px;text-shadow:0 4px 18px rgba(0,0,0,.5)}
.emoji{font:150px/1 "Noto Color Emoji",sans-serif;text-shadow:none}
.hook{font:700 94px/1.25 NotoBn,Inter,sans-serif;background:${b.accent};color:#111;padding:22px 40px;border-radius:26px;text-shadow:none;transform:rotate(-2deg)}
.hooksub{font:700 58px/1.3 NotoBn,Inter,sans-serif;background:rgba(0,0,0,.45);padding:12px 30px;border-radius:40px}
.word{font:800 150px/1.05 Inter,NotoBn,sans-serif;letter-spacing:-.02em;word-break:break-word}
.word.sm{font-size:92px;opacity:.85}
.part{font:400 42px Inter,sans-serif;opacity:.85;text-transform:uppercase;letter-spacing:.08em}
.pron{font:700 68px/1.3 NotoBn,sans-serif;background:${b.accent};color:#111;padding:16px 36px;border-radius:18px;text-shadow:none}
.ask{font:700 64px/1.3 NotoBn,"Noto Color Emoji",sans-serif}
.count{position:absolute;left:50%;bottom:420px;transform:translateX(-50%);font:800 240px/1 Inter,sans-serif;color:${b.accent};max-width:none}
.mean{font:700 120px/1.25 NotoBn,sans-serif;color:${b.accent}}
.small{font:400 52px/1.35 Inter,NotoBn,sans-serif}
.tick{font:700 56px NotoBn,Inter,sans-serif;background:#16a34a;padding:12px 30px;border-radius:40px;text-shadow:none}
.label{font:700 60px NotoBn,Inter,"Noto Color Emoji",sans-serif}
.ex{font:800 86px/1.22 Inter,sans-serif}
.ex mark{background:${b.accent};color:#111;padding:0 14px;border-radius:12px;text-shadow:none}
.exbn{font:700 68px/1.35 NotoBn,sans-serif;color:${b.accent}}
.tip{font:700 82px/1.4 NotoBn,sans-serif}
.place{font:700 64px/1.3 NotoBn,Inter,"Noto Color Emoji",sans-serif;background:rgba(0,0,0,.45);padding:14px 34px;border-radius:40px}
.bubble{display:flex;flex-direction:column;gap:8px;padding:26px 34px;border-radius:36px;max-width:860px;text-align:left;text-shadow:none}
.bubble.left{align-self:flex-start;background:#fff;color:#111;border-bottom-left-radius:8px;margin-left:10px}
.bubble.right{align-self:flex-end;background:${b.accent};color:#111;border-bottom-right-radius:8px;margin-right:10px}
.bubble .who{font:700 40px NotoBn,"Noto Color Emoji",sans-serif;opacity:.75}
.bubble .say{font:800 66px/1.2 Inter,sans-serif}
.bubble .say mark{background:#111;color:#fff;padding:0 12px;border-radius:10px}
.bubble .tr{font:700 46px/1.35 NotoBn,sans-serif;opacity:.8}
.question{font:700 70px/1.35 NotoBn,Inter,"Noto Color Emoji",sans-serif;background:#fff;color:#111;padding:30px 40px;border-radius:30px;text-shadow:none}
.num{font:800 64px/1 Inter,NotoBn,sans-serif;background:${b.accent};color:#111;padding:18px 40px;border-radius:50px;text-shadow:none}
.year{font:800 120px/1 Inter,NotoBn,sans-serif;color:${b.accent}}
.btext{font:700 84px/1.3 NotoBn,Inter,"Noto Color Emoji",sans-serif}
.btextq{align-self:center}.btextq .say{font:700 72px/1.3 NotoBn,Inter,sans-serif}
.bsub{font:700 54px/1.35 NotoBn,Inter,sans-serif;background:rgba(0,0,0,.45);padding:12px 30px;border-radius:30px}
.srcline{font:400 36px/1.35 Inter,NotoBn,sans-serif;opacity:.9;background:rgba(0,0,0,.45);padding:8px 22px;border-radius:20px}
.cta{font:700 52px NotoBn,Inter,sans-serif;background:${b.accent};color:#111;padding:22px 44px;border-radius:50px;text-shadow:none}
</style><body>${body}</body>`;
}

// Static layer for every scene: logo, series badge, client name/contact.
function framePage(b, badge) {
  return `<!doctype html><meta charset="utf-8"><style>${FONTS}
.logo{position:absolute;top:80px;left:50%;transform:translateX(-50%);max-height:150px;max-width:420px;object-fit:contain;background:#fff;border-radius:22px;padding:14px 22px}
.badge{position:absolute;top:${b.logo ? 250 : 80}px;left:50%;transform:translateX(-50%);font:800 44px/1.2 Inter,NotoBn,sans-serif;background:#e11d48;color:#fff;padding:10px 28px;border-radius:40px;white-space:nowrap}
.brand{position:absolute;bottom:110px;left:60px;right:60px;font:800 40px/1.3 Inter,NotoBn,sans-serif;color:#fff;text-align:center;text-shadow:0 3px 12px rgba(0,0,0,.6)}
</style><body>${b.logo ? `<img class="logo" src="${b.logo}" alt="">` : ""}${badge ? `<div class="badge">${esc(badge)}</div>` : ""}<div class="brand">${esc(b.name)}${b.contact ? ` · ${esc(b.contact)}` : ""}</div></body>`;
}

const ffColor = (hex, a) => `0x${hex.slice(1)}${a === undefined ? "" : `@${a}`}`;

// ffmpeg filter for one element. x,y = top-left of its box; cx,cy = its centre (pop/bounce scale around the centre).
export function elementFilter(inLabel, baseLabel, outLabel, { x, y, w, h, delay, anim, win }) {
  const D = delay.toFixed(2), dur = anim === "drop" ? 0.3 : anim === "pop" || anim === "bounce" ? 0.28 : 0.35;
  const k = `max(0\\,1-(t-${D})/${dur})`;
  const enable = win ? `between(t\\,${win[0]}\\,${win[1]})` : `gte(t\\,${D})`;
  const fade = anim === "none" && !win ? "" : `,fade=t=in:st=${D}:d=${win ? 0.1 : Math.min(dur, 0.2)}:alpha=1`;
  if (anim === "pop" || anim === "bounce") {
    const cx = x + Math.round(w / 2), cy = y + Math.round(h / 2);
    const bob = anim === "bounce" ? `+14*sin((t-${D})*7)*gte(t\\,${D})` : "";
    return `[${inLabel}]format=rgba,scale=w='trunc(iw*(1+0.45*pow(${k}\\,2))/2)*2':h=-2:eval=frame${fade}[e_${outLabel}];` +
      `[${baseLabel}][e_${outLabel}]overlay=x='${cx}-w/2':y='${cy}-h/2${bob}':enable='${enable}':eval=frame[${outLabel}]`;
  }
  const yExpr = anim === "up" ? `${y}+60*pow(${k}\\,2)` : anim === "drop" ? `${y}-90*pow(${k}\\,2)` : `${y}`;
  return `[${inLabel}]format=rgba${fade}[e_${outLabel}];[${baseLabel}][e_${outLabel}]overlay=x=${x}:y='${yExpr}':enable='${enable}':eval=frame[${outLabel}]`;
}

// Sound effects, synthesised once and cached (no licence needed).
const SFX = {
  whoosh: "anoisesrc=d=0.45:c=pink:a=0.5:r=24000,highpass=f=400,lowpass=f=5000,afade=t=in:d=0.18,afade=t=out:st=0.18:d=0.27",
  pop: "aevalsrc='0.7*sin(2*PI*(500+3500*t)*t)*exp(-28*t)':s=24000:d=0.14",
  tick: "aevalsrc='0.6*sin(2*PI*1800*t)*exp(-60*t)':s=24000:d=0.07",
  ding: "aevalsrc='0.45*sin(2*PI*1320*t)*exp(-4*t)+0.3*sin(2*PI*1980*t)*exp(-5*t)':s=24000:d=0.9",
};
async function sfxFile(name) {
  const dir = path.join(os.tmpdir(), "reel-sfx"); await fs.mkdir(dir, { recursive: true });
  const f = path.join(dir, `${name}.wav`);
  if (!existsSync(f)) await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", SFX[name], "-ac", "1", f]);
  return f;
}

// Re-cut every clip so the result is new, not a copy: its own start point, a slow pan across a wider crop,
// a push-in, a slight speed change, the client's colour grade, vignette and film grain, then a brand tint.
const rnd = (key) => { let h = 2166136261; for (const ch of key) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 4294967296); };
export function footageLook(key, clipSeconds, sceneSeconds) {
  const r = rnd(key);
  const speed = [0.85, 0.92, 1, 1.08][Math.floor(r() * 4)];
  const maxStart = Math.max(0, clipSeconds - sceneSeconds * speed - 0.5);
  return {
    start: (r() * maxStart).toFixed(2), speed,
    panFrom: r(), panTo: r(), zoom: 1.12 + r() * 0.1,
    contrast: (1.04 + r() * 0.08).toFixed(3), saturation: (1.0 + r() * 0.2).toFixed(3),
    warm: (r() * 0.1 - 0.05).toFixed(3), grain: 4 + Math.floor(r() * 5), d: sceneSeconds,
  };
}
export function footageFilter(L, tint, accent, alpha = 0.45) {
  const cw = Math.round(W * L.zoom), ch = Math.round(H * L.zoom);
  const px = `(iw-${W})*(${L.panFrom.toFixed(3)}+(${(L.panTo - L.panFrom).toFixed(3)})*min(1\\,t/${L.d.toFixed(2)}))`;
  return `setpts=PTS/${L.speed},scale=${cw}:${ch}:force_original_aspect_ratio=increase,crop=${cw}:${ch},` +
    `crop=${W}:${H}:x='${px}':y='(ih-${H})/2',setsar=1,fps=${FPS},` +
    `eq=contrast=${L.contrast}:saturation=${L.saturation},colorbalance=rs=${L.warm}:bs=${(-L.warm).toFixed(3)},` +
    `vignette=PI/5,noise=alls=${L.grain}:allf=t,drawbox=x=0:y=0:w=iw:h=ih:color=${ffColor(tint, alpha)}:t=fill,format=yuv420p`;
}

export const TRANSITIONS = ["zoomin", "slideleft", "circleopen", "slideup", "fade"];

export async function renderReel(card, outFile, { brand, music, workDir, pack, voice = true, audioFiles = null, broll = null, badge = "", sfx = true, video = null, aiVoice = "" } = {}) {
  const { chromium } = require("playwright");
  const dir = workDir || (await fs.mkdtemp(path.join(path.dirname(outFile), ".frames-")));
  const pk = pack || packOf("de");
  const list = video ? videoScenes(video, brand) : scenes(card, brand, pk), b = list[0].brand;
  const key = video ? video.title || "video" : card.word;

  // 1. Voice decides how long each scene stays on screen.
  const audio = [];
  if (Array.isArray(audioFiles)) audioFiles.slice(0, list.length).forEach((a, i) => { audio[i] = a || null; });
  else if (voice && voiceProvider() !== "none") for (const [i, lines] of (video ? videoNarration(video) : narration(card, pk)).entries()) audio[i] = await sceneAudio(lines, path.join(dir, `a${i}.wav`), { voiceId: aiVoice });
  list.forEach((s, i) => { if (audio[i]) s.d = Math.max(s.d, audio[i].seconds + 0.5 + (i < list.length - 1 ? FADE : 0)); });
  if (!video) list[1].els.forEach((e) => { if (e[4] && e[1] === "1") e[4] = [e[4][0], list[1].d]; }); // last digit stays to the end

  // 2. Cut every text line out as a transparent PNG and remember where it sits.
  const browser = await chromium.launch();
  const layers = [], fit = { shrunk: 0, overflow: 0 };
  try {
    const p = await browser.newPage({ viewport: { width: W, height: H } });
    const fpath = path.join(dir, "frame.html");
    await fs.writeFile(fpath, framePage(b, String(badge || "").slice(0, 40)));
    await p.goto(pathToFileURL(fpath).href); await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(dir, "frame.png"), omitBackground: true });
    await p.setContent(`<style>html,body{margin:0;background:transparent}</style><div style="width:560px;height:560px;border-radius:50%;background:${b.accent};opacity:.18"></div>`);
    await p.locator("div").screenshot({ path: path.join(dir, "dot.png"), omitBackground: true });
    for (const [i, s] of list.entries()) {
      const html = path.join(dir, `s${i}.html`);
      await fs.writeFile(html, page(s));
      await p.goto(pathToFileURL(html).href); await p.evaluate(() => document.fonts.ready);
      { const r = await p.evaluate(FIT_SCRIPT); fit.shrunk += r.shrunk; fit.overflow += r.overflow; }
      layers[i] = [];
      for (const [j, h] of (await p.$$(".el")).entries()) {
        const [, , delay, anim, win] = s.els[j];
        // countdown digits share one spot: show only this one while it is captured
        if (win) await p.evaluate((n) => document.querySelectorAll(".el").forEach((e, m) => { if (e.classList.contains("count")) e.style.visibility = m === n ? "visible" : "hidden"; }), j);
        const box = await h.boundingBox();
        const file = path.join(dir, `s${i}e${j}.png`);
        await h.screenshot({ path: file, omitBackground: true });
        layers[i].push({ file, x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height), delay, anim, win });
      }
    }
  } finally { await browser.close(); }

  // 3. Per scene: moving background + tint + animated lines + frame (+ flash, shake). Then transitions and progress bar.
  const args = ["-y"], f = [];
  let input = 0;
  // Footage: one file for the whole reel, or one per scene (different clips keep it lively).
  const perScene = Array.isArray(broll) ? broll : list.map(() => broll || null);
  const infos = {};
  for (const fpath of new Set(perScene.filter(Boolean))) infos[fpath] = await duration(fpath).catch(() => 0);
  const sceneOut = [];
  for (const [i, s] of list.entries()) {
    const d = s.d.toFixed(3), tint = i % 2 ? b.secondary : b.primary;
    const clip = perScene[i], clipLen = clip ? infos[clip] : 0;
    if (clip && clipLen > 1) {
      const look = footageLook(`${key}|${i}`, clipLen, s.d);
      args.push("-ss", look.start, "-stream_loop", "-1", "-t", (s.d * look.speed + 0.5).toFixed(3), "-i", clip);
      f.push(`[${input++}:v]${footageFilter(look, tint, b.accent)}[bg${i}]`);
    } else {
      args.push("-f", "lavfi", "-t", d, "-i", `gradients=s=${W}x${H}:c0=${ffColor(tint)}:c1=${ffColor(i % 2 ? b.primary : b.secondary)}:x0=0:y0=0:x1=${W}:y1=${H}:speed=0.015:r=${FPS}:seed=${7 + i}`);
      args.push("-loop", "1", "-framerate", String(FPS), "-t", d, "-i", path.join(dir, "dot.png"));
      f.push(`[${input}:v]format=yuv420p,setsar=1[g${i}];[g${i}][${input + 1}:v]overlay=x='${W - 380}+70*sin(t*0.9)':y='${H - 430}+50*cos(t*0.7)':eval=frame[bg${i}]`);
      input += 2;
    }
    let base = `bg${i}`;
    for (const [j, L] of layers[i].entries()) {
      args.push("-loop", "1", "-framerate", String(FPS), "-t", d, "-i", L.file);
      const out = `s${i}l${j}`;
      f.push(elementFilter(`${input++}:v`, base, out, L));
      base = out;
    }
    args.push("-loop", "1", "-framerate", String(FPS), "-t", d, "-i", path.join(dir, "frame.png"));
    const shake = s.shake ? `,crop=w=iw-28:h=ih-28:x='14+12*sin(t*55)*max(0\\,1-t/0.4)':y='14+10*cos(t*47)*max(0\\,1-t/0.4)',scale=${W}:${H}` : "";
    const flash = s.flash ? `,drawbox=x=0:y=0:w=iw:h=ih:color=white@0.8:t=fill:enable='lt(t\\,0.08)'` : "";
    f.push(`[${base}][${input++}:v]overlay=0:0${shake}${flash},trim=duration=${d},setpts=PTS-STARTPTS,fps=${FPS},format=yuv420p,setsar=1[sc${i}]`);
    sceneOut.push(`sc${i}`);
  }
  let last = sceneOut[0], offset = 0;
  const starts = [0];
  for (let i = 1; i < list.length; i++) {
    offset += list[i - 1].d - FADE; starts.push(offset);
    f.push(`[${last}][${sceneOut[i]}]xfade=transition=${TRANSITIONS[(i - 1) % TRANSITIONS.length]}:duration=${FADE}:offset=${offset.toFixed(3)}[x${i}]`);
    last = `x${i}`;
  }
  const total = list.reduce((t, s) => t + s.d, 0) - FADE * (list.length - 1);
  f.push(`[${last}]drawbox=x=0:y=0:w='iw*min(1\\,t/${total.toFixed(3)})':h=16:color=${ffColor(b.accent)}:t=fill[vout]`);

  // 4. Sound: voice padded to each scene's time on screen + sound effects + optional music bed.
  const segs = list.map((s, i) => (i < list.length - 1 ? s.d - FADE : s.d));
  segs.forEach((seg, i) => {
    if (audio[i]) { args.push("-i", audio[i].file); f.push(`[${input++}:a]aresample=24000,aformat=channel_layouts=mono,apad,atrim=0:${seg.toFixed(3)}[n${i}]`); }
    else f.push(`anullsrc=r=24000:cl=mono,atrim=0:${seg.toFixed(3)}[n${i}]`);
  });
  f.push(`${segs.map((_, i) => `[n${i}]`).join("")}concat=n=${segs.length}:v=0:a=1[narr]`);
  const mix = ["[narr]"];
  if (sfx) {
    const events = list.flatMap((s, i) => (s.sfx || []).map(([t, name]) => [starts[i] + t, name]))
      .concat(starts.slice(1).map((t) => [Math.max(0, t - 0.12), "whoosh"]))
      .filter(([t]) => t < total - 0.1);
    for (const [j, [t, name]] of events.entries()) {
      args.push("-i", await sfxFile(name));
      const vol = name === "whoosh" ? 0.35 : name === "ding" ? 0.5 : 0.4;
      f.push(`[${input++}:a]aformat=channel_layouts=mono,volume=${vol},adelay=${Math.round(t * 1000)}[fx${j}]`);
      mix.push(`[fx${j}]`);
    }
  }
  if (music) { args.push("-i", music); f.push(`[${input++}:a]aresample=24000,aformat=channel_layouts=mono,volume=${audio.some(Boolean) ? 0.12 : 0.5}[bed]`); mix.push("[bed]"); }
  f.push(mix.length > 1 ? `${mix.join("")}amix=inputs=${mix.length}:duration=first:normalize=0,alimiter=limit=0.95[aout]` : `[narr]anull[aout]`);

  const script = path.join(dir, "filter.txt");
  await fs.writeFile(script, f.join(";\n"));
  args.push("-filter_complex_script", script, "-map", "[vout]", "-map", "[aout]", "-t", total.toFixed(2),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-ac", "2", "-movflags", "+faststart", outFile);
  try { await run("ffmpeg", args, { maxBuffer: 1 << 25 }); }
  catch (err) { throw new Error("Video step failed: " + String(err.stderr || err.message).split("\n").filter(Boolean).slice(-3).join(" | ")); }
  if (!workDir) await fs.rm(dir, { recursive: true, force: true });
  return { file: outFile, seconds: Number(total.toFixed(1)), voiced: audio.some(Boolean), broll: perScene.filter(Boolean).length, scenes: list.length, fit };
}

// ---------------------------------------------------------------------------------------------
// Overlay styles (like popular info reels): one continuous background, a headline that stays,
// rows/callouts/UI cards that build up one by one (hard cuts, no fades), comment-keyword ending,
// small disclaimer, and word-by-word captions. Layouts:
//   stack  black label boxes with green/red value pills (tables, lists, "how much you keep")
//   side   white callout boxes on the right (talking head: "1 dead person ($10,000)")
//   card   one cream card filled line by line ("Tax Class 1 → €3,130 (Single)")
//   ui     motion-graphic cards: price card (crossed out), terminal, stat, stamp, caption pill
export const LAYOUTS = ["stack", "side", "card", "ui"];
const tone = (t) => (t === "good" ? "good" : t === "bad" ? "bad" : "plain");
const UI_KINDS = ["price", "terminal", "stamp", "stat", "caption"];
function rowHtml(r, layout, table = false) {
  const cells = (r.cells || []).slice(0, 3);
  const emo = r.emoji ? ` <span class="emo">${esc(r.emoji)}</span>` : "";
  if (layout === "card") return `<b>${esc(r.label)}</b>${cells.length ? ` → ${cells.map((c) => `<span class="v ${tone(c.tone)}">${esc(c.text)}</span>`).join(" ")}` : ""}${r.note ? ` <span class="note">(${esc(r.note)})</span>` : ""}${emo}`;
  if (layout === "side") return `${esc(r.label)}${emo}${cells.length ? `<span class="sv">(${esc(cells.map((c) => c.text).join(" · "))})</span>` : ""}`;
  if (layout === "ui") {
    const k = UI_KINDS.includes(r.kind) ? r.kind : "caption";
    if (k === "price") return `<div class="ui-h"><span class="ico">${esc(r.emoji || "🧾")}</span><span><b>${esc(r.label)}</b><small>${esc(r.note || "")}</small></span></div><div class="ui-p${r.struck ? " struck" : ""}">${esc(cells[0]?.text || "")}</div>`;
    if (k === "terminal") return `<div class="dots"><i></i><i></i><i></i><span>${esc(r.label)}</span></div>${(r.lines || []).slice(0, 5).map((l, i) => `<div class="tl"><em>${i ? "✓" : "❯"}</em> ${esc(l)}</div>`).join("")}`;
    if (k === "stat") return `<small>${esc(r.label)}</small><div class="ui-s ${tone(cells[0]?.tone)}">${esc(cells[0]?.text || "")}</div><small>${esc(r.note || "")}</small>`;
    return `${esc(r.label)}${emo}`;
  }
  // table cells have a fixed width: longer text gets a smaller font and may wrap
  const fit = (t, big) => { if (!table) return ""; const n = [...String(t)].length; return n <= (big ? 9 : 8) ? "" : n <= 13 ? ' style="font-size:38px"' : ' style="font-size:31px"'; };
  return `<span class="lab"${fit(r.label, true)}>${esc(r.label)}${emo}</span>${cells.map((c) => `<span class="cell ${tone(c.tone)}"${fit(c.text)}>${esc(c.text)}</span>`).join("")}`;
}
const rowClass = (r, layout) => (layout === "ui" ? `ui ui-${UI_KINDS.includes(r.kind) ? r.kind : "caption"}` : { stack: "row", side: "callout", card: "line" }[layout]);
const CTA_WORDS = { bn: (k) => `কমেন্ট করুন “${k}” 👇`, de: (k) => `Kommentiere „${k}“ 👇`, en: (k) => `Comment “${k}” 👇` };

export function overlayScenes(v, brandIn = {}) {
  const b = cleanBrand(typeof brandIn === "string" ? { name: brandIn } : brandIn);
  const layout = LAYOUTS.includes(v.layout) ? v.layout : "stack";
  const rows = (Array.isArray(v.rows) ? v.rows : []).slice(0, 8);
  const head = (anim, delay) => [`headline ${v.headline_style === "light" ? "light" : "dark"}`, esc(v.headline || v.title), delay, anim];
  const table = layout === "stack" && Array.isArray(v.columns) && v.columns.length;
  const cols = table ? `<span class="lab"></span>${v.columns.slice(0, 3).map((c) => `<span class="cell hd">${esc(c)}</span>`).join("")}` : "";
  const disc = v.disclaimer ? [["disc", esc(v.disclaimer), 0, "none"]] : [];
  const visible = (k) => (layout === "ui" ? rows.slice(Math.max(0, k - 3), k) : rows.slice(0, k));
  const base = (k, animLast) => {
    const els = [head("none", 0), ...(table ? [[`row cols t`, cols, 0, "none"]] : []), ...disc];
    const vis = visible(k);
    vis.forEach((r, j) => els.push([rowClass(r, layout) + (table ? " t" : ""), rowHtml(r, layout, table), animLast && j === vis.length - 1 ? 0.05 : 0, animLast && j === vis.length - 1 ? (layout === "side" || layout === "ui" ? "pop" : "up") : "none"]));
    return els;
  };
  const first = [head("pop", 0.05), ...(table ? [[`row cols t`, cols, 0.6, "pop"]] : []), ...disc.map((d) => [d[0], d[1], 0.8, "up"])];
  const ctaLine = v.cta_keyword ? (CTA_WORDS[v.lang] || CTA_WORDS.en)(esc(String(v.cta_keyword).toUpperCase())) : `💬 ${esc(v.question || "")}`;
  const out = [
    { d: 2.0, shake: true, sfx: [[0, "whoosh"], [0.08, "pop"]], els: first },
    ...rows.map((_, i) => ({ d: 1.6, sfx: [[0.05, "pop"]], els: base(i + 1, true) })),
    { d: 2.6, sfx: [[0.1, "pop"], [0.6, "ding"]], els: [...base(rows.length, false), ["ctakw", ctaLine, 0.1, "pop"]] },
  ].map((s) => ({ ...s, brand: b, overlay: layout, table }));
  return Object.assign(out, { cut: true, layout });
}

export function overlayNarration(v) {
  const L = ["en", "de"].includes(v.lang) ? v.lang : "bn";
  const rows = (v.rows || []).slice(0, 8);
  return [[[L, v.hook_say || v.headline || v.title]], ...rows.map((r) => [[L, r.say || r.label]]), [[L, v.cta_say || v.question || ""]]];
}

// Captions: words with times → chunks of up to 3 words.
export function evenWords(text, start, end) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const total = words.reduce((n, w) => n + w.length + 1, 0) || 1;
  let t = start;
  return words.map((w) => { const d = ((end - start) * (w.length + 1)) / total; const r = { w, s: t, e: t + d }; t += d; return r; });
}
export function captionChunks(words, max = 3) {
  const out = [];
  for (let i = 0; i < words.length;) {
    let n = Math.min(max, words.length - i);
    if (words.slice(i, i + n).join(" ").length > 22 && n > 1) n--;
    const part = words.slice(i, i + n);
    out.push({ text: part.map((x) => x.w).join(" "), s: part[0].s, e: part[part.length - 1].e });
    i += n;
  }
  return out.map((c, i) => ({ ...c, e: out[i + 1] ? out[i + 1].s : c.e + 0.25 }));
}

function overlayPage(scene, top) {
  const b = scene.brand;
  const body = scene.els.map(([cls, html]) => `<div class="el ${cls}">${html}</div>`).join("");
  const side = scene.overlay === "side";
  return `<!doctype html><meta charset="utf-8"><style>${FONTS}
body{font-family:Inter,NotoBn,"Noto Color Emoji",sans-serif;display:flex;flex-direction:column;align-items:${side ? "flex-end" : "flex-start"};gap:16px;padding:${top}px 44px 300px;position:relative}
.el{max-width:992px}
.headline{align-self:center;text-align:center;font:800 68px/1.2 Inter,NotoBn,"Noto Color Emoji",sans-serif;padding:22px 34px;border-radius:12px;margin-bottom:${side ? 200 : 24}px;max-width:1000px}
.headline.dark{background:#000;color:#fff}.headline.light{background:#fff;color:#111;border:4px solid #111}
.row{display:flex;flex-wrap:wrap;gap:12px;align-items:stretch}.row:not(.t){align-self:center;justify-content:center}.row:not(.t) .lab,.row:not(.t) .cell{font-size:60px;padding:16px 28px}
.lab{background:#000;color:#fff;font:italic 800 48px/1.2 Inter,NotoBn,"Noto Color Emoji",sans-serif;padding:12px 22px;border-radius:12px}
.cell{font:italic 800 46px/1.2 Inter,NotoBn,sans-serif;padding:12px 22px;border-radius:12px;color:#fff;text-align:center}
.good{background:#16a34a}.bad{background:#dc2626}.plain{background:#111}
.t{align-self:center}.t .lab{width:270px;text-align:center;white-space:normal;display:flex;align-items:center;justify-content:center}.t .cell{width:310px;white-space:normal;display:flex;align-items:center;justify-content:center}.lab{white-space:nowrap}
.cols .lab{background:transparent}.cell.hd{background:#000;font:70px/1.1 'Noto Color Emoji',sans-serif;padding:18px;border-radius:24px}
.emo{font-style:normal}
.callout{background:#fff;color:#111;border:4px solid #111;font:800 54px/1.2 Inter,NotoBn,"Noto Color Emoji",sans-serif;padding:20px 28px;border-radius:4px;text-align:center;max-width:600px;margin-bottom:6px}
.callout .sv{display:block}
.line{background:#fff8e7;color:#111;font:500 46px/1.35 Inter,NotoBn,"Noto Color Emoji",sans-serif;padding:8px 26px;width:992px;margin-top:-17px}
.line .v{background:none!important;padding:0}.line .v.good{color:#15803d;font-weight:800}.line .v.bad{color:#dc2626;font-weight:800}.line .v.plain{font-weight:800}.line .note{color:#555}
.ui{align-self:center;width:900px;border-radius:28px;box-shadow:0 6px 0 rgba(0,0,0,.12);margin-top:14px}
.ui-price,.ui-stat{background:#fff;color:#111;padding:36px 40px}
.ui-h{display:flex;gap:22px;align-items:center;font:800 50px/1.2 Inter,NotoBn,sans-serif}.ui-h small{display:block;font:400 34px Inter,NotoBn,sans-serif;color:#555}
.ico{font:60px "Noto Color Emoji",sans-serif;background:#fff1e6;border-radius:18px;padding:12px 16px}
.ui-p{font:800 130px/1 Inter,sans-serif;color:#9ca3af;position:relative;margin-top:26px;display:inline-block}
.ui-p.struck::after{content:"";position:absolute;left:-20px;right:-20px;top:46%;height:16px;background:#ea580c;border-radius:8px;transform:rotate(-9deg)}
.ui-terminal{background:#111827;color:#e5e7eb;padding:26px 34px 30px;font:500 38px/1.6 "DejaVu Sans Mono",monospace,NotoBn}
.ui-terminal em{font-style:normal;color:#22c55e}.dots{display:flex;gap:12px;align-items:center;margin-bottom:12px}.dots i{width:22px;height:22px;border-radius:50%;background:#ef4444}.dots i:nth-child(2){background:#f59e0b}.dots i:nth-child(3){background:#22c55e}.dots span{margin:0 auto;font-weight:700}
.ui-stat small{font:500 36px Inter,NotoBn,sans-serif;color:#555;display:block}.ui-s{font:800 130px/1.1 Inter,sans-serif;background:none!important}.ui-s.good{color:#16a34a}.ui-s.bad{color:#dc2626}
.ui-stamp{width:auto;border:8px solid #16a34a;color:#16a34a;background:rgba(220,252,231,.92);font:800 76px Inter,NotoBn,sans-serif;padding:10px 44px;transform:rotate(-6deg);box-shadow:none;border-radius:18px}
.ui-caption{width:auto;background:#1f2937;color:#fff;font:800 58px/1.25 Inter,NotoBn,"Noto Color Emoji",sans-serif;padding:24px 40px;text-align:center}
.ctakw{align-self:center;background:#fff;color:#111;font:800 64px/1.2 Inter,NotoBn,"Noto Color Emoji",sans-serif;padding:22px 40px;border-radius:16px;margin-top:24px;box-shadow:0 10px 30px rgba(0,0,0,.3)}
.disc{position:absolute;left:50%;transform:translateX(-50%);bottom:190px;width:max-content;max-width:960px;text-align:center;font:700 32px/1.3 Inter,NotoBn,sans-serif;color:#fff;background:rgba(0,0,0,.55);padding:8px 20px;border-radius:30px}
.cap{position:absolute;left:50px;right:50px;bottom:470px;text-align:center;font:900 74px/1.15 Inter,NotoBn,sans-serif;color:#fff;-webkit-text-stroke:3px #000;paint-order:stroke fill;text-shadow:0 6px 16px rgba(0,0,0,.6);max-width:none}
.cap b{color:${b.accent}}
</style><body>${body}</body>`;
}

// A light grid background for the UI-card style when there is no footage.
const gridPage = () => `<!doctype html><style>html,body{margin:0;width:${W}px;height:${H}px;background:#f4f4f5;background-image:linear-gradient(#e4e4e7 2px,transparent 2px),linear-gradient(90deg,#e4e4e7 2px,transparent 2px);background-size:60px 60px}</style>`;

// One layer on the global timeline: shown from s to e, with an entrance animation at s.
function layerFilter(inLabel, baseLabel, outLabel, { x, y, w, h, s, e, anim }) {
  // the entrance is computed on the layer's own clock (starts at 0), then the layer is moved to start at s
  const S = s.toFixed(3), dur = 0.28, k0 = `max(0\\,1-t/${dur})`, k = `max(0\\,1-(t-${S})/${dur})`;
  const fade = anim === "none" ? "" : `,fade=t=in:st=0:d=0.15:alpha=1`;
  const shift = `,setpts=PTS-STARTPTS+${S}/TB`;
  const en = `enable='between(t\\,${S}\\,${e.toFixed(3)})'`;
  if (anim === "pop") {
    const cx = x + Math.round(w / 2), cy = y + Math.round(h / 2);
    return `[${inLabel}]format=rgba,scale=w='trunc(iw*(1+0.35*pow(${k0}\\,2))/2)*2':h=-2:eval=frame${fade}${shift}[e_${outLabel}];[${baseLabel}][e_${outLabel}]overlay=x='${cx}-w/2':y='${cy}-h/2':${en}:eof_action=pass:eval=frame[${outLabel}]`;
  }
  const yE = anim === "up" ? `${y}+50*pow(${k}\\,2)` : `${y}`;
  return `[${inLabel}]format=rgba${fade}${shift}[e_${outLabel}];[${baseLabel}][e_${outLabel}]overlay=x=${x}:y='${yE}':${en}:eof_action=pass:eval=frame[${outLabel}]`;
}

// Talking head: the AI gives each row a time (row.at, seconds into the clip); scenes follow those times.
export function talkTimeline(v, clipSeconds) {
  const rows = (v.rows || []).slice(0, 8);
  const end = Math.max(3, clipSeconds);
  const ctaAt = Math.max(1.5, end - 3);
  const at = rows.map((r, i) => Math.min(ctaAt - 0.3, Math.max(0.6 + i * 0.4, Number(r.at) || (end * (i + 1)) / (rows.length + 2))));
  for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + 0.3);
  const starts = [0, ...at, ctaAt];
  return starts.map((s, i) => [s, i < starts.length - 1 ? starts[i + 1] : end]);
}

// Overlay-style reel. v = overlay video JSON; opts.clip = the user's own recording (talking head / screen recording):
// its sound is kept and words come from opts.words [{w,s,e}] (transcript). Otherwise narration is synthesised.
export async function renderOverlay(v, outFile, { brand, music, workDir, voice = true, broll = null, clip = null, words = null, sfx = true, audioFiles = null, aiVoice = "" } = {}) {
  const { chromium } = require("playwright");
  const dir = workDir || (await fs.mkdtemp(path.join(path.dirname(outFile), ".frames-")));
  const list = overlayScenes(v, brand), b = list[0].brand;
  const capsOn = v.captions !== false;

  // 1. Timing. Own clip: the clip decides. Faceless: each scene lasts as long as its narration.
  const audio = [];
  let windows, capWords = [];
  if (clip) {
    const len = await duration(clip);
    windows = talkTimeline(v, len);
    capWords = (words || []).filter((x) => x.e > x.s);
  } else {
    if (Array.isArray(audioFiles)) audioFiles.slice(0, list.length).forEach((a, i) => { audio[i] = a || null; });
    else if (voice && voiceProvider() !== "none") for (const [i, lines] of overlayNarration(v).entries()) if (lines[0][1]) audio[i] = await sceneAudio(lines, path.join(dir, `a${i}.wav`), { voiceId: aiVoice });
    list.forEach((s, i) => { if (audio[i]) s.d = Math.max(s.d, audio[i].seconds + 0.35); });
    let t = 0;
    windows = list.map((s) => { const w = [t, t + s.d]; t += s.d; return w; });
    // captions: spread each narration line over the time its voice speaks (not the CTA scene: it has its own text)
    // (own voiceover: the words that were really said, at the moment they were said)
    overlayNarration(v).forEach((lines, i) => {
      if (!audio[i] || i >= list.length - 1) return;
      if (audio[i].words?.length) capWords.push(...audio[i].words.map((w) => ({ w: w.w, s: windows[i][0] + w.s, e: windows[i][0] + w.e })));
      else capWords.push(...evenWords(lines[0][1], windows[i][0] + 0.1, windows[i][0] + 0.1 + audio[i].seconds));
    });
  }
  const total = windows[windows.length - 1][1];
  const chunks = capsOn ? captionChunks(capWords) : [];

  // 2. Cut out each element; an element that stays in the same place in the next scene is one layer.
  const browser = await chromium.launch();
  const layers = [];
  const top = 150, fit = { shrunk: 0, overflow: 0 };
  try {
    const p = await browser.newPage({ viewport: { width: W, height: H } });
    const open = async (html, name) => { const f = path.join(dir, name); await fs.writeFile(f, html); await p.goto(pathToFileURL(f).href); await p.evaluate(() => document.fonts.ready); };
    const fitPage = async () => { const r = await p.evaluate(FIT_SCRIPT); fit.shrunk += r.shrunk; fit.overflow += r.overflow; };
    const live = new Map();
    for (const [i, s] of list.entries()) {
      await open(overlayPage(s, top), `o${i}.html`);
      await fitPage();
      const seen = new Set();
      for (const [j, h] of (await p.$$(".el")).entries()) {
        const [cls, html, delay, anim] = s.els[j];
        const box = await h.boundingBox();
        const pos = { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height) };
        const id = `${cls}|${html}|${pos.x}|${pos.y}`;
        seen.add(id);
        if (live.has(id)) { live.get(id).e = windows[i][1]; continue; }
        const file = path.join(dir, `o${i}e${j}.png`);
        await p.evaluate((n) => document.querySelectorAll(".el").forEach((x, m) => { x.style.visibility = m === n ? "visible" : "hidden"; }), j);
        await h.screenshot({ path: file, omitBackground: true });
        const L = { file, ...pos, s: windows[i][0] + (anim === "none" ? 0 : delay), e: windows[i][1], anim };
        live.set(id, L); layers.push(L);
      }
      for (const id of [...live.keys()]) if (!seen.has(id)) live.delete(id);
    }
    for (const [i, c] of chunks.entries()) {
      const ws = c.text.split(" ");
      const html = ws.map((x, n) => (n === ws.length - 1 && ws.length > 1 ? `<b>${esc(x)}</b>` : esc(x))).join(" ");
      await open(overlayPage({ brand: b, overlay: "stack", els: [["cap", html, 0, "none"]] }, top), `c${i}.html`);
      const h = await p.$(".el"), box = await h.boundingBox();
      const file = path.join(dir, `c${i}.png`);
      await h.screenshot({ path: file, omitBackground: true });
      layers.push({ file, x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height), s: c.s, e: Math.min(c.e, total), anim: "none" });
    }
    if (!clip && !broll && list.layout === "ui") { await open(gridPage(), "grid.html"); await p.screenshot({ path: path.join(dir, "grid.png") }); }
  } finally { await browser.close(); }

  // 3. Background: own clip (kept as filmed, lightly darkened) or stock footage (light tint), one continuous shot.
  const args = ["-y"], f = [];
  let input = 0, clipAudio = false;
  const T = total.toFixed(3);
  if (clip) {
    args.push("-i", clip);
    f.push(`[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${FPS},eq=brightness=-0.03:contrast=1.05,format=yuv420p,trim=duration=${T},setpts=PTS-STARTPTS[bg]`);
    clipAudio = await hasAudio(clip);
    input = 1;
  } else if (broll) {
    const len = await duration(broll).catch(() => 0);
    const look = footageLook(`${v.title || v.headline}|bg`, len, total);
    args.push("-ss", look.start, "-stream_loop", "-1", "-t", (total * look.speed + 0.5).toFixed(3), "-i", broll);
    f.push(`[0:v]${footageFilter(look, "#000000", b.accent, 0.18)}[bg]`);
    input = 1;
  } else if (list.layout === "ui") {
    args.push("-loop", "1", "-framerate", String(FPS), "-t", T, "-i", path.join(dir, "grid.png"));
    f.push(`[0:v]format=yuv420p,setsar=1[bg]`); input = 1;
  } else {
    args.push("-f", "lavfi", "-t", T, "-i", `gradients=s=${W}x${H}:c0=${ffColor(b.primary)}:c1=${ffColor(b.secondary)}:x0=0:y0=0:x1=${W}:y1=${H}:speed=0.01:r=${FPS}:seed=3`);
    f.push(`[0:v]format=yuv420p,setsar=1[bg]`); input = 1;
  }
  let base = "bg";
  for (const [j, L] of layers.entries()) {
    args.push("-loop", "1", "-framerate", String(FPS), "-t", Math.max(0.1, L.e - L.s).toFixed(3), "-i", L.file);
    f.push(layerFilter(`${input++}:v`, base, `l${j}`, L));
    base = `l${j}`;
  }
  f.push(`[${base}]trim=duration=${T},setpts=PTS-STARTPTS,format=yuv420p[vout]`);

  // 4. Sound: the clip's own sound, or the narration lines placed at their scene start; plus pops and optional music.
  const mix = [];
  if (clip && clipAudio) { f.push(`[0:a]aresample=24000,aformat=channel_layouts=mono[voice]`); mix.push("[voice]"); }
  for (const [i, a] of audio.entries()) {
    if (!a) continue;
    args.push("-i", a.file);
    f.push(`[${input++}:a]aresample=24000,aformat=channel_layouts=mono,adelay=${Math.round(windows[i][0] * 1000)}[n${i}]`);
    mix.push(`[n${i}]`);
  }
  if (sfx) {
    const events = list.flatMap((s, i) => (s.sfx || []).map(([t, name]) => [windows[i][0] + t, name])).filter(([t]) => t < total - 0.1);
    for (const [j, [t, name]] of events.entries()) {
      args.push("-i", await sfxFile(name));
      f.push(`[${input++}:a]aformat=channel_layouts=mono,volume=${clip ? 0.25 : 0.35},adelay=${Math.round(t * 1000)}[fx${j}]`);
      mix.push(`[fx${j}]`);
    }
  }
  if (music) { args.push("-stream_loop", "-1", "-i", music); f.push(`[${input++}:a]aresample=24000,aformat=channel_layouts=mono,volume=${mix.length ? 0.1 : 0.45}[bed]`); mix.push("[bed]"); }
  f.push(`anullsrc=r=24000:cl=mono,atrim=0:${T}[sil]`);
  f.push(`[sil]${mix.join("")}amix=inputs=${mix.length + 1}:duration=first:normalize=0,alimiter=limit=0.95[aout]`);

  const script = path.join(dir, "filter.txt");
  await fs.writeFile(script, f.join(";\n"));
  args.push("-filter_complex_script", script, "-map", "[vout]", "-map", "[aout]", "-t", T,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-ac", "2", "-movflags", "+faststart", outFile);
  if (process.env.REEL_DEBUG) await fs.writeFile(path.join(dir, "args.json"), JSON.stringify(args));
  try { await run("ffmpeg", args, { maxBuffer: 1 << 25 }); }
  catch (err) { throw new Error("Video step failed: " + String(err.stderr || err.message).split("\n").filter(Boolean).slice(-3).join(" | ")); }
  if (!workDir) await fs.rm(dir, { recursive: true, force: true });
  return { file: outFile, seconds: Number(total.toFixed(1)), voiced: audio.some(Boolean) || clipAudio, scenes: list.length, captions: chunks.length, fit };
}

export async function hasAudio(file) {
  try { const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file]); return stdout.trim().length > 0; }
  catch { return false; }
}
