// "Motion graphics" style: animated typography, glass cards, counters, lists and the brand's OWN footage
// placed in changing frames (full screen, app window, phone, circle, split, two-clip stack, photo card).
// Every frame of the graphics is drawn by Chromium (exact Bangla shaping) from one HTML timeline, then laid
// over the footage by ffmpeg. No two videos look the same: the theme, the frame of each scene, which clips,
// and which part of each clip all change, and the least-used clips are picked first.
import { createRequire } from "node:module";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { sceneAudio, voiceProvider, duration, characterVoice } from "./voice.js";
import { cleanBrand } from "./render.js";
import { storySceneHtml, castOf, CARTOON_CSS } from "./cartoon.js";

const run = promisify(execFile);
const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const font = (pkg, file) => pathToFileURL(path.join(here, "..", "node_modules", "@fontsource", pkg, "files", file)).href;
const W = 1080, H = 1920, FPS = 30;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Colour themes. bg = behind framed footage; grade = colour look given to the footage.
export const THEMES = {
  midnight: { bg: ["#070b1a", "#101a3d"], ink: "#ffffff", soft: "#aab4d4", hl: "#ff8a3d", hl2: "#ffd166", card: "rgba(18,26,58,.78)", line: "rgba(140,160,255,.25)", grade: "eq=contrast=1.08:saturation=1.05,colorbalance=bs=0.05:rs=-0.02", dark: true, grid: true },
  neon: { bg: ["#12052b", "#2a0d55"], ink: "#ffffff", soft: "#cbb8f0", hl: "#c6ff3d", hl2: "#7cf3ff", card: "rgba(40,16,80,.8)", line: "rgba(198,255,61,.28)", grade: "eq=contrast=1.1:saturation=1.15,colorbalance=bs=0.06:rs=0.03", dark: true, grid: false },
  gold: { bg: ["#0b0906", "#211a0d"], ink: "#fff8e6", soft: "#d8c9a0", hl: "#ffc53d", hl2: "#ffe7a3", card: "rgba(30,24,12,.85)", line: "rgba(255,197,61,.35)", grade: "eq=contrast=1.1:saturation=0.9,colorbalance=rs=0.06:bs=-0.05", dark: true, grid: false },
  paper: { bg: ["#f6f1e8", "#efe6d6"], ink: "#1d1a16", soft: "#6c6152", hl: "#c2561a", hl2: "#1f7a5a", card: "rgba(255,253,248,.94)", line: "rgba(120,100,70,.14)", grade: "eq=contrast=1.02:saturation=0.95,colorbalance=rs=0.04", dark: false, grid: true },
  sunset: { bg: ["#1a0b1e", "#4a1631"], ink: "#ffffff", soft: "#f3c6d3", hl: "#ff5d73", hl2: "#ffb547", card: "rgba(60,16,40,.78)", line: "rgba(255,93,115,.3)", grade: "eq=contrast=1.06:saturation=1.1,colorbalance=rs=0.07:bs=-0.03", dark: true, grid: false },
  // cartoon / sticker look: cream paper, dotted colour blobs, little shapes, thick dark borders with offset shadows
  pop: { bg: ["#fbf3e6", "#f7ecda"], ink: "#16161d", soft: "#4a4a58", hl: "#ff8a00", hl2: "#2f6bff", card: "#ffffff", line: "rgba(30,30,60,.14)", grade: "eq=contrast=1.05:saturation=1.12", dark: false, grid: false, deco: "pop", hlStyle: "box", brutal: true },
  // dark sky with soft aurora waves, glass windows
  aurora: { bg: ["#05040f", "#0d0a26"], ink: "#ffffff", soft: "#c4c0ef", hl: "#b36bff", hl2: "#5ad1ff", card: "rgba(34,28,84,.55)", line: "rgba(180,150,255,.4)", grade: "eq=contrast=1.08:saturation=1.05,colorbalance=bs=0.06", dark: true, grid: false, deco: "aurora" },
  // purple with a lighter diagonal panel and tilted lime labels
  diagonal: { bg: ["#25105f", "#3a1c8c"], ink: "#ffffff", soft: "#d6ccff", hl: "#c6ff3d", hl2: "#a58bff", card: "rgba(58,34,140,.88)", line: "rgba(255,255,255,.2)", grade: "eq=contrast=1.06:saturation=1.05,colorbalance=bs=0.05", dark: true, grid: false, deco: "diagonal", hlStyle: "box" },
};
THEMES.paper.hlStyle = "box";
THEMES.neon.hlStyle = "box";
// Topic looks: every kind of video gets its own colours and its own set of editing elements
// (keyword tapes, series header, karaoke pill captions, two-colour headlines, stars, glow curve, flat studio colour…),
// made from a small spec, so no two kinds of video share a template. Registered in THEMES as "x_<topic>".
const hsl = (h, sat, l) => { h = ((h % 360) + 360) % 360; sat /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = sat * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, "0"); return `#${f(0)}${f(8)}${f(4)}`; };
export function makeTheme({ hue = 220, accent = 40, mode = "dark", deco = "", cap = "", twoTone = false, chrome = false, grid = false, transition = "wipe" } = {}) {
  const h = hue, a = accent;
  const th = mode === "light" ? { bg: [hsl(h, 45, 96), hsl(h, 38, 89)], ink: hsl(h, 35, 11), soft: hsl(h, 18, 38), hl: hsl(a, 85, 44), hl2: hsl(a + 160, 70, 38), card: "rgba(255,255,255,.92)", line: `${hsl(h, 30, 40)}33`, dark: false, hlStyle: "box" }
    : mode === "solid" ? { bg: [hsl(h, 82, 56), hsl(h, 84, 51)], ink: "#141414", soft: hsl(h, 60, 20), hl: "#141414", hl2: "#ffffff", card: "rgba(255,255,255,.35)", line: "rgba(0,0,0,.18)", dark: false, hlStyle: "box" }
    : { bg: [hsl(h, 45, 4), hsl(h, 50, 13)], ink: "#ffffff", soft: hsl(h, 25, 76), hl: hsl(a, 92, 60), hl2: hsl(a + 25, 95, 75), card: `${hsl(h, 40, 12)}e0`, line: `${hsl(a, 90, 60)}55`, dark: true };
  return { ...th, grade: mode === "dark" ? "eq=contrast=1.08:saturation=0.95" : "eq=contrast=1.04:saturation=1.05", grid, deco, capStyle: cap, twoTone, chrome, transition, made: true };
}
export function topicTheme(topic, spec) {
  const key = `x_${topic}`;
  if (!THEMES[key]) { THEMES[key] = makeTheme(spec); THEME_INFO[key] = [`Own look for this kind`, THEMES[key].bg[1], THEMES[key].hl, THEMES[key].transition]; }
  return key;
}
export const PRO_LOOKS = [];
export const TRANSITION_KINDS = ["streak", "pixel", "wipe"];
// Where footage can sit. Each is a list of holes the graphics leave open.
export const FRAMES = {
  full: () => [{ x: 0, y: 0, w: W, h: H, r: 0 }],
  window: () => [{ x: 90, y: 560, w: 900, h: 760, r: 28 }],
  phone: () => [{ x: 300, y: 560, w: 480, h: 860, r: 56 }],
  circle: () => [{ x: 240, y: 580, w: 600, h: 600, r: 300 }],
  split: () => [{ x: 0, y: 0, w: W, h: 960, r: 0 }],
  duo: () => [{ x: 70, y: 560, w: 460, h: 720, r: 30 }, { x: 550, y: 660, w: 460, h: 720, r: 30 }],
  photo: () => [{ x: 170, y: 580, w: 740, h: 760, r: 6 }],
  app: () => [{ x: 126, y: 650, w: 828, h: 470, r: 18 }],
  plain: () => [],
  side: () => [{ x: 560, y: 420, w: 520, h: 1080, r: 0 }],
  grid4: () => [{ x: 70, y: 520, w: 460, h: 400, r: 18 }, { x: 550, y: 520, w: 460, h: 400, r: 18 }, { x: 70, y: 1010, w: 460, h: 400, r: 18 }, { x: 550, y: 1010, w: 460, h: 400, r: 18 }],
  // cartoon story framings: everything is drawn, no footage
  stage: () => [], feed: () => [], panel: () => [],
};
// Which frames suit which scene kind (first = most typical).
const FITS = {
  hook: ["full", "split", "window", "app"], frame: ["window", "phone", "circle", "photo", "duo", "app"], number: ["full", "split"],
  list: ["full", "split"], compare: ["split", "full"], quote: ["photo", "circle", "duo", "full"], cta: ["full", "circle", "phone"],
  search: ["full", "split"], app: ["app"], windows: ["full", "split"],
  locked: ["plain"], stat: ["plain"], wave: ["plain"], kinetic: ["side"], grid: ["grid4"],
  story: ["stage", "feed", "panel"],
};

const rnd = (key) => { let h = 2166136261; for (const ch of String(key)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 4294967296); };

