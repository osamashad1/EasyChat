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
const { overlayScenes, overlayNarration, captionChunks, evenWords, talkTimeline, renderOverlay } = await import("../src/render.js");
const { OVERLAY_DEMOS, hasNumbers } = await import("../src/formats.js");
const { writeOverlay, editTalk } = await import("../src/content.js");
const { matchesKeyword, replyToComments } = await import("../src/dm.js");
const { azureWords, spreadWords } = await import("../src/transcribe.js");

let server, base, app, dir;
const H = { "content-type": "application/json", "x-admin-token": "tok-9" };
const api = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json() }; };
const made = [], dms = [];
const fakeOverlay = async (v, out, opts) => { made.push({ layout: v.layout, clip: Boolean(opts.clip), words: opts.words?.length || 0 }); await fs.writeFile(out, "fake mp4"); return { file: out, seconds: 30 }; };
const fakeRender = async (card, out) => { made.push({ layout: "classic" }); await fs.writeFile(out, "fake mp4"); return { file: out, seconds: 30 }; };
const fakePublish = async (platform) => ({ id: `${platform}-media-1`, url: "" });
const fakeStt = async (file, { text }) => ({ words: text ? spreadWords(text, [[0, 6]]) : [], seconds: 6, provider: text ? "typed" : "none" });
const fakeDm = async (cfg, it) => { dms.push(it.dm.keyword); it.dm.log = [{ user: "anna", ok: true }]; return 1; };

before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "reeldesk-ov-"));
  app = createApp({ dataDir: dir, token: "tok-9", render: fakeRender, overlayRender: fakeOverlay, publish: fakePublish, stt: fakeStt, dmReply: fakeDm, publicUrl: "https://r.example.com", postTz: "UTC", qa: async () => ({ ok: true, issues: [], fixed: [] }) });
  server = app.listen(0); await new Promise((ok) => server.once("listening", ok));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await fs.rm(dir, { recursive: true, force: true }); });

test("info-reel layouts: headline stays, rows build up, ending has the keyword", () => {
  for (const [k, v] of Object.entries(OVERLAY_DEMOS)) {
    const s = overlayScenes(v, { name: "X" });
    assert.equal(s.length, v.rows.length + 2, k);
    assert.ok(s.every((x) => x.els.some((e) => e[0].startsWith("headline"))), `${k}: headline in every scene`);
    assert.equal(overlayNarration(v).length, s.length, k);
    if (v.cta_keyword) assert.ok(s.at(-1).els.some((e) => e[0] === "ctakw" && e[1].includes(v.cta_keyword)), k);
    if (v.layout === "stack") for (let i = 1; i <= v.rows.length; i++) assert.ok(s[i].els.filter((e) => /^row/.test(e[0]) && !/cols/.test(e[0])).length === i, `${k}: scene ${i} shows ${i} rows`);
  }
  const ui = overlayScenes(OVERLAY_DEMOS.tech_hacks, {});
  assert.ok(ui.at(-1).els.filter((e) => /^ui /.test(e[0])).length <= 3, "UI cards: at most 3 on screen");
});

test("word captions and talking-head timing", () => {
  const w = evenWords("one two three four five six seven", 1, 4);
  assert.equal(w.length, 7);
  assert.ok(Math.abs(w.at(-1).e - 4) < 1e-9 && w[0].s === 1);
  const ch = captionChunks(w);
  assert.ok(ch.every((c) => c.text.split(" ").length <= 3));
  assert.equal(ch.map((c) => c.text).join(" "), "one two three four five six seven");
  const tl = talkTimeline({ rows: [{ at: 2 }, { at: 1 }, { at: 30 }] }, 12);
  assert.equal(tl.length, 5);
  assert.equal(tl.at(-1)[1], 12);
  for (let i = 1; i < tl.length; i++) assert.ok(tl[i][0] >= tl[i - 1][0] + 0.29, "callouts appear in order");
});

