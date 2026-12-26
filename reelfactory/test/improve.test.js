// Market scan, Nano Banana picture-first shots, and the self-improve loop (watch, score, fix, remake, keep the best).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

process.env.REEL_DEMO = "1";
const run = promisify(execFile);
const { scanMarket, youtubeTop, VIRAL_FORMATS } = await import("../src/trends.js");
const { generateShot, aiShotsConfig } = await import("../src/genvideo.js");
const { improveLoop, scoreOf, framesOf } = await import("../src/selfreview.js");
const { createApp } = await import("../src/server.js");

let dir;
before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "improve-")); });
after(async () => { await fs.rm(dir, { recursive: true, force: true }); });

test("market scan without keys: proven formats put on the brand's own topics, never a made idea", async () => {
  const r = await scanMarket({ topics: ["money_tips", "ai_tools"], count: 6, avoid: ["Money & budgeting: the one simple formula nobody tells you"], env: {} });
  assert.equal(r.by, "built-in");
  assert.ok(r.formats.length >= 4 && r.formats.every((f) => f.name && f.why));
  assert.equal(r.ideas.length, 6);
  assert.ok(r.ideas.every((x) => ["money_tips", "ai_tools"].includes(x.topic) && VIRAL_FORMATS.some((f) => f.id === x.format) && x.score >= 1));
  assert.ok(!r.ideas.some((x) => x.title === "Money & budgeting: the one simple formula nobody tells you"));
});

test("YouTube scan ranks videos by views per day", async () => {
  const day = 864e5, now = Date.now();
  const fetchImpl = async (u) => {
    if (String(u).includes("/search?")) return new Response(JSON.stringify({ items: [{ id: { videoId: "a" } }, { id: { videoId: "b" } }] }));
    return new Response(JSON.stringify({ items: [
      { id: "a", snippet: { title: "Old hit", channelTitle: "X", publishedAt: new Date(now - 20 * day).toISOString() }, statistics: { viewCount: "200000" } },
      { id: "b", snippet: { title: "New hit", channelTitle: "Y", publishedAt: new Date(now - 2 * day).toISOString() }, statistics: { viewCount: "100000" } }] }));
  };
  const v = await youtubeTop("money", { key: "test-only-google", fetchImpl });
  assert.deepEqual(v.map((x) => x.title), ["New hit", "Old hit"]);
  assert.ok(v[0].perDay > 40000 && v[0].url.endsWith("/b"));
});