// Decide the look of one video: theme + a frame per scene, never the same frame twice in a row,
// and (with `recent`) avoiding the theme and frame order of the last videos.
// Friendly names and colours of the themes (for the Brand look page), and the transition that belongs to each.
export const THEME_INFO = {
  midnight: ["Midnight blue", "#101a3d", "#ff8a3d", "streak"], neon: ["Neon purple", "#2a0d55", "#c6ff3d", "pixel"], gold: ["Black & gold", "#211a0d", "#ffc53d", "wipe"],
  paper: ["Paper (light)", "#f6f1e8", "#c2561a", "wipe"], sunset: ["Sunset", "#4a1631", "#ff5d73", "streak"], pop: ["Cartoon pop (light)", "#fbf3e6", "#ff8a00", "pixel"],
  aurora: ["Aurora glass", "#0d0a26", "#b36bff", "streak"], diagonal: ["Diagonal purple", "#3a1c8c", "#c6ff3d", "wipe"],
};
export function design(m, { seed = m.title || "", recent = [] } = {}) {
  const r = rnd(seed);
  const names = Object.keys(THEMES).filter((n) => !THEMES[n].made);
  const lastThemes = recent.map((x) => x.theme);
  let pool = names.filter((t) => !lastThemes.slice(-2).includes(t));
  if (!pool.length) pool = names;
  const theme = THEMES[m.theme] ? m.theme : pool[Math.floor(r() * pool.length)];
  const frames = [];
  for (const s of m.scenes) {
    const opts = m.cartoon && s.type !== "story" ? ["stage"] : FITS[s.type] || ["full", "window"];
    const fresh = opts.filter((o) => !frames.includes(o));
    const from = fresh.length ? fresh : opts.filter((o) => o !== frames[frames.length - 1]);
    let pick = (from.length ? from : opts)[Math.floor(r() * (from.length ? from : opts).length)];
    if (s.type === "story") {
      const prev = frames[frames.length - 1];
      pick = ["stage", "feed", "panel"].includes(prev) && r() < 0.65 ? prev : !frames.some((x) => x === "feed") && r() < 0.6 ? "feed" : pick;
    }
    frames.push(m.cartoon && s.type !== "story" ? "stage" : s.frame && FRAMES[s.frame] && (s.type === "story") === ["stage", "feed", "panel"].includes(s.frame) ? s.frame : pick);
  }
  const transition = TRANSITION_KINDS.includes(m.transition) ? m.transition : TRANSITION_KINDS[Math.floor(r() * TRANSITION_KINDS.length)];
  return { theme, frames, transition };
}

// Pick the footage for each hole: least used clips first, matching words in the clip's tag/description help,
// never the same clip twice in one video while others are left, and a fresh part of the clip each time.
export function pickClips(library, need, { seed = "", usage = {}, words = [], wanted = [] } = {}) {
  const r = rnd(seed + "|clips");
  const clips = library.filter((x) => x.file);
  if (!clips.length) return need.map(() => null);
  const score = (c, ws) => {
    const text = `${c.tag || ""} ${c.description || ""} ${(c.ai?.good_for || []).join(" ")}`.toLowerCase();
    const hit = ws.filter((w) => w.length > 3 && text.includes(w.toLowerCase())).length;
    // what the AI saw in the clip: burned-in text, a watermark or weak footage make it a later choice
    const weak = c.ai ? (c.ai.has_text ? 2 : 0) + (c.ai.watermark ? 2.5 : 0) + Math.max(0, 3 - (c.ai.quality || 3)) * 1.2 : 0;
    return (usage[c.name]?.n || 0) * 3 - hit * 2 + weak + r() * 1.5;
  };
  const used = new Set();
  return need.map((n, i) => {
    let pool = clips.filter((c) => !used.has(c.name));
    if (!pool.length) { used.clear(); pool = clips; }
    // the clip the script writer chose for this scene (it saw what the AI detected in every clip) wins
    const chosen = wanted[i] && pool.find((x) => x.name === wanted[i]);
    const c = chosen || pool.map((x) => [score(x, words[i] || []), x]).sort((a, b) => a[0] - b[0])[0][1];
    used.add(c.name);
    const u = usage[c.name] || { n: 0, at: [] };
    const len = c.seconds || 12;
    // start somewhere not used last time in this clip
    let start = 0;
    for (let k = 0; k < 6; k++) { start = Math.max(0, r() * Math.max(0, len - n - 0.3)); if (!u.at.some((a) => Math.abs(a - start) < n * 0.6)) break; }
    return { ...c, start: Number(start.toFixed(2)) };
  });
}

// Words of the narration, timed evenly over [s, e].
function spread(text, s, e) {
  const ws = String(text || "").split(/\s+/).filter(Boolean);
  const total = ws.reduce((t, w) => t + w.length + 2, 0) || 1;
  let t = s;
  return ws.map((w) => { const d = ((w.length + 2) / total) * (e - s); const x = { w, s: t, e: t + d }; t += d; return x; });
}
function chunks(words, max = 4) {
  const out = [];
  let cur = [];
  for (const w of words) { cur.push(w); if (cur.length >= max || /[.!?।,]$/.test(w.w)) { out.push(cur); cur = []; } }
  if (cur.length) out.push(cur);
  return out;
}
// how long a scene stays when there is no voice: enough to read it
function readTime(s) {
  if (s.type === "story") {
    const line = String(s.line?.text || ""), said = String(s.say || "").split(/\s+/).filter(Boolean).length;
    return Math.min(9, Math.max(3, line.length / 14 + 1.6, said * 0.34 + 1));
  }
  const text = [s.say, ...(s.lines || []), s.title, s.chip, ...(s.items || []), s.label, s.sub, s.text].filter(Boolean).join(" ");
  const n = text.split(/\s+/).filter(Boolean).length;
  const base = { hook: 3.2, number: 4.2, list: 3.2 + (s.items?.length || 0) * 1.1, compare: 5.5, cta: 4.2, search: 4.6, app: 4.2, windows: 4.8 }[s.type] || 3.6;
  return Math.min(9, Math.max(base, n * 0.32 + 1));
}

export const FONTS = `@font-face{font-family:Inter;font-weight:400;src:url(${font("inter", "inter-latin-400-normal.woff2")})}
@font-face{font-family:Inter;font-weight:800;src:url(${font("inter", "inter-latin-800-normal.woff2")})}
@font-face{font-family:Inter;font-weight:900;src:url(${font("inter", "inter-latin-900-normal.woff2")})}
@font-face{font-family:NotoBn;font-weight:400;src:url(${font("noto-sans-bengali", "noto-sans-bengali-bengali-400-normal.woff2")})}
@font-face{font-family:NotoBn;font-weight:800;src:url(${font("noto-sans-bengali", "noto-sans-bengali-bengali-800-normal.woff2")})}
@font-face{font-family:NotoBn;font-weight:900;src:url(${font("noto-sans-bengali", "noto-sans-bengali-bengali-900-normal.woff2")})}`;

// Mark the highlighted part of a line: <i>…</i>
export function hl(text, word) {
  const t = esc(text);
  if (!word) return t;
  const w = esc(word);
  return t.includes(w) ? t.replace(w, `<i>${w}</i>`) : t;
}

