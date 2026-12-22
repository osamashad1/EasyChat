// Step 2: card in, 1080x1920 MP4 out.
// Each scene is HTML (so Bangla script is shaped correctly), screenshotted by Chromium, then joined with ffmpeg crossfades.
import { createRequire } from "node:module";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const run = promisify(execFile);
const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const font = (pkg, file) => pathToFileURL(path.join(here, "..", "node_modules", "@fontsource", pkg, "files", file)).href;

const W = 1080, H = 1920, FADE = 0.4;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// [seconds on screen, html body]
export function scenes(c, brand = "Deutsch Shikhi") {
  return [
    [2.2, `<div class="tag">আজকের জার্মান শব্দ</div><div class="small">German word of the day</div><div class="brand">${esc(brand)}</div>`],
    [3.2, `<div class="part">${esc(c.part)}</div><div class="word">${esc(c.word)}</div><div class="pron">উচ্চারণ: ${esc(c.pron_bn)}</div>`],
    [3.0, `<div class="word sm">${esc(c.word)}</div><div class="mean">${esc(c.meaning_bn)}</div><div class="small">${esc(c.meaning_en)}</div>`],
    [4.4, `<div class="label">উদাহরণ · Example</div><div class="ex">${esc(c.example_de)}</div><div class="exbn">${esc(c.example_bn)}</div><div class="small">${esc(c.example_en)}</div>`],
    [3.2, `<div class="label">টিপস</div><div class="tip">${esc(c.tip_bn)}</div><div class="cta">Follow · প্রতিদিন একটি নতুন শব্দ</div>`],
  ];
}

function page(body, i) {
  return `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Inter;font-weight:400;src:url(${font("inter", "inter-latin-400-normal.woff2")})}
@font-face{font-family:Inter;font-weight:800;src:url(${font("inter", "inter-latin-800-normal.woff2")})}
@font-face{font-family:NotoBn;font-weight:400;src:url(${font("noto-sans-bengali", "noto-sans-bengali-bengali-400-normal.woff2")})}
@font-face{font-family:NotoBn;font-weight:700;src:url(${font("noto-sans-bengali", "noto-sans-bengali-bengali-700-normal.woff2")})}
*{box-sizing:border-box;margin:0}
html,body{width:${W}px;height:${H}px}
body{background:${["#0b5d3b", "#111827", "#0b5d3b", "#111827", "#b3261e"][i % 5]};color:#fff;font-family:Inter,NotoBn,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:120px 90px;gap:34px;position:relative;overflow:hidden}
body::before{content:"";position:absolute;left:0;right:0;top:0;height:42px;background:linear-gradient(90deg,#000 0 33.3%,#dd0000 33.3% 66.6%,#ffce00 66.6%)}
body::after{content:"";position:absolute;width:520px;height:520px;border-radius:50%;background:#f42a41;opacity:.14;right:-160px;bottom:-140px}
.tag{font:700 92px/1.25 NotoBn,sans-serif}
.brand{position:absolute;bottom:110px;font:800 40px Inter,sans-serif;opacity:.85}
.word{font:800 132px/1.05 Inter,NotoBn,sans-serif;letter-spacing:-.02em;word-break:break-word}
.word.sm{font-size:92px;opacity:.9}
.part{font:400 40px Inter,sans-serif;opacity:.75;text-transform:uppercase;letter-spacing:.08em}
.pron{font:700 66px/1.3 NotoBn,sans-serif;background:#ffce00;color:#111;padding:14px 34px;border-radius:18px}
.mean{font:700 104px/1.25 NotoBn,sans-serif;color:#ffce00}
.small{font:400 50px/1.3 Inter,NotoBn,sans-serif;opacity:.85}
.label{font:700 48px NotoBn,Inter,sans-serif;opacity:.8}
.ex{font:800 80px/1.2 Inter,sans-serif}
.exbn{font:700 64px/1.35 NotoBn,sans-serif;color:#ffce00}
.tip{font:700 76px/1.4 NotoBn,sans-serif}
.cta{position:absolute;bottom:120px;font:700 46px NotoBn,Inter,sans-serif;background:#fff;color:#111;padding:18px 36px;border-radius:40px}
</style><body>${body}</body>`;
}

export async function renderReel(card, outFile, { brand, music, workDir } = {}) {
  const { chromium } = require("playwright");
  const dir = workDir || (await fs.mkdtemp(path.join(path.dirname(outFile), ".frames-")));
  const list = scenes(card, brand);
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({ viewport: { width: W, height: H } });
    for (const [i, [, body]] of list.entries()) {
      const html = path.join(dir, `s${i}.html`);
      await fs.writeFile(html, page(body, i));
      await p.goto(pathToFileURL(html).href);
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({ path: path.join(dir, `s${i}.png`) });
    }
  } finally { await browser.close(); }

  // Join scenes with crossfades; a slow zoom keeps it from looking static.
  const args = ["-y"];
  list.forEach((_, i) => args.push("-i", path.join(dir, `s${i}.png`))); // one still per scene; zoompan makes the frames
  const total = list.reduce((t, [d]) => t + d, 0) - FADE * (list.length - 1);
  if (music) args.push("-i", music); else args.push("-f", "lavfi", "-t", String(total), "-i", "anullsrc=r=44100:cl=stereo");
  const f = [];
  list.forEach(([d], i) => f.push(`[${i}:v]scale=${Math.round(W * 1.06)}:-2,zoompan=z='min(zoom+0.0006,1.05)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.ceil(d * 30)}:s=${W}x${H}:fps=30,setsar=1,format=yuv420p[v${i}]`));
  let last = "v0", offset = 0;
  for (let i = 1; i < list.length; i++) {
    offset += list[i - 1][0] - FADE;
    f.push(`[${last}][v${i}]xfade=transition=fade:duration=${FADE}:offset=${offset.toFixed(2)}[x${i}]`);
    last = `x${i}`;
  }
  const a = list.length;
  args.push("-filter_complex", f.join(";"), "-map", `[${last}]`, "-map", `${a}:a`, "-t", total.toFixed(2),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", outFile);
  await run("ffmpeg", args, { maxBuffer: 1 << 24 });
  if (!workDir) await fs.rm(dir, { recursive: true, force: true });
  return { file: outFile, seconds: Number(total.toFixed(1)) };
}
