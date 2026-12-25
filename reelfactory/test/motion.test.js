import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

process.env.REEL_DEMO = "1";
const run = promisify(execFile);
const { design, pickClips, renderMotion, noteUsage, motionNarration, FRAMES } = await import("../src/motion.js");
const { MOTION_DEMOS } = await import("../src/formats.js");
const { writeMotion } = await import("../src/content.js");
const { createApp } = await import("../src/server.js");
const { probe } = await import("../src/qa.js");
const { confirmUrl } = await import("../src/drive.js");

let dir;
before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "motion-")); });
after(async () => { await fs.rm(dir, { recursive: true, force: true }); });

const clip = async (name, src) => {
  const f = path.join(dir, name);
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `${src}=s=1080x1920:d=6:r=30`, "-pix_fmt", "yuv420p", f]);
  return f;
};

test("every video looks different: themes, frames and clips change", () => {
  const recent = [];
  const looks = MOTION_DEMOS.map((m) => { const d = design(m, { seed: m.title, recent }); recent.push(d); return d; });
  assert.ok(new Set(looks.map((l) => l.theme)).size >= 2, "themes change");
  for (const l of looks) {
    for (let i = 1; i < l.frames.length; i++) assert.notEqual(l.frames[i], l.frames[i - 1], "never the same frame twice in a row");
    for (const f of l.frames) assert.ok(FRAMES[f]);
  }
  assert.notDeepEqual(looks[0].frames, looks[1].frames);
  // the last 2 themes are not used again
  const next = design({ title: "another", scenes: MOTION_DEMOS[0].scenes }, { recent: [{ theme: "neon" }, { theme: "gold" }] });
  assert.ok(!["neon", "gold"].includes(next.theme));

  // clips: least used first, no repeats inside one video, other parts of a clip next time
  const lib = Array.from({ length: 6 }, (_, i) => ({ name: `c${i}`, file: `/x/c${i}.mp4`, seconds: 20, tag: i === 4 ? "river sunset" : "street" }));
  const usage = {};
  const a = pickClips(lib, [3, 3, 3], { seed: "a", usage });
  assert.equal(new Set(a.map((x) => x.name)).size, 3);
  noteUsage(usage, a.map((x) => ({ name: x.name, start: x.start, seconds: 3 })), [], {});
  const b = pickClips(lib, [3, 3, 3], { seed: "b", usage });
  assert.ok(b.every((x) => !a.some((y) => y.name === x.name)), "the next video takes the clips that were not used");
  const r = pickClips(lib, [3], { seed: "c", usage: {}, words: [["river"]] });
  assert.equal(r[0].name, "c4", "a clip whose tag matches the scene wins");
});

test("demo writer gives a usable motion script with speech per scene", async () => {
  const v = await writeMotion({ idea: "Weekend in Germany" });
  assert.equal(v.style, "motion");
  assert.equal(v.scenes[0].type, "hook");
  assert.ok(motionNarration(v).some((x) => x.length));
});

test("renders a real motion reel over own footage", async () => {
  const clips = [
    { name: "red.mp4", file: await clip("red.mp4", "testsrc2"), seconds: 6, tag: "city" },
    { name: "blue.mp4", file: await clip("blue.mp4", "smptebars"), seconds: 6, tag: "river" },
  ];
  const m = { title: "test", lang: "en", scenes: [
    { type: "hook", lines: ["A test", "for €0"], hl: "€0", say: "A short test." },
    { type: "frame", title: "In a frame", chip: "small caption", say: "Footage in a frame." },
    { type: "number", label: "Example", value: 42, prefix: "€", say: "Forty two." },
    { type: "cta", text: "Comment now", keyword: "TEST" }] };
  const out = path.join(dir, "m.mp4");
  const r = await renderMotion(m, out, { brand: { name: "Test" }, clips, voice: false });
  const p = await probe(out);
  assert.equal(p.width, 1080); assert.equal(p.height, 1920);
  assert.ok(p.audio, "has sound (music + whooshes)");
  assert.ok(Math.abs(p.seconds - r.seconds) < 0.5);
  assert.ok(r.used.length >= 4, "every scene got footage");
});

test("Google Drive: big files follow the 'Download anyway' form", () => {
  const html = `<form id="download-form" action="https://drive.usercontent.google.com/download" method="get"><input type="submit" value="Download anyway"/><input type="hidden" name="id" value="ABC123"><input type="hidden" name="export" value="download"><input type="hidden" name="confirm" value="t"><input type="hidden" name="uuid" value="u-1"></form>`;
  const u = new URL(confirmUrl(html));
  assert.equal(u.host, "drive.usercontent.google.com");
  assert.equal(u.searchParams.get("id"), "ABC123");
  assert.equal(u.searchParams.get("uuid"), "u-1");
  assert.equal(confirmUrl("<html>nothing</html>"), "");
});

