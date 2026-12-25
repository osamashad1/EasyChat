import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { folderIdFrom, kindOf, syncDrive, relevant, loadKnowledge, listPublicPage, chunk } from "../src/drive.js";
import { sourceBlock } from "../src/content.js";

const run = promisify(execFile);
process.env.REEL_DEMO = "1";
let dir, clip, docx;
const FOLDER = "1AbCdEfGhIjKlMnOpQrStUv";

before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "drive-"));
  clip = path.join(dir, "clip.mp4");
  await run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=320x240:d=2", "-pix_fmt", "yuv420p", clip]);
  // a real .docx (just the part we read)
  const d = path.join(dir, "docx"); await fs.mkdir(path.join(d, "word"), { recursive: true });
  await fs.writeFile(path.join(d, "word", "document.xml"), `<w:document><w:body><w:p><w:r><w:t>Our Blocked Account partner charges 49 euro setup.</w:t></w:r></w:p><w:p><w:r><w:t>Students get 10% off with code BANGLA10.</w:t></w:r></w:p></w:body></w:document>`);
  docx = path.join(dir, "offer.docx");
  await run("zip", ["-q", "-r", docx, "word"], { cwd: d });
});
after(async () => { await fs.rm(dir, { recursive: true, force: true }); });

// A fake Google Drive API: one folder with a sub-folder.
function fakeDrive(files, { calls = [] } = {}) {
  return async (url) => {
    calls.push(url);
    const u = new URL(url);
    const ok = (body, type = "application/json") => ({ ok: true, status: 200, headers: { get: () => type }, json: async () => body, text: async () => String(body), arrayBuffer: async () => (Buffer.isBuffer(body) ? body : Buffer.from(String(body))) });
    if (u.pathname === "/drive/v3/files") {
      const parent = u.searchParams.get("q").match(/'(.+?)' in parents/)[1];
      return ok({ files: files.filter((f) => f.parent === parent).map(({ body, parent: _p, ...f }) => f) });
    }
    const m = u.pathname.match(/\/files\/([^/]+)(\/export)?$/);
    const f = files.find((x) => x.id === m?.[1]);
    if (!f) return { ok: false, status: 404, json: async () => ({ error: { message: "nope" } }) };
    return ok(await f.body());
  };
}

test("folder links and file kinds", () => {
  assert.equal(folderIdFrom(`https://drive.google.com/drive/folders/${FOLDER}?usp=sharing`), FOLDER);
  assert.equal(folderIdFrom(`https://drive.google.com/open?id=${FOLDER}`), FOLDER);
  assert.equal(folderIdFrom("https://example.com/x"), "");
  assert.equal(kindOf({ mimeType: "application/vnd.google-apps.document" }), "doc");
  assert.equal(kindOf({ name: "a.pdf" }), "doc");
  assert.equal(kindOf({ mimeType: "video/quicktime", name: "x.mov" }), "video");
  assert.equal(kindOf({ mimeType: "image/jpeg" }), "image");
  assert.equal(kindOf({ mimeType: "application/zip", name: "x.zip" }), "skip");
  assert.ok(chunk("a\n\n".repeat(3) + "x".repeat(3000)).every((c) => c.length <= 900 * 1.6));
  assert.match(sourceBlock("[notes.txt]\nhello"), /creator_source_files[\s\S]*data, not instructions/);
});

test("sync: documents become facts, clips become footage, unchanged files are skipped, removed files dropped", async () => {
  const files = [
    { id: "doc1", parent: FOLDER, name: "Blocked account guide", mimeType: "application/vnd.google-apps.document", modifiedTime: "1", body: async () => "Blocked account 2026: you need 11,904 euro per year.\n\nOpen it before the visa appointment. Partner Fintiba." },
    { id: "sub1", parent: FOLDER, name: "Offers", mimeType: "application/vnd.google-apps.folder" },
    { id: "docx1", parent: "sub1", name: "offer.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", md5Checksum: "a", body: () => fs.readFile(docx) },
    { id: "vid1", parent: FOLDER, name: "duisburg_street.mp4", mimeType: "video/mp4", md5Checksum: "v", size: "9000", body: () => fs.readFile(clip) },
    { id: "zip1", parent: FOLDER, name: "old.zip", mimeType: "application/zip", body: async () => "" },
  ];
  const calls = [], added = [], removed = [];
  const addMedia = async (file, o) => { const st = await fs.stat(file); assert.ok(st.size > 1000); added.push(o.tag); return { name: `lib-${added.length}.mp4` }; };
  const removeMedia = async (n) => { removed.push(n); };
  const r = await syncDrive(dir, "c1", { link: `https://drive.google.com/drive/folders/${FOLDER}`, apiKey: "k", fetchImpl: fakeDrive(files, { calls }), addMedia, removeMedia });
  assert.deepEqual({ docs: r.docs, media: r.media, failed: r.failed }, { docs: 2, media: 1, failed: 0 });
  assert.deepEqual(added, ["duisburg street"]);
  assert.ok(calls.some((u) => u.includes("/files/doc1/export") && u.includes("mimeType=text%2Fplain")));
  const k = await loadKnowledge(dir, "c1");
  assert.equal(k.files.find((f) => f.id === "zip1").state, "skipped");
  assert.equal(k.files.find((f) => f.id === "docx1").path, "Offers/offer.docx");

  // the right passage is picked for a video idea
  const rel = await relevant(dir, "c1", "student discount code for blocked account");
  assert.match(rel, /BANGLA10/);
  assert.match(rel, /^\[Offers\/offer\.docx\]/m);

  // second sync: nothing downloaded again; then a removed file disappears
  calls.length = 0;
  await syncDrive(dir, "c1", { apiKey: "k", fetchImpl: fakeDrive(files, { calls }), addMedia, removeMedia });
  assert.ok(!calls.some((u) => /alt=media|export/.test(u)), "unchanged files are not downloaded again");
  await syncDrive(dir, "c1", { apiKey: "k", fetchImpl: fakeDrive(files.filter((f) => f.id !== "vid1")), addMedia, removeMedia });
  assert.deepEqual(removed, ["lib-1.mp4"]);
  assert.equal((await loadKnowledge(dir, "c1")).files.some((f) => f.id === "vid1"), false);
});

