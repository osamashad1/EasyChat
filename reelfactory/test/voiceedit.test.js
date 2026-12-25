// AI voice edit (retakes, fillers, pauses), the teleprompter routes, unique cartoon stories, fixed look per type, 3D-look drawing.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

process.env.REEL_DEMO = "1";
delete process.env.ELEVENLABS_API_KEY;
const run = promisify(execFile);
const E = await import("../src/voiceedit.js");
const { createApp, lookOf } = await import("../src/server.js");
const { writeMotion } = await import("../src/content.js");
const { characterSvg, stageHtml, PRESETS } = await import("../src/cartoon.js");
const { design } = await import("../src/motion.js");
const { MOTION_DEMOS, CARTOON_DEMOS } = await import("../src/formats.js");

let dir;
before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "vedit-")); });
after(async () => { await fs.rm(dir, { recursive: true, force: true }); });
const dur = async (f) => Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f])).stdout);
const W = (text, from = 0, step = 0.4) => text.split(" ").map((w, i) => ({ w, s: from + i * step, e: from + i * step + 0.3 }));

test("editTake keeps the last take of a sentence and drops fillers", () => {
  const script = "So today I will show you three tips. Number one is easy.";
  // "So today I will umm" → restart → full sentence, then a long gap, then line two
  const words = [...W("So today I will umm", 0), ...W("So today I will show you three tips", 2.5), ...W("Number one is easy", 7)];
  const t = E.editTake(words, script);
  assert.equal(t.retakes, 1);
  assert.equal(t.fillers, 1);
  assert.equal(t.keep.map((x) => x.w).join(" "), "So today I will show you three tips Number one is easy");
  // Bangla: a mistake, then the same line again
  const bn = E.editTake([...W("আজকে আমি তিনটা", 0), ...W("আজকে আমি তিনটা টিপস দেব", 2)], "আজকে আমি তিনটা টিপস দেব");
  assert.equal(bn.retakes, 1);
  assert.equal(bn.keep.map((x) => x.w).join(" "), "আজকে আমি তিনটা টিপস দেব");
  assert.ok(E.isFiller("umm") && E.isFiller("äh") && !E.isFiller("tips"));
});

test("planCuts joins kept words and shortens long pauses", () => {
  const keep = [{ w: "a", s: 1, e: 1.3 }, { w: "b", s: 1.4, e: 1.7 }, { w: "c", s: 4, e: 4.3 }];
  const p = E.planCuts(keep, 6);
  assert.ok(p.ranges.length === 2, JSON.stringify(p.ranges));
  assert.ok(p.seconds < 2, `long gaps cut: ${p.seconds}`);
  assert.equal(p.words.length, 3);
  assert.ok(p.words[0].s < 0.2 && p.words[2].s < p.seconds, "word times follow the new audio");
});

test("aiEditVoice cuts the retake out of a real recording", async () => {
  // 5 "words" of tone with silence between: take 1 (2 words), take 2 (3 words)
  const wav = path.join(dir, "rec.wav"), out = path.join(dir, "rec-ai.wav");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=f=300:d=7", "-af", "volume='if(lt(mod(t,1.4),0.5),1,0)':eval=frame", "-ar", "24000", "-ac", "1", wav]);
  const heardFiles = [];
  const stt = async (file, o) => { heardFiles.push(path.basename(file)); return { provider: "stub", words: o.text.split(/\s+/).filter(Boolean).map((w, i) => ({ w, s: i * 0.2, e: i * 0.2 + 0.15 })) }; };
  const hear = async () => ({ provider: "test", words: [
    { w: "hello", s: 0, e: 0.5 }, { w: "frie", s: 1.4, e: 1.9 },
    { w: "hello", s: 2.8, e: 3.3 }, { w: "my", s: 4.2, e: 4.7 }, { w: "friends", s: 5.6, e: 6.1 }] });
  const r = await E.aiEditVoice(wav, "hello my friends", out, { lang: "en", hear });
  assert.equal(r.retakes, 1);
  assert.equal(r.words.map((x) => x.w).join(" "), "hello my friends");
  assert.ok(r.seconds < r.before - 2.5, `${r.before} → ${r.seconds}`);
  assert.ok(Math.abs((await dur(out)) - r.seconds) < 0.1);
  // no speech-to-text: only long pauses are shortened
  const r2 = await E.aiEditVoice(wav, "x", path.join(dir, "rec-ai2.wav"), { lang: "en", speechParts: async () => [[0, 0.5], [1.4, 1.9], [2.8, 3.3]] });
  assert.equal(r2.retakes, 0);
  assert.ok(r2.seconds < r2.before);
});