test("money, tax and law numbers are detected and get a disclaimer", async () => {
  assert.equal(hasNumbers({ headline: "Same €5,000 salary", rows: [] }), true);
  assert.equal(hasNumbers({ headline: "5 things for your first week", rows: [{ label: "SIM card", cells: [] }] }), false);
  assert.equal(hasNumbers({ headline: "x", rows: [{ label: "Tax class 1", cells: [{ text: "2,890" }] }] }), true);
  const v = await writeOverlay({ topic: "life_hacks", lang: "en" });
  assert.equal(v.has_numbers, true);
  assert.ok(v.disclaimer.length > 3);
  const imm = await writeOverlay({ topic: "immigration", lang: "en" });
  assert.ok(imm.sources.length && /legal advice/i.test(imm.disclaimer));
  const t = await editTalk({ words: spreadWords("Germany is expensive. Rent costs €800 a month. Comment TAX.", [[0, 6]]), seconds: 6, lang: "en" });
  assert.equal(t.has_numbers, true);
  assert.ok(t.rows.length >= 1 && t.rows[0].at > 0);
});

test("comment keyword → one private message per comment", async () => {
  assert.equal(matchesKeyword("TAX please!", "tax"), true);
  assert.equal(matchesKeyword("taxi", "tax"), false);
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    calls.push([opts.method || "GET", url, opts.body]);
    if (url.includes("/comments")) return new Response(JSON.stringify({ data: [
      { id: "c1", text: "TAX 🙏", username: "anna", timestamp: new Date().toISOString() },
      { id: "c2", text: "nice video", username: "ben", timestamp: new Date().toISOString() },
      { id: "c3", text: "tax", username: "old", timestamp: "2020-01-01T00:00:00Z" },
    ] }));
    return new Response(JSON.stringify({ recipient_id: "x", message_id: "m1" }));
  };
  const it = { posts: { instagram: { id: "media-9" } }, dm: { keyword: "TAX", text: "Here is the guide" } };
  assert.equal(await replyToComments({ pageToken: "tok-ig" }, it, { fetchImpl }), 1);
  const sent = calls.filter(([m]) => m === "POST");
  assert.equal(sent.length, 1);
  assert.deepEqual(JSON.parse(sent[0][2]), { recipient: { comment_id: "c1" }, message: { text: "Here is the guide" } });
  assert.deepEqual(it.dm.done.sort(), ["c1", "c3"]);
  assert.equal(await replyToComments({ pageToken: "tok-ig" }, it, { fetchImpl }), 0, "never twice");
});

test("speech-to-text answers become timed words", () => {
  const w = azureWords({ phrases: [
    { offsetMilliseconds: 500, durationMilliseconds: 1000, text: "hello world", words: [{ text: "hello", offsetMilliseconds: 500, durationMilliseconds: 400 }, { text: "world", offsetMilliseconds: 900, durationMilliseconds: 600 }] },
    { offsetMilliseconds: 2000, durationMilliseconds: 1000, text: "no words here" },
  ] });
  assert.deepEqual(w.map((x) => x.w), ["hello", "world", "no", "words", "here"]);
  assert.equal(w[1].e, 1.5);
  const s = spreadWords("a bb ccc", [[0, 1], [5, 6]]);
  assert.ok(s.every((x) => x.e <= 6 && x.s >= 0));
});

