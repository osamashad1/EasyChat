// New kinds of content: viral hooks, carousels / image posts, YouTube long videos (+ Shorts cut from them).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

process.env.REEL_DEMO = "1";
const run = promisify(execFile);
const { HOOKS, demoHooks, writeHooks, hookLine, total } = await import("../src/hooks.js");
const { writeCarousel, carouselHtml } = await import("../src/carousel.js");
const L = await import("../src/longvideo.js");
const { postInstagramImages, postFacebookImages, postYouTube } = await import("../src/publish.js");
const { createApp } = await import("../src/server.js");

let dir;
before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "content-")); });
after(async () => { await fs.rm(dir, { recursive: true, force: true }); });

test("hooks: a library of patterns, scored, the learned best one first, no invented numbers without AI", async () => {
  assert.ok(Object.keys(HOOKS).length >= 25);
  const h = await writeHooks({ title: "Opening a bank account in Germany", topic: "germany_life" });
  assert.ok(h.length >= 3);
  assert.ok(h.every((x) => HOOKS[x.pattern] && x.text && x.total > 0));
  assert.ok(h.every((x) => !/\d+%|€\d/.test(x.text)), h.map((x) => x.text).join(" | "));
  for (let i = 1; i < h.length; i++) assert.ok(h[i - 1].total >= h[i].total, "best first");
  // a pattern that worked for this brand is preferred
  const learned = { lifts: { hook: [{ value: "myth", x: 1.6, n: 5 }] }, apply: { hook: "myth" } };
  assert.equal(demoHooks({ title: "Rent in Berlin", topic: "germany_life", learned })[0].pattern, "myth");
  assert.ok(total({ pattern: "myth", scores: { scroll_stop: 8, curiosity: 8, clarity: 8, specific: 8, fit: 8 } }, learned) > total({ pattern: "pov", scores: { scroll_stop: 8, curiosity: 8, clarity: 8, specific: 8, fit: 8 } }, learned));
  assert.match(hookLine(h[0]), /hook/i);
  assert.equal(hookLine(null), "");
});

test("carousel: slides of several types, the hook on the cover, a keyword at the end, safe HTML", async () => {
  const v = await writeCarousel({ idea: 'Rent in Berlin. Open the cover slide with this hook, adapted only to fit the language: "Rent in Berlin: nobody tells you this"' });
  assert.equal(v.style, "carousel");
  assert.equal(v.slides[0].type, "cover");
  assert.match(v.slides[0].title, /nobody tells you this/);
  assert.ok(new Set(v.slides.map((s) => s.type)).size >= 4);
  assert.equal(v.slides.at(-1).type, "cta");
  const one = await writeCarousel({ idea: "One tip", single: true });
  assert.equal(one.slides.length, 1); assert.equal(one.style, "image");
  const html = carouselHtml({ ...v, slides: [{ type: "point", title: "<script>x</script>", hl: "", body: "" }] }, { brand: { name: "A&B" } });
  assert.ok(!html.includes("<script>x"), "text is escaped");
});

