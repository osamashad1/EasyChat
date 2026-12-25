// Text-to-speech for the reels. One function: speak(text, lang) -> WAV file + seconds.
// Providers (picked by VOICE_PROVIDER, else the first one with credentials):
//   azure   Microsoft Azure Speech: natural Bangla (bn-BD), German and English voices. Env: AZURE_SPEECH_KEY, AZURE_SPEECH_REGION
//   google  Google Cloud Text-to-Speech (bn-IN, de-DE, en-GB). Env: GOOGLE_TTS_KEY
//   espeak  espeak-ng, free and offline, robotic: for testing only
//   none    silent reels
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const run = promisify(execFile);
const CACHE = process.env.VOICE_CACHE || path.join(os.tmpdir(), "reel-voice-cache");

export const VOICES = {
  azure: { bn: ["bn-BD", "bn-BD-NabanitaNeural"], de: ["de-DE", "de-DE-KatjaNeural"], en: ["en-GB", "en-GB-SoniaNeural"] },
  google: { bn: ["bn-IN", ""], de: ["de-DE", ""], en: ["en-GB", ""] },
  espeak: { bn: ["bn", "bn"], de: ["de", "de"], en: ["en-gb", "en-gb"] },
};

// Natural English AI voices to choose from (per plan, or per day). [label, azure locale, azure voice, google voice]
export const EN_VOICES = {
  "uk-f": ["🇬🇧 British · female (Sonia)", "en-GB", "en-GB-SoniaNeural", "en-GB-Neural2-A"],
  "uk-m": ["🇬🇧 British · male (Ryan)", "en-GB", "en-GB-RyanNeural", "en-GB-Neural2-B"],
  "us-f": ["🇺🇸 American · female (Ava)", "en-US", "en-US-AvaMultilingualNeural", "en-US-Neural2-F"],
  "us-m": ["🇺🇸 American · male (Andrew)", "en-US", "en-US-AndrewMultilingualNeural", "en-US-Neural2-D"],
  "in-f": ["🇮🇳 Indian English · female (Neerja)", "en-IN", "en-IN-NeerjaNeural", "en-IN-Neural2-A"],
  "in-m": ["🇮🇳 Indian English · male (Prabhat)", "en-IN", "en-IN-PrabhatNeural", "en-IN-Neural2-B"],
};
export const enVoice = (id) => (EN_VOICES[id] ? id : "uk-f");

let espeakFound;
const hasEspeak = () => (espeakFound ??= ["/usr/bin/espeak-ng", "/usr/local/bin/espeak-ng"].some((p) => existsSync(p)));

export function voiceProvider() {
  const v = (process.env.VOICE_PROVIDER || "").toLowerCase();
  if (["azure", "google", "espeak", "none"].includes(v)) return v;
  if (process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION) return "azure";
  if (process.env.GOOGLE_TTS_KEY) return "google";
  return hasEspeak() ? "espeak" : "none";
}

const xml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));

// Exported for tests: the exact HTTP request each cloud provider gets.
export function cloudRequest(provider, text, lang, { rate = 0.9, voiceId = "" } = {}) {
  const en = lang === "en" && EN_VOICES[voiceId];
  if (provider === "azure") {
    const [locale, name] = en ? [en[1], en[2]] : VOICES.azure[lang] || VOICES.azure.en;
    return {
      url: `https://${encodeURIComponent(process.env.AZURE_SPEECH_REGION || "")}.tts.speech.microsoft.com/cognitiveservices/v1`,
      init: {
        method: "POST",
        headers: { "Ocp-Apim-Subscription-Key": process.env.AZURE_SPEECH_KEY || "", "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "riff-24khz-16bit-mono-pcm", "User-Agent": "reeldesk" },
        body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${locale}"><voice name="${name}"><prosody rate="${Math.round((rate - 1) * 100)}%">${xml(text)}</prosody></voice></speak>`,
      },
    };
  }
  if (provider === "google") {
    const [code] = en ? [en[1]] : VOICES.google[lang] || VOICES.google.en;
    return {
      url: `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(process.env.GOOGLE_TTS_KEY || "")}`,
      init: { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input: { text }, voice: { languageCode: code, ...(en ? { name: en[3] } : {}) }, audioConfig: { audioEncoding: "LINEAR16", sampleRateHertz: 24000, speakingRate: rate } }) },
    };
  }
  throw new Error("not a cloud provider");
}

