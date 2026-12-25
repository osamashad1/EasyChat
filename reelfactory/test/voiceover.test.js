import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

process.env.REEL_DEMO = "1";
const run = promisify(execFile);
const { createApp } = await import("../src/server.js");
const { sceneBounds, splitVoice, sceneTexts, cleanVoice } = await import("../src/voiceover.js");
const { renderOverlay, overlayNarration } = await import("../src/render.js");
const { OVERLAY_DEMOS } = await import("../src/formats.js");
const { cloudRequest, EN_VOICES } = await import("../src/voice.js");
const { spreadWords, speechParts } = await import("../src/transcribe.js");
const { probe } = await import("../src/qa.js");

let dir;
before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "vo-")); });
after(async () => { await fs.rm(dir, { recursive: true, force: true }); });

// "Record" someone reading the script: each scene's text with a pause between, like a person would.
async function readOut(texts, file) {
  const parts = [];
  for (const [i, t] of texts.entries()) {
    if (!t) continue;
    const f = path.join(dir, `r${i}.wav`);
    await run("espeak-ng", ["-v", "en-gb", "-s", "150", "-w", f, "--", t]);
    parts.push(f);
  }
  const args = ["-v", "error", "-y"], fl = [];
  parts.forEach((p, i) => { args.push("-i", p); fl.push(`[${i}:a]aresample=24000,apad=pad_dur=0.6[a${i}]`); });
  fl.push(`${parts.map((_, i) => `[a${i}]`).join("")}concat=n=${parts.length}:v=0:a=1,adelay=700[out]`);
  await run("ffmpeg", [...args, "-filter_complex", fl.join(";"), "-map", "[out]", "-c:a", "libmp3lame", file]);
}

test("scene boundaries follow the words", () => {
  const texts = ["one two three", "four five", "six"];
  const words = ["one", "two", "three", "four", "five", "six"].map((w, i) => ({ w, s: i, e: i + 0.8 }));
  const b = sceneBounds(texts, words, 6);
  assert.deepEqual(b.map(([a, z]) => [Number(a.toFixed(2)), Number(z.toFixed(2))]), [[0, 2.9], [2.9, 4.9], [4.9, 6]]);
  // transcript with extra words still splits in order
  const more = [...words, { w: "um", s: 6, e: 6.3 }];
  const b2 = sceneBounds(texts, more, 7);
  assert.ok(b2.every(([a, z]) => z >= a) && b2[2][1] === 7);
  // English AI voice choice reaches the voice service
  assert.match(cloudRequest("azure", "Hi", "en", { voiceId: "us-m" }).init.body, /en-US-AndrewMultilingualNeural/);
  assert.match(cloudRequest("azure", "Hallo", "de", { voiceId: "us-m" }).init.body, /de-DE-KatjaNeural/);
  assert.match(cloudRequest("google", "Hi", "en", { voiceId: "in-f" }).init.body, /en-IN-Neural2-A/);
  assert.equal(Object.keys(EN_VOICES).length, 6);
});

test("a real voiceover: cut per scene, the video follows the voice", async () => {
  const v = JSON.parse(JSON.stringify(OVERLAY_DEMOS.tech_hacks)); v.lang = "en";
  const texts = sceneTexts(overlayNarration(v));
  const rec = path.join(dir, "me.mp3");
  await readOut(texts, rec);
  const wav = await cleanVoice(rec, path.join(dir, "me.wav"));
  const { seconds } = await probe(wav).then((p) => p);
  assert.ok(seconds > 5);
  const parts = await speechParts(wav, seconds);
  const words = spreadWords(texts.join(" "), parts);
  const pieces = await splitVoice(wav, texts, words, seconds, dir);
  assert.equal(pieces.length, texts.length);
  const out = path.join(dir, "vo.mp4");
  const r = await renderOverlay(v, out, { brand: { name: "Test" }, audioFiles: pieces, sfx: false });
  const p = await probe(out);
  assert.equal(p.width, 1080); assert.ok(p.audio);
  assert.ok(Math.abs(p.seconds - r.seconds) < 0.5);
  assert.ok(p.seconds >= seconds - 1, `video (${p.seconds}s) is as long as the voice (${seconds}s)`);
  assert.ok(r.captions > 3);
});