test("server: motion days use the library, remember what was used", async () => {
  const data = path.join(dir, "srv");
  const calls = [];
  const app = createApp({ dataDir: data, token: "owner-pass-123", qa: async () => ({ ok: true, issues: [], fixed: [] }),
    motionRender: async (v, file, o) => { calls.push(o); await fs.copyFile(path.join(dir, "m.mp4"), file); return { file, seconds: 10, theme: "gold", frames: ["full"], used: o.clips.slice(0, 2).map((c) => ({ name: c.name, start: 1, seconds: 3 })) }; } });
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    let r = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "owner", password: "owner-pass-123" }) });
    const ck = r.headers.get("set-cookie").split(";")[0];
    const api = async (m, u, b) => { const x = await fetch(base + u, { method: m, headers: { cookie: ck, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined }); return { status: x.status, json: await x.json() }; };
    const c = (await api("POST", "/api/clients", { name: "Footage Co" })).json;
    // put two clips in the library (as Drive sync would)
    for (const n of ["red.mp4", "blue.mp4"]) {
      const body = await fs.readFile(path.join(dir, n));
      await fetch(`${base}/api/clients/${c.id}/broll?tag=${n.replace(".mp4", "")}`, { method: "POST", headers: { cookie: ck, "content-type": "video/mp4" }, body });
    }
    const p = (await api("POST", `/api/clients/${c.id}/plans`, { topics: ["germany_life"], days: 2, start: "2030-01-01", style: "motion", voice: "none" })).json;
    await app.whenIdle();
    await api("POST", `/api/plans/${p.id}/make`);
    await app.whenIdle();
    const pl = (await api("GET", `/api/plans/${p.id}`)).json;
    assert.deepEqual(pl.items.map((x) => x.style), ["motion", "motion"]);
    assert.ok(pl.items.every((x) => x.file && x.video.style === "motion"), JSON.stringify(pl.items.map((x) => x.error)));
    assert.equal(calls.length, 2);
    assert.equal(calls[0].clips.length, 2, "library clips are passed in");
    assert.ok(Object.keys(calls[1].usage).length >= 1, "the second video knows what the first one used");
    assert.ok(pl.items[0].script.length >= 3, "script lines to read out");
  } finally { srv.close(); }
});

test("video types: big catalogue, own types, own words", async () => {
  const { TOPICS, GROUPS } = await import("../src/formats.js");
  assert.ok(Object.keys(TOPICS).length >= 40, "lots of kinds to choose from");
  for (const t of Object.values(TOPICS)) assert.ok(GROUPS.includes(t.group) && t.e && t.brief !== undefined, t.label);
  const data = path.join(dir, "srv2");
  const seen = {};
  const app = createApp({ dataDir: data, token: "owner-pass-123", qa: async () => ({ ok: true, issues: [], fixed: [] }),
    planner: async (o) => { seen.plan = o; return o.topics.map((topic, i) => ({ topic, title: `Idea ${i}`, angle: "" })); },
    motions: async (o) => { seen.write = o; return { title: "x", lang: "bn", style: "motion", scenes: [{ type: "hook", lines: ["Hi"], say: "Hi" }, { type: "cta", text: "Bye" }] }; } });
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const r = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "owner", password: "owner-pass-123" }) });
    const ck = r.headers.get("set-cookie").split(";")[0];
    const api = async (m, u, b) => { const x = await fetch(base + u, { method: m, headers: { cookie: ck, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined }); return { status: x.status, json: await x.json() }; };
    assert.equal((await api("POST", "/api/topics", { label: "x" })).status, 400, "needs a description");
    const t = (await api("POST", "/api/topics", { label: "Halal food in Germany", e: "🍗", brief: "Where to buy halal food in German cities and easy dishes.", format: "steps" })).json;
    assert.match(t.id, /^my_[a-f0-9]{8}$/);
    const stt = (await api("GET", "/api/status")).json;
    assert.equal(stt.topics[t.id].label, "Halal food in Germany");
    assert.equal(stt.topics[t.id].group, "My own types");
    assert.ok(JSON.parse(await fs.readFile(path.join(data, "custom-topics.json"), "utf8"))[t.id], "saved on disk");
    const c = (await api("POST", "/api/clients", { name: "Own Co" })).json;
    const p = (await api("POST", `/api/clients/${c.id}/plans`, { topics: [t.id, "cooking", "nope"], days: 2, start: "2030-01-01", style: "motion", voice: "none", notes: "Talk like a friend" })).json;
    await app.whenIdle();
    assert.deepEqual(seen.plan.topics, [t.id, "cooking"], "unknown types are dropped");
    assert.equal(seen.plan.notes, "Talk like a friend");
    await api("PUT", `/api/plans/${p.id}/items/0`, { myText: "আমার নিজের লেখা কথা। দ্বিতীয় লাইন।" });
    await api("POST", `/api/plans/${p.id}/items/0/script`);
    await app.whenIdle();
    assert.ok(seen.write.idea.includes("আমার নিজের লেখা কথা"), "the AI gets the owner's own words");
    assert.ok(seen.write.idea.includes("Talk like a friend"));
    assert.equal((await api("DELETE", `/api/topics/${t.id}`)).status, 200);
    assert.ok(!(await api("GET", "/api/status")).json.topics[t.id]);
  } finally { srv.close(); }
});

