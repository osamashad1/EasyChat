// AI-generated shots (top video models through fal.ai / Replicate, faked here) and the final cut:
// change a finished video, check it again, save it as final (locked).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

process.env.REEL_DEMO = "1";
const run = promisify(execFile);
const G = await import("../src/genvideo.js");
const B = await import("../src/broll.js");
const { finalCheck, ruleCheck, replaceAll } = await import("../src/finalcheck.js");
const { createApp } = await import("../src/server.js");

let dir, clip;
before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "final-"));
  clip = path.join(dir, "gen.mp4");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=720x1280:d=5:r=24", "-pix_fmt", "yuv420p", clip]);
});
after(async () => { await fs.rm(dir, { recursive: true, force: true }); });

// a fake fal.ai: queue → status → result → the mp4
function fakeFal(calls) {
  return async (url, o = {}) => {
    calls.push({ url, body: o.body ? JSON.parse(o.body) : null, auth: o.headers?.authorization });
    const j = (x) => new Response(JSON.stringify(x), { headers: { "content-type": "application/json" } });
    if (o.method === "POST") return j({ request_id: "r1", status_url: "https://queue.fal.run/x/requests/r1/status", response_url: "https://queue.fal.run/x/requests/r1" });
    if (url.endsWith("/status")) return j({ status: "COMPLETED" });
    if (url.includes("/requests/")) return j({ video: { url: "https://cdn.fal.media/out.mp4" } });
    return new Response(await fs.readFile(clip));
  };
}

test("AI video models: settings, fal.ai and Replicate calls, photos brought to life, monthly limit", { timeout: 300000 }, async () => {
  assert.equal(G.aiShotsConfig({ aiVideo: { mode: "gaps" } }, {}).mode, "off", "no key: off");
  const cfg = G.aiShotsConfig({ aiVideo: { mode: "gaps", model: "seedance", budget: 1 } }, { FAL_KEY: "test-only-fal" });
  assert.deepEqual([cfg.mode, cfg.provider, cfg.model], ["gaps", "fal", "seedance"]);

  const calls = [], env = { FAL_KEY: "test-only-fal" };
  const out = await G.generateShot({ prompt: "a calm river at sunrise", model: "kling", provider: "fal", out: path.join(dir, "a.mp4"), fetchImpl: fakeFal(calls), env, wait: 1 });
  assert.ok((await fs.stat(out)).size > 1000);
  assert.match(calls[0].url, /queue\.fal\.run\/fal-ai\/kling-video\/.*text-to-video/);
  assert.equal(calls[0].body.aspect_ratio, "9:16"); assert.equal(calls[0].auth, "Key test-only-fal");
  // a photo → image-to-video
  const jpg = path.join(dir, "p.jpg");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=600x800:d=1", "-frames:v", "1", jpg]);
  calls.length = 0;
  await G.generateShot({ prompt: "make it move", image: jpg, model: "kling", provider: "fal", out: path.join(dir, "b.mp4"), fetchImpl: fakeFal(calls), env, wait: 1 });
  assert.match(calls[0].url, /image-to-video/); assert.match(calls[0].body.image_url, /^data:image\/jpeg;base64,/);
  // Replicate
  const rc = [];
  const rep = async (url, o = {}) => { rc.push(url); const j = (x) => new Response(JSON.stringify(x)); if (o.method === "POST") return j({ status: "starting", urls: { get: "https://api.replicate.com/v1/predictions/p1" } }); if (url.endsWith("/p1")) return j({ status: "succeeded", output: "https://replicate.delivery/x.mp4" }); return new Response(await fs.readFile(clip)); };
  await G.generateShot({ prompt: "x", model: "veo", provider: "replicate", out: path.join(dir, "c.mp4"), fetchImpl: rep, env: { REPLICATE_API_TOKEN: "test-only-r" }, wait: 1 });
  assert.match(rc[0], /api\.replicate\.com\/v1\/models\/google\/veo-3-fast\/predictions/);

  // in a video: the gaps your footage doesn't cover are filled with AI shots, saved to the library; the limit holds
  const calls2 = [];
  const files = await B.pickSceneFootage({ title: "Weekend in Duisburg", queries: ["river", "old harbour", "train station", "food market"] },
    { dataDir: dir, clientId: "c9", mode: "library", scenes: 4, ai: { cfg: { ...cfg, budget: 0.6, keyframe: false }, fetchImpl: fakeFal(calls2), wait: 1 } });
  assert.equal(files.filter(Boolean).length, 4, "every scene has a shot (the 4th reuses one: the limit allows 3 new ones)");
  const lib = await B.listLibrary(dir, "c9");
  assert.equal(lib.length, 3); assert.ok(lib.every((x) => x.source === "ai"));
  const spend = await G.aiSpend(dir, "c9");
  assert.equal(spend.clips, 3); assert.ok(Math.abs(spend.spent - 0.6) < 0.001);
});

