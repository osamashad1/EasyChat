import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

process.env.REEL_DEMO = "1";
const { createApp } = await import("../src/server.js");
const { videoScenes, videoNarration } = await import("../src/render.js");
const { DEMO_VIDEOS, TOPICS } = await import("../src/formats.js");
const { planMonth, writeVideo } = await import("../src/content.js");
const { mergeSocial, connected, postInstagram } = await import("../src/publish.js");

let server, base, app, dir;
const H = { "content-type": "application/json", "x-admin-token": "tok-123" };
const api = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json() }; };
const renders = [], posts = [];
const fakeRender = async (card, out, opts) => { renders.push(opts.video ? opts.video.format : "vocab"); await fs.writeFile(out, "fake mp4"); return { file: out, seconds: 30 }; };
const fakePublish = async (platform, cfg, { file, publicUrl, post }) => { posts.push({ platform, cfg, file, publicUrl, post }); if (platform === "facebook") throw new Error("token expired"); return { id: "v1", url: `https://example.com/${platform}/v1` }; };

before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "reeldesk-ap-"));
  app = createApp({ dataDir: dir, token: "tok-123", render: fakeRender, publish: fakePublish, publicUrl: "https://reels.example.com", postTz: "UTC", qa: async () => ({ ok: true, issues: [], fixed: [] }) });
  server = app.listen(0); await new Promise((ok) => server.once("listening", ok));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await fs.rm(dir, { recursive: true, force: true }); });

test("every video type builds scenes and narration", () => {
  for (const [k, v] of Object.entries(DEMO_VIDEOS)) {
    const s = videoScenes(v, { name: "X" });
    assert.equal(s.length, v.beats.length + 2, k);
    assert.ok(s[0].els.some((e) => e[0] === "hook"), k);
    assert.equal(videoNarration(v).length, s.length, k);
  }
  const ex = videoScenes(DEMO_VIDEOS.immigration, {});
  assert.ok(ex.at(-1).els.some((e) => /আইনি পরামর্শ নয়/.test(e[1])), "law videos say it's not legal advice");
  assert.ok(ex.at(-1).els.some((e) => /সূত্র/.test(e[1])), "law videos show the source");
});

test("month plan mixes the chosen kinds", async () => {
  const ideas = await planMonth({ topics: ["life_hacks", "story", "bogus"], count: 30 });
  assert.equal(ideas.length, 30);
  assert.deepEqual([...new Set(ideas.map((x) => x.topic))].sort(), ["life_hacks", "story"]);
  assert.equal((await writeVideo({ topic: "documentary" })).format, "documentary");
  assert.ok(TOPICS.immigration.review);
});

test("social secrets are kept, merged and never sent back", async () => {
  const m = mergeSocial({ youtube: { clientId: "id-1234", clientSecret: "sec-1234", refreshToken: "ref-1234" } }, { youtube: { clientId: "", refreshToken: "new-1234" }, nope: { a: 1 } });
  assert.equal(m.youtube.clientId, "id-1234");
  assert.equal(m.youtube.refreshToken, "new-1234");
  assert.equal(m.nope, undefined);
  assert.equal(connected(m).youtube, true);
  assert.equal(connected(m).facebook, false);
});

