// Text-to-speech for the reels. One function: speak(text, lang) -> WAV file + seconds.
// Providers (picked by VOICE_PROVIDER, else the first one with credentials):
//   elevenlabs  ElevenLabs: the most natural voices, Bangla, German, English, your own cloned voice,
//               a different voice per cartoon character. Env: ELEVENLABS_API_KEY
//               (optional: ELEVENLABS_VOICE = default voice id, ELEVENLABS_MODEL, ELEVENLABS_MODEL_BN)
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

// Natural English AI voices to choose from (per plan, or per day).
// [label, azure locale, azure voice, google voice, elevenlabs voice]
export const EN_VOICES = {
  "uk-f": ["🇬🇧 British · female (Sonia)", "en-GB", "en-GB-SoniaNeural", "en-GB-Neural2-A", "Xb7hH8MSUJpSbSDYk0k2"],
  "uk-m": ["🇬🇧 British · male (Ryan)", "en-GB", "en-GB-RyanNeural", "en-GB-Neural2-B", "JBFqnCBsd6RMkjVDRZzb"],
  "us-f": ["🇺🇸 American · female (Ava)", "en-US", "en-US-AvaMultilingualNeural", "en-US-Neural2-F", "EXAVITQu4vr4xnSDxMaL"],
  "us-m": ["🇺🇸 American · male (Andrew)", "en-US", "en-US-AndrewMultilingualNeural", "en-US-Neural2-D", "nPczCjzI2devNBz1zQrb"],
  "in-f": ["🇮🇳 Indian English · female (Neerja)", "en-IN", "en-IN-NeerjaNeural", "en-IN-Neural2-A", "pFZP5JQG7iQjIQuC4Bku"],
  "in-m": ["🇮🇳 Indian English · male (Prabhat)", "en-IN", "en-IN-PrabhatNeural", "en-IN-Neural2-B", "IKne3meq5aSn9XLyUdCD"],
};
// A voice from the user's own ElevenLabs library (their clone, or one they added) is "el:<voice id>".
const EL_ID = /^el:([A-Za-z0-9]{8,40})$/;
export const isElVoice = (id) => EL_ID.test(String(id || ""));
export const enVoice = (id) => (EN_VOICES[id] || isElVoice(id) ? id : "uk-f");

// Voices for cartoon characters, by gender and age, so Ma, Rafi and Herr Weber each sound different.
// ElevenLabs premade voices (multilingual: they speak Bangla too); Azure: the Bangla/German/English neural voices.
export const CHARACTER_VOICES = {
  elevenlabs: {
    "f-young": ["cgSgspJ2msm6clMCkdW9", "FGY2WhTYpPnrIDTdsKH5", "pFZP5JQG7iQjIQuC4Bku"],
    "f-adult": ["EXAVITQu4vr4xnSDxMaL", "XrExE9yKIg1WjnnlVkGX", "Xb7hH8MSUJpSbSDYk0k2"],
    "f-old": ["XrExE9yKIg1WjnnlVkGX", "Xb7hH8MSUJpSbSDYk0k2"],
    "m-young": ["TX3LPaxmHKxFdv7VOQHJ", "IKne3meq5aSn9XLyUdCD", "bIHbv24MWmeRgasZH58o"],
    "m-adult": ["nPczCjzI2devNBz1zQrb", "cjVigY5qzO86Huf0OWal", "iP95p4xoKVk53GoZ742B", "onwK4e9ZLuTAKqWW03F9"],
    "m-old": ["pqHfZKP75CvOlQylNhV4", "JBFqnCBsd6RMkjVDRZzb"],
  },
  azure: {
    bn: { f: ["bn-BD-NabanitaNeural", "bn-IN-TanishaaNeural"], m: ["bn-BD-PradeepNeural", "bn-IN-BashkarNeural"] },
    de: { f: ["de-DE-KatjaNeural", "de-DE-AmalaNeural"], m: ["de-DE-ConradNeural", "de-DE-KillianNeural"] },
    en: { f: ["en-GB-SoniaNeural", "en-GB-LibbyNeural"], m: ["en-GB-RyanNeural", "en-GB-ThomasNeural"] },
  },
};
const pickBy = (list, key) => list[parseInt(crypto.createHash("md5").update(String(key)).digest("hex").slice(0, 6), 16) % list.length];
// character = { id, gender: "m"|"f", age: "young"|"adult"|"old", voice?: "el:..." }
export function characterVoice(provider, character, lang) {
  if (!character) return "";
  if (provider === "elevenlabs") {
    if (isElVoice(character.voice)) return character.voice;
    const pool = CHARACTER_VOICES.elevenlabs[`${character.gender === "f" ? "f" : "m"}-${["young", "adult", "old"].includes(character.age) ? character.age : "adult"}`];
    return "el:" + pickBy(pool, character.id || character.name || "x");
  }
  if (provider === "azure") {
    const pool = (CHARACTER_VOICES.azure[lang] || CHARACTER_VOICES.azure.en)[character.gender === "f" ? "f" : "m"];
    return "az:" + pickBy(pool, character.id || character.name || "x");
  }
  return "";
}

