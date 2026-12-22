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
  assert.equal(s.length, 5);
  assert.ok(s.every(([, html]) => !html.includes("<img")));
  const secs = s.reduce((t, [d]) => t + d, 0);
  assert.ok(secs > 12 && secs < 20);
});
