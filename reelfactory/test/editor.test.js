// Your own footage like a video editor: phone videos split into shots (upright, 9:16 + 16:9 + still), photos,
// the editor's choices (meaning, no repeats, no jump cuts, quality), and the one-button Quick video.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

process.env.REEL_DEMO = "1";
const run = promisify(execFile);
const B = await import("../src/broll.js");
const { editLocally, editFootage, fit } = await import("../src/editor.js");
const { createApp } = await import("../src/server.js");

let dir;
before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "editor-")); });
after(async () => { await fs.rm(dir, { recursive: true, force: true }); });
const probe = async (f) => { const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", f]); return stdout.trim(); };

test("a phone video becomes upright shots (vertical, wide and a still each), a photo becomes a slow-zoom clip", { timeout: 300000 }, async () => {
  // a landscape-encoded phone video with "rotate 90" (how iPhones save portrait video) and two very different scenes
  const a = path.join(dir, "a.mp4"), b = path.join(dir, "b.mp4"), phone = path.join(dir, "IMG_0001.MOV");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=640x360:d=5:r=30", "-pix_fmt", "yuv420p", a]);
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=640x360:d=5:r=30", "-vf", "drawbox=x=100:y=80:w=200:h=120:c=yellow:t=fill", "-pix_fmt", "yuv420p", b]);
  const joined = path.join(dir, "j.mp4");
  await run("ffmpeg", ["-v", "error", "-y", "-i", a, "-i", b, "-filter_complex", "[0:v][1:v]concat=n=2:v=1[v]", "-map", "[v]", "-c:v", "libx264", "-pix_fmt", "yuv420p", joined]);
  await run("ffmpeg", ["-v", "error", "-y", "-display_rotation", "90", "-i", joined, "-c", "copy", "-f", "mov", phone]);
  const info = await B.probeMedia(phone);
  assert.equal(info.portrait, true, "the rotation is read");
  const r = await B.addToLibrary(dir, "c1", phone, "walk", { source: "drive", from: "IMG_0001.MOV" });
  assert.equal(r.names.length, 2, "one shot per scene");
  const lib = await B.listLibrary(dir, "c1");
  assert.equal(lib.length, 2);
  for (const x of lib) {
    assert.equal(x.from, "IMG_0001.MOV"); assert.equal(x.shots, 2); assert.equal(x.portrait, true);
    assert.equal(await probe(path.join(B.libraryDir(dir, "c1"), x.name)), "1080,1920");
    assert.equal(await probe(B.libraryVersion(dir, "c1", x.name, "wide")), "1920,1080");
    assert.ok(existsSync(B.libraryVersion(dir, "c1", x.name, "still")));
  }
  // a photo
  const jpg = path.join(dir, "p.jpg");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1200x900:d=1", "-frames:v", "1", jpg]);
  const ph = await B.addToLibrary(dir, "c1", jpg, "desk", { image: true, from: "desk.jpg" });
  const p = (await B.listLibrary(dir, "c1")).find((x) => x.name === ph.name);
  assert.equal(p.kind, "photo"); assert.ok(p.seconds >= 10);
  // removing one shot removes its other versions
  await B.removeFromLibrary(dir, "c1", r.names[0]);
  assert.ok(!existsSync(path.join(B.libraryDir(dir, "c1"), r.names[0].replace(/\.mp4$/, ".wide.mp4"))));
});

test("the editor: meaning first, no repeats, no jump cuts, avoids text/watermarks, rests overused shots", async () => {
  const lib = [
    { name: "river-1.mp4", tag: "river", description: "calm river with trees in Duisburg", from: "A.MOV", ai: { good_for: ["nature", "calm", "weekend"], quality: 4 } },
    { name: "river-2.mp4", tag: "river", description: "river bank with a boat", from: "A.MOV", ai: { good_for: ["nature", "weekend"], quality: 4 } },
    { name: "stadium.mp4", tag: "stadium", description: "people walking to a football stadium", from: "B.MOV", ai: { good_for: ["football", "crowd", "weekend"], quality: 4 } },
    { name: "bank.mp4", tag: "bank office", description: "bank counter with a cashier", from: "C.MOV", ai: { good_for: ["bank account", "money"], quality: 4 } },
    { name: "bank-text.mp4", tag: "bank", description: "bank logo with big text", from: "D.MOV", ai: { good_for: ["bank account", "money"], quality: 4, has_text: true } },
  ];
  const scenes = [{ text: "Open a bank account first" }, { text: "Then a calm weekend by the river" }, { text: "Football on Saturday with the crowd" }, { text: "More river and nature" }];
  const picks = editLocally(scenes, lib);
  assert.equal(picks[0], "bank.mp4", "a clean shot beats the one with burned-in text");
  assert.equal(picks[2], "stadium.mp4");
  assert.ok(picks[1].startsWith("river") && picks[3].startsWith("river") && picks[1] !== picks[3], "no shot twice");
  assert.equal(new Set(picks).size, picks.length);
  // no two shots of the same original file next to each other when there's another good choice
  const jump = editLocally([{ text: "river nature" }, { text: "river weekend" }], lib.slice(0, 3));
  assert.ok(fit(lib[1], "river weekend", { prevFrom: "A.MOV" }).score < fit(lib[1], "river weekend").score);
  assert.equal(new Set(jump).size, 2);
  // overused shots rest
  assert.equal(editLocally([{ text: "bank account" }], lib.filter((x) => !x.ai.has_text).concat({ ...lib[3], name: "bank-new.mp4", from: "E.MOV" }), { usage: { "bank.mp4": 6 } })[0], "bank-new.mp4");
  // without an AI key it falls back to the same rules
  const r = await editFootage(scenes, lib);
  assert.equal(r.by, "rules"); assert.deepEqual(r.picks, picks);
});

test("⚡ Quick video: one idea becomes a finished video at once, optionally only from the shots you ticked", { timeout: 300000 }, async () => {
  const vert = path.join(dir, "v.mp4");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1080x1920:d=4:r=30", "-f", "lavfi", "-i", "sine=d=4", "-shortest", "-pix_fmt", "yuv420p", vert]);
  const seen = [];
  const app = createApp({ dataDir: path.join(dir, "srv"), token: "owner-pass-123", postTz: "UTC",
    motionRender: async (v, out, o) => { seen.push(o); await fs.copyFile(vert, out); return { file: out, seconds: 4 }; },
    editor: async (scenes, lib) => ({ picks: scenes.map((_, i) => lib[i % lib.length]?.name || ""), why: [], by: "test" }) });
  await app.ready;
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const r = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "owner", password: "owner-pass-123" }) });
    const ck = r.headers.get("set-cookie").split(";")[0];
    const api = async (m, u, b) => { const x = await fetch(base + u, { method: m, headers: { cookie: ck, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined }); return { status: x.status, json: await x.json() }; };
    const c = (await api("POST", "/api/clients", { name: "Quick Co" })).json;
    // upload a clip the way the browser does it (an iPhone video often comes without a type)
    const up = await fetch(`${base}/api/clients/${c.id}/broll?tag=city&name=IMG_7.MOV`, { method: "POST", headers: { cookie: ck, "content-type": "application/octet-stream" }, body: await fs.readFile(vert) });
    assert.equal(up.status, 201);
    const lib = (await api("GET", `/api/clients/${c.id}/broll`)).json;
    assert.equal(lib[0].from, "IMG_7.MOV");
    const still = await fetch(`${base}/api/clients/${c.id}/broll/${lib[0].name}/still`, { headers: { cookie: ck } });
    assert.equal(still.status, 200); assert.match(still.headers.get("content-type"), /jpeg/);
    assert.equal((await fetch(`${base}/api/clients/${c.id}/broll/${lib[0].name}/still`)).status, 401, "previews need a login");

    assert.equal((await api("POST", `/api/clients/${c.id}/quick`, { idea: "" })).status, 400);
    const q = await api("POST", `/api/clients/${c.id}/quick`, { idea: "Weekend trip ideas from Duisburg", style: "motion", clips: [lib[0].name, "not-mine.mp4"] });
    assert.equal(q.status, 202);
    await app.whenIdle();
    const pl = (await api("GET", `/api/plans/${q.json.plan}`)).json;
    assert.equal(pl.quick, true);
    const it = pl.items[q.json.n];
    assert.ok(["ready", "needs_review"].includes(it.state), `made: ${it.state} ${it.error || ""}`);
    assert.deepEqual(it.useClips, [lib[0].name], "only your own ticked clips are kept");
    assert.ok(it.file && it.video);
    // a second quick video goes into the same Quick videos plan
    const q2 = await api("POST", `/api/clients/${c.id}/quick`, { idea: "Cheap train tickets in Germany" });
    await app.whenIdle();
    assert.equal(q2.json.plan, q.json.plan); assert.equal(q2.json.n, 1);
    assert.equal(seen.length, 2);
  } finally { srv.close(); }
});
