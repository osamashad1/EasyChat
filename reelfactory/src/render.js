// Step 2: card in, 1080x1920 MP4 out.
// Each scene is HTML (so Bangla script is shaped correctly), screenshotted by Chromium, then joined with ffmpeg crossfades.
import { createRequire } from "node:module";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { packOf } from "./packs.js";
import { narration, sceneAudio, voiceProvider } from "./voice.js";

const run = promisify(execFile);
const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const font = (pkg, file) => pathToFileURL(path.join(here, "..", "node_modules", "@fontsource", pkg, "files", file)).href;

const W = 1080, H = 1920, FADE = 0.4;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Client branding. Everything is checked, because it ends up inside HTML.
const HEX = /^#[0-9a-f]{6}$/i;
export function cleanBrand(b = {}) {
  const pick = (v, d) => (HEX.test(String(v || "")) ? v : d);
  const logo = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(String(b.logo || "")) && b.logo.length < 1_500_000 ? b.logo : "";
  return {
    name: String(b.name || "Deutsch Shikhi").slice(0, 60),
    primary: pick(b.primary, "#0b5d3b"), secondary: pick(b.secondary, "#111827"), accent: pick(b.accent, "#ffce00"),
    contact: String(b.contact || "").slice(0, 70), cta: String(b.cta || "Follow · প্রতিদিন একটি নতুন শব্দ").slice(0, 60), logo,
  };
}

// [seconds on screen, html body]
export function scenes(c, brandIn = {}, pack = packOf("de")) {
  const b = cleanBrand(typeof brandIn === "string" ? { name: brandIn } : brandIn);
  const mark = b.logo ? `<img class="logo" src="${b.logo}" alt="">` : "";
  const foot = `<div class="brand">${esc(b.name)}${b.contact ? ` · ${esc(b.contact)}` : ""}</div>`;
  return [
    [2.2, `${mark}<div class="tag">${esc(pack.hook[0])}</div><div class="small">${esc(pack.hook[1])}</div>${foot}`],
    [3.2, `${mark}<div class="part">${esc(c.part)}</div><div class="word">${esc(c.word)}</div><div class="pron">উচ্চারণ: ${esc(c.pron_bn)}</div>${foot}`],
    [3.0, `${mark}<div class="word sm">${esc(c.word)}</div><div class="mean">${esc(c.meaning_bn)}</div><div class="small">${esc(c.meaning_en)}</div>${foot}`],
    [4.4, `${mark}<div class="label">উদাহরণ · Example</div><div class="ex">${esc(c.example ?? c.example_de)}</div><div class="exbn">${esc(c.example_bn)}</div>${c.example_en ? `<div class="small">${esc(c.example_en)}</div>` : ""}${foot}`],
    [3.2, `${mark}<div class="label">টিপস</div><div class="tip">${esc(c.tip_bn)}</div><div class="cta">${esc(b.cta)}</div>`],
  ].map(([d, html]) => [d, html, b]);
}

function page(body, i, b) {
  return `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Inter;font-weight:400;src:url(${font("inter", "inter-latin-400-normal.woff2")})}
@font-face{font-family:Inter;font-weight:800;src:url(${font("inter", "inter-latin-800-normal.woff2")})}
@font-face{font-family:NotoBn;font-weight:400;src:url(${font("noto-sans-bengali", "noto-sans-bengali-bengali-400-normal.woff2")})}
@font-face{font-family:NotoBn;font-weight:700;src:url(${font("noto-sans-bengali", "noto-sans-bengali-bengali-700-normal.woff2")})}
*{box-sizing:border-box;margin:0}
html,body{width:${W}px;height:${H}px}
body{background:${i === 4 ? b.secondary : i % 2 ? b.secondary : b.primary};color:#fff;font-family:Inter,NotoBn,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:200px 90px;gap:34px;position:relative;overflow:hidden}
body::before{content:"";position:absolute;left:0;right:0;top:0;height:30px;background:${b.accent}}
body::after{content:"";position:absolute;width:560px;height:560px;border-radius:50%;background:${b.accent};opacity:.12;right:-170px;bottom:-150px}
.logo{position:absolute;top:90px;left:50%;transform:translateX(-50%);max-height:150px;max-width:420px;object-fit:contain;background:#fff;border-radius:22px;padding:14px 22px}
.tag{font:700 96px/1.25 NotoBn,sans-serif}
.brand{position:absolute;bottom:100px;left:60px;right:60px;font:800 40px/1.3 Inter,NotoBn,sans-serif;opacity:.9}
.word{font:800 140px/1.05 Inter,NotoBn,sans-serif;letter-spacing:-.02em;word-break:break-word}
.word.sm{font-size:96px;opacity:.9}
.part{font:400 42px Inter,sans-serif;opacity:.75;text-transform:uppercase;letter-spacing:.08em}
.pron{font:700 70px/1.3 NotoBn,sans-serif;background:${b.accent};color:#111;padding:16px 36px;border-radius:18px}
.mean{font:700 112px/1.25 NotoBn,sans-serif;color:${b.accent}}
.small{font:400 54px/1.3 Inter,NotoBn,sans-serif;opacity:.88}
.label{font:700 52px NotoBn,Inter,sans-serif;opacity:.85}
.ex{font:800 84px/1.2 Inter,sans-serif}
.exbn{font:700 68px/1.35 NotoBn,sans-serif;color:${b.accent}}
.tip{font:700 80px/1.4 NotoBn,sans-serif}
.cta{position:absolute;bottom:110px;font:700 48px NotoBn,Inter,sans-serif;background:#fff;color:#111;padding:20px 40px;border-radius:44px;max-width:90%}
</style><body>${body}</body>`;
}

