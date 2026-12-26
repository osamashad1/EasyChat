// Google Drive source folder: paste one shared link, ReelDesk pulls in what's inside.
//  - documents (Google Docs/Sheets/Slides, PDF, Word, text, CSV, Markdown) → "brand knowledge": facts and ideas
//    the AI must use when it plans and writes (relevant parts are picked for each video);
//  - videos and photos → the brand's footage library (used behind the text, like uploaded clips).
// Reading a folder needs it shared as "Anyone with the link can view". With GOOGLE_API_KEY (free) the official
// Drive API is used; without it, the public folder page is read (works for simple folders, may break).
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const API = "https://www.googleapis.com/drive/v3";
const MAX_FILES = 200, MAX_MEDIA_MB = 300, MAX_DOC_MB = 40, MAX_TEXT = 200_000;

export function folderIdFrom(link) {
  const s = String(link || "").trim();
  const m = s.match(/\/folders\/([A-Za-z0-9_-]{10,})/) || s.match(/[?&]id=([A-Za-z0-9_-]{10,})/) || s.match(/^([A-Za-z0-9_-]{20,})$/);
  return m ? m[1] : "";
}

const GDOC = { "application/vnd.google-apps.document": ["text/plain", ".txt"], "application/vnd.google-apps.spreadsheet": ["text/csv", ".csv"], "application/vnd.google-apps.presentation": ["text/plain", ".txt"] };
const TEXTISH = /\.(txt|md|csv|tsv|json)$/i;
export function kindOf(f) {
  const m = f.mimeType || "", n = f.name || "";
  if (m === "application/vnd.google-apps.folder") return "folder";
  if (GDOC[m]) return "doc";
  if (m === "application/pdf" || /\.pdf$/i.test(n)) return "doc";
  if (/officedocument\.wordprocessingml|msword/.test(m) || /\.docx$/i.test(n)) return "doc";
  if (/^text\//.test(m) || TEXTISH.test(n)) return "doc";
  if (/^video\//.test(m) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(n)) return "video";
  if ((/^image\//.test(m) && !/svg/.test(m)) || /\.(jpe?g|png|webp|heic|heif|gif|bmp|tiff?)$/i.test(n)) return "image";
  return "skip";
}

async function getJson(url, fetchImpl) {
  const r = await fetchImpl(url);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const why = j.error?.message || r.status;
    if (r.status === 404) throw new Error("Folder not found: is it shared as 'Anyone with the link can view'?");
    if (r.status === 403) throw new Error(`Google refused: ${why}. Share the folder as 'Anyone with the link can view' and check GOOGLE_API_KEY (Drive API must be enabled).`);
    throw new Error(`Google Drive: ${why}`);
  }
  return j;
}

// Files in the folder and its subfolders (2 levels), newest first.
export async function listFolder(folderId, { apiKey = process.env.GOOGLE_API_KEY, fetchImpl = fetch } = {}) {
  if (!apiKey) return listPublicPage(folderId, { fetchImpl });
  const out = [];
  const walk = async (id, depth, where) => {
    let token = "";
    do {
      const q = new URLSearchParams({ q: `'${id}' in parents and trashed = false`, key: apiKey, pageSize: "200", orderBy: "modifiedTime desc",
        fields: "nextPageToken, files(id, name, mimeType, size, modifiedTime, md5Checksum)", supportsAllDrives: "true", includeItemsFromAllDrives: "true", ...(token ? { pageToken: token } : {}) });
      const j = await getJson(`${API}/files?${q}`, fetchImpl);
      for (const f of j.files || []) {
        if (out.length >= MAX_FILES) return;
        if (kindOf(f) === "folder") { if (depth < 2) await walk(f.id, depth + 1, `${where}${f.name}/`); }
        else out.push({ ...f, path: where + f.name, size: Number(f.size) || 0 });
      }
      token = j.nextPageToken || "";
    } while (token && out.length < MAX_FILES);
  };
  await walk(folderId, 0, "");
  return out;
}

// No API key: read the folder's public page (top level only).
export async function listPublicPage(folderId, { fetchImpl = fetch } = {}) {
  const r = await fetchImpl(`https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`);
  if (!r.ok) throw new Error(r.status === 404 ? "Folder not found: is it shared as 'Anyone with the link can view'?" : `Google Drive answered ${r.status}`);
  const html = await r.text();
  const out = [];
  const re = /id="entry-([A-Za-z0-9_-]{10,})"[\s\S]*?<div class="flip-entry-title">([^<]*)<\/div>/g;
  let m;
  while ((m = re.exec(html)) && out.length < MAX_FILES) {
    const name = m[2].replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();
    const folder = html.slice(m.index - 400, m.index + 600).includes("/drive/folders/" + m[1]);
    if (!folder) out.push({ id: m[1], name, path: name, mimeType: "", size: 0, modifiedTime: "" });
  }
  if (!out.length && /accounts\.google\.com|ServiceLogin/.test(html)) throw new Error("The folder is private: share it as 'Anyone with the link can view'");
  return out;
}

export function confirmUrl(html) {
  const form = String(html).match(/<form[^>]*id="download-form"[^>]*action="([^"]+)"[^>]*>([\s\S]*?)<\/form>/);
  if (!form) return "";
  const q = new URLSearchParams();
  for (const m of form[2].matchAll(/<input[^>]*type="hidden"[^>]*name="([^"]+)"[^>]*value="([^"]*)"/g)) q.set(m[1], m[2].replace(/&amp;/g, "&"));
  return q.get("id") ? `${form[1].replace(/&amp;/g, "&")}?${q}` : "";
}

async function download(f, dest, { apiKey = process.env.GOOGLE_API_KEY, fetchImpl = fetch, maxMb } = {}) {
  const url = GDOC[f.mimeType]
    ? `${API}/files/${f.id}/export?${new URLSearchParams({ mimeType: GDOC[f.mimeType][0], key: apiKey || "" })}`
    : apiKey ? `${API}/files/${f.id}?${new URLSearchParams({ alt: "media", key: apiKey, supportsAllDrives: "true" })}`
      : `https://drive.google.com/uc?export=download&confirm=t&id=${encodeURIComponent(f.id)}`;
  let r = await fetchImpl(url);
  if (!r.ok) throw new Error(`download failed (${r.status})`);
  let type = r.headers?.get?.("content-type") || "";
  if (!apiKey && type.startsWith("text/html") && !TEXTISH.test(f.name)) {
    // Big files: Google shows a "can't scan this file for viruses" page with a "Download anyway" form. Follow it.
    const next = confirmUrl(await r.text());
    if (!next) throw new Error("Google didn't give the file: is the folder shared as 'Anyone with the link'?");
    r = await fetchImpl(next);
    if (!r.ok) throw new Error(`download failed (${r.status})`);
    type = r.headers?.get?.("content-type") || "";
    if (type.startsWith("text/html")) throw new Error("Google limited downloads of this file for today (too many downloads): it is tried again later");
  }
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > maxMb * 1e6) throw new Error(`too big (${Math.round(buf.length / 1e6)} MB, limit ${maxMb} MB)`);
  await fs.writeFile(dest, buf);
  return { type, bytes: buf.length };
}

const tidy = (t) => String(t).replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_TEXT);