test("autopilot: plan → make → review law video → post on schedule", async () => {
  const c = await api("POST", "/api/clients", { name: "Bangla Abroad" });
  const s = await api("PUT", `/api/clients/${c.json.id}/social`, { youtube: { clientId: "id-1234", clientSecret: "secret-xyz", refreshToken: "refresh-xyz" }, facebook: { pageId: "page-1", pageToken: "tok-abcd" } });
  assert.equal(s.json.connected.youtube, true);
  const list = await api("GET", "/api/clients");
  assert.ok(!JSON.stringify(list.json).includes("secret-xyz"), "secrets never leave the server");

  assert.equal((await api("POST", `/api/clients/${c.json.id}/plans`, { topics: [] })).status, 400);
  const p = await api("POST", `/api/clients/${c.json.id}/plans`, { topics: ["life_hacks", "immigration", "vocab_de"], days: 6, start: "2020-01-01", time: "09:00", platforms: ["youtube", "facebook", "tiktok"], style: "classic" });
  assert.equal(p.status, 202);
  await app.whenIdle();
  let pl = (await api("GET", `/api/plans/${p.json.id}`)).json;
  assert.equal(pl.status, "review-ideas");
  assert.equal(pl.items.length, 6);
  assert.equal(pl.items[1].date, "2020-01-02");

  // change an idea, skip one day
  await api("PUT", `/api/plans/${pl.id}/items/0`, { title: "3 ways to save on groceries" });
  await api("PUT", `/api/plans/${pl.id}/items/5`, { skip: true });
  assert.equal((await api("POST", `/api/plans/${pl.id}/make`)).status, 202);
  await app.whenIdle();
  pl = (await api("GET", `/api/plans/${pl.id}`)).json;
  assert.equal(pl.status, "scheduled", pl.error);
  assert.deepEqual(pl.items.map((x) => x.state), ["needs_review", "needs_review", "ready", "needs_review", "needs_review", "skipped"]);
  assert.equal(pl.items[0].video.has_numbers, true, "money numbers (৫০০০ টাকা) need a person's OK too");
  assert.ok(renders.includes("tips") && renders.includes("explainer") && renders.includes("vocab"));
  assert.match(pl.items[1].caption, /Sources: https:\/\/www\.make-it-in-germany\.com/);
  const zip = await fetch(`${base}/pfiles/${pl.id}/videos.zip`, { headers: H });
  assert.equal(zip.status, 200);
  assert.equal((await fetch(`${base}/pfiles/${pl.id}/videos.zip`)).status, 401, "files need login");

  // law videos can't be posted before approval
  assert.equal((await api("POST", `/api/plans/${pl.id}/items/1/post-now`)).status, 409);

  // scheduler does nothing while automatic posting is off
  await app.tick();
  assert.equal(posts.length, 0);
  await api("PUT", `/api/plans/${pl.id}`, { auto: true });
  await api("POST", `/api/plans/${pl.id}/items/0/approve`);
  await api("POST", `/api/plans/${pl.id}/items/3/approve`);
  await app.tick();
  pl = (await api("GET", `/api/plans/${pl.id}`)).json;
  const yt = posts.filter((x) => x.platform === "youtube");
  assert.equal(yt.length, 3, "only ready videos (not the law ones) are posted");
  assert.equal(yt[0].cfg.clientSecret, "secret-xyz");
  assert.equal(pl.items[0].posts.youtube.status, "posted");
  assert.equal(pl.items[0].posts.facebook.status, "failed");
  assert.equal(pl.items[0].state, "ready", "stays ready until every platform worked");
  assert.equal(pl.items[1].posts.youtube, undefined);

  // approve the law video → posted on the next tick; facebook retried at most 3 times
  await api("POST", `/api/plans/${pl.id}/items/1/approve`);
  await app.tick(); await app.tick(); await app.tick();
  pl = (await api("GET", `/api/plans/${pl.id}`)).json;
  assert.equal(pl.items[1].posts.youtube.status, "posted");
  assert.equal(pl.items[1].approvedBy, "owner");
  assert.equal(pl.items[0].posts.facebook.tries, 3);
  const before = posts.length; await app.tick();
  assert.equal(posts.length, before, "no endless retries");
});

test("future days are not posted early; public links are signed", async () => {
  const c = (await api("GET", "/api/clients")).json[0];
  const p = await api("POST", `/api/clients/${c.id}/plans`, { topics: ["tech_hacks"], days: 2, start: "2099-01-01", platforms: ["youtube", "instagram"], auto: true, style: "classic" });
  await app.whenIdle(); await api("POST", `/api/plans/${p.json.id}/make`); await app.whenIdle();
  const n = posts.length; await app.tick();
  assert.equal(posts.length, n);
  await api("POST", `/api/plans/${p.json.id}/items/0/post-now`);
  const pl = (await api("GET", `/api/plans/${p.json.id}`)).json;
  assert.equal(pl.items[0].posts.instagram.status, "not-connected");
  const yt = posts.at(-1);
  assert.match(yt.publicUrl, /^https:\/\/reels\.example\.com\/pub\//);
  const local = yt.publicUrl.replace("https://reels.example.com", base);
  assert.equal((await fetch(local)).status, 200, "signed link works without login");
  assert.equal((await fetch(local.replace(/s=[a-f0-9]+/, "s=" + "0".repeat(32)))).status, 404, "bad signature refused");
});

test("instagram flow: upload, wait, publish", async () => {
  const calls = [];
  let status = 0;
  const fetchImpl = async (url, o = {}) => {
    calls.push(url.replace(/\?.*/, ""));
    const body = /media_publish/.test(url) ? { id: "ig-9" } : /\/media$/.test(url) ? { id: "c-1" } : { status_code: ++status < 2 ? "IN_PROGRESS" : "FINISHED" };
    return new Response(JSON.stringify(body), { status: 200 });
  };
  const r = await postInstagram({ igUserId: "ig1", pageToken: "t" }, "https://x/pub/a.mp4", { title: "t", caption: "c" }, { fetchImpl, wait: async () => {} });
  assert.equal(r.id, "ig-9");
  assert.equal(calls.filter((u) => /c-1$/.test(u)).length, 2);
  await assert.rejects(postInstagram({ igUserId: "ig1", pageToken: "t" }, "", { title: "t", caption: "c" }, { fetchImpl }), /PUBLIC_URL/);
});
