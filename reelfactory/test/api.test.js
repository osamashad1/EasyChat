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
  app = createApp({ dataDir: dir, token: "tok-123", render: fakeRender });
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
  const b = await api("POST", `/api/clients/${c.json.id}/batches`, { topic: "daily life", count: 7, start: "2027-01-01" });
  assert.equal(b.status, 202);
  await app.whenIdle();
  const m = await api("GET", `/api/batches/${b.json.id}`);
  assert.equal(m.json.status, "done", m.json.error);
  assert.equal(m.json.items.length, 7);
  assert.equal(m.json.items[6].date, "2027-01-07");
  assert.equal(new Set(m.json.items.map((x) => x.name)).size, 7);
  const zip = await fetch(`${base}/files/${b.json.id}/reels.zip?t=tok-123`);
  assert.equal(zip.status, 200);
  const cal = await (await fetch(`${base}/files/${b.json.id}/calendar.csv?t=tok-123`)).text();
  assert.match(cal, /"2027-01-01","19:00"/);
  assert.equal((await fetch(`${base}/files/${b.json.id}/..%2Fclients.json?t=tok-123`)).status, 404);
  const list = await api("GET", "/api/clients");
  assert.equal(list.json[0].used.length, 7);
});
