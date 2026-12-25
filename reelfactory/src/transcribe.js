// Speech to text with word times, for the person's own clips (talking head, screen recording with voice).
// Providers, first that works:
//   elevenlabs  ElevenLabs Scribe (same key as the voices: ELEVENLABS_API_KEY), Bangla/German/English with word times
//   azure    Azure Speech "fast transcription" (same key as the voice: AZURE_SPEECH_KEY, AZURE_SPEECH_REGION)
//   whisper  faster-whisper on the server, free and offline (pip install faster-whisper; WHISPER_MODEL=small by default)
//   typed    the person types what they said; words are spread over the parts of the clip where someone speaks
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import { duration } from "./voice.js";
import { elevenWords } from "./voiceedit.js";

const run = promisify(execFile);
const LOCALES = { bn: "bn-IN", de: "de-DE", en: "en-US" };

let whisperOk;
export async function whisperAvailable() {
  if (whisperOk !== undefined) return whisperOk;
  try { await run("python3", ["-c", "import faster_whisper"], { timeout: 20000 }); whisperOk = true; } catch { whisperOk = false; }
  return whisperOk;
}

export async function transcribeProvider() {
  if (process.env.ELEVENLABS_API_KEY) return "elevenlabs";
  if (process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION) return "azure";
  if (await whisperAvailable()) return "whisper";
  return "typed";
}

// The clip's sound as 16 kHz mono WAV (what both providers want).
async function toWav(file, out) {
  await run("ffmpeg", ["-y", "-i", file, "-vn", "-ac", "1", "-ar", "16000", "-t", "300", out]);
  return out;
}

// Exported for tests: turn Azure's answer into [{w, s, e}].
export function azureWords(json) {
  const out = [];
  for (const ph of json.phrases || []) {
    if (Array.isArray(ph.words) && ph.words.length) {
      for (const w of ph.words) out.push({ w: String(w.text), s: w.offsetMilliseconds / 1000, e: (w.offsetMilliseconds + w.durationMilliseconds) / 1000 });
    } else {
      const ws = String(ph.text || "").split(/\s+/).filter(Boolean), s = ph.offsetMilliseconds / 1000, d = ph.durationMilliseconds / 1000;
      ws.forEach((w, i) => out.push({ w, s: s + (d * i) / ws.length, e: s + (d * (i + 1)) / ws.length }));
    }
  }
  return out;
}

export async function azureTranscribe(wav, lang, { fetchImpl = fetch } = {}) {
  const url = `https://${process.env.AZURE_SPEECH_REGION}.api.cognitive.microsoft.com/speechtotext/transcriptions:transcribe?api-version=2024-11-15`;
  const form = new FormData();
  form.append("audio", new Blob([await fs.readFile(wav)], { type: "audio/wav" }), "audio.wav");
  form.append("definition", JSON.stringify({ locales: [LOCALES[lang] || "en-US"], wordLevelTimestampsEnabled: true }));
  const r = await fetchImpl(url, { method: "POST", headers: { "Ocp-Apim-Subscription-Key": process.env.AZURE_SPEECH_KEY }, body: form });
  if (!r.ok) throw new Error(`Speech-to-text failed (${r.status})`);
  return azureWords(await r.json());
}

const PY = `
import json, sys, os
from faster_whisper import WhisperModel
m = WhisperModel(os.environ.get("WHISPER_MODEL", "small"), device="cpu", compute_type="int8")
segs, info = m.transcribe(sys.argv[1], language=(sys.argv[2] or None), word_timestamps=True, vad_filter=True)
out = []
for s in segs:
    for w in (s.words or []):
        out.append({"w": w.word.strip(), "s": round(w.start, 2), "e": round(w.end, 2)})
print(json.dumps(out))
`;
export async function whisperTranscribe(wav, lang) {
  const { stdout } = await run("python3", ["-c", PY, wav, lang || ""], { timeout: 15 * 60e3, maxBuffer: 1 << 26 });
  return JSON.parse(stdout.trim().split("\n").pop()).filter((x) => x.w);
}

// Where does someone speak? [[start, end], ...] from ffmpeg's silence detector.
export async function speechParts(wav, seconds) {
  let log = "";
  try { const r = await run("ffmpeg", ["-i", wav, "-af", "silencedetect=noise=-35dB:d=0.35", "-f", "null", "-"]); log = r.stderr; } catch (e) { log = String(e.stderr || ""); }
  const parts = [];
  let start = 0;
  for (const line of log.split("\n")) {
    const a = line.match(/silence_start: ([\d.]+)/), b = line.match(/silence_end: ([\d.]+)/);
    if (a) { const s = Number(a[1]); if (s - start > 0.2) parts.push([start, s]); }
    if (b) start = Number(b[1]);
  }
  if (seconds - start > 0.2) parts.push([start, seconds]);
  return parts.length ? parts : [[0, seconds]];
}

// Typed text: spread the words over the speaking parts, longer words get more time.
export function spreadWords(text, parts) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const total = parts.reduce((n, [a, b]) => n + (b - a), 0) || 1;
  const weight = words.reduce((n, w) => n + w.length + 1, 0) || 1;
  const out = [];
  let k = 0, acc = 0;
  for (const w of words) {
    const len = (total * (w.length + 1)) / weight;
    let pos = acc;
    while (k < parts.length - 1 && pos >= parts[k][1] - parts[k][0]) { pos -= parts[k][1] - parts[k][0]; acc -= parts[k][1] - parts[k][0]; k++; }
    const s = parts[k][0] + pos;
    out.push({ w, s, e: Math.min(parts[k][1], s + len) });
    acc += len;
  }
  return out;
}

// Main entry: words with times for a clip. text = what the person typed (used if no speech-to-text is set up, or always if given).
export async function transcribe(file, { lang = "en", text = "", workDir } = {}) {
  const dir = workDir || path.dirname(file);
  const wav = await toWav(file, path.join(dir, `stt-${process.pid}-${Date.now()}.wav`));
  try {
    const seconds = await duration(wav);
    if (String(text).trim()) return { words: spreadWords(text, await speechParts(wav, seconds)), seconds, provider: "typed" };
    const p = await transcribeProvider();
    if (p === "elevenlabs") return { words: await elevenWords(wav, lang), seconds, provider: p };
    if (p === "azure") return { words: await azureTranscribe(wav, lang), seconds, provider: p };
    if (p === "whisper") return { words: await whisperTranscribe(wav, lang), seconds, provider: p };
    return { words: [], seconds, provider: "none" };
  } finally { await fs.rm(wav, { force: true }); }
}

// Real speech-to-text only (no typed text): what was actually said, with times. null when none is set up.
export async function listen(file, lang = "en", { workDir } = {}) {
  const p = await transcribeProvider();
  if (p === "typed") return null;
  const dir = workDir || path.dirname(file);
  const wav = await toWav(file, path.join(dir, `stt-${process.pid}-${Date.now()}.wav`));
  try {
    const words = p === "elevenlabs" ? await elevenWords(wav, lang) : p === "azure" ? await azureTranscribe(wav, lang) : await whisperTranscribe(wav, lang);
    return { words, provider: p };
  } finally { await fs.rm(wav, { force: true }); }
}
