import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

process.env.REEL_DEMO = "1";
const { createApp } = await import("../src/server.js");

let server, base, app, dir;
const H = { "content-type": "application/json", "x-admin-token": "tok-123" };
const api = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, json: await r.json() }; };
const fakeRender = async (card, out) => { await fs.writeFile(out, "fake mp4"); return { file: out, seconds: 14 }; };

before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "reeldesk-"));
  app = createApp({ dataDir: dir, token: "tok-123", render: fakeRender, qa: async () => ({ ok: true, issues: [], fixed: [] }) });
  server = app.listen(0); await new Promise((ok) => server.once("listening", ok));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await fs.rm(dir, { recursive: true, force: true }); });

test("token required", async () => {
  assert.equal((await fetch(base + "/api/clients")).status, 401);
  assert.equal((await fetch(base + "/files/0123456789abcdef/x.mp4")).status, 401);
});

test("client → batch → files", async () => {
  const bad = await api("POST", "/api/clients", { name: "" });
  assert.equal(bad.status, 400);
  const c = await api("POST", "/api/clients", { name: "Dhaka German Centre", pack: "de", brand: { primary: "#123456", accent: "red;}body{x", logo: "data:image/svg+xml;base64,PHN2Zz4=" } });
  assert.equal(c.status, 201);
  assert.equal(c.json.brand.primary, "#123456");
  assert.equal(c.json.brand.accent, "#ffce00"); // bad colour replaced
  assert.equal(c.json.brand.logo, ""); // SVG refused
  const b = await api("POST", `/api/clients/${c.json.id}/batches`, { topic: "daily life", count: 7, start: "2027-01-01", series: "30 দিনে জার্মান", seriesStart: 5, background: "animated" });
  assert.equal(b.status, 202);
  await app.whenIdle();
  const m = await api("GET", `/api/batches/${b.json.id}`);
  assert.equal(m.json.status, "done", m.json.error);
  assert.equal(m.json.items.length, 7);
  assert.equal(m.json.items[6].date, "2027-01-07");
  assert.match(m.json.items[0].caption, /^30 দিনে জার্মান · Day 5\n/);
  assert.equal(m.json.background, "animated");
  assert.equal(new Set(m.json.items.map((x) => x.name)).size, 7);
  const zip = await fetch(`${base}/files/${b.json.id}/reels.zip?t=tok-123`);
  assert.equal(zip.status, 200);
  const cal = await (await fetch(`${base}/files/${b.json.id}/calendar.csv?t=tok-123`)).text();
  assert.match(cal, /"2027-01-01","19:00"/);
  assert.equal((await fetch(`${base}/files/${b.json.id}/..%2Fclients.json?t=tok-123`)).status, 404);
  const list = await api("GET", "/api/clients");
  assert.deepEqual(list.json[0].used, ["der Termin", "die Kündigung", "Danke schön"]); // remembered once each
});

test("own voice: script first, upload recordings, then render", async () => {
  const { execFileSync } = await import("node:child_process");
  const c = await api("POST", "/api/clients", { name: "My Page", pack: "en" });
  const b = await api("POST", `/api/clients/${c.json.id}/batches`, { words: ["significant", "nevertheless"], voice: "own" });
  await app.whenIdle();
  let m = (await api("GET", `/api/batches/${b.json.id}`)).json;
  assert.equal(m.status, "script");
  assert.equal(m.items.length, 2);
  assert.equal(m.items[0].script.length, 6);
  assert.deepEqual(m.items[0].script[1], [["en", "significant"], ["en", "significant"]]);
  // a 1.5 s tone stands in for a voice recording (webm in the browser; any format ffmpeg reads)
  const wav = path.join(dir, "tone.wav");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=300:duration=1.5", wav]);
  const up = await fetch(`${base}/api/batches/${b.json.id}/items/0/scenes/1/audio`, { method: "POST", headers: { "content-type": "audio/wav", "x-admin-token": "tok-123" }, body: await fs.readFile(wav) });
  assert.equal(up.status, 200, await up.clone().text());
  assert.ok((await up.json()).seconds > 1);
  const empty = await fetch(`${base}/api/batches/${b.json.id}/items/0/scenes/2/audio`, { method: "POST", headers: { "content-type": "audio/webm", "x-admin-token": "tok-123" }, body: Buffer.alloc(10) });
  assert.equal(empty.status, 400);
  assert.equal((await fetch(`${base}/api/batches/${b.json.id}/items/9/scenes/1/audio`, { method: "POST", headers: { "x-admin-token": "tok-123" }, body: "x" })).status, 404);
  m = (await api("GET", `/api/batches/${b.json.id}`)).json;
  assert.deepEqual(m.items[0].recorded, [false, true, false, false, false, false]);
  assert.equal((await fetch(`${base}/files/${b.json.id}/rec-0-1.wav?t=tok-123`)).status, 200);
  assert.equal((await api("POST", `/api/batches/${b.json.id}/render`)).status, 202);
  await app.whenIdle();
  m = (await api("GET", `/api/batches/${b.json.id}`)).json;
  assert.equal(m.status, "done", m.error);
  assert.ok(m.items.every((x) => x.rendered));
});