test("final check: rules find repeated words, limits and a missing call to action; replaceAll fixes everywhere", async () => {
  const items = ruleCheck({ title: "Bank account", script: ["Open the the account", "Bring your passport"], caption: "Tips " + "#a ".repeat(31), hook: "Do this" });
  assert.ok(items.some((x) => x.from === "the the" && x.to === "the"));
  assert.ok(items.some((x) => /hashtags/.test(x.text)));
  assert.ok(items.some((x) => /call to action/.test(x.text)));
  const [v, n] = replaceAll({ a: "Anmledung now", b: ["Anmledung", { c: "x Anmledung" }] }, "Anmledung", "Anmeldung");
  assert.equal(n, 3); assert.equal(v.b[1].c, "x Anmeldung");
  const r = await finalCheck({ title: "T", script: ["Follow for more"], caption: "Save this. Follow!", hook: "Short hook" }, { qa: { ok: true, issues: [] } });
  assert.equal(r.ok, true); assert.equal(r.by, "rules");
});

test("final cut: change caption, cut seconds, correct a word, swap a shot, check again, save as final (locked)", { timeout: 300000 }, async () => {
  const vert = path.join(dir, "v.mp4");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1080x1920:d=8:r=30", "-f", "lavfi", "-i", "sine=d=8", "-shortest", "-pix_fmt", "yuv420p", vert]);
  const renders = [];
  const app = createApp({ dataDir: path.join(dir, "srv"), token: "owner-pass-123", postTz: "UTC",
    motionRender: async (v, out, o) => { renders.push(v); await fs.copyFile(vert, out); return { file: out, seconds: 8 }; },
    editor: async (scenes, lib) => ({ picks: scenes.map((_, i) => lib[i % lib.length]?.name || ""), why: [], by: "test" }),
    review: async () => ({ score: 7, items: [{ level: "fix", text: "Spelling", from: "Duisbrug", to: "Duisburg" }] }) });
  await app.ready;
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const r = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "owner", password: "owner-pass-123" }) });
    const ck = r.headers.get("set-cookie").split(";")[0];
    const api = async (m, u, b) => { const x = await fetch(base + u, { method: m, headers: { cookie: ck, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined }); return { status: x.status, json: await x.json() }; };
    const c = (await api("POST", "/api/clients", { name: "Cut Co" })).json;
    for (const t of ["river", "station"]) await fetch(`${base}/api/clients/${c.id}/broll?tag=${t}&name=${t}.mov`, { method: "POST", headers: { cookie: ck, "content-type": "video/mp4" }, body: await fs.readFile(vert) });
    const lib = (await api("GET", `/api/clients/${c.id}/broll`)).json;
    const q = (await api("POST", `/api/clients/${c.id}/quick`, { idea: "Weekend in Duisbrug: 3 places" })).json;
    await app.whenIdle();
    const U = `/api/plans/${q.plan}/items/${q.n}`;
    let it = (await api("GET", `/api/plans/${q.plan}`)).json.items[q.n];
    assert.ok(it.file, it.error || it.state);
    assert.ok(it.shots?.length, "the shots of every scene are remembered");

    // caption (kept through remakes)
    assert.equal((await api("POST", `${U}/cut`, { caption: "My own caption. Follow for more! #duisburg" })).status, 200);
    // cut 1 s from the start and 2 s from the end, without making it again
    const t1 = (await api("POST", `${U}/cut`, { trim: { start: 1, end: 2 } })).json;
    assert.equal(t1.remake, false); assert.equal(t1.item.seconds, 5);
    // swap the shot of scene 1 → made again, same look, the chosen clip is used
    const other = lib.find((x) => x.name !== it.shots[0]).name;
    const n0 = renders.length;
    assert.equal((await api("POST", `${U}/cut`, { shot: { i: 0, name: other } })).json.remake, true);
    await app.whenIdle();
    assert.equal(renders.length, n0 + 1);
    assert.equal(renders.at(-1).scenes[0].clip, other);
    it = (await api("GET", `/api/plans/${q.plan}`)).json.items[q.n];
    assert.equal(it.caption, "My own caption. Follow for more! #duisburg"); assert.equal(it.seconds, 5, "the cut is done again after the remake");
    // check again: the AI editor's correction is applied everywhere
    const ch = (await api("POST", `${U}/recheck`)).json.check;
    assert.equal(ch.score, 7);
    const fix = ch.items.find((x) => x.from === "Duisbrug");
    assert.ok(fix, "a correction that is really in the video");
    await api("POST", `${U}/cut`, { fixes: [{ from: fix.from, to: fix.to }] });
    await app.whenIdle();
    it = (await api("GET", `/api/plans/${q.plan}`)).json.items[q.n];
    assert.ok(!JSON.stringify([it.title, it.draft, it.video]).includes("Duisbrug"));
    // save as final: approved and locked
    const f = await api("POST", `${U}/final`, {});
    assert.equal(f.status, 200, JSON.stringify(f.json)); assert.ok(f.json.item.final); assert.equal(f.json.item.state, "ready");
    assert.equal((await api("POST", `${U}/cut`, { caption: "x y z" })).status, 409);
    assert.equal((await api("PUT", U, { title: "New idea" })).status, 409);
    // unlock again
    await api("POST", `${U}/final`, { on: false });
    assert.equal((await api("POST", `${U}/cut`, { caption: "Changed again. Follow!" })).status, 200);
  } finally { srv.close(); }
});
