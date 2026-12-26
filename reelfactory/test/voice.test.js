// ElevenLabs voices, per-character voices and the Keys page. No real network calls: fetch is stubbed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
// before the voice module loads: its own cache folder, so nothing is served from an earlier run
process.env.VOICE_CACHE = await fs.mkdtemp(path.join(os.tmpdir(), "voice-cache-"));
let dir;
before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "voice-"));
  process.env.REEL_DEMO = "1";
});
after(async () => { delete process.env.ELEVENLABS_API_KEY; await fs.rm(dir, { recursive: true, force: true }); await fs.rm(process.env.VOICE_CACHE, { recursive: true, force: true }); });

const V = await import("../src/voice.js");
const { motionNarration } = await import("../src/motion.js");
const { CARTOON_DEMOS } = await import("../src/formats.js");

test("ElevenLabs: chosen first, right request, MP3 turned into WAV, clear errors", async () => {
  process.env.ELEVENLABS_API_KEY = "test-only-elevenlabs-placeholder-01";
  assert.equal(V.voiceProvider(), "elevenlabs");

  const bn = V.cloudRequest("elevenlabs", "হ্যালো", "bn", {});
  assert.match(bn.url, /^https:\/\/api\.elevenlabs\.io\/v1\/text-to-speech\/[A-Za-z0-9]+\?output_format=mp3_44100_128$/);
  assert.equal(bn.init.headers["xi-api-key"], process.env.ELEVENLABS_API_KEY);
  const body = JSON.parse(bn.init.body);
  assert.equal(body.model_id, "eleven_v3", "Bangla uses the 70+ language model");
  assert.equal(body.language_code, "bn");
  assert.equal(JSON.parse(V.cloudRequest("elevenlabs", "Hi", "en", { voiceId: "uk-m" }).init.body).model_id, "eleven_multilingual_v2");
  assert.ok(V.cloudRequest("elevenlabs", "Hi", "en", { voiceId: "uk-m" }).url.includes(V.EN_VOICES["uk-m"][4]), "English presets map to ElevenLabs voices");
  assert.ok(V.cloudRequest("elevenlabs", "হ্যালো", "bn", { voiceId: "el:MyCloneVoice123" }).url.includes("/MyCloneVoice123?"), "the user's own voice works in any language");
  assert.equal(JSON.parse(V.cloudRequest("elevenlabs", "x", "bn", { withLang: false }).init.body).language_code, undefined);

  const mp3 = path.join(dir, "tone.mp3");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=f=330:d=1.2", "-c:a", "libmp3lame", mp3]);
  const bytes = await fs.readFile(mp3);
  const calls = [];
  const ok = async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return calls.length === 1 ? new Response("bad language", { status: 422 }) : new Response(bytes, { status: 200 }); };
  const s = await V.speak("আমি জার্মানিতে থাকি", "bn", { fetchImpl: ok });
  assert.equal(calls.length, 2, "retried once without language_code after a 422");
  assert.equal(calls[1].body.language_code, undefined);
  assert.ok(s.file.endsWith(".wav") && s.seconds > 1 && s.seconds < 1.6);
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "stream=sample_rate,channels", "-of", "csv=p=0", s.file]);
  assert.equal(stdout.trim(), "24000,1");
  // cached: the same line costs nothing the second time
  await V.speak("আমি জার্মানিতে থাকি", "bn", { fetchImpl: async () => { throw new Error("should be cached"); } });

  await assert.rejects(V.speak("new line", "en", { fallback: false, fetchImpl: async () => new Response('{"detail":{"message":"quota exceeded"}}', { status: 401 }) }), /key not accepted/);
  await assert.rejects(V.speak("other line", "en", { fallback: false, fetchImpl: async () => new Response('{"detail":{"message":"This request exceeds your quota"}}', { status: 402 }) }), /no characters left/);
  // self-repair: no credit left → the next voice that is set up (here the offline voice) says the line
  const n0 = V.voiceFallbacks.count;
  const fb = await V.speak("a line when the credit is gone", "en", { fetchImpl: async () => new Response('{"detail":{"message":"This request exceeds your quota"}}', { status: 402 }) });
  assert.ok(fb.seconds > 0.3 && V.voiceFallbacks.count === n0 + 1 && /used espeak/.test(V.voiceFallbacks.last));

  // the voice list: own clones first, key never in the result
  const list = await V.elevenVoices({ fetchImpl: async (u, i) => { assert.equal(i.headers["xi-api-key"], process.env.ELEVENLABS_API_KEY); return Response.json({ voices: [
    { voice_id: "premadeAAAA1111", name: "Alice", category: "premade", labels: { gender: "female", accent: "british" } },
    { voice_id: "myCloneBBBB2222", name: "Osama", category: "cloned", labels: {} }] }); } });
  assert.deepEqual(list.map((v) => [v.id, v.own]), [["el:myCloneBBBB2222", true], ["el:premadeAAAA1111", false]]);
  assert.ok(!JSON.stringify(list).includes(process.env.ELEVENLABS_API_KEY));
});