test("publish: Instagram carousel (children → CAROUSEL → publish) and Facebook multi-photo post", async () => {
  const calls = [];
  const fetchImpl = async (url, o = {}) => { const body = o.body instanceof URLSearchParams ? Object.fromEntries(o.body) : o.body instanceof FormData ? Object.fromEntries([...o.body.keys()].map((k) => [k, "…"])) : null; calls.push({ url: String(url), body });
    let j = { id: `id${calls.length}` };
    if (String(url).includes("status_code")) j = { status_code: "FINISHED" };
    return new Response(JSON.stringify(j), { status: 200, headers: { "content-type": "application/json" } }); };
  const cfg = { igUserId: "IG", pageId: "PG", pageToken: "test-only-token" };
  const r = await postInstagramImages(cfg, ["https://x/1.jpg", "https://x/2.jpg", "https://x/3.jpg"], { caption: "hi" }, { fetchImpl, wait: async () => {} });
  const media = calls.filter((c) => c.url.endsWith("/IG/media"));
  assert.equal(media.length, 4);
  assert.equal(media[0].body.is_carousel_item, "true");
  assert.equal(media[3].body.media_type, "CAROUSEL"); assert.equal(media[3].body.children, "id1,id2,id3");
  assert.ok(calls.at(-1).url.endsWith("/IG/media_publish")); assert.ok(r.id);
  await assert.rejects(postInstagramImages(cfg, [null], { caption: "x" }, { fetchImpl }), /PUBLIC_URL/);
  // Facebook
  const img = path.join(dir, "s.jpg"); await fs.writeFile(img, Buffer.alloc(3000, 1));
  calls.length = 0;
  await postFacebookImages(cfg, [img, img], { caption: "hello" }, { fetchImpl });
  assert.equal(calls.filter((c) => c.url.endsWith("/PG/photos")).length, 2);
  const feed = calls.find((c) => c.url.endsWith("/PG/feed"));
  assert.ok(feed.body["attached_media[0]"] && feed.body["attached_media[1]"]);
});

test("YouTube: long videos have no #Shorts, a youtu.be link and their own thumbnail", async () => {
  const calls = [];
  const fetchImpl = async (url, o = {}) => { calls.push({ url: String(url), o });
    if (String(url).includes("token")) return Response.json({ access_token: "t" });
    if (String(url).includes("uploadType=resumable")) return new Response("", { status: 200, headers: { location: "https://upload.example/u" } });
    return Response.json({ id: "VID" }); };
  const f = path.join(dir, "v.mp4"); await fs.writeFile(f, Buffer.alloc(2000)); const th = path.join(dir, "t.jpg"); await fs.writeFile(th, Buffer.alloc(100));
  const r = await postYouTube({ clientId: "a", clientSecret: "b", refreshToken: "c" }, f, { title: "Bank account guide", caption: "Chapters", hashtags: [], long: true, thumb: th }, { fetchImpl });
  assert.equal(r.url, "https://youtu.be/VID");
  const meta = JSON.parse(calls.find((c) => c.url.includes("uploadType=resumable")).o.body);
  assert.ok(!/#Shorts/.test(meta.snippet.title));
  assert.ok(calls.some((c) => c.url.includes("thumbnails/set?videoId=VID")));
});

test("long video: script in chapters, chapter times, description with timestamps, Shorts from the chapters", async () => {
  const v = await L.writeLong({ idea: "Opening a bank account in Germany", lang: "en" });
  assert.equal(v.titles.length, 3); assert.ok(v.chapters.length >= 5); assert.ok(v.hook && v.cta);
  assert.equal(L.longLines(v).length, v.chapters.length + 2);
  // where chapters start, found in the transcript of the edited video
  const words = []; let t = 0;
  for (const line of L.longLines(v)) for (const w of line.split(/\s+/)) { words.push({ w, s: t, e: t + 0.3 }); t += 0.35; }
  const starts = L.chapterTimes(v, words, t);
  const first = words.findIndex((w, i) => w.w === v.chapters[0].say.split(/\s+/)[0] && words[i + 1]?.w === v.chapters[0].say.split(/\s+/)[1]);
  assert.equal(starts[0], Number(words[first].s.toFixed(1)));
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] > starts[i - 1]);
  const d = L.describe(v, starts);
  assert.match(d, /^0:00 /m); assert.ok(v.chapters.every((c) => d.includes(c.title)));
  const segs = L.shortSegments(v, starts, t);
  assert.ok(segs.length >= 1 && segs.every((s) => s.to - s.from >= 15 && s.to - s.from <= 58));
});