test("background library upload, list, delete", async () => {
  const { execFileSync } = await import("node:child_process");
  const c = await api("POST", "/api/clients", { name: "Lib Test" });
  const png = path.join(dir, "scene.png");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x3366aa:s=800x600", "-frames:v", "1", png]);
  const bad = await fetch(`${base}/api/clients/${c.json.id}/broll`, { method: "POST", headers: { "content-type": "text/plain", "x-admin-token": "tok-123" }, body: "x".repeat(2000) });
  assert.equal(bad.status, 400);
  const up = await fetch(`${base}/api/clients/${c.json.id}/broll?tag=Berlin street`, { method: "POST", headers: { "content-type": "image/png", "x-admin-token": "tok-123" }, body: await fs.readFile(png) });
  assert.equal(up.status, 201, await up.clone().text());
  const item = await up.json();
  assert.match(item.name, /^berlin-street-[a-f0-9]{8}\.mp4$/);
  const lib = await api("GET", `/api/clients/${c.json.id}/broll`);
  assert.equal(lib.json.length, 1);
  assert.equal((await api("DELETE", `/api/clients/${c.json.id}/broll/${item.name}`)).json.ok, true);
  assert.equal((await api("DELETE", `/api/clients/${c.json.id}/broll/..%2Fx`)).json.ok, false);
  assert.equal((await api("GET", `/api/clients/${c.json.id}/broll`)).json.length, 0);
});

test("family accounts: owner logs in, adds a member, roles and logout work", async () => {
  const post = (p, body, cookie) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  const get = (p, cookie) => fetch(base + p, { headers: cookie ? { cookie } : {} });
  assert.equal((await get("/api/me")).status, 401);
  assert.equal((await post("/api/login", { username: "owner", password: "wrong" })).status, 401);
  const lo = await post("/api/login", { username: "Owner", password: "tok-123" });
  assert.equal(lo.status, 200);
  const ownerCookie = lo.headers.get("set-cookie").split(";")[0];
  assert.match(lo.headers.get("set-cookie"), /HttpOnly/i);
  assert.equal((await (await get("/api/me", ownerCookie)).json()).role, "owner");
  assert.equal((await post("/api/users", { name: "Ammu", username: "ammu", password: "short" }, ownerCookie)).status, 400);
  const add = await post("/api/users", { name: "Ammu", username: "Ammu", password: "family-pass-1" }, ownerCookie);
  assert.equal(add.status, 201);
  assert.equal((await post("/api/users", { username: "ammu", password: "family-pass-1" }, ownerCookie)).status, 409);
  const ml = await post("/api/login", { username: "ammu", password: "family-pass-1" });
  const memberCookie = ml.headers.get("set-cookie").split(";")[0];
  assert.equal((await get("/api/clients", memberCookie)).status, 200); // members can work
  assert.equal((await get("/api/users", memberCookie)).status, 403); // but not manage people
  assert.equal((await post("/api/logout", {}, memberCookie)).status, 200);
  assert.equal((await get("/api/clients", memberCookie)).status, 401); // session ended
  const users = await (await get("/api/users", ownerCookie)).json();
  assert.ok(users.every((u) => !("hash" in u) && !("salt" in u)));
});

test("login is throttled after repeated wrong passwords", async () => {
  let last;
  for (let i = 0; i < 11; i++) last = await fetch(base + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "owner", password: "nope" + i }) });
  assert.equal(last.status, 429);
});
