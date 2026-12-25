// Your own voiceover for one day: you read the script once; ReelDesk finds where each scene starts in your
// recording, cuts it into one piece per scene and the video is timed to your voice (scenes, text, captions).
import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const count = (t) => String(t || "").split(/\s+/).filter(Boolean).length;

// Narration lines per scene ([[lang, text], ...] per scene) → one text per scene.
export const sceneTexts = (narr) => narr.map((lines) => lines.map((l) => l[1]).filter(Boolean).join(" ").trim());

// Where each scene starts and ends in the recording. words = [{w,s,e}] (real transcript or the script spread over the speech).
export function sceneBounds(texts, words, seconds) {
  const n = texts.length, per = texts.map(count), total = per.reduce((a, b) => a + b, 0);
  if (!total || !words.length) { // nothing to go by: split by length of text
    const chars = texts.map((t) => t.length), all = chars.reduce((a, b) => a + b, 0) || 1;
    let t = 0; return chars.map((c) => { const b = [t, t + (seconds * c) / all]; t = b[1]; return b; });
  }
  const scale = words.length / total;
  const cuts = [0];
  let acc = 0;
  for (let i = 0; i < n - 1; i++) {
    acc += per[i];
    const k = Math.min(words.length - 1, Math.max(1, Math.round(acc * scale)));
    const at = per[i + 1] === 0 && acc >= total ? seconds : k >= words.length ? seconds : (words[k - 1].e + words[k].s) / 2;
    cuts.push(Math.max(cuts[cuts.length - 1], Math.min(seconds, at)));
  }
  cuts.push(seconds);
  return texts.map((_, i) => [cuts[i], cuts[i + 1]]);
}

// Cut the recording into one clean file per scene. Returns [{file, seconds, words}] (null for scenes without words).
export async function splitVoice(wav, texts, words, seconds, dir) {
  const bounds = sceneBounds(texts, words, seconds);
  const out = [];
  for (const [i, [a, b]] of bounds.entries()) {
    if (!texts[i] || b - a < 0.25) { out.push(null); continue; }
    const file = path.join(dir, `vo${i}.wav`);
    await run("ffmpeg", ["-v", "error", "-y", "-ss", a.toFixed(3), "-to", b.toFixed(3), "-i", wav, "-ac", "1", "-ar", "24000",
      "-af", "afade=t=in:d=0.03,areverse,afade=t=in:d=0.05,areverse", file]);
    out.push({ file, seconds: b - a, words: words.filter((w) => w.s >= a - 0.05 && w.s < b).map((w) => ({ w: w.w, s: Math.max(0, w.s - a), e: Math.max(0.05, w.e - a) })) });
  }
  return out;
}

// Clean up a phone recording: mono, level, a little noise cut, silence at start/end trimmed.
export async function cleanVoice(input, output) {
  await run("ffmpeg", ["-v", "error", "-y", "-i", input, "-vn", "-ac", "1", "-ar", "24000",
    "-af", "highpass=f=80,afftdn=nf=-25,silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0.15,areverse,silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0.25,areverse,loudnorm=I=-16:TP=-1.5:LRA=11",
    output]);
  return output;
}

export async function removeFiles(list) { for (const f of list || []) if (f?.file) await fs.rm(f.file, { force: true }); }