export async function duration(file) {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  return Number(stdout.trim()) || 0;
}

// Speak one line. Cached by provider + language + text, so repeats cost nothing.
export async function speak(text, lang, { provider = voiceProvider(), fetchImpl = fetch, voiceId = "" } = {}) {
  text = String(text || "").replace(/\s+/g, " ").trim().slice(0, 600);
  if (!text || provider === "none") return null;
  await fs.mkdir(CACHE, { recursive: true });
  const key = crypto.createHash("sha256").update(`${provider}|${lang}|${lang === "en" && EN_VOICES[voiceId] ? voiceId + "|" : ""}${text}`).digest("hex").slice(0, 32);
  const out = path.join(CACHE, `${key}.wav`);
  if (!existsSync(out)) {
    const tmp = `${out}.${process.pid}.tmp.wav`;
    if (provider === "espeak") {
      const [, voice] = VOICES.espeak[lang] || VOICES.espeak.en;
      await run("espeak-ng", ["-v", voice, "-s", lang === "bn" ? "135" : "120", "-w", tmp, "--", text]);
    } else {
      const { url, init } = cloudRequest(provider, text, lang, { voiceId });
      const res = await fetchImpl(url, init);
      if (!res.ok) throw new Error(`${provider} voice failed: HTTP ${res.status}`);
      const buf = provider === "google" ? Buffer.from((await res.json()).audioContent || "", "base64") : Buffer.from(await res.arrayBuffer());
      if (buf.length < 100) throw new Error(`${provider} voice returned no audio`);
      await fs.writeFile(tmp, buf);
    }
    await fs.rename(tmp, out);
  }
  return { file: out, seconds: await duration(out) };
}

// The lines spoken over each of the 5 scenes: [language, text].
export function narration(card, pack) {
  const t = pack.voiceLang || "de";
  return [
    [["bn", card.hook_bn || pack.hook[0]]],
    [[t, card.word], [t, card.word]],
    [["bn", card.meaning_bn]],
    card.scenario?.lines?.length
      ? [...card.scenario.lines.slice(0, 2).map((l) => [t, l.text]), ["bn", card.scenario.lines.slice(0, 2).map((l) => l.text_bn).join(" ")]]
      : [[t, card.example ?? card.example_de], ["bn", card.example_bn]],
    [["bn", card.tip_bn]],
    [["bn", card.question_bn || "কমেন্টে এই শব্দ দিয়ে একটা বাক্য লিখুন"]],
  ];
}

// Speak all lines of one scene into one WAV with short pauses. Returns { file, seconds } or null.
export async function sceneAudio(lines, outFile, opts = {}) {
  const parts = [];
  for (const [lang, text] of lines) { const s = await speak(text, lang, opts); if (s) parts.push(s.file); }
  if (!parts.length) return null;
  const args = ["-y"], f = [];
  parts.forEach((p) => args.push("-i", p));
  parts.forEach((_, i) => f.push(`[${i}:a]aresample=24000,aformat=channel_layouts=mono,apad=pad_dur=0.35[a${i}]`));
  f.push(`${parts.map((_, i) => `[a${i}]`).join("")}concat=n=${parts.length}:v=0:a=1[out]`);
  await run("ffmpeg", [...args, "-filter_complex", f.join(";"), "-map", "[out]", outFile]);
  return { file: outFile, seconds: await duration(outFile) };
}