// Plain text from a downloaded document.
export async function textOf(file, name, mimeType = "") {
  const n = name.toLowerCase();
  if (mimeType === "application/pdf" || n.endsWith(".pdf")) {
    const { stdout } = await run("pdftotext", ["-layout", "-enc", "UTF-8", file, "-"], { maxBuffer: 1 << 26 });
    return tidy(stdout);
  }
  if (n.endsWith(".docx") || /wordprocessingml/.test(mimeType)) {
    const { stdout } = await run("unzip", ["-p", file, "word/document.xml"], { maxBuffer: 1 << 26 });
    return tidy(stdout.replace(/<\/w:p>/g, "\n").replace(/<w:tab\/>/g, " ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"));
  }
  return tidy(await fs.readFile(file, "utf8"));
}

// ---------- knowledge store: data/knowledge/<client>/{index.json, <id>.txt}
const kDir = (dataDir, cid) => path.join(dataDir, "knowledge", cid);
export async function loadKnowledge(dataDir, cid) {
  try { return JSON.parse(await fs.readFile(path.join(kDir(dataDir, cid), "index.json"), "utf8")); } catch { return { link: "", folderId: "", files: [], syncedAt: "", status: "none", error: "" }; }
}
export async function saveKnowledge(dataDir, cid, k) {
  await fs.mkdir(kDir(dataDir, cid), { recursive: true });
  const f = path.join(kDir(dataDir, cid), "index.json");
  await fs.writeFile(f + ".tmp", JSON.stringify(k, null, 1)); await fs.rename(f + ".tmp", f);
}