const CURSOR = `<svg width="64" height="64" viewBox="0 0 24 24"><path d="M4 2l15 9-7 1.5L9 20z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
function decoSvg(th, i, frame) {
  if (th.deco === "pop") {
    const blob = (cx, cy, r, c) => `<g><path d="M${cx - r},${cy} C${cx - r},${cy - r * 1.1} ${cx + r * 0.9},${cy - r * 1.2} ${cx + r},${cy - r * 0.1} C${cx + r * 1.1},${cy + r * 0.9} ${cx - r * 0.2},${cy + r * 1.2} ${cx - r},${cy}Z" fill="${c}"/><path d="M${cx - r},${cy} C${cx - r},${cy - r * 1.1} ${cx + r * 0.9},${cy - r * 1.2} ${cx + r},${cy - r * 0.1} C${cx + r * 1.1},${cy + r * 0.9} ${cx - r * 0.2},${cy + r * 1.2} ${cx - r},${cy}Z" fill="url(#d${i})"/></g>`;
    return `<rect width="${W}" height="${H}" fill="url(#e${i})"/>` + blob(1010, 260, 330, "#2f6bff") + blob(40, 1530, 360, "#ff5fa2") + blob(-40, 120, 170, "#ffd23f") + (frame === "split" ? "" : blob(1040, 1700, 200, "#ffd23f"));
  }
  if (th.deco === "aurora") {
    return `<g filter="url(#b${i})" opacity=".85"><ellipse cx="200" cy="260" rx="420" ry="150" fill="#8b3dff"/><ellipse cx="640" cy="200" rx="380" ry="120" fill="#2f7bff"/><ellipse cx="980" cy="330" rx="330" ry="140" fill="#ff4fd8"/><ellipse cx="500" cy="1700" rx="520" ry="160" fill="#3b2dbf"/></g>`;
  }
  if (th.deco === "stars") {
    const r = rnd(`stars${i}`);
    return `<g filter="url(#b${i})" opacity=".7"><ellipse cx="900" cy="1500" rx="520" ry="360" fill="${th.hl}" opacity=".6"/><ellipse cx="120" cy="400" rx="300" ry="220" fill="${th.hl2}" opacity=".4"/></g>` +
      Array.from({ length: 90 }, () => `<circle cx="${Math.round(r() * W)}" cy="${Math.round(r() * H)}" r="${(r() * 2.6 + 0.6).toFixed(1)}" fill="#fff" opacity="${(r() * 0.6 + 0.3).toFixed(2)}"/>`).join("");
  }
  if (th.deco === "curve") {
    return `<g filter="url(#b${i})" opacity=".55"><ellipse cx="980" cy="1250" rx="420" ry="260" fill="${th.hl}"/></g><path d="M-40,1560 C380,1540 700,1380 1140,1080" stroke="${th.hl2}" stroke-width="5" fill="none" opacity=".9"/><path d="M-40,1560 C380,1540 700,1380 1140,1080" stroke="${th.hl}" stroke-width="26" fill="none" opacity=".25"/>`;
  }
  if (th.deco === "ribbons") return `<g filter="url(#b${i})" opacity=".35"><ellipse cx="760" cy="1280" rx="460" ry="380" fill="${th.hl}"/></g>`;
  if (th.deco === "diagonal") {
    return `<path d="M${W * 0.58},0H${W}V${H}H${W * 0.18}Z" fill="rgba(255,255,255,.07)"/><path d="M${W * 0.62},0L${W * 0.22},${H}" stroke="rgba(255,255,255,.16)" stroke-width="3"/>`;
  }
  return "";
}
function shapesHtml(i, a, th) {
  const r = rnd(`shapes${i}`);
  const kinds = ["✕", "△", "□", "✦", "★", "○"];
  const colors = ["#2f6bff", "#ff5fa2", "#ff8a00", "#ffd23f", "#16161d"];
  const spots = [[60, 300], [960, 600], [80, 1180], [990, 1250], [500, 160], [140, 820], [930, 1480], [560, 1760]];
  return spots.map(([x, y], k) => a("shape", kinds[Math.floor(r() * kinds.length)], 0.2 + k * 0.08, "spinpop", `style="left:${x}px;top:${y}px;color:${colors[Math.floor(r() * colors.length)]}"`)).join("");
}

// The graphics of one scene. a(..) = an animated element: data-in = seconds after scene start, data-fx = animation.
// a headline in two colours: first line white, second line in the accent (lines, else title + sub)
function twoTone(s, a) {
  const lines = s.lines?.length ? s.lines : [s.title || ""];
  return lines.slice(0, 3).map((l, k) => a(`big tt l${k % 2}`, hl(l, s.hl), 0.15 + k * 0.3, k % 2 ? "blur" : "pop")).join("");
}
function sceneHtml(s, frame, holes, th, b, i) {
  const a = (cls, html, inn, fx = "up", extra = "") => `<div class="a ${cls}" data-in="${inn}" data-fx="${fx}" ${extra}>${html}</div>`;
  const framed = frame !== "full" && frame !== "split";
  const textTop = frame === "split" ? 1010 : frame === "full" ? (th.chrome ? 330 : 0) : frame === "app" ? 90 : frame === "plain" ? (th.chrome ? 380 : 160) : 120;
  const parts = [];
  // background with holes for the footage
  if (frame !== "full") {
    const holesPathX = holes.map((h) => `M${h.x + h.r},${h.y}h${h.w - 2 * h.r}a${h.r},${h.r} 0 0 1 ${h.r},${h.r}v${h.h - 2 * h.r}a${h.r},${h.r} 0 0 1 -${h.r},${h.r}h-${h.w - 2 * h.r}a${h.r},${h.r} 0 0 1 -${h.r},-${h.r}v-${h.h - 2 * h.r}a${h.r},${h.r} 0 0 1 ${h.r},-${h.r}z`).join("");
    const holesPath = holesPathX;
    const cut = `M0,0H${W}V${H}H0Z${holesPath}`;
    parts.push(`<svg class="bgsvg" width="${W}" height="${H}"><defs><linearGradient id="g${i}" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${th.bg[0]}"/><stop offset="1" stop-color="${th.bg[1]}"/></linearGradient>
      <pattern id="p${i}" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" fill="none" stroke="${th.line}" stroke-width="1.5"/></pattern>
      <pattern id="d${i}" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="3.2" fill="rgba(255,255,255,.55)"/></pattern>
      <pattern id="e${i}" width="30" height="30" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="2.2" fill="rgba(30,30,60,.12)"/></pattern>
      <clipPath id="k${i}"><path clip-rule="evenodd" d="${cut}"/></clipPath>
      <filter id="b${i}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="70"/></filter></defs>
      <path fill-rule="evenodd" fill="url(#g${i})" d="${cut}"/>${th.grid ? `<path fill-rule="evenodd" fill="url(#p${i})" d="${cut}"/>` : ""}
      <g clip-path="url(#k${i})">${decoSvg(th, i, frame)}${frame === "app" ? holes.map((h) => `<rect x="${h.x - 36}" y="${h.y - 86}" width="${h.w + 72}" height="${h.h + 330}" rx="30" fill="${th.card}"/>`).join("") : ""}</g></svg>`);
    if (!th.deco) parts.push(`<div class="glow" style="left:-200px;top:${frame === "split" ? 1100 : 120}px"></div><div class="glow g2" style="right:-260px;top:1380px"></div>`);
    if (th.deco === "pop") parts.push(shapesHtml(i, a, th));
    if (th.deco === "ribbons") {
      const kw = (b.keywords?.length ? b.keywords : ["SAVE", "SHARE", "FOLLOW", "LEARN"]).map((x) => esc(String(x).toUpperCase())).join(" • ");
      const tape = (top, rot, op) => `<div class="tape" style="top:${top}px;transform:rotate(${rot}deg);opacity:${op}">${(kw + " • ").repeat(6)}</div>`;
      parts.push(tape(560 + (i % 2) * 60, -12, 0.55), tape(1300 - (i % 2) * 40, 7, 0.35));
    }
    for (const [k, h] of holes.entries()) {
      const style = `left:${h.x}px;top:${h.y}px;width:${h.w}px;height:${h.h}px;border-radius:${h.r}px`;
      parts.push(a("hole", `<div class="shutter" style="border-radius:${h.r}px"></div>`, 0, "none", `style="${style}"`));
      if (frame === "window") parts.push(a("winbar", `<span></span><span></span><span></span><b>${esc(b.name)}</b>`, 0.1, "up", `style="left:${h.x}px;top:${h.y - 64}px;width:${h.w}px"`));
      if (frame === "phone") parts.push(`<div class="phone" style="left:${h.x - 16}px;top:${h.y - 16}px;width:${h.w + 32}px;height:${h.h + 32}px"><div class="notch"></div></div>`);
      if (frame === "photo") parts.push(`<div class="photo" style="left:${h.x - 26}px;top:${h.y - 26}px;width:${h.w + 52}px;height:${h.h + 130}px"></div>`);
      if (frame === "circle") parts.push(a("ring", "", 0.15, "spin", `style="left:${h.x - 22}px;top:${h.y - 22}px;width:${h.w + 44}px;height:${h.h + 44}px"`));
      if (frame === "duo") parts.push(a("tagchip", k ? "✓" : "✗", 0.4 + k * 0.3, "pop", `style="left:${h.x + h.w / 2 - 44}px;top:${h.y + h.h - 50}px;background:${k ? th.hl2 : "#ff4d5e"}"`));
      if (frame === "app") {
        parts.push(`<div class="appwin" style="left:${h.x - 36}px;top:${h.y - 86}px;width:${h.w + 72}px;height:${h.h + 330}px"><div class="appbar"><span></span><span></span><span></span><b>Editor</b></div></div>`);
        parts.push(a("appicon", b.logo ? `<img src="${b.logo}">` : "✦", 0.35, "pop", `style="left:${h.x + h.w - 30}px;top:${h.y - 120}px"`));
        parts.push(a("play", "▶", 0.25, "pop", `style="left:${h.x + h.w / 2 - 55}px;top:${h.y + h.h / 2 - 55}px" data-out="1.3"`));
        const rows = [[0.38, 0.27, 0.27], [0.2, 0.36, 0.34], [0.28, 0.2, 0.42]];
        rows.forEach((r, ri) => {
          let x = h.x + 4;
          r.forEach((wv, ci) => {
            const w = Math.round((h.w - 30) * wv);
            parts.push(a("tbar", "", 0.3 + ri * 0.18 + ci * 0.08, "grow", `style="left:${x}px;top:${h.y + h.h + 44 + ri * 62}px;width:${w}px;background:${ri === 1 ? th.hl : th.hl2}"`));
            x += w + 12;
          });
        });
      }
      if (s.badge && k === 0) parts.push(a("badge", esc(String(s.badge).slice(0, 3)), 0.3, "pop", `style="left:${h.x - 34}px;top:${h.y - 34}px"`));
      if (s.sticker && k === holes.length - 1) parts.push(a("sticker", esc(s.sticker), 0.55, "pop", `style="right:${Math.max(30, W - h.x - h.w - 40)}px;top:${h.y - 44}px"`));
    }
  } else {
    parts.push(`<div class="shade ${s.type}"></div>`);
    if (s.badge) parts.push(a("badge", esc(String(s.badge).slice(0, 3)), 0.3, "pop", 'style="left:60px;top:200px"'));
    if (s.sticker) parts.push(a("sticker", esc(s.sticker), 0.55, "pop", 'style="right:60px;top:220px"'));
  }
  const box = (html) => `<div class="box" style="top:${textTop}px;${frame === "split" ? `height:${H - textTop - 380}px` : frame === "full" || frame === "plain" ? `height:${1500 - textTop}px` : frame === "app" ? "height:390px" : "height:340px"}">${html}</div>`;
  const under = (html) => `<div class="box under" style="top:${(holes[0]?.y || 0) + (holes[0]?.h || 0) + (frame === "photo" ? 150 : frame === "duo" ? 160 : frame === "phone" ? 70 : frame === "app" ? 300 : 60)}px">${html}</div>`;
  const tag = s.tag ? a("pill", `<span class="dot"></span>${esc(s.tag)}`, 0.05, "down") : "";
  switch (s.type) {
    case "hook": {
      const lines = (s.lines || [s.text || ""]).map((l, k) => a(`big l${k % 2}`, hl(l, s.hl), 0.15 + k * 0.35, k % 2 ? "blur" : "pop")).join("");
      parts.push(frame === "full" || frame === "split" ? box(tag + lines) : box(tag + lines));
      break;
    }
    case "frame":
    case "quote": {
      parts.push(box(tag + a(framed ? "title sm" : "title", hl(s.title || "", s.hl), 0.15, "blur")));
      if (s.chip) parts.push(under(a("chip", esc(s.chip), 0.6, "up")));
      break;
    }
    case "number": {
      const val = Number(s.value) || 0;
      const card = a("numcard", `<small>${esc(s.label || "")}</small><div class="num"><span class="cnt" data-to="${val}" data-dec="${String(s.value).includes(".") ? 1 : 0}">0</span></div>`, 0.15, "pop");
      const pre = esc(s.prefix || ""), suf = esc(s.suffix || "");
      parts.push(box(tag + card.replace('<span class="cnt"', `<span class="pre">${pre}</span><span class="cnt"`).replace("</span></div>", `</span><span class="pre">${suf}</span></div>`) +
        (s.sub ? a("sub", hl(s.sub, s.hl), 0.9, "up") : "") + (s.note ? a("note", esc(s.note), 1.3, "fade") : "")));
      break;
    }
    case "list": {
      const items = (s.items || []).slice(0, 5).map((it, k) => a("item", `<b>${k + 1}</b><span>${esc(it)}</span>`, 0.6 + k * 0.9, k % 2 ? "right" : "left")).join("");
      parts.push(box(tag + a("title sm", hl(s.title || "", s.hl), 0.1, "blur") + `<div class="items">${items}</div>`));
      break;
    }
    case "compare": {
      const col = (c, k) => `<div class="col ${k ? "ok" : "bad"}"><h4>${k ? "✓" : "✗"} ${esc(c?.title || "")}</h4>${(c?.items || []).slice(0, 3).map((x) => `<p>${esc(x)}</p>`).join("")}</div>`;
      parts.push(box(a("title sm", hl(s.title || "", s.hl), 0.1, "blur") + `<div class="cols">${a("", col(s.left, 0), 0.5, "left")}${a("", col(s.right, 1), 1.1, "right")}</div>`));
      break;
    }
    case "cta": {
      const rest = (s.keyword ? a("kw", `💬 ${esc(s.keyword)}`, 0.6, "pop", 'data-pulse="1"') : "") + (s.sub ? a("sub", esc(s.sub), 1.0, "up") : "") +
        a("brand", `${b.logo ? `<img src="${b.logo}">` : ""}<span>${esc(b.name)}</span>`, 1.3, "up");
      if (framed) parts.push(box(tag + a("title sm", hl(s.text || "", s.keyword), 0.1, "blur")), under(`<div class="row">${rest}</div>`));
      else parts.push(box(tag + a("title", hl(s.text || "", s.keyword), 0.1, "blur") + rest));
      break;
    }
    case "search": {
      // a glass search bar: the words type in, the key word lands in a highlight box, a cursor clicks it
      const typed = String(s.text || s.title || "");
      const bar = `<div class="sbar"><span class="typed" data-text="${esc(typed)}" data-in="0.3" data-cps="16"></span>${s.hl ? a("sbox", esc(s.hl), 0.35 + typed.length / 16, "pop") : ""}${a("cursor", CURSOR, 0.45 + typed.length / 16, "cursor")}${a("ripple", "", 1.25 + typed.length / 16, "ripple")}</div>`;
      const card = s.items?.length || s.title ? a("gcard", `${s.title && s.title !== typed ? `<h3>${hl(s.title, s.hl)}</h3>` : ""}${(s.items || []).slice(0, 4).map((x) => `<p>${esc(x)}</p>`).join("")}${s.chip ? `<em>${esc(s.chip)}</em>` : ""}`, 1.5 + typed.length / 16, "up") : "";
      parts.push(box(tag + a("", bar, 0.1, "pop") + card));
      break;
    }
    case "app": {
      parts.push(box(tag + a("title sm", hl(s.title || "", s.hl), 0.15, "blur")));
      if (s.chip) parts.push(under(a("chip", esc(s.chip), 0.9, "up")));
      break;
    }
    case "windows": {
      // three glass browser windows with text lines drawing in, a label under each
      const items = (s.items || []).slice(0, 3);
      const wins = items.map((x, k) => a("gwin", `<div class="gdots"><span></span><span></span><span></span></div>${[0.82, 0.55, 0.75, 0.5].map((wv, li) => `<div class="a gline" data-in="${0.5 + k * 0.35 + li * 0.1}" data-fx="grow" style="width:${Math.round(wv * 100)}%"></div>`).join("")}<b>${esc(x)}</b>`, 0.3 + k * 0.35, "up")).join("");
      parts.push(box(tag + a("title sm", hl(s.title || "", s.hl), 0.1, "blur") + `<div class="gwins">${wins}</div>`));
      break;
    }
    case "locked": {
      // the open loop: the answer is promised but hidden ("? + ? + ? + ?  🔒 at the end")
      const n = Math.min(5, Math.max(2, (s.items || []).length || 4));
      const cards = Array.from({ length: n }, (_, k) => a("qcard", "?", 0.9 + k * 0.22, "pop") + (k < n - 1 ? a("qplus", "+", 1.0 + k * 0.22, "fade") : "")).join("");
      parts.push(box(tag + twoTone(s, a) + `<div class="qrow">${cards}</div>` + a("lock", `🔒 ${esc(s.sub || "at the end of the video")}`, 1.2 + n * 0.22, "up")));
      break;
    }
    case "stat": {
      // data hero: source label, a huge counting number, a glass card with rising bars, a highlighted line under it
      const val = Number(s.value) || 0;
      const bars = (s.bars || []).slice(0, 7), max = Math.max(1, ...bars.map((x) => Number(x.value) || 0));
      const chart = bars.length ? a("glass", `${s.label ? `<h5>${esc(s.label)}</h5>` : ""}<div class="bars">${bars.map((x, k) => `<div class="bcol"><div class="a bar" data-in="${0.9 + k * 0.12}" data-fx="rise" style="height:${Math.round(20 + 230 * (Number(x.value) || 0) / max)}px;${k === bars.length - 1 ? `background:${th.hl}` : ""}"></div><small>${esc(x.label || "")}</small></div>`).join("")}</div>`, 0.7, "right") : "";
      const big = a("statnum", `<span class="pre">${esc(s.prefix || "")}</span><span class="cnt" data-to="${val}" data-dec="${String(s.value).includes(".") ? 1 : 0}">0</span><span class="pre">${esc(s.suffix || "")}</span>`, 0.2, "pop");
      const sub = s.sub ? a("statsub", hl(s.sub, s.hl), 1.1, "up") : "";
      parts.push(`<div class="statbox">${s.source ? a("srcpill", esc(s.source), 0.05, "down") : ""}${big}${chart}${sub}${s.note ? a("note", esc(s.note), 1.5, "fade") : ""}</div>`);
      break;
    }
    case "wave": {
      const bars = Array.from({ length: 46 }, (_, k) => `<span class="wv" style="--k:${k}"></span>`).join("");
      parts.push(box(tag + twoTone(s, a) + a("wave", bars, 0.8, "fade", 'data-wave="1"') + (s.sub ? a("note", esc(s.sub), 1.3, "fade") : "")));
      break;
    }
    case "kinetic": {
      // words land one by one on the left, the product / footage on the right
      const ws = (s.words?.length ? s.words : String(s.title || s.say || "").split(/\s+/)).slice(0, 6);
      parts.push(`<div class="kin">${ws.map((w, k) => a("kword" + (w === s.hl ? " on" : ""), esc(w), 0.15 + k * 0.45, k % 2 ? "left" : "blur")).join("")}</div>`);
      break;
    }
    case "grid": {
      parts.push(`<div class="gridhead">${a("gtitle", `${b.logo ? `<img src="${b.logo}">` : "✦"}<span>${hl(s.title || "", s.hl)}</span>`, 0.1, "down")}</div>`);
      if (s.chip) parts.push(a("glabel", esc(s.chip), 0.6, "pop", `style="top:${(holes[0]?.y || 520) + (holes[0]?.h || 400) + 8}px"`));
      (s.items || []).slice(0, 4).forEach((x, k) => holes[k] && parts.push(a("gcap", esc(x), 0.5 + k * 0.2, "up", `style="left:${holes[k].x + 14}px;top:${holes[k].y + holes[k].h - 74}px;max-width:${holes[k].w - 28}px"`)));
      break;
    }
    default: parts.push(box(a("title", esc(s.title || s.text || ""), 0.1, "blur")));
  }
  return parts.join("");
}

