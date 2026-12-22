import { test } from "node:test";
import assert from "node:assert/strict";
import { parseArgs, slug } from "../src/cli.js";
import { scenes } from "../src/render.js";
import { PACKS } from "../src/packs.js";
const DEMO = PACKS.de.demo;

test("arguments", () => {
  assert.deepEqual(parseArgs(["--words", "Termin, Danke ,"]).words, ["Termin", "Danke"]);
  assert.equal(parseArgs(["--topic", "Bank", "--count", "99"]).count, 20);
  assert.throws(() => parseArgs([]), /--words/);
});

test("file names are safe", () => {
  assert.equal(slug("die Kündigung"), "die-kundigung");
  assert.equal(slug("Straße"), "strasse");
  assert.equal(slug("../../etc"), "etc");
});

test("scenes escape text and add up to a reel", () => {
  const s = scenes({ ...DEMO[0], word: "<img src=x onerror=1>" });
  assert.equal(s.length, 6);
  assert.ok(s.every((sc) => sc.els.every(([, html]) => !html.includes("<img"))));
  const secs = s.reduce((t, sc) => t + sc.d, 0);
  assert.ok(secs > 15 && secs < 26, String(secs));
});

import { highlight, elementFilter, HOOKS, cleanBrand } from "../src/render.js";
import { pickPexelsFile, pickBroll } from "../src/broll.js";
import { narration } from "../src/voice.js";
import fs2 from "node:fs/promises";
import os2 from "node:os";
import path2 from "node:path";

test("retention structure: hook, quiz countdown, reveal, scenario, tip, question", () => {
  const s = scenes(DEMO[0], {}, PACKS.de);
  assert.match(s[0].els.map((e) => e[1]).join(" "), /অফিসে গেলে/);
  assert.ok(s[0].flash && s[0].shake);
  assert.deepEqual(s[1].els.filter((e) => e[0] === "count").map((e) => e[1]), ["3", "2", "1"]);
  assert.ok(s[2].sfx.some(([, n]) => n === "ding"));
  assert.match(s[3].els.map((e) => e[1]).join(" "), /Ausländerbehörde.*<mark>Termin<\/mark>/s);
  assert.match(s[5].els[0][1], /Termin/);
  assert.equal(Object.keys(HOOKS).length, 7);
  // no scenario: falls back to the example sentence
  const plain = scenes({ ...DEMO[0], scenario: undefined }, {}, PACKS.de);
  assert.match(plain[3].els[1][1], /<mark>Termin<\/mark>/);
});

test("narration matches the 6 scenes", () => {
  const n = narration(DEMO[0], PACKS.de);
  assert.equal(n.length, 6);
  assert.deepEqual(n[3].slice(0, 2), [["de", "Haben Sie einen Termin?"], ["de", "Ja, um zehn Uhr."]]);
});

test("highlight finds the word, also inflected, and escapes", () => {
  assert.equal(highlight("Ich habe einen Termin.", "der Termin"), "Ich habe einen <mark>Termin</mark>.");
  assert.equal(highlight("Two significantly <b>", "significant"), "Two <mark>significantly</mark> &lt;b&gt;");
});

test("element animation filters", () => {
  const pop = elementFilter("1:v", "bg", "o", { x: 100, y: 200, w: 400, h: 100, delay: 0.5, anim: "pop" });
  assert.match(pop, /scale=w=.*eval=frame/);
  assert.match(pop, /overlay=x='300-w\/2':y='250-h\/2'/);
  const win = elementFilter("2:v", "o", "p", { x: 1, y: 2, w: 3, h: 4, delay: 1.2, anim: "pop", win: [1.2, 1.85] });
  assert.match(win, /between\(t\\,1.2\\,1.85\)/);
  assert.equal(cleanBrand({ accent: "red;drawbox" }).accent, "#ffce00");
});

test("stock video choice and library matching", async () => {
  const f = pickPexelsFile([{ duration: 9, video_files: [
    { file_type: "video/mp4", width: 1920, height: 1080, link: "https://x/landscape.mp4" },
    { file_type: "video/mp4", width: 720, height: 1280, link: "https://x/small.mp4" },
    { file_type: "video/mp4", width: 1080, height: 1920, link: "https://x/best.mp4" },
    { file_type: "video/mp4", width: 1080, height: 1920, link: "http://x/insecure.mp4" }] }]);
  assert.equal(f.link, "https://x/best.mp4");
  const dir = await fs2.mkdtemp(path2.join(os2.tmpdir(), "lib-"));
  const lib = path2.join(dir, "clients", "c1", "broll");
  await fs2.mkdir(lib, { recursive: true });
  await fs2.writeFile(path2.join(lib, "office-desk-aaaaaaaa.mp4"), "x");
  await fs2.writeFile(path2.join(lib, "bakery-bbbbbbbb.mp4"), "x");
  assert.match(await pickBroll({ word: "der Termin", broll: "office appointment" }, { dataDir: dir, clientId: "c1" }), /office-desk/);
  assert.equal(await pickBroll({ word: "x" }, { dataDir: dir, clientId: "c1", mode: "animated" }), null);
  // stock: no key → null, never throws
  delete process.env.PEXELS_API_KEY;
  assert.equal(await pickBroll({ word: "x", broll: "train" }, { mode: "stock" }), null);
  process.env.PEXELS_API_KEY = "k";
  const calls = [];
  const fake = async (url) => { calls.push(url); return { ok: false }; };
  assert.equal(await pickBroll({ word: "x", broll: "train station" }, { mode: "stock", fetchImpl: fake }), null);
  assert.match(calls[0], /api\.pexels\.com\/videos\/search\?query=train\+station&orientation=portrait/);
  delete process.env.PEXELS_API_KEY;
  await fs2.rm(dir, { recursive: true, force: true });
});