test("server: script first → record → the day is made with my voice; other AI voice per day", async () => {
  const data = path.join(dir, "srv");
  const seen = [];
  const app = createApp({ dataDir: data, token: "tok-vo-12345", qa: async () => ({ ok: true, issues: [], fixed: [] }),
    stt: async (file, { text }) => ({ words: spreadWords(text, [[0.5, 6]]), seconds: 6.5, provider: "typed" }),
    overlayRender: async (v, out, o) => { seen.push({ pieces: (o.audioFiles || []).filter(Boolean).length, aiVoice: o.aiVoice }); await fs.writeFile(out, "x"); return { fit: null }; } });
  const server = app.listen(0); await new Promise((ok) => server.once("listening", ok));
  const base = `http://127.0.0.1:${server.address().port}`, H = { "x-admin-token": "tok-vo-12345" };
  const api = async (m, p, b, extra = {}) => { const r = await fetch(base + p, { method: m, headers: { ...H, ...(b && !Buffer.isBuffer(b) ? { "content-type": "application/json" } : {}), ...extra }, body: b ? (Buffer.isBuffer(b) ? b : JSON.stringify(b)) : undefined }); return { status: r.status, json: await r.json().catch(() => ({})) }; };
  try {
    const c = (await api("POST", "/api/clients", { name: "Me" })).json;
    const pl = (await api("POST", `/api/clients/${c.id}/plans`, { topics: ["tech_hacks"], days: 2, style: "overlay", lang: "en", aiVoice: "us-f", platforms: [] })).json;
    await app.whenIdle();
    assert.equal((await api("GET", "/api/status")).json.enVoices["in-m"].includes("Indian"), true);
    // no script yet → can't upload
    assert.equal((await api("POST", `/api/plans/${pl.id}/items/0/voice`, Buffer.alloc(5000), { "content-type": "audio/mpeg" })).status, 400);
    assert.equal((await api("POST", `/api/plans/${pl.id}/items/0/script`, {})).status, 202);
    await app.whenIdle();
    let got = (await api("GET", `/api/plans/${pl.id}`)).json;
    assert.equal(got.items[0].state, "script");
    assert.ok(got.items[0].script.length >= 3 && got.items[0].script[0].length > 5, "script lines to read");
    // record (an mp3 like a phone gives)
    const rec = path.join(dir, "srv.mp3"); await readOut(got.items[0].script.slice(0, 3), rec);
    const up = await api("POST", `/api/plans/${pl.id}/items/0/voice`, await fs.readFile(rec), { "content-type": "audio/mpeg" });
    assert.equal(up.status, 202, JSON.stringify(up.json));
    await app.whenIdle();
    got = (await api("GET", `/api/plans/${pl.id}`)).json;
    assert.equal(got.items[0].state, "ready");
    assert.ok(got.items[0].voice.seconds > 2);
    assert.ok(seen[0].pieces >= 3, "voice cut into scenes");
    const hear = await fetch(`${base}/api/plans/${pl.id}/voice/${got.items[0].voice.file}`, { headers: H });
    assert.equal(hear.status, 200);
    // make the rest: day 2 uses the plan's AI voice, then switch it to another voice → remade without rewriting
    await api("POST", `/api/plans/${pl.id}/make`);
    await app.whenIdle();
    assert.equal(seen.at(-1).aiVoice, "us-f");
    const script = (await api("GET", `/api/plans/${pl.id}`)).json.items[1].script.join(" ");
    await api("PUT", `/api/plans/${pl.id}/items/1`, { aiVoice: "uk-m" });
    await app.whenIdle();
    assert.equal(seen.at(-1).aiVoice, "uk-m");
    assert.equal((await api("GET", `/api/plans/${pl.id}`)).json.items[1].script.join(" "), script, "same script");
    // remove my voice → back to the AI voice
    await api("DELETE", `/api/plans/${pl.id}/items/0/voice`);
    await app.whenIdle();
    got = (await api("GET", `/api/plans/${pl.id}`)).json;
    assert.equal(got.items[0].voice, undefined);
    assert.equal(seen.at(-1).pieces, 0);
  } finally { server.close(); }
});