test("server: record → AI edit → video; original toggle; easier wording; stories never repeat; fixed look per type", async () => {
  const renders = [], seen = [];
  const motionRender = async (v, file, o) => { renders.push({ v, o }); await fs.writeFile(file, "x"); return { file, seconds: 10, theme: v.theme, frames: [], used: [] }; };
  const heardFiles = [];
  const stt = async (file, o) => { heardFiles.push(path.basename(file)); return { provider: "stub", words: o.text.split(/\s+/).filter(Boolean).map((w, i) => ({ w, s: i * 0.2, e: i * 0.2 + 0.15 })) }; };
  const hear = async () => ({ provider: "test", words: [{ w: "x", s: 0, e: 0.5 }, { w: "y", s: 1.4, e: 1.9 }] });
  const app = createApp({ dataDir: path.join(dir, "srv"), token: "owner-pass-123", qa: async () => ({ ok: true, issues: [], fixed: [] }),
    motions: async (o) => { seen.push(o); return writeMotion(o); }, motionRender, hear, stt,
    polish: async ({ lines }) => lines.map((l) => (l ? `${l} (easy)` : "")) });
  await app.ready;
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const r = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "owner", password: "owner-pass-123" }) });
    const ck = r.headers.get("set-cookie").split(";")[0];
    const api = async (m, u, b, type) => { const x = await fetch(base + u, { method: m, headers: { cookie: ck, "content-type": type || "application/json" }, body: type ? b : b ? JSON.stringify(b) : undefined }); return { status: x.status, json: await x.json() }; };
    const c = (await api("POST", "/api/clients", { name: "Toon Co" })).json;
    const p = (await api("POST", `/api/clients/${c.id}/plans`, { topics: ["cartoon_story"], days: 3, start: "2030-01-01", style: "overlay", voice: "own" })).json;
    await app.whenIdle();
    for (const n of [0, 1, 2]) { await api("POST", `/api/plans/${p.id}/items/${n}/script`); await app.whenIdle(); }
    let pl = (await api("GET", `/api/plans/${p.id}`)).json;
    // unique stories: every day a different story, the writer is told the past ones, and they are remembered
    const titles = pl.items.map((x) => x.draft.v.title);
    assert.equal(new Set(titles).size, 3, titles.join(" | "));
    assert.equal(seen[1].pastStories.length, 1);
    assert.equal(seen[2].pastStories.length, 2);
    const mem = JSON.parse(await fs.readFile(path.join(dir, "srv", "clients", c.id, "stories.json"), "utf8"));
    assert.equal(mem.length, 3);
    assert.ok(mem.every((x) => x.logline && x.cast.length && x.places.length), JSON.stringify(mem[0]));

    // easier to say: the lines change, and the story speech follows
    const sp = await api("POST", `/api/plans/${p.id}/items/0/speakable`);
    assert.equal(sp.status, 200, JSON.stringify(sp.json));
    assert.ok(sp.json.items[0].speak.filter(Boolean).every((l) => l.endsWith("(easy)")));
    assert.deepEqual(sp.json.items[0].script, sp.json.items[0].speak, "the screen shows the new words");
    assert.ok(sp.json.items[0].draft.v.scenes.filter((s) => s.say).every((s) => s.say.endsWith("(easy)")));

    // record: a 7 s tone; the AI edit cuts it, the video uses the edited voice
    const rec = path.join(dir, "rec2.wav");
    await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=f=300:d=7", "-af", "volume='if(lt(mod(t,1.4),0.5),1,0)':eval=frame", rec]);
    const up = await api("POST", `/api/plans/${p.id}/items/0/voice`, await fs.readFile(rec), "audio/wav");
    assert.equal(up.status, 202, JSON.stringify(up.json));
    assert.equal(up.json.items[0].voice.editing, true);
    await app.whenIdle();
    pl = (await api("GET", `/api/plans/${p.id}`)).json;
    const v = pl.items[0].voice;
    assert.ok(!v.editing && v.file !== v.raw && v.file.endsWith("-ai.wav"), JSON.stringify(v));
    assert.ok(v.seconds < v.rawSeconds, JSON.stringify(v));
    assert.equal(v.edit.provider, "test");
    const last = renders.at(-1);
    assert.ok(last.o.audioFiles?.length, "the video gets the voice, one piece per scene");
    assert.equal(heardFiles.length, 0, "the edited voice needs no new speech-to-text: the AI edit knows the words");
    // the voice file is served
    assert.equal((await fetch(`${base}/api/plans/${p.id}/voice/${v.file}`, { headers: { cookie: ck } })).status, 200);
    // use the original instead
    const raw = await api("PUT", `/api/plans/${p.id}/items/0/voice`, { useRaw: true });
    assert.equal(raw.status, 202);
    await app.whenIdle();
    assert.deepEqual(heardFiles, [v.raw], "the original recording is listened to and used");
    assert.equal((await api("GET", `/api/plans/${p.id}`)).json.items[0].voice.useRaw, true);

    // fixed look per type: same type → same design system, the brand can change it
    assert.deepEqual(lookOf({}, "cartoon_story"), { theme: "pop", transition: "pixel" });
    assert.equal(lookOf({ looks: { cartoon_story: "neon" } }, "cartoon_story").theme, "neon");
    assert.ok(renders.every((x) => x.v.theme === "pop" && x.v.lookSeed === "cartoon_story"));
    const a = design({ ...MOTION_DEMOS[0], theme: "gold" }, { seed: "look|money" }), b = design({ ...MOTION_DEMOS[0], title: "other", theme: "gold" }, { seed: "look|money" });
    assert.deepEqual([a.theme, a.transition], [b.theme, b.transition]);
    // brand look saved through the client page
    const c2 = await api("PUT", `/api/clients/${c.id}`, { brand: { looks: { cartoon_story: "sunset", bad: "nope" }, toon: "2d" } });
    assert.deepEqual(c2.json.brand.looks, { cartoon_story: "sunset" });
    assert.equal(c2.json.brand.toon, "2d");
  } finally { srv.close(); }
  assert.ok(CARTOON_DEMOS.length >= 3);
});

test("3D look: lit, soft-shadowed characters and a blurred background", () => {
  const flat = characterSvg(PRESETS.rafi, { id: "a" }), d3 = characterSvg(PRESETS.rafi, { id: "b", d3: true });
  assert.ok(!flat.includes("filter=") && d3.includes('filter="url(#t3b)"') && d3.includes("radialGradient"));
  const st = stageHtml({ place: "park", chars: [{ id: "rafi" }] }, { rafi: PRESETS.rafi }, { d3: true });
  assert.ok(st.includes("blur(") && st.includes("lit3d") && st.includes("vig3d"));
});