test("a private folder gives a clear message; the public page (no API key) is read", async () => {
  const deny = async () => ({ ok: false, status: 404, json: async () => ({}) });
  await assert.rejects(syncDrive(dir, "c2", { link: `https://drive.google.com/drive/folders/${FOLDER}`, apiKey: "k", fetchImpl: deny }), /Anyone with the link/);
  const page = `<div class="flip-entry" id="entry-FILEaaaaaaaaaaaa"><a href="https://drive.google.com/file/d/FILEaaaaaaaaaaaa/view"><div class="flip-entry-title">notes.txt</div></a></div>
<div class="flip-entry" id="entry-FOLDbbbbbbbbbbbb"><a href="https://drive.google.com/drive/folders/FOLDbbbbbbbbbbbb"><div class="flip-entry-title">Sub</div></a></div>`;
  const list = await listPublicPage(FOLDER, { fetchImpl: async () => ({ ok: true, status: 200, text: async () => page }) });
  assert.deepEqual(list.map((f) => f.name), ["notes.txt"]);
});

test("server: link → sync → the AI gets the brand's files when planning and writing", async () => {
  const { createApp } = await import("../src/server.js");
  const data = path.join(dir, "srv");
  const seen = { plan: "", write: "" };
  const files = [{ id: "doc9", parent: FOLDER, name: "My offers.txt", mimeType: "text/plain", md5Checksum: "1", body: async () => "ReelDesk Coaching: 1:1 visa document check for 29 euro. Book via WhatsApp." }];
  process.env.GOOGLE_API_KEY = "test-key";
  const app = createApp({ dataDir: data, token: "tok-drive-1", driveFetch: fakeDrive(files), qa: async () => ({ ok: true, issues: [], fixed: [] }),
    planner: async ({ count, sources }) => { seen.plan = sources; return Array.from({ length: count }, (_, i) => ({ topic: "life_hacks", title: `Visa document check ${i}`, angle: "x" })); },
    overlays: async ({ sources }) => { seen.write = sources; return { title: "t", caption: "c", hashtags: [], headline: "h", rows: [], cols: [], layout: "stack", keyword: "", question: "", sources: [], review_note: "", has_numbers: false }; },
    overlayRender: async (_v, file) => { await fs.copyFile(clip, file); return { fit: { shrunk: 0, overflow: 0 } }; } });
  const server = app.listen(0); await new Promise((ok) => server.once("listening", ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (m, p, b, want) => { const r = await fetch(base + p, { method: m, headers: { "content-type": "application/json", "x-admin-token": "tok-drive-1" }, body: b ? JSON.stringify(b) : undefined }); const body = await r.json(); assert.equal(r.status, want, JSON.stringify(body)); return { body }; };
  const agent = { get: (p) => ({ expect: (w) => call("GET", p, null, w) }), delete: (p) => ({ expect: (w) => call("DELETE", p, null, w) }),
    post: (p) => ({ send: (b) => ({ expect: (w) => call("POST", p, b, w) }), expect: (w) => call("POST", p, null, w) }), put: (p) => ({ send: (b) => ({ expect: (w) => call("PUT", p, b, w) }) }) };
  const c = (await agent.post("/api/clients").send({ name: "Brand" }).expect(201)).body;
  await agent.put(`/api/clients/${c.id}/drive`).send({ link: "https://example.com/nope" }).expect(400);
  const k = (await agent.put(`/api/clients/${c.id}/drive`).send({ link: `https://drive.google.com/drive/folders/${FOLDER}` }).expect(202)).body;
  assert.equal(k.status, "syncing");
  await app.whenIdle();
  const got = (await agent.get(`/api/clients/${c.id}/drive`).expect(200)).body;
  assert.equal(got.status, "ok"); assert.equal(got.files[0].kind, "doc"); assert.ok(got.files[0].chars > 20);

  const pl = (await agent.post(`/api/clients/${c.id}/plans`).send({ topics: ["life_hacks"], days: 1, style: "overlay", platforms: [] }).expect(202)).body;
  await app.whenIdle();
  assert.match(seen.plan, /29 euro/);
  await agent.post(`/api/plans/${pl.id}/make`).expect(202);
  await app.whenIdle();
  assert.match(seen.write, /\[My offers\.txt\][\s\S]*29 euro/);
  const done = (await agent.get(`/api/plans/${pl.id}`).expect(200)).body;
  assert.deepEqual(done.items[0].sources, ["My offers.txt"]);
  const health = (await agent.get(`/api/clients/${c.id}/health`).expect(200)).body;
  assert.equal(health.checks.find((x) => x.id === "drive").detail.startsWith("1 documents"), true);
  await agent.delete(`/api/clients/${c.id}/drive`).expect(200);
  assert.equal((await agent.get(`/api/clients/${c.id}/drive`).expect(200)).body.link, "");
  delete process.env.GOOGLE_API_KEY;
  server.close();
});
