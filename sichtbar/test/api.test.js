import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

process.env.SICHTBAR_DEMO = "1";
process.env.SICHTBAR_ALLOW_PRIVATE = "1";
process.env.ADMIN_TOKEN = "test-token";
const { openDb } = await import("../src/db.js");
const { createApp } = await import("../src/server.js");

let server, site, base, siteUrl, db;
const H = { "content-type": "application/json", "x-admin-token": "test-token" };
const api = async (method, p, body) => {
  const r = await fetch(base + p, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json() };
};
const waitRun = async (id) => {
  for (let i = 0; i < 100; i++) {
    const r = await api("GET", `/api/runs/${id}`);
    if (r.json.status !== "running") return r.json;
    await new Promise((ok) => setTimeout(ok, 30));
  }
  throw new Error("run did not finish");
};

before(async () => {
  site = http.createServer((req, res) => {
    res.writeHead(200, { "content-type": "text/html" });
    res.end(`<html lang="de"><head><title>Home</title></head><body>Willkommen. 47053 Duisburg</body></html>`);
  });
  await new Promise((ok) => site.listen(0, ok));
  siteUrl = `http://127.0.0.1:${site.address().port}/`;
  db = openDb(":memory:");
  server = createApp(db).listen(0);
  await new Promise((ok) => server.once("listening", ok));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); site.close(); });

test("needs the admin token", async () => {
  assert.equal((await fetch(base + "/api/clients")).status, 401);
  assert.equal((await fetch(base + "/api/clients", { headers: { "x-admin-token": "wrong-token" } })).status, 401);
});

test("mini-check and full report end to end (demo AI)", async () => {
  assert.equal((await api("POST", "/api/clients", { name: "X", city: "Y", website: "javascript:alert(1)" })).status, 400);
  const ok = await api("POST", "/api/clients", { name: "Rupsha <b>Kitchen</b>", city: "Duisburg", category: "restaurant", specialty: "Bangladeshi", website: siteUrl, owner_lang: "bn", customer_langs: ["bn"] });
  assert.equal(ok.status, 201);
  const id = ok.json.id;

  const mini = await api("POST", `/api/clients/${id}/runs`, { kind: "mini" });
  assert.equal(mini.status, 202);
  const m = await waitRun(mini.json.run_id);
  assert.equal(m.status, "done", m.error);
  assert.equal(m.demo, true);

  db.prepare("INSERT INTO runs (client_id, kind, status) VALUES (?, 'full', 'running')").run(id);
  assert.equal((await api("POST", `/api/clients/${id}/runs`, { kind: "full" })).status, 409);
  db.prepare("DELETE FROM runs WHERE status = 'running'").run();
  const full = await api("POST", `/api/clients/${id}/runs`, { kind: "full" });
  const f = await waitRun(full.json.run_id);
  assert.equal(f.status, "done", f.error);
  assert.ok(f.scores.overall >= 0 && f.scores.overall <= 100);

  const page = await fetch(`${base}/r/${f.share}`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /DEMO DATA/);
  assert.match(html, /Rupsha &lt;b&gt;Kitchen&lt;\/b&gt;/);
  assert.ok(!html.includes("<b>Kitchen</b>"));
  assert.match(html, /Bing Places/);
  assert.match(html, /application\/ld\+json/);
  assert.match(html, /Opening hours as text/); // the website was fetched and checked
  assert.ok(!/Website reachable/.test(html));
  assert.equal((await fetch(`${base}/r/${"0".repeat(32)}`)).status, 404);

  const list = await api("GET", "/api/clients");
  assert.equal(list.json[0].last_run.kind, "full");
  assert.equal((await api("PATCH", `/api/clients/${id}`, { plan: "care" })).status, 200);
  assert.equal((await api("PATCH", `/api/clients/${id}`, { plan: "gold" })).status, 400);
});
