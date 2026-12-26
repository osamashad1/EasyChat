// Learning from results and from the owner's choices; self-repair when a video keeps failing.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

process.env.REEL_DEMO = "1";
const run = promisify(execFile);
const { hookKind, learnFrom, lessonsText, learnedStyle } = await import("../src/learn.js");
const { createApp } = await import("../src/server.js");
const { writeMotion, writeOverlay } = await import("../src/content.js");

let dir;
before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "learn-")); });
after(async () => { await fs.rm(dir, { recursive: true, force: true }); });

// 12 posted videos: motion style and 18:00 posts do far better; question hooks too
const fakePlans = () => [{ voice: "ai", time: "19:00", items: Array.from({ length: 12 }, (_, i) => {
  const good = i % 2 === 0;
  return { n: i, date: `2030-01-${String(i + 1).padStart(2, "0")}`, topic: good ? "money_tips" : "life_hacks", style: good ? "motion" : "overlay", title: good ? `Why do students lose money ${i}?` : `Life hacks part ${i}`,
    posts: { youtube: { status: "posted", at: `2030-01-${String(i + 1).padStart(2, "0")}T${good ? "17" : "08"}:00:00Z` } }, stats: { views: good ? 9000 + i * 10 : 400 + i, likes: good ? 500 : 10, comments: good ? 40 : 1 },
    seconds: 30, state: "posted", approvedAt: "x" };
}) }];

test("learning: lessons from results, best time, best style, text for the writers", () => {
  assert.equal(hookKind("Why is rent so high?"), "question");
  assert.equal(hookKind("৩টি ভুল যা সবাই করে"), "number");
  assert.equal(hookKind("POV: first day in Germany"), "pov");
  const L = learnFrom(fakePlans(), { tz: "UTC" });
  assert.equal(L.videos, 12); assert.ok(L.ready);
  assert.equal(L.apply.style, "motion");
  assert.equal(L.apply.hour, "17");
  assert.equal(L.apply.hook, "question");
  assert.ok(L.lessons.some((l) => l.kind === "more" && l.key === "style" && l.value === "motion"), JSON.stringify(L.lessons));
  assert.ok(L.lessons.some((l) => l.kind === "less"));
  assert.match(lessonsText(L), /make more of them/);
  // mixed plans lean to the style that works, and drop the one that doesn't
  assert.equal(learnedStyle(L, 0, "classic"), "motion");
  assert.equal(learnedStyle(L, 1, "overlay"), "motion");
  assert.equal(learnedStyle(L, 1, "classic"), "classic");
  // too little data: nothing is claimed
  const few = learnFrom([{ items: fakePlans()[0].items.slice(0, 3) }]);
  assert.equal(few.ready, false); assert.equal(few.lessons.length, 0); assert.equal(lessonsText(few), "");
});

test("server: learns, moves days to the best time, writers and planner get the lessons, self-repair", async () => {
  const mp4 = path.join(dir, "ok.mp4");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1080x1920:d=4:r=30", "-pix_fmt", "yuv420p", mp4]);
  const seen = [], plannerSeen = [];
  let motionFails = true;
  const app = createApp({ dataDir: path.join(dir, "srv"), token: "owner-pass-123", qa: async () => ({ ok: true, issues: [], fixed: [] }), postTz: "UTC",
    teach: async ({ rows }) => [`AI: ${rows.length} videos read`],
    motions: async (o) => { seen.push(o); return writeMotion(o); },
    overlays: async (o) => { seen.push(o); return writeOverlay(o); },
    motionRender: async () => { if (motionFails) throw new Error("renderer crashed"); },
    overlayRender: async (v, file) => { await fs.copyFile(mp4, file); return { file, seconds: 4 }; } });
  await app.ready;
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const r = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "owner", password: "owner-pass-123" }) });
    const ck = r.headers.get("set-cookie").split(";")[0];
    const api = async (m, u, b) => { const x = await fetch(base + u, { method: m, headers: { cookie: ck, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined }); return { status: x.status, json: await x.json() }; };
    const c = (await api("POST", "/api/clients", { name: "Learn Co" })).json;
    // an old plan with results
    const old = (await api("POST", `/api/clients/${c.id}/plans`, { topics: ["money_tips", "life_hacks"], days: 12, start: "2030-01-01", style: "mix", voice: "none" })).json;
    await app.whenIdle();
    const f = path.join(dir, "srv", "plans", old.id, "plan.json");
    const pl = JSON.parse(await fs.readFile(f, "utf8"));
    pl.items = fakePlans()[0].items.map((x, i) => ({ ...pl.items[i], ...x, n: i }));
    pl.items[1].rejected = ["A boring idea I changed"];
    await fs.writeFile(f, JSON.stringify(pl));

    // learn now
    const L = (await api("POST", `/api/clients/${c.id}/learn`)).json;
    assert.equal(L.videos, 12);
    assert.deepEqual(L.ai, ["AI: 12 videos read"]);
    assert.ok(L.avoid.includes("A boring idea I changed"));
    assert.equal((await api("GET", `/api/clients/${c.id}/learned`)).json.apply.hour, "17");
    const act = (await api("GET", `/api/clients/${c.id}/activity`)).json;
    assert.ok(act.some((a) => /Learned from 12 videos/.test(a.text || a.msg || JSON.stringify(a))), JSON.stringify(act.slice(0, 3)));

    // a new plan: best time on → future days move to 17:00; the planner and writers get the lessons; mixed style leans to motion
    const p = (await api("POST", `/api/clients/${c.id}/plans`, { topics: ["money_tips"], days: 4, start: "2030-02-01", style: "mix", voice: "none" })).json;
    await app.whenIdle();
    let np = (await api("GET", `/api/plans/${p.id}`)).json;
    assert.ok(np.items.filter((x) => x.style === "motion").length >= 2, np.items.map((x) => x.style).join());
    const t = await api("PUT", `/api/plans/${p.id}`, { autoTime: true });
    assert.ok(t.json.items.every((x) => x.time === "17:00"), t.json.items.map((x) => x.time).join());

    // self-repair: the motion renderer keeps crashing → after 2 failures the day switches to the simplest style and gets made
    const n = np.items.findIndex((x) => x.style === "motion");
    await api("POST", `/api/plans/${p.id}/make`); await app.whenIdle();
    np = (await api("GET", `/api/plans/${p.id}`)).json;
    assert.equal(np.items[n].state, "failed"); assert.equal(np.items[n].style, "motion");
    await api("POST", `/api/plans/${p.id}/make`); await app.whenIdle();
    np = (await api("GET", `/api/plans/${p.id}`)).json;
    assert.equal(np.items[n].style, "overlay", "switched to the simplest style");
    await api("POST", `/api/plans/${p.id}/make`); await app.whenIdle();
    np = (await api("GET", `/api/plans/${p.id}`)).json;
    assert.ok(np.items[n].file && ["ready", "needs_review"].includes(np.items[n].state), JSON.stringify([np.items[n].state, np.items[n].error]));
    assert.ok(seen.some((o) => /make more of them/.test(o.idea || "")), "the writers get the lessons");
  } finally { srv.close(); }
});
