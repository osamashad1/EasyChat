import { renderReel } from "/home/user/EasyChat/reelfactory/src/render.js";
import { PACKS } from "/home/user/EasyChat/reelfactory/src/packs.js";
import { narration } from "/home/user/EasyChat/reelfactory/src/voice.js";
import fs from "node:fs/promises";
const out = process.argv[2];
const brand = { name: "Dhaka German Centre", contact: "01711-000000 · Dhanmondi", primary: "#1f3a93", secondary: "#111827", accent: "#f5b301" };
const names = ["01-der-termin", "02-die-kundigung", "03-danke-schon"];
const items = [];
for (const [i, card] of PACKS.de.demo.entries()) {
  const r = await renderReel(card, `${out}/${names[i]}.mp4`, { brand, pack: PACKS.de, voice: false, badge: `30 দিনে জার্মান · Day ${i + 1}` });
  const caption = `30 দিনে জার্মান · Day ${i + 1}\n${card.caption}\n\n${card.hashtags.map((h) => "#" + h).join(" ")}`;
  await fs.writeFile(`${out}/${names[i]}.txt`, caption + "\n");
  items.push({ name: names[i], word: card.word, meaning: card.meaning_bn, caption, card, script: narration(card, PACKS.de) });
  console.log(names[i], r.seconds + "s");
}
await fs.writeFile(`${out}/../demo-data.json`, JSON.stringify({ brand, items, packs: Object.fromEntries(Object.entries(PACKS).map(([k, p]) => [k, p.label])) }));
