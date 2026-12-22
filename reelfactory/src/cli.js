// Usage:
//   node src/cli.js --words "Termin,Kündigung,Danke schön"
//   node src/cli.js --topic "Ausländerbehörde" --count 5 [--brand "Deutsch Shikhi"] [--music bed.mp3] [--out out]
import fs from "node:fs/promises";
import path from "node:path";
import { writeCards, demoMode } from "./content.js";
import { renderReel } from "./render.js";
import { packOf } from "./packs.js";

export function parseArgs(argv) {
  const o = { words: [], topic: "", count: 3, brand: "Deutsch Shikhi", out: "out", music: "", pack: "de" };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = argv[i + 1];
    if (k === "--words") { o.words = v.split(",").map((s) => s.trim()).filter(Boolean); i++; }
    else if (k === "--topic") { o.topic = v; i++; }
    else if (k === "--count") { o.count = Math.min(20, Math.max(1, Number(v) || 3)); i++; }
    else if (k === "--brand") { o.brand = v; i++; }
    else if (k === "--pack") { o.pack = v; i++; }
    else if (k === "--music") { o.music = v; i++; }
    else if (k === "--out") { o.out = v; i++; }
  }
  if (!o.words.length && !o.topic) throw new Error('Give --words "a,b,c" or --topic "..."');
  return o;
}

export const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "reel";

async function main() {
  const o = parseArgs(process.argv.slice(2));
  await fs.mkdir(o.out, { recursive: true });
  console.log(demoMode() ? "DEMO mode: built-in sample words (set ANTHROPIC_API_KEY for real AI)." : "Asking Claude for the cards…");
  const cards = await writeCards(o);
  for (const c of cards) {
    const base = path.join(o.out, slug(c.word));
    const { seconds } = await renderReel(c, `${base}.mp4`, { brand: { name: o.brand }, pack: packOf(o.pack), music: o.music || undefined });
    await fs.writeFile(`${base}.txt`, `${c.caption}\n\n${c.hashtags.map((h) => "#" + h.replace(/^#/, "")).join(" ")}\n`);
    await fs.writeFile(`${base}.json`, JSON.stringify(c, null, 2));
    console.log(`✓ ${base}.mp4 (${seconds}s) + caption`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