export function motionPage(m, plan, th, b) {
  const cast = castOf(m);
  // keyword tapes + series name travel with the brand into every scene
  b = { ...b, keywords: (m.keywords || []).slice(0, 6), series: m.series || "" };
  const story = (p, i) => {
    const bg = p.frame === "panel" ? `<svg class="bgsvg" width="${W}" height="${H}"><defs><linearGradient id="g${i}" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${th.bg[0]}"/><stop offset="1" stop-color="${th.bg[1]}"/></linearGradient><pattern id="d${i}" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="3.2" fill="rgba(255,255,255,.55)"/></pattern><pattern id="e${i}" width="30" height="30" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="2.2" fill="rgba(30,30,60,.12)"/></pattern><filter id="b${i}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="70"/></filter></defs><rect width="${W}" height="${H}" fill="url(#g${i})"/>${decoSvg(th, i, "panel")}</svg>` : "";
    return bg + storySceneHtml(p.scene, p.frame, cast, { d3: m.toon !== "2d", dur: p.e - p.s, i, title: p.scene.title ? (p.scene.hl2 && p.scene.title.includes(p.scene.hl2) ? hl(p.scene.title, p.scene.hl).replace(esc(p.scene.hl2), `<em>${esc(p.scene.hl2)}</em>`) : hl(p.scene.title, p.scene.hl)) : "" });
  };
  // the ending of a cartoon story: the cast waves goodbye on the street, the ask on a card above
  const ids = Object.keys(cast);
  const toonEnd = (p, i) => {
    const s = p.scene, last = [...plan].reverse().find((x) => x.scene.type === "story")?.scene;
    const stage = { place: last?.place === "street" || !last ? "street" : last.place, chars: ids.slice(0, 2).map((id, k) => ({ id, pose: k ? "wave" : "hips", emotion: "happy" })) };
    const card = `<div class="a toonend" data-in="0.25" data-fx="pop"><div>${hl(s.text || s.title || "", s.keyword)}</div>${s.keyword ? `<span class="a kw" data-in="0.7" data-fx="pop" data-pulse="1">💬 ${esc(s.keyword)}</span>` : ""}${s.sub ? `<small>${esc(s.sub)}</small>` : ""}<b>${esc(b.name)}</b></div>`;
    return storySceneHtml(stage, "stage", cast, { d3: m.toon !== "2d", dur: p.e - p.s, i }) + card;
  };
  const sc = plan.map((p, i) => `<section class="scene${p.frame === "full" ? " onfoot" : ""}${p.scene.type === "story" ? " toonscene" : ""}" data-s="${p.s}" data-e="${p.e}">${p.scene.type === "story" ? story(p, i) : p.frame === "stage" ? toonEnd(p, i) : sceneHtml(p.scene, p.frame, p.holes, th, b, i)}</section>`).join("");
  const capTop = (p) => {
    const h = p.holes[0];
    if (!h) return 1560;
    if (p.frame === "full") return p.scene.type === "hook" || p.scene.type === "frame" || p.scene.type === "quote" ? 1330 : 1470;
    if (p.frame === "split") return 800;
    if (p.frame === "grid4" || p.frame === "side") return Math.min(1640, Math.max(...p.holes.map((x) => x.y + x.h)) + 40);
    return h.y + h.h - 170;
  };
  const all = plan.flatMap((p) => p.caps.map((c) => [c, capTop(p), p.e]));
  const caps = all.map(([c, top, end], k) => `<div class="cap" style="top:${top}px" data-s="${c[0].s}" data-e="${Math.min(c[c.length - 1].e + 0.15, all[k + 1]?.[0][0].s ?? 1e9, end)}">${c.map((w) => `<span data-s="${w.s}">${esc(w.w)}</span>`).join(" ")}</div>`).join("");
  const cuts = plan.slice(1).map((p) => p.s);
  // the series header: creator badge, the series name in two colours, a chapter line that fills up, chapter labels, a footer mark
  const series = String(m.series || m.title || "").trim(), sw = series.split(/\s+/), cut = Math.max(1, Math.ceil(sw.length / 2));
  const chapters = plan.map((p, k) => [p.s, p.e, p.scene.tag || (k === 0 ? "INTRO" : "")]);
  const chrome = th.chrome ? `<div id="chrome"><div class="cbadge">${b.logo ? `<img src="${b.logo}">` : `<span>${esc((b.name || "?").slice(0, 1))}</span>`}<b>${esc(String(b.name || "").toUpperCase())}</b></div>
    <div class="cseries"><div>${esc(sw.slice(0, cut).join(" "))}</div><div class="acc">${esc(sw.slice(cut).join(" "))}</div></div>
    <div class="cline"><div id="cfill"></div></div><div class="clabels"><span id="cleft">INTRO</span><span>${esc(String((m.keywords || [])[0] || b.name || "").toUpperCase())}</span></div>
    <div class="cfoot"><span>${esc(series.toUpperCase().slice(0, 34))}</span><span>${esc(String(b.name || "").toUpperCase())}</span></div></div>` : "";
  return `<!doctype html><meta charset="utf-8"><style>${FONTS}
*{box-sizing:border-box;margin:0}
html,body{width:${W}px;height:${H}px;background:transparent;overflow:hidden}
body{font-family:Inter,NotoBn,"Noto Color Emoji",sans-serif;color:${th.ink}}
.scene{position:absolute;inset:0;display:none}
.bgsvg{position:absolute;inset:0}
.glow{position:absolute;width:760px;height:760px;border-radius:50%;background:radial-gradient(circle,${th.hl}44,transparent 65%);filter:blur(10px)}
.glow.g2{background:radial-gradient(circle,${th.hl2}33,transparent 65%)}
.shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.55),rgba(0,0,0,.15) 35%,rgba(0,0,0,.25) 60%,rgba(0,0,0,.7))}
.shade.number,.shade.list,.shade.cta,.shade.compare{background:rgba(0,0,0,.55)}
.a{position:relative;will-change:transform,opacity}
.hole{position:absolute;overflow:hidden;box-shadow:0 0 0 3px ${th.line},0 30px 80px rgba(0,0,0,.5),0 0 60px ${th.hl}33}
.shutter{position:absolute;inset:0;background:${th.bg[1]}}
.winbar{position:absolute;height:64px;background:${th.card};border-radius:28px 28px 0 0;display:flex;align-items:center;gap:12px;padding:0 26px;border:2px solid ${th.line};border-bottom:0}
.winbar span{width:18px;height:18px;border-radius:50%;background:#ff5f57}.winbar span:nth-child(2){background:#febc2e}.winbar span:nth-child(3){background:#28c840}
.winbar b{margin-left:18px;font:800 26px Inter,NotoBn;color:${th.soft}}
.phone{position:absolute;border-radius:72px;border:16px solid #0d0d10;box-shadow:0 0 0 3px #3a3a44,0 40px 90px rgba(0,0,0,.6)}
.notch{position:absolute;left:50%;top:14px;width:150px;height:38px;margin-left:-75px;border-radius:20px;background:#0d0d10}
.photo{position:absolute;border:26px solid #fffdf7;border-bottom-width:130px;border-radius:10px;box-shadow:0 30px 70px rgba(0,0,0,.45)}
.ring{position:absolute;border-radius:50%;border:6px dashed ${th.hl};opacity:.8}
.tagchip{position:absolute;width:88px;height:88px;border-radius:50%;display:grid;place-items:center;font:900 50px Inter;color:#111}
.box{position:absolute;left:70px;right:70px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px;text-align:center}
.box.under{height:auto;justify-content:flex-start}.row{display:flex;flex-direction:column;align-items:center;gap:20px}.under .kw{font-size:60px;padding:16px 46px}.under .sub{font-size:44px}
.pill{display:inline-flex;align-items:center;gap:14px;font:800 28px Inter,NotoBn;letter-spacing:.12em;color:${th.soft};border:2px solid ${th.line};background:${th.card};padding:12px 28px;border-radius:60px;text-transform:uppercase}
.dot{width:14px;height:14px;border-radius:50%;background:${th.hl};box-shadow:0 0 16px ${th.hl}}
.big{font:900 84px/1.25 NotoBn,Inter,sans-serif;letter-spacing:-.01em;text-shadow:0 6px 30px rgba(0,0,0,.45)}
.title{font:900 84px/1.25 NotoBn,Inter,sans-serif;text-shadow:0 4px 24px rgba(0,0,0,.35)}
.title.sm{font-size:68px}
i{font-style:normal;color:${th.hl};text-shadow:0 0 26px ${th.hl}88,0 4px 18px rgba(0,0,0,.35)}
${th.hlStyle === "box" ? `i{display:inline-block;color:#16161d!important;background:${th.hl};padding:0 .2em;margin:0 .05em;border-radius:.16em;transform:rotate(-2.5deg);text-shadow:none!important;box-shadow:${th.brutal ? "6px 7px 0 #16161d;border:5px solid #16161d" : "0 8px 24px rgba(0,0,0,.35)"}}` : ""}
${th.brutal ? `.hole{box-shadow:0 0 0 8px #16161d,18px 20px 0 8px #16161d!important}.item,.chip,.numcard,.col,.pill{border:4px solid #16161d!important;box-shadow:6px 7px 0 #16161d!important}` : ""}
.chip{font:800 42px/1.3 NotoBn,Inter;background:${th.card};border:2px solid ${th.line};padding:18px 34px;border-radius:22px;max-width:940px}
.numcard{background:${th.card};border:3px solid ${th.hl}88;border-radius:36px;padding:34px 60px;box-shadow:0 0 70px ${th.hl}44,inset 0 0 40px ${th.hl}22}
.numcard small{display:block;font:800 32px NotoBn,Inter;letter-spacing:.1em;color:${th.soft};text-transform:uppercase}
.num{font:900 170px/1.1 Inter,NotoBn;color:${th.hl};text-shadow:0 0 40px ${th.hl}88}
.pre{font-size:.7em}
.sub{font:800 58px/1.3 NotoBn,Inter}
.note{font:400 30px NotoBn,Inter;color:${th.soft}}
.items{display:flex;flex-direction:column;gap:22px;width:100%}
.item{display:flex;align-items:center;gap:26px;text-align:left;background:${th.card};border:2px solid ${th.line};border-radius:28px;padding:22px 30px;font:800 46px/1.3 NotoBn,Inter}
.item b{flex:none;width:76px;height:76px;border-radius:22px;display:grid;place-items:center;background:${th.hl};color:${th.dark ? "#111" : "#fff"};font:900 42px Inter}
.cols{display:flex;gap:24px;width:100%}.cols>.a{flex:1}
.col{border-radius:28px;padding:30px;text-align:left;background:${th.card};border:3px solid #ff4d5e88;height:100%}
.col.ok{border-color:${th.hl2}}
.col h4{font:900 50px NotoBn,Inter;margin-bottom:18px}.col p{font:800 38px/1.35 NotoBn,Inter;margin:12px 0;color:${th.soft}}
.kw{font:900 80px Inter,NotoBn;color:#111;background:linear-gradient(90deg,${th.hl},${th.hl2});padding:22px 60px;border-radius:999px;box-shadow:0 0 60px ${th.hl}88}
.brand{display:flex;align-items:center;gap:18px;font:800 40px Inter,NotoBn;color:${th.soft}}.brand img{width:80px;height:80px;border-radius:20px;object-fit:cover}
.cap{position:absolute;left:60px;right:60px;top:1330px;text-align:center;font:900 58px/1.35 NotoBn,Inter,sans-serif;display:none;color:#fff;text-shadow:0 0 6px #000,0 4px 14px #000,0 0 2px #000}
.cap span{padding:2px 8px;border-radius:12px}
.cap span.on{color:#111;background:${th.hl2};text-shadow:none}
#bar{position:absolute;left:0;top:0;height:10px;background:linear-gradient(90deg,${th.hl},${th.hl2});box-shadow:0 0 18px ${th.hl}}
#flash{position:absolute;inset:0;background:linear-gradient(110deg,transparent 30%,${th.hl2}cc 50%,transparent 70%);opacity:0}
${CARTOON_CSS}
.toonscene .ftitle i{color:${th.hl}}
.toonend{position:absolute;left:70px;right:70px;top:200px;background:#fff;border:8px solid #16161d;border-radius:40px;box-shadow:12px 14px 0 #16161d;padding:40px 44px;text-align:center;font:900 70px/1.2 NotoBn,Inter;color:#16161d;display:flex;flex-direction:column;align-items:center;gap:20px}
.toonend .kw{position:relative;font:900 56px Inter,NotoBn;background:${th.hl};color:#16161d;padding:10px 34px;border-radius:50px;border:5px solid #16161d}
.toonend small{font:800 40px NotoBn,Inter;color:#444}.toonend b{font:800 30px Inter;color:#777}
.onfoot .big,.onfoot .title,.onfoot .sub,.onfoot .note{color:#fff;text-shadow:0 0 4px rgba(0,0,0,.6),0 6px 26px rgba(0,0,0,.6)}
.appwin{position:absolute;border:2px solid ${th.line};border-radius:30px}
.appbar{height:70px;display:flex;align-items:center;gap:12px;padding:0 26px}.appbar span{width:18px;height:18px;border-radius:50%;background:#ff5f57}.appbar span:nth-child(2){background:#febc2e}.appbar span:nth-child(3){background:#28c840}.appbar b{margin-left:16px;font:800 26px Inter;color:${th.soft}}
.appicon{position:absolute;width:100px;height:100px;border-radius:24px;background:#fff;display:grid;place-items:center;font:900 60px Inter;color:${th.hl};box-shadow:0 12px 30px rgba(0,0,0,.3)}.appicon img{width:100%;height:100%;border-radius:24px;object-fit:cover}
.play{position:absolute;width:110px;height:110px;border-radius:50%;background:rgba(0,0,0,.35);display:grid;place-items:center;font:900 50px Inter;color:${th.hl};border:3px solid ${th.hl}}
.tbar{position:absolute;height:44px;border-radius:12px;transform-origin:left center}
.badge{position:absolute;width:92px;height:92px;border-radius:50%;background:${th.hl};color:#16161d;display:grid;place-items:center;font:900 48px Inter;border:5px solid #16161d;box-shadow:5px 6px 0 #16161d}
.sticker{position:absolute;background:#fff;color:#16161d;font:900 40px Inter,NotoBn;padding:12px 30px;border-radius:40px;border:5px solid #16161d;box-shadow:6px 7px 0 #16161d;white-space:nowrap}
.shape{position:absolute;font:900 54px Inter,"Noto Color Emoji";opacity:.9}
.sbar{position:relative;display:flex;align-items:center;gap:16px;min-width:760px;max-width:960px;padding:22px 40px;border-radius:999px;background:rgba(255,255,255,.2);border:3px solid rgba(255,255,255,.75);box-shadow:inset 0 2px 0 rgba(255,255,255,.5),0 20px 50px rgba(0,0,0,.35);font:800 64px/1.2 Inter,NotoBn;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.4)}
.sbox{background:${th.hl2};color:#fff;padding:2px 20px;border-radius:18px;box-shadow:0 0 30px ${th.hl2}88}
.cursor{position:absolute;right:-26px;bottom:-40px;filter:drop-shadow(0 4px 6px rgba(0,0,0,.5))}
.ripple{position:absolute;right:6px;bottom:-6px;width:60px;height:60px;border-radius:50%;border:5px solid ${th.hl2}}
.gcard{min-width:760px;max-width:940px;text-align:left;padding:34px 44px;border-radius:40px;background:rgba(255,255,255,.16);border:2px solid rgba(255,255,255,.6);box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 30px 70px rgba(0,0,0,.35);color:#fff}
.gcard h3{font:900 64px/1.2 Inter,NotoBn;margin-bottom:14px}.gcard p{font:800 36px/1.5 Inter,NotoBn;opacity:.9}.gcard em{display:inline-block;margin-top:16px;font:900 32px Inter,NotoBn;font-style:normal;background:#ffd23f;color:#111;padding:8px 20px;border-radius:12px}
.gwins{display:flex;gap:22px;width:100%}.gwin{flex:1;min-width:0;height:300px;border-radius:22px;padding:22px 18px;text-align:left;background:${th.card};border:2px solid ${th.line};box-shadow:0 0 40px ${th.hl}33,inset 0 1px 0 rgba(255,255,255,.2);position:relative}
.gdots{display:flex;gap:8px;margin-bottom:20px}.gdots span{width:12px;height:12px;border-radius:50%;background:#ff5f57}.gdots span:nth-child(2){background:#febc2e}.gdots span:nth-child(3){background:#28c840}
.gline{height:14px;border-radius:8px;background:${th.soft};opacity:.55;margin:14px 0;transform-origin:left center}
.gwin b{position:absolute;left:0;right:0;bottom:-74px;text-align:center;font:900 38px Inter,NotoBn;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.6)}
#pix{position:absolute;inset:0;display:grid;grid-template-columns:repeat(9,1fr);grid-template-rows:repeat(16,1fr)}#pix div{background:${th.bg[1]};opacity:0}
#wipe{position:absolute;top:-200px;bottom:-200px;width:700px;left:0;background:linear-gradient(90deg,${th.hl},${th.hl2});transform:translateX(-2000px) skewX(-14deg);opacity:.95}
.tape{position:absolute;left:-300px;width:1700px;white-space:nowrap;font:900 52px Inter,NotoBn;letter-spacing:.14em;color:${th.hl};background:${th.hl}12;border-top:2px solid ${th.line};border-bottom:2px solid ${th.line};padding:14px 0}
.big.l1,.tt.l1{color:${th.twoTone ? th.hl : "inherit"}}
.tt{font:900 96px/1.2 NotoBn,Inter,sans-serif;text-align:${th.chrome ? "left" : "center"};align-self:${th.chrome ? "flex-start" : "center"}}
.qrow{display:flex;align-items:center;gap:22px;margin-top:40px}.qcard{width:150px;height:230px;border-radius:28px;background:${th.card};border:3px solid ${th.line};display:grid;place-items:center;font:900 96px Inter;color:#fff;box-shadow:0 20px 40px rgba(0,0,0,.4)}
.qplus{font:900 56px Inter;color:${th.soft}}.lock{font:800 48px NotoBn,Inter;color:${th.hl}}
.statbox{position:absolute;left:70px;right:70px;top:${th.chrome ? 400 : 260}px;bottom:420px;display:flex;flex-direction:column;justify-content:center;gap:34px}
.srcpill{align-self:flex-start;font:900 64px Inter,NotoBn;color:#fff;background:rgba(255,255,255,.1);border:2px solid rgba(255,255,255,.2);border-radius:22px;padding:10px 34px;letter-spacing:-.02em}
.statnum{font:900 300px/1 Inter;letter-spacing:-.04em;background:linear-gradient(180deg,${th.hl2},${th.hl});-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 10px 40px ${th.hl}55)}
.statnum .pre{font-size:.6em}
.glass{align-self:flex-end;width:560px;padding:30px 34px;border-radius:30px;background:rgba(255,255,255,.07);border:2px solid rgba(255,255,255,.18);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 30px 60px rgba(0,0,0,.4)}
.glass h5{font:800 36px Inter,NotoBn;color:#fff;margin-bottom:20px}.bars{display:flex;align-items:flex-end;gap:16px;height:290px}.bcol{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:10px;height:100%}
.bar{width:100%;border-radius:12px 12px 4px 4px;background:${th.hl}99;transform-origin:bottom center}.bcol small{font:700 24px Inter;color:${th.soft}}
.statsub{font:900 70px/1.3 NotoBn,Inter;color:#fff}
${th.chrome || th.deco === "curve" ? `.statsub i,.tt i{display:inline-block;color:#111!important;background:${th.hl};padding:0 .22em;border-radius:.2em;text-shadow:none!important}` : ""}
.wave{display:flex;align-items:center;justify-content:center;gap:9px;height:200px;margin-top:60px}.wv{width:10px;height:40px;border-radius:6px;background:linear-gradient(180deg,${th.hl2},${th.hl})}
.kin{position:absolute;left:60px;top:520px;width:520px;display:flex;flex-direction:column;gap:18px}.kword{font:900 92px/1.15 NotoBn,Inter;color:${th.ink}}.kword.on{color:${th.hl2};text-shadow:0 4px 0 ${th.ink}}
.gridhead{position:absolute;left:60px;right:60px;top:${th.chrome ? 380 : 250}px;display:flex;justify-content:center}.gtitle{display:flex;align-items:center;gap:22px;font:900 72px/1.2 NotoBn,Inter}.gtitle img{width:90px;height:90px;border-radius:22px}
.glabel{position:absolute;left:50%;transform:translateX(-50%);font:900 40px Inter,NotoBn;color:#fff;background:#d7192f;padding:8px 26px;letter-spacing:.04em;white-space:nowrap}
.gcap{position:absolute;font:900 34px/1.2 NotoBn,Inter;color:#fff;background:rgba(0,0,0,.6);padding:8px 16px;border-radius:12px}
${th.capStyle === "pill" ? `.cap{background:rgba(10,10,10,.82);border:3px solid ${th.hl}88;border-radius:30px;padding:18px 26px;left:80px;right:80px}.cap span.on{background:${th.hl};color:#111;border-radius:14px}` : ""}
#chrome{position:absolute;inset:0}.cbadge{position:absolute;left:50px;top:70px;display:flex;align-items:center;gap:16px}.cbadge img,.cbadge span{width:72px;height:72px;border-radius:50%;border:3px solid ${th.hl};object-fit:cover;display:grid;place-items:center;font:900 36px Inter;background:${th.card}}
.cbadge b{font:900 34px Inter,NotoBn;letter-spacing:.08em;color:${th.soft}}
.cseries{position:absolute;left:50px;right:50px;top:160px;font:900 54px/1.2 NotoBn,Inter;color:#fff}.cseries .acc{color:${th.hl}}
.cline{position:absolute;left:50px;right:50px;top:300px;height:4px;background:rgba(255,255,255,.18)}#cfill{height:100%;width:0;background:${th.hl}}
.clabels{position:absolute;left:50px;right:50px;top:330px;display:flex;justify-content:space-between;font:800 30px Inter,NotoBn;letter-spacing:.2em;color:${th.soft}}
.cfoot{position:absolute;left:50px;right:50px;bottom:60px;display:flex;justify-content:space-between;font:700 26px ui-monospace,Menlo,monospace;letter-spacing:.3em;color:rgba(255,255,255,.28)}
</style><body>${sc}${chrome}${caps}<div id="flash"></div><div id="pix">${Array.from({ length: 144 }, () => "<div></div>").join("")}</div><div id="wipe"></div>
<script>
const TOTAL=${plan[plan.length - 1].e}, CH=${JSON.stringify(chapters)}, CUTS=${JSON.stringify(cuts)}, TR=${JSON.stringify(plan.transition || "streak")};
let sd=11;const PIX=[...document.querySelectorAll('#pix div')].map(d=>{sd=(sd*16807)%2147483647;return{d,v:sd/2147483647}});
const ease=(x)=>1-Math.pow(1-Math.min(1,Math.max(0,x)),3), back=(x)=>{x=Math.min(1,Math.max(0,x));const c=1.7;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)};
window.seek=(t)=>{
  document.querySelectorAll('.scene').forEach(sc=>{const s=+sc.dataset.s,e=+sc.dataset.e;const on=t>=s&&t<e;sc.style.display=on?'block':'none';if(!on)return;const lt=t-s;
    sc.querySelectorAll('.a').forEach(el=>{const k=(lt-(+el.dataset.in))/0.55,fx=el.dataset.fx;let o=Math.min(1,Math.max(0,k*1.6)),tr='';
      if(fx==='up')tr='translateY('+(60*(1-ease(k)))+'px)';else if(fx==='down')tr='translateY('+(-50*(1-ease(k)))+'px)';
      else if(fx==='left')tr='translateX('+(-140*(1-ease(k)))+'px)';else if(fx==='right')tr='translateX('+(140*(1-ease(k)))+'px)';
      else if(fx==='pop')tr='scale('+(0.5+0.5*back(k))+')';else if(fx==='blur'){el.style.filter='blur('+(18*(1-ease(k)))+'px)';tr='scale('+(1.15-0.15*ease(k))+')'}
      else if(fx==='grow'){tr='scaleX('+ease(k)+')';o=k>0?1:0}
      else if(fx==='rise'){tr='scaleY('+ease(k)+')';o=k>0?1:0}
      else if(fx==='spinpop')tr='rotate('+(-90*(1-ease(k)))+'deg) scale('+back(k)+')';
      else if(fx==='cursor'){tr='translate('+(260*(1-ease(k)))+'px,'+(340*(1-ease(k)))+'px)'+(k>1&&k<1.35?' scale(.85)':'')}
      else if(fx==='ripple'){const q=Math.min(1,Math.max(0,k));tr='scale('+(0.3+2.4*q)+')';o=k>0&&k<1?1-q:0}
      else if(fx==='spin')tr='rotate('+(90*ease(k/2))+'deg) scale('+(0.7+0.3*ease(k))+')';else if(fx==='none')o=1;
      if(el.dataset.pulse&&k>1)tr+=' scale('+(1+0.05*Math.round(Math.sin(lt*6)*4)/4)+')';
      if(el.dataset.out){const q=(lt-(+el.dataset.out))/0.35;if(q>0)o*=Math.max(0,1-q)}
      o=Math.round(o*50)/50;el.style.opacity=o;el.style.transform=tr;
      const sh=el.querySelector('.shutter');if(sh)sh.style.transform='translateY('+(-105*ease((lt-0.1)/0.6))+'%)';
      el.querySelectorAll('.cnt').forEach(c=>{const to=+c.dataset.to,v=to*ease((lt-+el.dataset.in-0.2)/1.4);c.textContent=(+c.dataset.dec?v.toFixed(1):Math.round(v)).toLocaleString('en-US')});
    });
    sc.querySelectorAll('[data-blink]').forEach(el=>{const ph=(lt+0.7)%3.3;el.style.transform=ph>3.15?'scaleY(0.12)':'none'});
    sc.querySelectorAll('[data-talk]').forEach(el=>{const q=el.dataset.talk.split(',').map(Number);const on=lt>=q[0]&&lt<q[1]&&Math.floor(lt*9)%2===0;el.querySelectorAll('.mo').forEach(x=>x.style.opacity=on?1:0);el.querySelectorAll('.mc').forEach(x=>x.style.opacity=on?0:1)});
    sc.querySelectorAll('[data-bob]').forEach((el,k)=>{el.style.transform='translateY('+(Math.round(Math.sin(lt*2.4+k*1.7)*2)*3)+'px)'});
    sc.querySelectorAll('[data-swing]').forEach(el=>{el.style.transform='rotate('+Math.round(Math.sin(lt*8)*(+el.dataset.swing))+'deg)'});
    sc.querySelectorAll('[data-zoom]').forEach(el=>{const q=Math.min(1,lt/Math.max(1,(+sc.dataset.e)-(+sc.dataset.s)));el.style.transformOrigin=Math.round(+el.dataset.zoom*100)+'% 75%';el.style.transform='scale('+(1+0.08*ease(q)).toFixed(3)+')'});
    sc.querySelectorAll('[data-wave] .wv').forEach((el,k)=>{const v=Math.abs(Math.sin(lt*5.3+k*0.55)*Math.cos(lt*2.1+k*0.21));el.style.height=Math.round(24+170*v*(0.4+0.6*Math.abs(Math.sin(k*0.37))))+'px'});
    sc.querySelectorAll('.typed').forEach(el=>{const tx=el.dataset.text,n=Math.max(0,Math.min(tx.length,Math.floor((lt-(+el.dataset.in))*(+el.dataset.cps))));el.textContent=tx.slice(0,n)+(n<tx.length&&n>0?'|':'')});
  });
  document.querySelectorAll('.cap').forEach(c=>{const on=t>=+c.dataset.s&&t<+c.dataset.e;c.style.display=on?'block':'none';if(!on)return;
    const sp=[...c.children];sp.forEach((w,n)=>{const next=sp[n+1];w.className=(t>=+w.dataset.s&&(!next||t<+next.dataset.s))?'on':''});
    c.style.transform='scale('+(0.9+0.1*ease((t-+c.dataset.s)/0.15))+')'});
  const cf=document.getElementById('cfill');if(cf){cf.style.width=(100*t/TOTAL).toFixed(1)+'%';const ch=CH.find(x=>t>=x[0]&&t<x[1]);const L=document.getElementById('cleft');const lab=String((ch&&ch[2])||'').toUpperCase();if(lab&&L.textContent!==lab)L.textContent=lab}
  let f=0,fx=0;for(const c of CUTS){const d=t-c+0.12;if(d>=0&&d<0.3){f=1-Math.abs(d-0.12)/0.18;fx=(d/0.3)*2-1}}
  const fl=document.getElementById('flash');fl.style.opacity=TR==='streak'?Math.max(0,f):0;fl.style.transform='translateX('+(fx*500)+'px)';
  const cov=TR==='pixel'?Math.max(0,f):0;PIX.forEach(p=>{p.d.style.opacity=p.v<cov*1.05?1:0});
  const wp=document.getElementById('wipe');wp.style.transform=TR==='wipe'&&f>0?'translateX('+(((fx+1)/2)*2600-1500)+'px) skewX(-14deg)':'translateX(-2000px) skewX(-14deg)';
  // a fingerprint of everything visible: unchanged frames are not drawn again
  const html=document.body.innerHTML;let h=2166136261;for(let i=0;i<html.length;i++){h^=html.charCodeAt(i);h=Math.imul(h,16777619)>>>0}return h;
};
</script>`;
}

// A soft synth music bed (no licence needed): a slow chord pad with a gentle pulse.
export async function musicBed(seconds, mood, file) {
  const roots = { midnight: 110, neon: 98, gold: 87.3, paper: 130.8, sunset: 116.5 };
  const f = roots[mood] || 110;
  const pad = [1, 1.2599, 1.4983, 2].map((k, n) => `${(0.09 / (n + 1)).toFixed(3)}*sin(2*PI*${(f * k).toFixed(2)}*t)*(0.6+0.4*sin(2*PI*0.25*t+${n}))`).join("+");
  const kick = `0.35*sin(2*PI*55*t)*exp(-18*mod(t,0.6))`;
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `aevalsrc='${pad}+${kick}':s=24000:d=${seconds.toFixed(2)}`,
    "-af", `lowpass=f=1800,afade=t=in:d=1,afade=t=out:st=${Math.max(0, seconds - 1.5).toFixed(2)}:d=1.5`, "-ac", "1", file]);
  return file;
}
async function whoosh(dir) {
  const f = path.join(dir, "whoosh.wav");
  if (!existsSync(f)) await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "anoisesrc=d=0.45:c=pink:a=0.5:r=24000,highpass=f=400,lowpass=f=5000,afade=t=in:d=0.18,afade=t=out:st=0.18:d=0.27", "-ac", "1", f]);
  return f;
}

// The words spoken in each scene: [[lang, text]]
// Spoken lines per scene: [lang, text, voice?]. In cartoon stories each character speaks in their own voice
// (ElevenLabs / Azure): the narrator voice the user chose speaks everything else.
export function motionNarration(m, provider = voiceProvider()) {
  const lang = m.lang || "bn", cast = m.scenes.some((s) => s.type === "story") ? castOf(m) : {};
  return m.scenes.map((s) => {
    if (!s.say) return [];
    const who = s.type === "story" && s.line?.who ? String(s.line.who).toLowerCase() : "";
    const ch = who && cast[who] ? { id: who, ...cast[who] } : null;
    const v = ch ? characterVoice(provider, ch, lang) : "";
    return [v ? [lang, s.say, v] : [lang, s.say]];
  });
}

/**
 * Render a motion-graphics reel.
 * m = { title, lang, theme?, scenes: [{ type, say, ... }] }
 * clips = footage library items [{ name, file, tag, description, seconds }]
 * Returns { file, seconds, theme, frames, used: [{ name, start, seconds }] }
 */
export async function renderMotion(m, outFile, { brand, clips = [], usage = {}, recent = [], workDir, voice = true, audioFiles = null, aiVoice = "", music = true } = {}) {
  const { chromium } = require("playwright");
  const b = cleanBrand(brand);
  const dir = workDir || (await fs.mkdtemp(path.join(path.dirname(outFile), ".motion-")));
  await fs.mkdir(dir, { recursive: true });
  // a fixed look per video type: the type is the seed, so the same type always gets the same design system
  const look = design(m, { seed: m.lookSeed ? `look|${m.lookSeed}` : `${m.title}|${b.name}|${m.seed || ""}`, recent: m.lookSeed ? [] : recent });
  const th = THEMES[look.theme];
  if (!m.toon) m = { ...m, toon: b.toon };

  // 1. timing: voice decides, else reading time
  const audio = [];
  if (Array.isArray(audioFiles)) audioFiles.forEach((x, i) => { audio[i] = x || null; });
  else if (voice && voiceProvider() !== "none" && voiceProvider() !== "espeak") {
    for (const [i, lines] of motionNarration(m).entries()) if (lines.length) audio[i] = await sceneAudio(lines, path.join(dir, `v${i}.wav`), { voiceId: aiVoice });
  }
  let t = 0;
  const plan = m.scenes.map((s, i) => {
    const d = audio[i] ? Math.max(2.2, audio[i].seconds + 0.45) : readTime(s);
    const frame = look.frames[i], holes = FRAMES[frame]();
    const p = { scene: s, frame, holes, s: Number(t.toFixed(3)), e: Number((t + d).toFixed(3)) };
    const words = audio[i]?.words?.length ? audio[i].words.map((w) => ({ w: w.w, s: p.s + w.s, e: p.s + w.e }))
      : s.say ? spread(s.say, p.s + 0.25, p.s + (audio[i] ? audio[i].seconds + 0.2 : d - 0.3)) : [];
    p.caps = s.type === "cta" || (s.type === "story" && s.line?.text) ? [] : chunks(words);
    t += d;
    return p;
  });
  const total = t;
  plan.transition = look.transition;

  // 2. footage for every hole
  const need = plan.flatMap((p) => p.holes.map(() => p.e - p.s));
  const words = plan.flatMap((p) => p.holes.map(() => [p.scene.footage, p.scene.footage, p.scene.title, p.scene.say].join(" ").split(/\s+/).filter(Boolean)));
  const wanted = plan.flatMap((p) => p.holes.map((_, k) => (k === 0 ? p.scene.clip : "") || ""));
  const picked = pickClips(clips, need, { seed: `${m.title}|${m.seed || ""}`, usage, words, wanted });

  // 3. graphics: one PNG per frame from the HTML timeline
  const html = path.join(dir, "motion.html");
  await fs.writeFile(html, motionPage(m, plan, th, b));
  const frames = Math.ceil(total * FPS);
  const browser = await chromium.launch();
  try {
    const K = Math.max(1, Math.min(4, os.cpus().length - 1, Number(process.env.MOTION_WORKERS) || 4));
    const per = Math.ceil(frames / K);
    await Promise.all(Array.from({ length: K }, async (_, w) => {
      const page = await browser.newPage({ viewport: { width: W, height: H } });
      await page.goto(pathToFileURL(html).href);
      await page.evaluate(() => document.fonts.ready);
      let prev = null, prevFile = "";
      for (let n = w * per; n < Math.min(frames, (w + 1) * per); n++) {
        const sig = await page.evaluate((x) => window.seek(x), n / FPS);
        const file = path.join(dir, `f${String(n).padStart(5, "0")}.png`);
        if (sig === prev) { await fs.link(prevFile, file).catch(() => fs.copyFile(prevFile, file)); continue; }
        await page.screenshot({ path: file, omitBackground: true });
        prev = sig; prevFile = file;
      }
      await page.close();
    }));
  } finally { await browser.close(); }

  // 4. compose: black base, footage in each hole (own grade, slow push-in), graphics on top, sound
  const args = ["-y", "-f", "lavfi", "-i", `color=c=${th.bg[0].replace("#", "0x")}:s=${W}x${H}:r=${FPS}:d=${total.toFixed(3)}`];
  const f = [];
  let input = 1, k = 0, last = "[0:v]";
  const used = [];
  for (const p of plan) {
    for (const h of p.holes) {
      const c = picked[k++];
      if (!c) continue;
      const d = p.e - p.s, len = c.seconds || (await duration(c.file).catch(() => 10));
      const start = Math.min(c.start, Math.max(0, len - d - 0.1));
      args.push("-ss", start.toFixed(2), "-stream_loop", "-1", "-t", (d + 0.2).toFixed(2), "-i", c.file);
      used.push({ name: c.name, start, seconds: d });
      const z = 1.12, cw = Math.round(h.w * z / 2) * 2, ch = Math.round(h.h * z / 2) * 2;
      const dirx = (k % 2) ? `(iw-${h.w})*t/${d.toFixed(2)}` : `(iw-${h.w})*(1-t/${d.toFixed(2)})`;
      f.push(`[${input}:v]scale=${cw}:${ch}:force_original_aspect_ratio=increase,crop=${cw}:${ch},crop=${h.w}:${h.h}:x='${dirx}':y='(ih-${h.h})/2',setsar=1,fps=${FPS},${th.grade},format=yuv420p,setpts=PTS-STARTPTS+${p.s}/TB[c${input}]`);
      f.push(`${last}[c${input}]overlay=${h.x}:${h.y}:eof_action=pass:enable='between(t,${p.s},${p.e})'[b${input}]`);
      last = `[b${input}]`;
      input++;
    }
  }
  args.push("-framerate", String(FPS), "-i", path.join(dir, "f%05d.png"));
  f.push(`${last}[${input}:v]overlay=0:0:format=auto[g]`);
  input++;
  args.push("-f", "lavfi", "-i", `color=c=${th.hl.replace("#", "0x")}:s=${W}x10:r=${FPS}:d=${total.toFixed(3)}`);
  f.push(th.chrome ? `[g]null,format=yuv420p[v]` : `[g][${input}:v]overlay=x='-${W}+${W}*t/${total.toFixed(3)}':y=0,format=yuv420p[v]`);
  input++;
  const mix = [];
  plan.forEach((p, i) => {
    if (!audio[i]) return;
    args.push("-i", audio[i].file);
    f.push(`[${input}:a]aresample=24000,aformat=channel_layouts=mono,adelay=${Math.round((p.s + 0.15) * 1000)}[a${input}]`);
    mix.push(`[a${input++}]`);
  });
  const wh = await whoosh(dir);
  plan.slice(1).forEach((p) => {
    args.push("-i", wh);
    f.push(`[${input}:a]aresample=24000,aformat=channel_layouts=mono,volume=0.55,adelay=${Math.max(0, Math.round((p.s - 0.15) * 1000))}[a${input}]`);
    mix.push(`[a${input++}]`);
  });
  if (music) {
    args.push("-i", await musicBed(total, look.theme, path.join(dir, "bed.wav")));
    f.push(`[${input}:a]aresample=24000,aformat=channel_layouts=mono,volume=${audio.some(Boolean) ? 0.35 : 0.9}[a${input}]`);
    mix.push(`[a${input++}]`);
  }
  f.push(`${mix.join("")}amix=inputs=${mix.length}:normalize=0:duration=longest,atrim=0:${total.toFixed(3)},alimiter=limit=0.9[aout]`);
  await run("ffmpeg", [...args, "-filter_complex", f.join(";"), "-map", "[v]", "-map", "[aout]", "-t", total.toFixed(3),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", outFile], { maxBuffer: 1 << 26 });
  if (!workDir) await fs.rm(dir, { recursive: true, force: true });
  return { file: outFile, seconds: total, theme: look.theme, frames: look.frames, transition: look.transition, used };
}

// Remember which clips (and which parts) were used, so the next videos pick others.
export function noteUsage(usage, used, recentList, entry) {
  for (const u of used) { const x = (usage[u.name] ||= { n: 0, at: [] }); x.n++; x.at = [...x.at, u.start].slice(-6); }
  return [...(recentList || []), entry].slice(-6);
}