test("server: carousel and long-video days are made, posted to the right places, your recording is edited", { timeout: 600000 }, async () => {
  const vert = path.join(dir, "vert.mp4"), land = path.join(dir, "land.mp4"), rec = path.join(dir, "rec.mp4");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1080x1920:d=6:r=30", "-f", "lavfi", "-i", "sine=d=6", "-shortest", "-pix_fmt", "yuv420p", vert]);
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1920x1080:d=50:r=15", "-f", "lavfi", "-i", "sine=d=50", "-shortest", "-pix_fmt", "yuv420p", land]);
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1280x720:d=3:r=30", "-f", "lavfi", "-i", "sine=d=3", "-shortest", "-pix_fmt", "yuv420p", rec]);
  const posted = [], edited = [];
  const fakeLong = { ...L,
    renderFaceless: async (v, out) => { await fs.copyFile(land, out); return { file: out, seconds: 50, starts: [4, 8, 12, 16, 20] }; },
    editRecording: async (src, v, out) => { edited.push(src); await fs.copyFile(land, out); return { file: out, seconds: 50, before: 70, starts: [4, 8, 12, 16, 20], words: [], retakes: 2, fillers: 3, cut: 20, isolated: false }; },
    renderThumb: async (v, out) => { await fs.writeFile(out, Buffer.alloc(500)); return out; } };
  const app = createApp({ dataDir: path.join(dir, "srv"), token: "owner-pass-123", postTz: "UTC", publicUrl: "https://reels.example",
    longKit: fakeLong,
    carouselRender: async (v, base) => { const images = []; for (let i = 0; i < v.slides.length; i++) { const f = `${base}-${i + 1}.jpg`; await fs.writeFile(f, Buffer.alloc(800)); images.push(f); } await fs.copyFile(vert, `${base}.mp4`); return { images, file: `${base}.mp4`, seconds: 6 }; },
    publish: async (p, cfg, a) => { posted.push({ p, ...a }); return { id: "x", url: "u" }; } });
  await app.ready;
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const r = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "owner", password: "owner-pass-123" }) });
    const ck = r.headers.get("set-cookie").split(";")[0];
    const api = async (m, u, b) => { const x = await fetch(base + u, { method: m, headers: { cookie: ck, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined }); return { status: x.status, json: await x.json() }; };
    const c = (await api("POST", "/api/clients", { name: "Mix Co" })).json;
    await api("PUT", `/api/clients/${c.id}/social`, { youtube: { clientId: "test-only-id", clientSecret: "test-only-secret", refreshToken: "test-only-refresh" }, facebook: { pageId: "page-1", pageToken: "test-only-fb" }, instagram: { igUserId: "ig-1", pageToken: "test-only-ig" } });
    const st = (await api("GET", "/api/status")).json;
    assert.ok(st.styles.carousel && st.styles.long && st.hooks.curiosity);

    // --- carousel
    const p = (await api("POST", `/api/clients/${c.id}/plans`, { topics: ["life_hacks"], days: 1, start: "2030-03-01", style: "carousel", voice: "none", platforms: ["instagram", "facebook", "youtube"] })).json;
    await app.whenIdle();
    await api("POST", `/api/plans/${p.id}/make`); await app.whenIdle();
    let pl = (await api("GET", `/api/plans/${p.id}`)).json;
    const it = pl.items[0];
    assert.ok(["ready", "needs_review"].includes(it.state), JSON.stringify([it.state, it.error]));
    assert.ok(it.images.length >= 5 && it.hooks.length >= 3 && it.hook.text);
    assert.match(it.draft.v.slides[0].title, new RegExp(it.hook.text.slice(0, 12).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.equal((await fetch(`${base}/pfiles/${p.id}/${it.images[0]}`, { headers: { cookie: ck } })).status, 200);
    // pick another hook → the script is written again with it
    const other = it.hooks[1].text;
    await api("PUT", `/api/plans/${p.id}/items/0`, { hook: other });
    await api("POST", `/api/plans/${p.id}/items/0/script`); await app.whenIdle();
    pl = (await api("GET", `/api/plans/${p.id}`)).json;
    assert.equal(pl.items[0].hook.text, other);
    await api("POST", `/api/plans/${p.id}/make`); await app.whenIdle();
    await api("POST", `/api/plans/${p.id}/items/0/approve`);
    await api("POST", `/api/plans/${p.id}/items/0/post-now`); await app.whenIdle();
    const ig = posted.find((x) => x.p === "instagram"), fb = posted.find((x) => x.p === "facebook"), yt = posted.find((x) => x.p === "youtube");
    assert.ok(ig?.images?.length >= 5 && ig.imageUrls.every((u) => /^https:\/\/reels\.example\/pub\/.+\.jpg\?e=/.test(u)), JSON.stringify(ig));
    assert.ok(fb?.images?.length >= 5);
    assert.ok(yt && !yt.images, "YouTube gets the swipe video");
    // the public link serves the slide pictures (signed)
    assert.equal((await fetch(ig.imageUrls[0].replace("https://reels.example", base))).status, 200);

    // --- long video
    posted.length = 0;
    const q = (await api("POST", `/api/clients/${c.id}/plans`, { topics: ["germany_life"], days: 1, start: "2030-04-01", style: "long", voice: "ai", platforms: ["instagram", "youtube"] })).json;
    await app.whenIdle();
    await api("POST", `/api/plans/${q.id}/items/0/script`); await app.whenIdle();
    let lp = (await api("GET", `/api/plans/${q.id}`)).json;
    assert.equal(lp.items[0].draft.kind, "long");
    assert.equal(lp.items[0].script.length, lp.items[0].draft.v.chapters.length + 2, "the teleprompter shows hook, chapters, ending");
    const t2 = lp.items[0].draft.v.titles[1];
    lp = (await api("PUT", `/api/plans/${q.id}/items/0`, { videoTitle: t2 })).json;
    assert.equal(lp.items[0].draft.v.title, t2);
    await api("POST", `/api/plans/${q.id}/make`); await app.whenIdle();
    lp = (await api("GET", `/api/plans/${q.id}`)).json;
    const L0 = lp.items[0];
    assert.ok(["ready", "needs_review"].includes(L0.state), JSON.stringify([L0.state, L0.error, L0.qa]));
    assert.ok(L0.qa.ok, JSON.stringify(L0.qa));
    assert.equal(L0.video.title, t2); assert.match(L0.caption, /0:04 /); assert.ok(L0.thumb);
    const shorts = lp.items.filter((x) => x.fromLong === 0);
    assert.ok(shorts.length >= 1, "Shorts were cut");
    assert.equal(shorts[0].date, "2030-04-02");
    assert.ok(shorts.every((x) => x.file && ["ready", "needs_review"].includes(x.state) && x.qa.ok), JSON.stringify(shorts.map((x) => [x.state, x.qa])));
    // your camera recording → edited
    const up = await fetch(`${base}/api/plans/${q.id}/items/0/recording`, { method: "POST", headers: { cookie: ck, "content-type": "video/mp4" }, body: await fs.readFile(rec) });
    assert.equal(up.status, 202);
    await app.whenIdle();
    lp = (await api("GET", `/api/plans/${q.id}`)).json;
    assert.equal(edited.length, 1);
    assert.deepEqual(lp.items[0].longEdit, { before: 70, after: 50, retakes: 2, fillers: 3, isolated: false });
    assert.equal(lp.items.filter((x) => x.fromLong === 0).length, shorts.length, "Shorts are replaced, not added again");
    // posting: the long video only to YouTube (not Instagram), with its thumbnail
    await api("POST", `/api/plans/${q.id}/items/0/approve`);
    await api("POST", `/api/plans/${q.id}/items/0/post-now`); await app.whenIdle();
    assert.deepEqual(posted.map((x) => x.p), ["youtube"]);
    assert.ok(posted[0].post.long && posted[0].post.thumb.endsWith("-thumb.jpg"));
    // a non-long day can't take a recording
    assert.equal((await fetch(`${base}/api/plans/${p.id}/items/0/recording`, { method: "POST", headers: { cookie: ck, "content-type": "video/mp4" }, body: await fs.readFile(rec) })).status, 400);
  } finally { srv.close(); }
});