let espeakFound;
const hasEspeak = () => (espeakFound ??= ["/usr/bin/espeak-ng", "/usr/local/bin/espeak-ng"].some((p) => existsSync(p)));

export function voiceProvider() {
  const v = (process.env.VOICE_PROVIDER || "").toLowerCase();
  if (["elevenlabs", "azure", "google", "espeak", "none"].includes(v)) return v;
  if (process.env.ELEVENLABS_API_KEY) return "elevenlabs";
  if (process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION) return "azure";
  if (process.env.GOOGLE_TTS_KEY) return "google";
  return hasEspeak() ? "espeak" : "none";
}

const xml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));

// Exported for tests: the exact HTTP request each cloud provider gets.
// ElevenLabs: which voice and model a line uses.
export const EL_DEFAULT = { bn: "XrExE9yKIg1WjnnlVkGX", de: "EXAVITQu4vr4xnSDxMaL", en: "Xb7hH8MSUJpSbSDYk0k2" };
export function elVoiceFor(lang, voiceId) {
  if (isElVoice(voiceId)) return voiceId.slice(3);
  if (lang === "en" && EN_VOICES[voiceId]) return EN_VOICES[voiceId][4];
  const env = process.env[`ELEVENLABS_VOICE_${String(lang).toUpperCase()}`] || process.env.ELEVENLABS_VOICE || "";
  return /^[A-Za-z0-9]{8,40}$/.test(env) ? env : EL_DEFAULT[lang] || EL_DEFAULT.en;
}
// Bangla needs Eleven v3 (70+ languages); English and German sound best on Multilingual v2.
export const elModelFor = (lang) => (lang === "bn" ? process.env.ELEVENLABS_MODEL_BN || "eleven_v3" : process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2");

export function cloudRequest(provider, text, lang, { rate = 0.9, voiceId = "", withLang = true } = {}) {
  const en = lang === "en" && EN_VOICES[voiceId];
  if (provider === "elevenlabs") {
    const body = { text, model_id: elModelFor(lang), voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.25, use_speaker_boost: true, speed: Math.min(1.2, Math.max(0.7, rate + 0.08)) } };
    if (withLang && ["bn", "de", "en"].includes(lang)) body.language_code = lang;
    return {
      url: `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(elVoiceFor(lang, voiceId))}?output_format=mp3_44100_128`,
      init: { method: "POST", headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY || "", "Content-Type": "application/json", Accept: "audio/mpeg" }, body: JSON.stringify(body) },
    };
  }
  if (provider === "azure") {
    const az = String(voiceId).startsWith("az:") ? voiceId.slice(3) : "";
    const [locale, name] = az ? [az.split("-").slice(0, 2).join("-"), az] : en ? [en[1], en[2]] : VOICES.azure[lang] || VOICES.azure.en;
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
// Self-repair: when a cloud voice fails (no credit left, network, outage), the next voice that is set up says the line,
// so a video is never lost because of one service. Each switch is counted for the system check.
export const voiceFallbacks = { count: 0, last: "" };
export function backupProviders(provider) {
  const all = [process.env.ELEVENLABS_API_KEY && "elevenlabs", process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION && "azure", process.env.GOOGLE_TTS_KEY && "google", hasEspeak() && "espeak"].filter(Boolean);
  return all.filter((p) => p !== provider);
}
export async function speak(text, lang, opts = {}) {
  const provider = opts.provider || voiceProvider();
  try { return await speakWith(text, lang, { ...opts, provider }); }
  catch (err) {
    if (opts.fallback === false || provider === "espeak" || provider === "none") throw err;
    for (const p of backupProviders(provider)) {
      try {
        const r = await speakWith(text, lang, { ...opts, provider: p, voiceId: p === provider ? opts.voiceId : "" });
        voiceFallbacks.count++; voiceFallbacks.last = `${provider} failed (${String(err.message).slice(0, 80)}), used ${p}`;
        return r;
      } catch { /* try the next one */ }
    }
    throw err;
  }
}
async function speakWith(text, lang, { provider = voiceProvider(), fetchImpl = fetch, voiceId = "" } = {}) {
  text = String(text || "").replace(/\s+/g, " ").trim().slice(0, 600);
  if (!text || provider === "none") return null;
  await fs.mkdir(CACHE, { recursive: true });
  // the voice is part of the cache key when it changes the sound
  const vkey = (lang === "en" && EN_VOICES[voiceId]) || isElVoice(voiceId) || String(voiceId).startsWith("az:") ? voiceId + "|" : "";
  const key = crypto.createHash("sha256").update(`${provider}|${lang}|${vkey}${provider === "elevenlabs" ? elModelFor(lang) + "|" : ""}${text}`).digest("hex").slice(0, 32);
  const out = path.join(CACHE, `${key}.wav`);
  if (!existsSync(out)) {
    const tmp = `${out}.${process.pid}.tmp.wav`;
    if (provider === "espeak") {
      const [, voice] = VOICES.espeak[lang] || VOICES.espeak.en;
      await run("espeak-ng", ["-v", voice, "-s", lang === "bn" ? "135" : "120", "-w", tmp, "--", text]);
    } else {
      let { url, init } = cloudRequest(provider, text, lang, { voiceId });
      let res = await fetchImpl(url, init);
      // a model that does not take language_code answers 400/422: try once more without it
      if (provider === "elevenlabs" && (res.status === 400 || res.status === 422)) ({ url, init } = cloudRequest(provider, text, lang, { voiceId, withLang: false })), (res = await fetchImpl(url, init));
      if (!res.ok) throw new Error(`${provider} voice failed: HTTP ${res.status}${provider === "elevenlabs" ? elHint(res.status, await res.text().catch(() => "")) : ""}`);
      const buf = provider === "google" ? Buffer.from((await res.json()).audioContent || "", "base64") : Buffer.from(await res.arrayBuffer());
      if (buf.length < 100) throw new Error(`${provider} voice returned no audio`);
      if (provider === "elevenlabs") {
        // MP3 from ElevenLabs -> the same WAV format as the other voices
        const mp3 = `${out}.${process.pid}.tmp.mp3`;
        await fs.writeFile(mp3, buf);
        try { await run("ffmpeg", ["-v", "error", "-y", "-i", mp3, "-ar", "24000", "-ac", "1", tmp]); } finally { await fs.rm(mp3, { force: true }); }
      } else await fs.writeFile(tmp, buf);
    }
    await fs.rename(tmp, out);
  }
  return { file: out, seconds: await duration(out) };
}

function elHint(status, body) {
  const m = /"message"\s*:\s*"([^"]{1,160})/.exec(body)?.[1] || "";
  if (status === 401) return " (ElevenLabs key not accepted: check ELEVENLABS_API_KEY)";
  if (status === 402 || /quota|credits/i.test(m)) return " (ElevenLabs: no characters left this month, top up or upgrade the plan)";
  if (status === 404) return " (ElevenLabs: that voice is not in your library)";
  return m ? ` (${m})` : "";
}

