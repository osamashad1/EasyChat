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
import { pickPexelsFile, pickPixabayFile, pickBroll, pickSceneFootage, listLibrary, creditsFor } from "../src/broll.js";
import { footageLook, footageFilter } from "../src/render.js";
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

test("stock footage parsing (Pexels, Pixabay)", () => {
  const f = pickPexelsFile([{ duration: 9, user: { name: "Anna" }, url: "https://pexels.com/v/1", video_files: [
    { file_type: "video/mp4", width: 1920, height: 1080, link: "https://x/landscape.mp4" },
    { file_type: "video/mp4", width: 1080, height: 1920, link: "https://x/best.mp4" },
    { file_type: "video/mp4", width: 1080, height: 1920, link: "http://x/insecure.mp4" }] }]);
  assert.deepEqual(f, { link: "https://x/best.mp4", credit: "Anna", page: "https://pexels.com/v/1", source: "pexels" });
  const p = pickPixabayFile([{ user: "Ben", pageURL: "https://pixabay.com/v/2", videos: { large: { url: "https://p/large.mp4", width: 1920, height: 1080 }, small: { url: "https://p/small.mp4", width: 640, height: 360 } } }]);
  assert.equal(p.source, "pixabay"); assert.equal(p.credit, "Ben");
});

test("footage is re-cut differently per scene (new look, not a copy)", () => {
  const a = footageLook("Termin|0", 20, 3), b = footageLook("Termin|1", 20, 3);
  assert.deepEqual(a, footageLook("Termin|0", 20, 3)); // same reel renders the same
  assert.notDeepEqual(a, b);
  assert.ok(Number(a.start) <= 20 - 3 * a.speed);
  const f = footageFilter(a, "#112233", "#ffcc00");
  for (const part of ["setpts=PTS/", "crop=1080:1920:x=", "eq=contrast=", "colorbalance=", "vignette", "noise=alls=", "0x112233@0.45"]) assert.ok(f.includes(part), part);
});

test("scene footage: library first, a different clip per scene, online fallback saved with credit", async () => {
  const dir = await fs2.mkdtemp(path2.join(os2.tmpdir(), "lib-"));
  const lib = path2.join(dir, "clients", "c1", "broll");
  await fs2.mkdir(lib, { recursive: true });
  for (const n of ["office-desk-aaaaaaaa.mp4", "government-office-bbbbbbbb.mp4", "bakery-cccccccc.mp4"]) await fs2.writeFile(path2.join(lib, n), "x");
  const card = { word: "der Termin", broll: "office appointment", scenario: { place_query: "government office waiting room" } };
  const picks = await pickSceneFootage(card, { dataDir: dir, clientId: "c1", mode: "library" });
  assert.equal(picks.length, 6);
  assert.match(picks[3], /government-office/);
  assert.match(picks[0], /office/);
  assert.notEqual(picks[0], picks[1]);
  assert.equal((await pickSceneFootage(card, { dataDir: dir, clientId: "c1", mode: "animated" })).filter(Boolean).length, 0);
  assert.match(await pickBroll(card, { dataDir: dir, clientId: "c1" }), /office/);

  // online: a fake Pexels answers once, the clip is downloaded, normalised and stored with its credit
  const { execFileSync } = await import("node:child_process");
  const clip = path2.join(dir, "stock.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=720x1280:d=2", "-pix_fmt", "yuv420p", clip]);
  const bytes = await fs2.readFile(clip);
  process.env.PEXELS_API_KEY = "k"; process.env.REEL_DEMO = "1";
  const calls = [];
  const fake = async (url) => {
    calls.push(String(url));
    if (String(url).includes("api.pexels.com")) return { ok: true, json: async () => ({ videos: [{ user: { name: "Anna" }, url: "https://pexels.com/v/9", video_files: [{ file_type: "video/mp4", width: 1080, height: 1920, link: "https://cdn/x.mp4" }] }] }) };
    return { ok: true, arrayBuffer: async () => bytes };
  };
  const empty = await fs2.mkdtemp(path2.join(os2.tmpdir(), "lib2-"));
  const got = await pickSceneFootage({ word: "Zug", broll: "train station" }, { dataDir: empty, clientId: "c2", mode: "stock", fetchImpl: fake, scenes: 2 });
  assert.match(calls[0], /query=train\+station&orientation=portrait/);
  assert.ok(got[0] && got[0].endsWith(".mp4"));
  const listed = await listLibrary(empty, "c2");
  assert.equal(listed[0].source, "pexels");
  assert.equal(listed[0].credit, "Anna");
  assert.deepEqual(await creditsFor(empty, "c2", got), [`${path2.basename(got[0])}: Pexels, by Anna, https://pexels.com/v/9`]);
  delete process.env.PEXELS_API_KEY;
  await fs2.rm(dir, { recursive: true, force: true }); await fs2.rm(empty, { recursive: true, force: true });
});
