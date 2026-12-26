// Automatic quality check of every finished video, before anyone sees it.
// Checks: vertical 1080x1920, sensible length, sound present and not silent, not mostly black,
// and the text-fit report from the renderer (text that had to be shrunk, or still doesn't fit).
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export async function probe(file) {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", file]);
  const j = JSON.parse(stdout);
  const v = (j.streams || []).find((s) => s.codec_type === "video");
  return { seconds: Number(j.format?.duration) || 0, width: v?.width || 0, height: v?.height || 0, audio: (j.streams || []).some((s) => s.codec_type === "audio") };
}

// Loudest moment in dB (-91 = silence).
async function loudness(file) {
  try {
    const { stderr } = await run("ffmpeg", ["-hide_banner", "-i", file, "-vn", "-af", "volumedetect", "-f", "null", "-"], { maxBuffer: 1 << 24 });
    return Number((stderr.match(/max_volume: (-?[\d.]+) dB/) || [])[1] ?? -91);
  } catch { return -91; }
}

// Seconds of (near) black picture.
async function blackSeconds(file) {
  try {
    const { stderr } = await run("ffmpeg", ["-hide_banner", "-i", file, "-an", "-vf", "blackdetect=d=0.5:pix_th=0.06", "-f", "null", "-"], { maxBuffer: 1 << 24 });
    return [...stderr.matchAll(/black_duration:([\d.]+)/g)].reduce((n, m) => n + Number(m[1]), 0);
  } catch { return 0; }
}

// fit = { shrunk: n, overflow: n } from the renderer. Returns { ok, issues: [text], fixed: [text], seconds }.
export async function checkVideo(file, { fit = null, minSeconds = 5, maxSeconds = 180, expectSound = true, long = false } = {}) {
  const issues = [], fixed = [];
  let p;
  try { p = await probe(file); } catch { return { ok: false, issues: ["The video file can't be read"], fixed, seconds: 0 }; }
  // a YouTube long video is landscape 1920x1080 and may run up to an hour
  const [W, H, max] = long ? [1920, 1080, 3600] : [1080, 1920, maxSeconds];
  if (p.width !== W || p.height !== H) issues.push(`Wrong size ${p.width}x${p.height} (needs ${W}x${H})`);
  if (p.seconds < minSeconds) issues.push(`Too short (${p.seconds.toFixed(1)} s)`);
  if (p.seconds > max) issues.push(long ? `Too long (${Math.round(p.seconds / 60)} min)` : `Too long for Reels/Shorts (${Math.round(p.seconds)} s)`);
  if (expectSound) {
    if (!p.audio) issues.push("No sound track");
    else if ((await loudness(file)) < -45) issues.push("The sound is silent");
  }
  const black = await blackSeconds(file);
  if (p.seconds && black / p.seconds > 0.3) issues.push(`Mostly black picture (${Math.round((black / p.seconds) * 100)}%)`);
  if (fit?.overflow) issues.push(`${fit.overflow} text box(es) still too long for the screen: shorten the text`);
  if (fit?.shrunk) fixed.push(`${fit.shrunk} long text box(es) made smaller to fit`);
  return { ok: issues.length === 0, issues, fixed, seconds: Number(p.seconds.toFixed(1)) };
}

// Runs inside the page (Playwright): shrink any text box that sticks out of its box or the screen.
// Returns { shrunk, overflow }.
export const FIT_SCRIPT = `(() => {
  const W = innerWidth, H = innerHeight;
  const wide = (c) => c.clientWidth > 0 && c.scrollWidth > c.clientWidth + 2;
  const offScreen = (e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > W + 1 || r.bottom > H + 1; };
  const bad = (e) => wide(e) || offScreen(e) || [...e.querySelectorAll("*")].some(wide);
  let shrunk = 0, overflow = 0;
  for (const e of document.querySelectorAll(".el")) {
    if (getComputedStyle(e).visibility === "hidden" || !bad(e)) continue;
    // 1) the box (or a cell inside it) is too narrow for its text: smaller font in that box only
    for (const c of [e, ...e.querySelectorAll("*")].filter(wide)) {
      const start = parseFloat(getComputedStyle(c).fontSize);
      let f = start;
      while (wide(c) && f * 0.92 >= Math.max(start * 0.7, 28)) { f *= 0.92; c.style.fontSize = f + "px"; }
      if (wide(c)) { c.style.overflowWrap = "anywhere"; c.style.hyphens = "auto"; c.style.whiteSpace = "normal"; }
    }
    // 2) the whole box sticks out of the screen: scale it down
    let z = 1;
    while (offScreen(e) && z > 0.62) { z -= 0.06; e.style.zoom = z; }
    if (bad(e)) overflow++; else shrunk++;
  }
  return { shrunk, overflow };
})()`;