// The user's ElevenLabs voices (their clones and saved voices first), for the voice picker. Key stays on the server.
export async function elevenVoices({ fetchImpl = fetch } = {}) {
  if (!process.env.ELEVENLABS_API_KEY) return [];
  const res = await fetchImpl("https://api.elevenlabs.io/v1/voices", { headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY } });
  if (!res.ok) throw new Error(`ElevenLabs voices: HTTP ${res.status}${elHint(res.status, await res.text().catch(() => ""))}`);
  const j = await res.json();
  const own = (c) => (["cloned", "generated", "professional"].includes(c) ? 0 : 1);
  return (j.voices || [])
    .map((v) => ({ id: "el:" + v.voice_id, name: String(v.name || "Voice").slice(0, 60), category: v.category || "", own: own(v.category) === 0,
      about: [v.labels?.gender, v.labels?.age, v.labels?.accent, v.labels?.description || v.labels?.descriptive].filter(Boolean).join(" · ").slice(0, 80), preview: v.preview_url || "" }))
    .filter((v) => isElVoice(v.id))
    .sort((a, b) => own(a.category) - own(b.category) || a.name.localeCompare(b.name));
}

// ElevenLabs characters left this month (shown on the System check).
export async function elevenQuota({ fetchImpl = fetch } = {}) {
  if (!process.env.ELEVENLABS_API_KEY) return null;
  const res = await fetchImpl("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY } });
  if (!res.ok) throw new Error(`HTTP ${res.status}${elHint(res.status, "")}`);
  const j = await res.json();
  return { tier: j.tier || "", used: j.character_count || 0, limit: j.character_limit || 0 };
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
  for (const [lang, text, voiceId] of lines) { const s = await speak(text, lang, voiceId ? { ...opts, voiceId } : opts); if (s) parts.push(s.file); }
  if (!parts.length) return null;
  const args = ["-y"], f = [];
  parts.forEach((p) => args.push("-i", p));
  parts.forEach((_, i) => f.push(`[${i}:a]aresample=24000,aformat=channel_layouts=mono,apad=pad_dur=0.35[a${i}]`));
  f.push(`${parts.map((_, i) => `[a${i}]`).join("")}concat=n=${parts.length}:v=0:a=1[out]`);
  await run("ffmpeg", [...args, "-filter_complex", f.join(";"), "-map", "[out]", outFile]);
  return { file: outFile, seconds: await duration(outFile) };
}
