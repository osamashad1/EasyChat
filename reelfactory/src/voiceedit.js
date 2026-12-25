// AI edit of your own voiceover: you read the script (with mistakes, restarts and pauses), ReelDesk
//  1. cleans the sound (ElevenLabs Voice Isolator when its key is set, then a free filter chain),
//  2. finds every word and its time (ElevenLabs Scribe, Azure or faster-whisper),
//  3. compares what you said with the script: when you start a sentence again, only the last take is kept;
//     "umm / uh / এ্যা" and long pauses are cut,
//  4. joins the good parts with soft fades. The video is then timed to the edited voice.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import { duration } from "./voice.js";

const run = promisify(execFile);

// ---------- words ----------
export const norm = (w) => String(w || "").toLowerCase().normalize("NFC").replace(/[\s.,!?;:'"“”‘’()[\]{}«»…\-–—।॥|/\\*_~`]+/g, "").replace(/\u200c|\u200d/g, "");
const FILLERS = new Set(["um", "umm", "uh", "uhh", "uhm", "hmm", "hm", "mm", "er", "erm", "ah", "äh", "ähm", "öhm", "hmmm", "আ", "আআ", "এ", "এএ", "উম", "উমম", "হুম", "অ্যা", "এ্যা", "ইয়ে", "মানে মানে"]);
export const isFiller = (w) => FILLERS.has(norm(w));

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
// same word, allowing small speech-to-text spelling differences (Bangla vowel signs, endings)
export function same(a, b) {
  a = norm(a); b = norm(b);
  if (!a || !b) return false;
  if (a === b) return true;
  const L = Math.max(a.length, b.length);
  if (L <= 2) return false;
  if (L >= 4 && (a.startsWith(b) || b.startsWith(a)) && Math.min(a.length, b.length) >= 3) return true;
  return lev(a, b) / L <= 0.34;
}

/**
 * Decide which words to keep.
 * words  = [{w, s, e}] what speech-to-text heard (seconds)
 * script = the text you were reading
 * Returns { keep: [{w,s,e}], retakes, fillers, extra }
 *
 * Walks through what you said with a pointer into the script. When you say again a run of 2+ words that the
 * pointer has already passed (a restart), everything kept since that point is dropped: the last take wins.
 */
export function editTake(words, script) {
  const T = String(script || "").split(/\s+/).map(norm).filter(Boolean);
  const W = (words || []).filter((x) => norm(x.w));
  const kept = []; // {word, pos} pos = script index it matched, or -1
  let p = 0, retakes = 0, fillers = 0, extra = 0;
  const matchAt = (i, q, need) => { for (let k = 0; k < need; k++) if (!W[i + k] || !T[q + k] || !same(W[i + k].w, T[q + k])) return false; return true; };
  for (let i = 0; i < W.length; i++) {
    const w = W[i];
    if (isFiller(w.w)) { fillers++; continue; }
    // 1. goes on with the script (allow up to 3 skipped script words)
    let fwd = -1;
    for (let q = p; q < Math.min(T.length, p + 4); q++) if (same(w.w, T[q])) { fwd = q; break; }
    // 2. a restart: the next 2-3 words match a place we've already passed (within the last ~25 words)
    let back = -1;
    if (fwd !== p) {
      const need = Math.min(3, Math.max(2, W.length - i >= 3 ? 3 : 2));
      for (let q = p - 1; q >= Math.max(0, p - 25); q--) if (matchAt(i, q, need) || (need === 3 && matchAt(i, q, 2) && i + 2 >= W.length)) { back = q; break; }
    }
    if (back >= 0 && (fwd < 0 || fwd > p)) {
      // drop the earlier take: kept words from script index `back` onward, and unmatched words after them
      let cut = kept.length;
      while (cut > 0 && (kept[cut - 1].pos >= back || kept[cut - 1].pos < 0)) cut--;
      if (cut < kept.length) retakes++;
      kept.length = cut;
      kept.push({ ...w, pos: back });
      p = back + 1;
      continue;
    }
    if (fwd >= 0) { kept.push({ ...w, pos: fwd }); p = fwd + 1; continue; }
    // 3. not in the script: a stumble right before a restart is dropped later; otherwise keep (natural ad-lib)
    extra++;
    kept.push({ ...w, pos: -1 });
  }
  // unmatched words at the very start or end that never connect to the script are noise
  while (kept.length && kept[0].pos < 0) kept.shift();
  while (kept.length && kept[kept.length - 1].pos < 0) kept.pop();
  // a broken-off word right before a jump back that STT heard as a fragment: drop single unmatched words between two restarts
  return { keep: kept.map(({ w, s, e }) => ({ w, s, e })), retakes, fillers, extra };
}

/**
 * Turn the kept words into time ranges of the recording.
 * Pauses longer than maxPause shrink to `pause`; a cut between non-neighbouring words leaves `pause` too.
 * Returns { ranges: [[a,b]], words: [{w,s,e}] on the new time line, seconds }
 */
export function planCuts(keep, seconds, { pad = 0.08, pause = 0.28, maxPause = 0.55 } = {}) {
  if (!keep.length) return { ranges: [[0, seconds]], words: [], seconds };
  const ranges = [];
  for (const w of keep) {
    const a = Math.max(0, w.s - pad), b = Math.min(seconds, w.e + pad);
    const last = ranges[ranges.length - 1];
    if (last && a - last[1] <= maxPause) last[1] = Math.max(last[1], b); // natural gap: keep it
    else ranges.push([a, b]);
  }
  // new time line: each range follows the previous one after `pause`
  const offs = [];
  let t = 0;
  ranges.forEach(([a, b], i) => { offs.push(t - a); t += b - a + (i < ranges.length - 1 ? pause : 0); });
  const words = keep.map((w) => {
    const i = ranges.findIndex(([a, b]) => w.s >= a - 1e-6 && w.s <= b + 1e-6);
    return { w: w.w, s: +(w.s + offs[i]).toFixed(3), e: +(Math.min(w.e, ranges[i][1]) + offs[i]).toFixed(3) };
  });
  return { ranges: ranges.map(([a, b]) => [+a.toFixed(3), +b.toFixed(3)]), words, seconds: +t.toFixed(3) };
}

// Cut and join the ranges with short fades (no clicks) and a short silence between them.
export async function renderCuts(input, ranges, output, { pause = 0.28 } = {}) {
  const f = [], labels = [];
  ranges.forEach(([a, b], i) => {
    const d = b - a, fo = Math.max(0, d - 0.04);
    f.push(`[0:a]atrim=${a.toFixed(3)}:${b.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.03,afade=t=out:st=${fo.toFixed(3)}:d=0.04${i < ranges.length - 1 ? `,apad=pad_dur=${pause}` : ""}[s${i}]`);
    labels.push(`[s${i}]`);
  });
  f.push(`${labels.join("")}concat=n=${ranges.length}:v=0:a=1[out]`);
  await run("ffmpeg", ["-v", "error", "-y", "-i", input, "-filter_complex", f.join(";"), "-map", "[out]", "-ac", "1", "-ar", "24000", output]);
  return output;
}

// ---------- ElevenLabs: speech-to-text with word times, and voice isolation ----------
export async function elevenWords(file, lang, { fetchImpl = fetch } = {}) {
  const send = async (withLang) => {
    const form = new FormData();
    form.append("file", new Blob([await fs.readFile(file)], { type: "audio/wav" }), "voice.wav");
    form.append("model_id", process.env.ELEVENLABS_STT_MODEL || "scribe_v1");
    form.append("timestamps_granularity", "word");
    form.append("tag_audio_events", "false");
    if (withLang && lang) form.append("language_code", lang);
    return fetchImpl("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY }, body: form });
  };
  let r = await send(true);
  if (r.status === 400 || r.status === 422) r = await send(false);
  if (!r.ok) throw new Error(`ElevenLabs speech-to-text: HTTP ${r.status}`);
  const j = await r.json();
  return (j.words || []).filter((x) => (x.type || "word") === "word" && String(x.text || "").trim()).map((x) => ({ w: String(x.text).trim(), s: Number(x.start) || 0, e: Number(x.end) || Number(x.start) || 0 }));
}

// Remove background noise, echo and room sound. Returns the output file, or null if it couldn't.
export async function elevenIsolate(input, output, { fetchImpl = fetch } = {}) {
  const form = new FormData();
  form.append("audio", new Blob([await fs.readFile(input)], { type: "audio/wav" }), "voice.wav");
  const r = await fetchImpl("https://api.elevenlabs.io/v1/audio-isolation", { method: "POST", headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY }, body: form });
  if (!r.ok) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 1000) return null;
  const tmp = output + ".iso";
  await fs.writeFile(tmp, buf);
  try { await run("ffmpeg", ["-v", "error", "-y", "-i", tmp, "-ac", "1", "-ar", "24000", output]); } finally { await fs.rm(tmp, { force: true }); }
  return output;
}

/**
 * The whole AI edit of one voiceover.
 * wav    = cleaned recording (24 kHz mono)
 * script = what was to be read
 * hear   = async (file, lang) => [{w,s,e}] | null  (speech-to-text; null if none is set up)
 * Writes `out` and returns { file, seconds, before, words, retakes, fillers, cut, provider, isolated }.
 */
export async function aiEditVoice(wav, script, out, { lang = "bn", hear, isolate = true, fetchImpl = fetch, speechParts } = {}) {
  const before = await duration(wav);
  let src = wav, isolated = false;
  if (isolate && process.env.ELEVENLABS_API_KEY) {
    try { if (await elevenIsolate(wav, out + ".clean.wav", { fetchImpl })) { src = out + ".clean.wav"; isolated = true; } } catch { /* the free filter chain already ran */ }
  }
  try {
    let words = null, provider = "none";
    if (hear) { try { const h = await hear(src, lang); if (h?.words?.length) { words = h.words; provider = h.provider; } } catch { words = null; } }
    let plan, stats = { retakes: 0, fillers: 0 };
    if (words) {
      const t = editTake(words, script);
      stats = t;
      plan = planCuts(t.keep.length >= Math.min(3, words.length) ? t.keep : words, before);
    } else if (speechParts) {
      // no speech-to-text: only shorten long pauses
      const parts = await speechParts(src, before);
      plan = planCuts(parts.map(([s, e]) => ({ w: "", s, e })), before);
      plan.words = [];
    } else plan = { ranges: [[0, before]], words: [], seconds: before };
    await renderCuts(src, plan.ranges, out);
    const seconds = await duration(out);
    return { file: out, seconds, before, words: plan.words, retakes: stats.retakes, fillers: stats.fillers, cut: Math.max(0, before - seconds), provider, isolated };
  } finally { if (src !== wav) await fs.rm(src, { force: true }); }
}

export const voiceEditPath = (dir, name) => path.join(dir, name);