export async function renderReel(card, outFile, { brand, music, workDir, pack, voice = true, audioFiles = null } = {}) {
  const { chromium } = require("playwright");
  const dir = workDir || (await fs.mkdtemp(path.join(path.dirname(outFile), ".frames-")));
  const list = scenes(card, brand, pack || packOf("de"));
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ viewport: { width: W, height: H } });
    for (const [i, [, body, b]] of list.entries()) {
      const html = path.join(dir, `s${i}.html`);
      await fs.writeFile(html, page(body, i, b));
      await p.goto(pathToFileURL(html).href);
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({ path: path.join(dir, `s${i}.png`) });
    }
  } finally { await browser.close(); }

  // Voice: speak each scene's lines, then stretch scenes so nobody is cut off mid-sentence.
  const pk = pack || packOf("de");
  const audio = [];
  if (Array.isArray(audioFiles)) {
    // The owner's own recordings, one per scene (null = silent scene).
    audioFiles.slice(0, list.length).forEach((a, i) => {
      audio[i] = a || null;
      if (a) list[i][0] = Math.max(list[i][0], a.seconds + 0.5 + (i < list.length - 1 ? FADE : 0));
    });
  } else if (voice && voiceProvider() !== "none") {
    for (const [i, lines] of narration(card, pk).entries()) {
      const a = await sceneAudio(lines, path.join(dir, `a${i}.wav`));
      audio.push(a);
      if (a) list[i][0] = Math.max(list[i][0], a.seconds + 0.5 + (i < list.length - 1 ? FADE : 0));
    }
  }

  // Join scenes with crossfades; a slow zoom keeps it from looking static.
  const args = ["-y"];
  list.forEach((_, i) => args.push("-i", path.join(dir, `s${i}.png`))); // one still per scene; zoompan makes the frames
  const total = list.reduce((t, [d]) => t + d, 0) - FADE * (list.length - 1);
  const f = [];
  list.forEach(([d], i) => f.push(`[${i}:v]scale=${Math.round(W * 1.06)}:-2,zoompan=z='min(zoom+0.0006,1.05)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.ceil(d * 30)}:s=${W}x${H}:fps=30,setsar=1,format=yuv420p[v${i}]`));
  let last = "v0", offset = 0;
  for (let i = 1; i < list.length; i++) {
    offset += list[i - 1][0] - FADE;
    f.push(`[${last}][v${i}]xfade=transition=fade:duration=${FADE}:offset=${offset.toFixed(2)}[x${i}]`);
    last = `x${i}`;
  }
  // Sound: each scene's voice padded to exactly the time that scene is on screen, so speech stays in sync.
  let input = list.length;
  const segs = list.map(([d], i) => (i < list.length - 1 ? d - FADE : d));
  segs.forEach((seg, i) => {
    if (audio[i]) { args.push("-i", audio[i].file); f.push(`[${input++}:a]aresample=24000,aformat=channel_layouts=mono,apad,atrim=0:${seg.toFixed(3)}[n${i}]`); }
    else f.push(`anullsrc=r=24000:cl=mono,atrim=0:${seg.toFixed(3)}[n${i}]`);
  });
  f.push(`${segs.map((_, i) => `[n${i}]`).join("")}concat=n=${segs.length}:v=0:a=1[narr]`);
  if (music) { args.push("-i", music); f.push(`[${input++}:a]aresample=24000,aformat=channel_layouts=mono,volume=${audio.some(Boolean) ? 0.12 : 0.6}[bed]`, `[narr][bed]amix=inputs=2:duration=first:normalize=0[aout]`); }
  else f.push(`[narr]anull[aout]`);
  args.push("-filter_complex", f.join(";"), "-map", `[${last}]`, "-map", "[aout]", "-t", total.toFixed(2),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-ac", "2", "-movflags", "+faststart", outFile);
  await run("ffmpeg", args, { maxBuffer: 1 << 24 });
  if (!workDir) await fs.rm(dir, { recursive: true, force: true });
  return { file: outFile, seconds: Number(total.toFixed(1)), voiced: audio.some(Boolean) };
}