test("cartoon characters each get their own fitting voice", () => {
  const ma = V.characterVoice("elevenlabs", { id: "ma", gender: "f", age: "old" }, "bn");
  const rafi = V.characterVoice("elevenlabs", { id: "rafi", gender: "m", age: "young" }, "bn");
  assert.ok(V.CHARACTER_VOICES.elevenlabs["f-old"].includes(ma.slice(3)));
  assert.ok(V.CHARACTER_VOICES.elevenlabs["m-young"].includes(rafi.slice(3)));
  assert.equal(ma, V.characterVoice("elevenlabs", { id: "ma", gender: "f", age: "old" }, "bn"), "same character, same voice every video");
  assert.equal(V.characterVoice("elevenlabs", { id: "x", gender: "f", voice: "el:ChosenVoice99" }, "bn"), "el:ChosenVoice99");
  assert.match(V.characterVoice("azure", { id: "baba", gender: "m" }, "bn"), /^az:bn-(BD|IN)-\w+Neural$/);
  assert.equal(V.characterVoice("espeak", { id: "ma" }, "bn"), "");

  const lines = motionNarration(CARTOON_DEMOS[0], "elevenlabs");
  const voices = lines.filter((l) => l.length).map((l) => l[0][2] || "narrator");
  assert.ok(voices.includes(ma) && voices.includes(rafi), "Ma and Rafi speak in their own voices");
  assert.equal(voices.at(-1), "narrator", "the ending is said by the narrator voice");
  const az = V.cloudRequest("azure", "x", "bn", { voiceId: "az:bn-BD-PradeepNeural" });
  assert.ok(az.init.body.includes('name="bn-BD-PradeepNeural"') && az.init.body.includes('xml:lang="bn-BD"'));
});

test("Keys page: owner pastes keys, they work at once, values never come back", async () => {
  delete process.env.ELEVENLABS_API_KEY; delete process.env.PEXELS_API_KEY;
  const { createApp } = await import("../src/server.js");
  const app = createApp({ dataDir: path.join(dir, "srv"), token: "owner-pass-123" });
  await app.ready;
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const login = async (u, p) => (await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: u, password: p }) })).headers.get("set-cookie").split(";")[0];
    const ck = await login("owner", "owner-pass-123");
    const api = async (m, u, b, c = ck) => { const r = await fetch(base + u, { method: m, headers: { cookie: c, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: await r.json().catch(() => null), text: "" }; };

    const k0 = await api("GET", "/api/keys");
    assert.equal(k0.status, 200);
    assert.equal(k0.body.keys.find((k) => k.key === "ELEVENLABS_API_KEY").set, false);

    const secret = "test-only-not-a-real-key-zz1234";
    const bad = await api("PUT", "/api/keys", { values: { ELEVENLABS_API_KEY: "short" } });
    assert.equal(bad.status, 400);
    const put = await api("PUT", "/api/keys", { values: { ELEVENLABS_API_KEY: secret, NOT_A_KEY: "x".repeat(30) } });
    assert.equal(put.status, 200);
    assert.equal(put.body.voiceProvider, "elevenlabs", "used at once, no restart");
    assert.equal(process.env.ELEVENLABS_API_KEY, secret);
    assert.equal(process.env.NOT_A_KEY, undefined, "only known keys");
    const all = JSON.stringify((await api("GET", "/api/keys")).body);
    assert.ok(!all.includes(secret) && all.includes("…1234"), "only the last 4 characters are shown");
    const st = await fs.stat(path.join(dir, "srv", "keys.json"));
    assert.equal(st.mode & 0o077, 0, "keys file readable by the server only");

    // a family member can't see or change keys
    await api("POST", "/api/users", { name: "Sis", username: "sis", password: "sister-pass-1" });
    const mk = await login("sis", "sister-pass-1");
    assert.equal((await api("GET", "/api/keys", null, mk)).status, 403);
    assert.equal((await api("PUT", "/api/keys", { values: { ELEVENLABS_API_KEY: "" } }, mk)).status, 403);

    // a restart loads the saved keys
    delete process.env.ELEVENLABS_API_KEY;
    const app2 = createApp({ dataDir: path.join(dir, "srv"), token: "owner-pass-123" });
    await app2.ready;
    assert.equal(process.env.ELEVENLABS_API_KEY, secret);

    // remove: back to no voice key
    await api("PUT", "/api/keys", { values: { ELEVENLABS_API_KEY: "" } });
    assert.equal(process.env.ELEVENLABS_API_KEY, undefined);
    assert.notEqual(V.voiceProvider(), "elevenlabs");
  } finally { srv.close(); }
});