// Split text into ~900-character passages on paragraph lines.
export function chunk(text, size = 900) {
  const out = []; let cur = "";
  for (const para of text.split(/\n\s*\n|\n(?=[-•*\d])/)) {
    const p = para.trim(); if (!p) continue;
    if (cur && cur.length + p.length > size) { out.push(cur); cur = ""; }
    if (p.length > size * 1.6) { for (let i = 0; i < p.length; i += size) out.push(p.slice(i, i + size)); continue; }
    cur = cur ? `${cur}\n${p}` : p;
  }
  if (cur) out.push(cur);
  return out;
}

const words = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
// Passages most related to the query (simple BM25), up to maxChars, with the file they come from.
export async function relevant(dataDir, cid, query, { maxChars = 6000, k = 8 } = {}) {
  const idx = await loadKnowledge(dataDir, cid);
  const docs = idx.files.filter((f) => f.kind === "doc" && f.state === "ok");
  if (!docs.length) return "";
  const passages = [];
  for (const d of docs) {
    const t = await fs.readFile(path.join(kDir(dataDir, cid), `${d.id}.txt`), "utf8").catch(() => "");
    chunk(t).forEach((p, i) => passages.push({ file: d.path, text: p, i, w: words(p) }));
  }
  if (!passages.length) return "";
  const q = [...new Set(words(query))];
  const N = passages.length, avg = passages.reduce((s, p) => s + p.w.length, 0) / N;
  const df = Object.fromEntries(q.map((t) => [t, passages.filter((p) => p.w.includes(t)).length]));
  for (const p of passages) {
    const tf = {}; for (const w of p.w) tf[w] = (tf[w] || 0) + 1;
    p.score = q.reduce((s, t) => s + (tf[t] ? Math.log(1 + (N - df[t] + 0.5) / (df[t] + 0.5)) * ((tf[t] * 2.2) / (tf[t] + 1.2 * (0.25 + 0.75 * p.w.length / avg))) : 0), 0);
  }
  // nothing matches: give the start of each document so the AI still knows the brand
  const ranked = passages.some((p) => p.score > 0) ? passages.filter((p) => p.score > 0).sort((a, b) => b.score - a.score) : passages.filter((p) => p.i === 0);
  let out = "", n = 0;
  for (const p of ranked) {
    const piece = `[${p.file}]\n${p.text}\n\n`;
    if (out.length + piece.length > maxChars || n >= k) break;
    out += piece; n++;
  }
  return out.trim();
}

// A short overview for planning: each document's name and opening lines.
export async function overview(dataDir, cid, maxChars = 5000) {
  const idx = await loadKnowledge(dataDir, cid);
  let out = "";
  for (const d of idx.files.filter((f) => f.kind === "doc" && f.state === "ok")) {
    const t = await fs.readFile(path.join(kDir(dataDir, cid), `${d.id}.txt`), "utf8").catch(() => "");
    const piece = `[${d.path}] ${t.slice(0, 600).replace(/\s+/g, " ")}\n`;
    if (out.length + piece.length > maxChars) break;
    out += piece;
  }
  return out.trim();
}

