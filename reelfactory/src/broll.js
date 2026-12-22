// B-roll: the moving footage behind the text. Picked in this order:
//   1. the client's own clips (their classroom, students, city), matched by tag words, else any of them
//   2. Pexels stock video (free licence, commercial use allowed), when PEXELS_API_KEY is set, searched by the AI's keywords
//   3. nothing: the renderer then draws an animated brand gradient
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const run = promisify(execFile);
const CACHE = process.env.BROLL_CACHE || path.join(os.tmpdir(), "reel-broll-cache");

export const libraryDir = (dataDir, clientId) => path.join(dataDir, "clients", clientId, "broll");

export async function listLibrary(dataDir, clientId) {
  const dir = libraryDir(dataDir, clientId);
  if (!existsSync(dir)) return [];
  return (await fs.readdir(dir)).filter((n) => /^[a-z0-9-]+\.mp4$/.test(n)).map((name) => ({ name, tag: name.replace(/-[a-f0-9]{8}\.mp4$/, "").replace(/-/g, " ") }));
}

// Normalise an upload: vertical 1080x1920, 30 fps, max 20 s, no sound.
export async function addToLibrary(dataDir, clientId, rawFile, tag, { image = false } = {}) {
  const dir = libraryDir(dataDir, clientId);
  await fs.mkdir(dir, { recursive: true });
  const slug = String(tag || "clip").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "clip";
  const name = `${slug}-${crypto.randomBytes(4).toString("hex")}.mp4`;
  // A picture (e.g. an illustrated European street or a character scene) becomes a 12 s clip with a slow
  // camera push-in and drift ("2.5D" motion), so it moves like footage behind the text.
  const vf = image
    ? "scale=1620:2880:force_original_aspect_ratio=increase,crop=1620:2880,zoompan=z='min(zoom+0.0007\\,1.18)':x='iw/2-(iw/zoom/2)+40*sin(on/90)':y='ih/2-(ih/zoom/2)':d=360:s=1080x1920:fps=30,format=yuv420p"
    : "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p";
  await run("ffmpeg", ["-v", "error", "-y", ...(image ? ["-loop", "1", "-t", "12"] : []), "-i", rawFile, "-t", image ? "12" : "20", "-an", "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", path.join(dir, name)]);
  return { name, tag: slug.replace(/-/g, " ") };
}

export async function removeFromLibrary(dataDir, clientId, name) {
  if (!/^[a-z0-9-]+\.mp4$/.test(name)) return false;
  await fs.rm(path.join(libraryDir(dataDir, clientId), name), { force: true });
  return true;
}

const seed = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

// Exported for tests: choose the best Pexels file (portrait, at least 720 wide, not huge).
export function pickPexelsFile(videos) {
  const files = (videos || []).flatMap((v) => (v.video_files || []).map((f) => ({ ...f, dur: v.duration })))
    .filter((f) => f.file_type === "video/mp4" && f.height > f.width && f.width >= 720 && f.width <= 1440 && /^https:\/\//.test(f.link || ""));
  files.sort((a, b) => Math.abs(a.width - 1080) - Math.abs(b.width - 1080));
  return files[0] || null;
}

async function fromPexels(query, fetchImpl) {
  const key = process.env.PEXELS_API_KEY;
  if (!key || !query) return null;
  const res = await fetchImpl(`https://api.pexels.com/videos/search?${new URLSearchParams({ query, orientation: "portrait", size: "medium", per_page: "8" })}`, { headers: { Authorization: key } });
  if (!res.ok) return null;
  const file = pickPexelsFile((await res.json()).videos);
  if (!file) return null;
  await fs.mkdir(CACHE, { recursive: true });
  const out = path.join(CACHE, crypto.createHash("sha256").update(file.link).digest("hex").slice(0, 24) + ".mp4");
  if (!existsSync(out)) {
    const v = await fetchImpl(file.link);
    if (!v.ok) return null;
    const buf = Buffer.from(await v.arrayBuffer());
    if (buf.length > 80 * 1024 * 1024) return null;
    await fs.writeFile(out + ".tmp", buf); await fs.rename(out + ".tmp", out);
  }
  return out;
}

// mode: "auto" (library → stock → animated), "library", "stock", "animated"
export async function pickBroll(card, { dataDir, clientId, mode = "auto", fetchImpl = fetch } = {}) {
  if (mode === "animated") return null;
  if (mode !== "stock" && dataDir && clientId) {
    const lib = await listLibrary(dataDir, clientId);
    if (lib.length) {
      const words = String(card.broll || "").toLowerCase().split(/\W+/).filter((w) => w.length > 2);
      const match = lib.filter((c) => words.some((w) => c.tag.includes(w)));
      const pool = match.length ? match : lib;
      return path.join(libraryDir(dataDir, clientId), pool[seed(card.word) % pool.length].name);
    }
  }
  if (mode === "library") return null;
  try { return await fromPexels(card.broll || card.meaning_en, fetchImpl); } catch { return null; }
}
