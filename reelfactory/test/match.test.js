// The video must match its headline and kind: the right kind is guessed from the idea, the writers get the
// pro recipe for that niche, the final check catches a video that talks about something else,
// and the AI's idea suggestions can be ticked and approved.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

process.env.REEL_DEMO = "1";
const run = promisify(execFile);
const { guessTopicLocally } = await import("../src/topicguess.js");
const { TOPICS } = await import("../src/formats.js");
const { proBrief } = await import("../src/playbook.js");
const { THEMES } = await import("../src/motion.js");
const { ruleCheck } = await import("../src/finalcheck.js");
const { createApp, lookOf } = await import("../src/server.js");

let dir;
before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "match-")); });
after(async () => { await fs.rm(dir, { recursive: true, force: true }); });

test("the kind of video is guessed from the idea", () => {
  const cases = { "3 cheap weekend trips from Duisburg": "europe_travel", "How to get a Blue Card": "immigration", "Best free AI tools for students": "ai_tools",
    "Cheap biryani with German supermarket rice": "cooking", "How much I spend in a month as a student": "money_tips", "Werkstudent job interview tips": "jobs_abroad",
    "Rafi finds a flat in Berlin": "story", "How the Berlin Wall fell in one night": "documentary" };
  for (const [idea, want] of Object.entries(cases)) assert.equal(guessTopicLocally(idea, TOPICS), want, idea);
});

test("each niche gets a pro recipe and a look, and the writer must stay on the headline", () => {
  const b = proBrief("europe_travel", "3 cheap weekend trips from Duisburg");
  for (const k of ["Hook:", "Structure:", "Pacing:", "On-screen design:", "Shots:", "Ending:", "TikTok", "STAY ON THE HEADLINE", "3 cheap weekend trips from Duisburg"]) assert.ok(b.includes(k), k);
  // every kind gets its own generated look (not one template): different colours per topic
  const looks = ["money_tips", "europe_travel", "ai_tools", "cooking", "jobs_abroad", "germany_life"].map((t) => lookOf({}, t).theme);
  assert.ok(looks.every((x) => x.startsWith("x_") && THEMES[x]));
  assert.equal(new Set(looks.map((x) => THEMES[x].hl + THEMES[x].bg[0])).size, looks.length, "no two kinds share colours");
  assert.equal(lookOf({ looks: { cooking: "midnight" } }, "cooking").theme, "midnight", "the brand's own choice wins");
  for (const t of Object.keys(TOPICS)) assert.ok(!proBrief(t).includes("undefined"), t);
});

test("the final check flags a video that talks about something else", () => {
  const off = ruleCheck({ title: "3 cheap weekend trips from Duisburg", script: ["Same hundred euros, very different month.", "Cooking at home instead of eating out can save you around sixty euros.", "One monthly ticket instead of single tickets saves forty more."] });
  assert.ok(off.some((x) => /doesn't talk about its headline/.test(x.text)));
  const on = ruleCheck({ title: "3 cheap weekend trips from Duisburg", script: ["Three weekend trips from Duisburg under 20 euros.", "Trip one: Düsseldorf old town by train.", "Trip two: Cologne cathedral. Follow for more."] });
  assert.ok(!on.some((x) => /headline/.test(x.text)));
});

test("ideas for you: the AI suggests, you tick, approve and they are made one per day", { timeout: 120000 }, async () => {
  const vert = path.join(dir, "v.mp4");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1080x1920:d=3:r=30", "-pix_fmt", "yuv420p", vert]);
  const app = createApp({ dataDir: path.join(dir, "srv"), token: "owner-pass-123", postTz: "UTC",
    motionRender: async (v, out) => { await fs.copyFile(vert, out); return { file: out, seconds: 3 }; },
    overlayRender: async (v, out) => { await fs.copyFile(vert, out); return { file: out, seconds: 3 }; },
    render: async (v, out) => { await fs.copyFile(vert, out); return { file: out, seconds: 3 }; } });
  await app.ready;
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const r = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "owner", password: "owner-pass-123" }) });
    const ck = r.headers.get("set-cookie").split(";")[0];
    const api = async (m, u, b) => { const x = await fetch(base + u, { method: m, headers: { cookie: ck, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined }); return { status: x.status, json: await x.json() }; };
    const c = (await api("POST", "/api/clients", { name: "Ideas Co", topics: "Germany life, travel" })).json;
    assert.deepEqual((await api("GET", `/api/clients/${c.id}/suggest`)).json.ideas, []);
    const s = await api("POST", `/api/clients/${c.id}/suggest`, { count: 6 });
    assert.equal(s.status, 200);
    assert.ok(s.json.ideas.length >= 3);
    for (const x of s.json.ideas) assert.ok(x.id && x.title && TOPICS[x.topic] && x.style && x.why, JSON.stringify(x));
    assert.equal((await api("POST", `/api/clients/${c.id}/suggest/approve`, { picks: [] })).status, 400);
    const [a, b] = s.json.ideas;
    const ap = await api("POST", `/api/clients/${c.id}/suggest/approve`, { picks: [{ id: a.id, style: "motion" }, { id: b.id, title: "My own words for this one", style: "overlay" }] });
    assert.equal(ap.status, 202, JSON.stringify(ap.json));
    assert.equal(ap.json.made.length, 2);
    assert.notEqual(ap.json.made[0].date, ap.json.made[1].date, "one per day");
    assert.equal(ap.json.made[1].title, "My own words for this one", "the changed words are kept");
    await app.whenIdle();
    const pl = (await api("GET", `/api/plans/${ap.json.plan}`)).json;
    assert.equal(pl.items[0].topic, a.topic, "the kind of the idea is kept");
    assert.equal(pl.items[1].style, "overlay");
    for (const it of pl.items) assert.ok(["ready", "needs_review"].includes(it.state), `${it.title}: ${it.state} ${it.error || ""}`);
    const left = (await api("GET", `/api/clients/${c.id}/suggest`)).json.ideas;
    assert.equal(left.length, s.json.ideas.length - 2, "approved ideas leave the list");
    // "show other ideas" never repeats what is on screen or already made
    const more = (await api("POST", `/api/clients/${c.id}/suggest`, { count: 6, fresh: true })).json.ideas;
    for (const x of more) assert.ok(![a.title, "My own words for this one"].includes(x.title), x.title);
  } finally { srv.close(); }
});