// Read the folder and bring new/changed files in. addMedia(file, {image, tag, name}) puts footage in the library.
export async function syncDrive(dataDir, cid, { link, apiKey = process.env.GOOGLE_API_KEY, fetchImpl = fetch, addMedia, removeMedia, onProgress = () => {} } = {}) {
  const k = await loadKnowledge(dataDir, cid);
  const folderId = folderIdFrom(link ?? k.link);
  if (!folderId) throw new Error("Paste a Google Drive folder link (drive.google.com/drive/folders/…)");
  if (k.folderId && k.folderId !== folderId) { // a different folder: forget the old one
    for (const f of k.files) { for (const n of f.shots || (f.library ? [f.library] : [])) await removeMedia?.(n).catch(() => {}); await fs.rm(path.join(kDir(dataDir, cid), `${f.id}.txt`), { force: true }); }
    k.files = [];
  }
  k.link = String(link ?? k.link); k.folderId = folderId;
  let list;
  try { list = await listFolder(folderId, { apiKey, fetchImpl }); }
  catch (e) { if (/fetch failed|ENOTFOUND|ECONN|ETIMEDOUT|network/i.test(String(e.message) + String(e.cause?.code || ""))) throw new Error("Can't reach Google Drive from the server: check its internet connection"); throw e; }
  const old = new Map(k.files.map((f) => [f.id, f]));
  const files = [];
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "drive-"));
  let added = 0, failed = 0;
  const newNames = [];
  try {
    for (const [i, f] of list.entries()) {
      const kind = kindOf(f);
      const was = old.get(f.id);
      const ver = f.md5Checksum || f.modifiedTime || "";
      if (was && was.state === "ok" && (was.ver === ver || !ver)) { files.push({ ...was, path: f.path, name: f.name }); old.delete(f.id); continue; }
      old.delete(f.id);
      const rec = { id: f.id, name: f.name, path: f.path, kind, ver, size: f.size, state: "ok", error: "", at: new Date().toISOString() };
      if (kind === "skip") { files.push({ ...rec, state: "skipped", error: "This kind of file isn't used" }); continue; }
      onProgress(`Reading ${i + 1} of ${list.length}: ${f.name}`);
      const dest = path.join(tmp, crypto.randomBytes(6).toString("hex") + path.extname(f.name || "").slice(0, 8));
      try {
        if (kind === "doc") {
          await download(f, dest, { apiKey, fetchImpl, maxMb: MAX_DOC_MB });
          const text = await textOf(dest, f.name + (GDOC[f.mimeType]?.[1] || ""), f.mimeType);
          if (text.length < 20) throw new Error("no readable text (a scanned PDF needs text, not pictures)");
          await fs.mkdir(kDir(dataDir, cid), { recursive: true });
          await fs.writeFile(path.join(kDir(dataDir, cid), `${f.id}.txt`), text);
          rec.chars = text.length;
        } else {
          for (const n of was?.shots || (was?.library ? [was.library] : [])) await removeMedia?.(n).catch(() => {});
          await download(f, dest, { apiKey, fetchImpl, maxMb: MAX_MEDIA_MB });
          const tag = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 60);
          const item = await addMedia(dest, { image: kind === "image", tag, name: f.name });
          rec.library = item?.name || ""; rec.shots = item?.names || (item?.name ? [item.name] : []);
        }
        added++; newNames.push(f.path);
      } catch (e) { rec.state = "failed"; rec.error = String(e.message || e).slice(0, 200); failed++; }
      finally { await fs.rm(dest, { force: true }); }
      files.push(rec);
    }
    // files removed from the folder
    for (const f of old.values()) { for (const n of f.shots || (f.library ? [f.library] : [])) await removeMedia?.(n).catch(() => {}); await fs.rm(path.join(kDir(dataDir, cid), `${f.id}.txt`), { force: true }); }
  } finally { await fs.rm(tmp, { recursive: true, force: true }); }
  Object.assign(k, { files, syncedAt: new Date().toISOString(), status: "ok", error: "" });
  await saveKnowledge(dataDir, cid, k);
  return { added, failed, newNames, removed: old.size, total: files.length, docs: files.filter((f) => f.kind === "doc" && f.state === "ok").length, media: files.filter((f) => f.library).length };
}

export const driveMode = () => (process.env.GOOGLE_API_KEY ? "api" : "public-page");