test("picture first: Nano Banana makes the still, the video model animates it", async () => {
  const calls = [];
  const fetchImpl = async (u, o = {}) => {
    u = String(u); calls.push([u, o.body ? JSON.parse(o.body) : null]);
    if (u === "https://queue.fal.run/fal-ai/nano-banana") return new Response(JSON.stringify({ request_id: "img1" }));
    if (u.startsWith("https://queue.fal.run/fal-ai/kling") && o.method === "POST") return new Response(JSON.stringify({ request_id: "vid1" }));
    if (u.endsWith("/status")) return new Response(JSON.stringify({ status: "COMPLETED" }));
    if (u.includes("/requests/img1")) return new Response(JSON.stringify({ images: [{ url: "https://cdn.test/still.jpg" }] }));
    if (u.includes("/requests/vid1")) return new Response(JSON.stringify({ video: { url: "https://cdn.test/clip.mp4" } }));
    if (u === "https://cdn.test/still.jpg") return new Response(Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
    if (u === "https://cdn.test/clip.mp4") return new Response(Buffer.from("mp4"));
    throw new Error("unexpected " + u);
  };
  const out = path.join(dir, "shot.mp4");
  await generateShot({ prompt: "A Bangladeshi student at Cologne station at sunset", model: "kling", provider: "fal", out, fetchImpl, env: { FAL_KEY: "test-only-fal" }, wait: 0, keyframe: true });
  const posts = calls.filter(([, b]) => b);
  assert.equal(posts[0][0], "https://queue.fal.run/fal-ai/nano-banana");
  assert.equal(posts[0][1].aspect_ratio, "9:16");
  assert.ok(posts[1][0].endsWith("/image-to-video"), "the still is animated (image-to-video)");
  assert.ok(posts[1][1].image_url.startsWith("data:image/jpeg;base64,"));
  assert.equal(await fs.readFile(out, "utf8"), "mp4");
  assert.equal(aiShotsConfig({ aiVideo: { mode: "gaps" } }, { FAL_KEY: "x" }).keyframe, true, "on by default");
});

test("self-improve: remakes with the reviewer's notes and keeps the best version", async () => {
  const scores = { "v0.mp4": { hook: 5, readability: 6, design: 6, headline_match: 7, pacing: 5 }, "v1.mp4": { hook: 8, readability: 8, design: 8, headline_match: 9, pacing: 8 }, "v2.mp4": { hook: 7, readability: 7, design: 7, headline_match: 7, pacing: 7 } };
  const review = async (f) => ({ ...scores[f], score: scoreOf(scores[f]), issues: [`issue in ${f}`], fix_notes: `fix ${f}` });
  const notes = [];
  const made = await improveLoop({ first: { file: "v0.mp4" }, rounds: 2, target: 9, review, make: async (k, n) => { notes.push(n); return { file: `v${k}.mp4` }; } });
  assert.equal(made.best.file, "v1.mp4");
  assert.deepEqual(made.rounds.map((r) => r.round), [0, 1, 2]);
  assert.ok(notes[0].includes("fix v0.mp4") && notes[1].includes("fix v1.mp4"), "each round fixes the best so far");
  const good = await improveLoop({ first: { file: "v1.mp4" }, rounds: 2, target: 8, review, make: async () => assert.fail("good enough: no remake") });
  assert.equal(good.rounds.length, 1);
});

test("frames are taken from the finished video for the AI editor", async () => {
  const f = path.join(dir, "t.mp4");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1080x1920:d=4:r=30", "-pix_fmt", "yuv420p", f]);
  const fr = await framesOf(f, 4);
  assert.equal(fr.length, 4);
  assert.ok(fr.every((x) => x.jpg[0] === 0xff && x.jpg[1] === 0xd8) && fr[0].t < 1);
});

test("server: market scan fills Ideas for you with scored ideas; videos get an AI review", { timeout: 120000 }, async () => {
  const vert = path.join(dir, "v.mp4");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1080x1920:d=3:r=30", "-pix_fmt", "yuv420p", vert]);
  let reviews = 0;
  const app = createApp({ dataDir: path.join(dir, "srv"), token: "owner-pass-123", postTz: "UTC",
    reviewer: async () => { reviews++; return reviews === 1 ? { score: 6, hook: 5, readability: 7, design: 6, headline_match: 7, pacing: 6, issues: ["weak hook"], fix_notes: "open with the number" } : { score: 8.6, hook: 9, readability: 8, design: 8, headline_match: 9, pacing: 8, issues: [], fix_notes: "" }; },
    motionRender: async (v, out) => { await fs.copyFile(vert, out); return { file: out, seconds: 3 }; },
    overlayRender: async (v, out) => { await fs.copyFile(vert, out); return { file: out, seconds: 3 }; },
    render: async (v, out) => { await fs.copyFile(vert, out); return { file: out, seconds: 3 }; } });
  await app.ready;
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const r = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "owner", password: "owner-pass-123" }) });
    const ck = r.headers.get("set-cookie").split(";")[0];
    const api = async (m, u, b) => { const x = await fetch(base + u, { method: m, headers: { cookie: ck, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined }); return { status: x.status, json: await x.json() }; };
    const c = (await api("POST", "/api/clients", { name: "Viral Co", topics: "money, AI tools" })).json;
    const scan = await api("POST", `/api/clients/${c.id}/market`, { count: 5 });
    assert.equal(scan.status, 200, JSON.stringify(scan.json));
    assert.ok(scan.json.formats.length >= 4);
    const sug = (await api("GET", `/api/clients/${c.id}/suggest`)).json;
    const top = sug.ideas.filter((x) => x.format);
    assert.equal(top.length, 5);
    assert.ok(top.every((x) => x.score && x.why.startsWith("🔥")));
    assert.equal((await api("GET", `/api/clients/${c.id}/market`)).json.ideas.length, 5, "the scan is saved");
    // approve one: it is made, reviewed (6/10), remade with the fixes and the better one (8.6) is kept
    const pick = top.find((x) => x.style === "motion" || x.style === "overlay") || top[0];
    const ok = await api("POST", `/api/clients/${c.id}/suggest/approve`, { picks: [{ id: pick.id, style: "overlay" }], when: "today" });
    assert.ok([200, 202].includes(ok.status), JSON.stringify(ok.json));
    let it;
    for (let i = 0; i < 100 && !(it?.file && it.state !== "making"); i++) {
      await new Promise((z) => setTimeout(z, 300));
      const plans = (await api("GET", `/api/clients/${c.id}/plans`)).json;
      it = (Array.isArray(plans) ? plans : plans.plans || []).flatMap((p) => p.items || []).find((x) => x.title === pick.title);
    }
    assert.ok(it?.file, "made");
    assert.equal(it.review?.score, 8.6);
    assert.deepEqual(it.review.rounds.map((x) => x.score), [6, 8.6]);
  } finally { srv.close(); }
});