test("plans: mixed styles, languages, review gate, own clip, comment → DM", async () => {
  const c = await api("POST", "/api/clients", { name: "Tax Talk" });
  await api("PUT", `/api/clients/${c.json.id}/social`, { instagram: { igUserId: "ig-1234", pageToken: "tok-instagram" } });
  const p = await api("POST", `/api/clients/${c.json.id}/plans`, { topics: ["life_hacks", "germany_life"], days: 4, start: "2020-01-01", platforms: ["instagram"], lang: "de", style: "mix", auto: true });
  await app.whenIdle();
  let pl = (await api("GET", `/api/plans/${p.json.id}`)).json;
  assert.equal(pl.lang, "de");
  assert.deepEqual(pl.items.map((x) => x.style), ["motion", "overlay", "classic", "motion"]);
  await api("PUT", `/api/plans/${pl.id}/items/0`, { style: "overlay" });
  await api("PUT", `/api/plans/${pl.id}/items/2`, { style: "overlay" });
  await api("PUT", `/api/plans/${pl.id}/items/3`, { style: "classic" });
  await api("POST", `/api/plans/${pl.id}/make`);
  await app.whenIdle();
  pl = (await api("GET", `/api/plans/${pl.id}`)).json;
  assert.equal(pl.status, "scheduled", pl.error);
  // life_hacks demo has euro numbers → waits for approval; germany_life list has none → ready
  assert.deepEqual(pl.items.map((x) => x.state), ["needs_review", "ready", "needs_review", "ready"]);
  assert.equal(pl.items[0].dm.keyword, "BUDGET");
  assert.ok(pl.items[0].caption.includes("BUDGET"));
  assert.equal((await api("POST", `/api/plans/${pl.id}/items/0/post-now`)).status, 409);

  // add a day and upload an own clip (talking head) with the words typed in
  pl = (await api("POST", `/api/plans/${pl.id}/items`, { title: "My salary video", topic: "germany_life" })).json;
  const n = pl.items.length - 1;
  assert.equal(pl.items[n].date, "2020-01-05");
  await api("PUT", `/api/plans/${pl.id}/items/${n}`, { clipText: "Same 5000 euro salary. Very different net. Comment TAX." });
  const bad = await fetch(`${base}/api/plans/${pl.id}/items/${n}/clip`, { method: "POST", headers: { "x-admin-token": "tok-9", "content-type": "text/plain" }, body: "x".repeat(3000) });
  assert.equal(bad.status, 400);
  const clip = path.join(dir, "me.mp4");
  await run("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "color=c=gray:s=320x568:d=2", "-f", "lavfi", "-i", "sine=f=300:d=2", "-shortest", clip]);
  const up = await fetch(`${base}/api/plans/${pl.id}/items/${n}/clip`, { method: "POST", headers: { "x-admin-token": "tok-9", "content-type": "video/mp4" }, body: await fs.readFile(clip) });
  assert.equal(up.status, 202);
  await app.whenIdle();
  pl = (await api("GET", `/api/plans/${pl.id}`)).json;
  const own = pl.items[n];
  assert.equal(own.stt, "typed");
  assert.equal(own.state, "needs_review", own.error || "money words → review");
  assert.ok(made.some((m) => m.clip && m.words > 3), "the own clip was edited with word captions");

  // approve → posted on schedule → DM round for the keyword
  await api("POST", `/api/plans/${pl.id}/items/0/approve`);
  await api("PUT", `/api/plans/${pl.id}/items/0`, { dm: { text: "Here is my free sheet: https://example.com/sheet" } });
  await app.tick();
  pl = (await api("GET", `/api/plans/${pl.id}`)).json;
  assert.equal(pl.items[0].state, "posted");
  assert.ok(dms.includes("BUDGET"));
  assert.equal(pl.items[0].dm.text, "Here is my free sheet: https://example.com/sheet");
  assert.ok(!JSON.stringify(pl).includes("tok-instagram"));
});

test("renders a real info-reel with a table, captions and a clip background", { timeout: 180000 }, async () => {
  const out = path.join(dir, "real.mp4"), bg = path.join(dir, "bg.mp4");
  await run("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=640x360:d=3", "-f", "lavfi", "-i", "sine=f=220:d=3", "-shortest", bg]);
  const v = { ...OVERLAY_DEMOS.immigration, lang: "en" };
  const words = spreadWords("Student in Germany? Here is how much you can work.", [[0.2, 2.8]]);
  const r = await renderOverlay({ ...v, rows: v.rows.map((x, i) => ({ ...x, at: 0.5 + i * 0.6 })) }, out, { brand: { name: "T" }, clip: bg, words, sfx: false });
  assert.ok(r.seconds >= 2.9 && r.seconds <= 3.1, String(r.seconds));
  assert.ok(r.captions >= 3);
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height", "-of", "csv=p=0", out]);
  assert.match(stdout, /video,1080,1920/);
  assert.match(stdout, /audio/);
});