test("AI footage detection: scan the library, the writer's pick wins, text/watermark clips come later", async () => {
  const { scanLibrary, listLibrary, addToLibrary } = await import("../src/broll.js");
  const data = path.join(dir, "scan");
  await addToLibrary(data, "c1", path.join(dir, "red.mp4"), "one", { autoTag: false });
  await addToLibrary(data, "c1", path.join(dir, "blue.mp4"), "two", { autoTag: false });
  let calls = 0;
  const describe = async (f) => { calls++; return { description: f.includes("one") ? "People walking by the river at sunset" : "Shop sign with big text", tags: ["river", "sunset"], ai: { good_for: ["weekend"], people: true, has_text: !f.includes("one"), watermark: false, quality: 4, mood: "calm" } }; };
  const r = await scanLibrary(data, "c1", { describe });
  assert.deepEqual([r.scanned, r.total, calls], [2, 2, 2]);
  assert.equal((await scanLibrary(data, "c1", { describe })).total, 0, "only new clips next time");
  const lib = await listLibrary(data, "c1");
  assert.ok(lib.every((x) => x.ai && x.description));
  const clips = lib.map((x) => ({ ...x, file: x.name, seconds: 10 }));
  const one = clips.find((x) => x.name.startsWith("one")), two = clips.find((x) => x.name.startsWith("two"));
  assert.equal(pickClips(clips, [3], { seed: "s", words: [["river"]] })[0].name, one.name, "clip with on-screen text comes later");
  assert.equal(pickClips(clips, [3], { seed: "s", wanted: [two.name] })[0].name, two.name, "the clip the writer chose wins");
});

test("cartoon stories: drawn characters, story scenes, the cartoon style reaches the writer", async () => {
  const { characterSvg, castOf, stageHtml, PRESETS, POSES, EMOTIONS, OUTFITS, HAIRS } = await import("../src/cartoon.js");
  for (const pose of POSES) for (const emotion of EMOTIONS) assert.match(characterSvg(PRESETS.rafi, { pose, emotion }), /^<svg class="toon"/);
  for (const outfit of OUTFITS) for (const hair of HAIRS) assert.ok(characterSvg({ outfit, hair }).includes("</svg>"));
  const talking = characterSvg(PRESETS.ma, { talk: [0.3, 2] });
  assert.ok(talking.includes('data-talk="0.30,2.00"') && talking.includes('class="mo"'), "mouth moves while talking");
  const cast = castOf({ cast: [{ id: "ma", preset: "ma" }, { id: "x", preset: "custom", name: "Mina", hair: "long", outfit: "dress" }], scenes: [{ chars: [{ id: "rafi" }] }] });
  assert.deepEqual(Object.keys(cast), ["ma", "x", "rafi"]);
  assert.equal(cast.ma.outfit, "sari");
  const html = stageHtml({ place: "room", chars: [{ id: "ma", pose: "phone", emotion: "worried" }], line: { who: "ma", text: "এত টাকা পাঠাস কেন রে?" } }, cast);
  assert.ok(html.includes('class="a bubble') && html.includes("data-zoom"), "speech bubble and camera");
  const v = await writeMotion({ idea: "x", topic: "cartoon_story" });
  assert.ok(v.cartoon && v.cast.length && v.scenes[0].type === "story" && v.scenes[0].frame === "feed");
  // server: the cartoon type makes cartoon days, the writer is told so
  const seen = [];
  const app = createApp({ dataDir: path.join(dir, "srv3"), token: "owner-pass-123", qa: async () => ({ ok: true, issues: [], fixed: [] }),
    motions: async (o) => { seen.push(o); return writeMotion(o); },
    motionRender: async (v2, file) => { await fs.copyFile(await clip("toon.mp4", "testsrc2"), file); return { file, seconds: 10, theme: "pop", frames: ["feed"], used: [] }; } });
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const r = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "owner", password: "owner-pass-123" }) });
    const ck = r.headers.get("set-cookie").split(";")[0];
    const api = async (m, u, b) => { const x = await fetch(base + u, { method: m, headers: { cookie: ck, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined }); return x.json(); };
    const c = await api("POST", "/api/clients", { name: "Toon Co" });
    const p = await api("POST", `/api/clients/${c.id}/plans`, { topics: ["cartoon_story", "life_hacks"], days: 2, start: "2030-01-01", style: "overlay", voice: "none" });
    await app.whenIdle();
    const pl = await api("GET", `/api/plans/${p.id}`);
    assert.deepEqual(pl.items.map((x) => x.style), ["cartoon", "overlay"], "the cartoon type always uses the cartoon style");
    await api("POST", `/api/plans/${p.id}/make`);
    await app.whenIdle();
    assert.ok(seen.some((o) => o.cartoon === true));
    const done = await api("GET", `/api/plans/${p.id}`); assert.ok(done.items[0].file, JSON.stringify([done.status, done.error, done.items.map((x) => [x.state, x.error])]));
  } finally { srv.close(); }
});
