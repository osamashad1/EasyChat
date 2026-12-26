// Automatic posting: YouTube Shorts, Facebook Reels, Instagram Reels (official APIs).
// TikTok: only apps approved by TikTok may post publicly, so TikTok videos are prepared for manual upload.
// Each client stores its own connection details on the server; secrets are never sent back to the browser.
import fs from "node:fs/promises";

export const PLATFORMS = {
  youtube: { label: "YouTube Shorts", fields: ["clientId", "clientSecret", "refreshToken"] },
  facebook: { label: "Facebook Reels", fields: ["pageId", "pageToken"] },
  instagram: { label: "Instagram Reels", fields: ["igUserId", "pageToken"] },
  tiktok: { label: "TikTok (manual upload)", fields: [] },
};
export const GRAPH = "https://graph.facebook.com/v21.0";

export function connected(social = {}) {
  return Object.fromEntries(Object.entries(PLATFORMS).map(([k, p]) => [k, k === "tiktok" ? false : p.fields.every((f) => String(social[k]?.[f] || "").length > 3)]));
}

// Keep only known fields; empty input keeps the saved value (so the browser never needs to see secrets).
export function mergeSocial(old = {}, input = {}) {
  const out = { ...old };
  for (const [k, p] of Object.entries(PLATFORMS)) {
    if (!input[k]) continue;
    if (input[k] === "remove") { delete out[k]; continue; }
    out[k] = { ...(old[k] || {}) };
    for (const f of p.fields) { const v = String(input[k][f] ?? "").trim(); if (v) out[k][f] = v.slice(0, 600); }
  }
  return out;
}

export async function ok(res, what) {
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 200) }; }
  if (!res.ok || body.error) throw new Error(`${what}: ${body.error?.message || body.error_description || body.error || body.raw || res.status}`);
  return body;
}

const shortsText = (post) => ({
  title: (post.title.includes("#Shorts") ? post.title : `${post.title} #Shorts`).slice(0, 100),
  description: post.caption.slice(0, 4900),
});

// A long video: a normal YouTube video (no #Shorts), with its own thumbnail.
const longText = (post) => ({ title: post.title.replace(/\s*#Shorts/gi, "").slice(0, 100), description: post.caption.slice(0, 4900) });
export async function postYouTube(cfg, file, post, { fetchImpl = fetch } = {}) {
  const tok = await ok(await fetchImpl("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, refresh_token: cfg.refreshToken, grant_type: "refresh_token" }) }), "YouTube login");
  const data = await fs.readFile(file);
  const meta = { snippet: { ...(post.long ? longText(post) : shortsText(post)), tags: post.hashtags?.slice(0, 15), categoryId: "27" }, status: { privacyStatus: post.privacy || "public", selfDeclaredMadeForKids: false } };
  const start = await fetchImpl("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST", headers: { authorization: `Bearer ${tok.access_token}`, "content-type": "application/json; charset=UTF-8", "x-upload-content-type": "video/mp4", "x-upload-content-length": String(data.length) }, body: JSON.stringify(meta) });
  if (!start.ok) await ok(start, "YouTube upload start");
  const up = await ok(await fetchImpl(start.headers.get("location"), { method: "PUT", headers: { "content-type": "video/mp4" }, body: data }), "YouTube upload");
  if (post.long && post.thumb) {
    // a custom thumbnail needs a verified channel: the video is up either way
    try { await ok(await fetchImpl(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${up.id}`, { method: "POST", headers: { authorization: `Bearer ${tok.access_token}`, "content-type": "image/jpeg" }, body: await fs.readFile(post.thumb) }), "YouTube thumbnail"); } catch { /* keeps YouTube's own */ }
  }
  return { id: up.id, url: post.long ? `https://youtu.be/${up.id}` : `https://youtube.com/shorts/${up.id}` };
}

export async function postFacebook(cfg, file, post, { fetchImpl = fetch } = {}) {
  const startRes = await ok(await fetchImpl(`${GRAPH}/${cfg.pageId}/video_reels`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ upload_phase: "start", access_token: cfg.pageToken }) }), "Facebook start");
  const data = await fs.readFile(file);
  await ok(await fetchImpl(`https://rupload.facebook.com/video-upload/v21.0/${startRes.video_id}`, { method: "POST",
    headers: { authorization: `OAuth ${cfg.pageToken}`, offset: "0", file_size: String(data.length) }, body: data }), "Facebook upload");
  await ok(await fetchImpl(`${GRAPH}/${cfg.pageId}/video_reels`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ upload_phase: "finish", video_id: startRes.video_id, video_state: "PUBLISHED", description: post.caption.slice(0, 2000), access_token: cfg.pageToken }) }), "Facebook publish");
  return { id: startRes.video_id, url: `https://www.facebook.com/reel/${startRes.video_id}` };
}

// Instagram fetches the video itself, so it needs a temporary public link to the file (publicUrl).
export async function postInstagram(cfg, publicUrl, post, { fetchImpl = fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)), tries = 40 } = {}) {
  if (!publicUrl) throw new Error("Instagram needs PUBLIC_URL (your server's https address) to be set");
  const q = (o) => new URLSearchParams({ ...o, access_token: cfg.pageToken });
  const c = await ok(await fetchImpl(`${GRAPH}/${cfg.igUserId}/media`, { method: "POST", body: q({ media_type: "REELS", video_url: publicUrl, caption: post.caption.slice(0, 2200), share_to_feed: "true" }) }), "Instagram upload");
  for (let i = 0; i < tries; i++) {
    const s = await ok(await fetchImpl(`${GRAPH}/${c.id}?${q({ fields: "status_code" })}`), "Instagram status");
    if (s.status_code === "FINISHED") break;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error("Instagram could not process the video");
    if (i === tries - 1) throw new Error("Instagram took too long to process the video");
    await wait(15000);
  }
  const p = await ok(await fetchImpl(`${GRAPH}/${cfg.igUserId}/media_publish`, { method: "POST", body: q({ creation_id: c.id }) }), "Instagram publish");
  return { id: p.id, url: "" };
}

// Carousels and image posts. Instagram fetches each picture from a temporary public link; Facebook gets the files.
export async function postInstagramImages(cfg, urls, post, { fetchImpl = fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)), tries = 20 } = {}) {
  if (!urls?.length || urls.some((u) => !u)) throw new Error("Instagram needs PUBLIC_URL (your server's https address) to be set");
  const q = (o) => new URLSearchParams({ ...o, access_token: cfg.pageToken });
  const caption = post.caption.slice(0, 2200);
  let id;
  if (urls.length === 1) id = (await ok(await fetchImpl(`${GRAPH}/${cfg.igUserId}/media`, { method: "POST", body: q({ image_url: urls[0], caption }) }), "Instagram image")).id;
  else {
    const kids = [];
    for (const u of urls.slice(0, 10)) kids.push((await ok(await fetchImpl(`${GRAPH}/${cfg.igUserId}/media`, { method: "POST", body: q({ image_url: u, is_carousel_item: "true" }) }), "Instagram slide")).id);
    id = (await ok(await fetchImpl(`${GRAPH}/${cfg.igUserId}/media`, { method: "POST", body: q({ media_type: "CAROUSEL", children: kids.join(","), caption }) }), "Instagram carousel")).id;
  }
  for (let i = 0; i < tries; i++) {
    const s = await ok(await fetchImpl(`${GRAPH}/${id}?${q({ fields: "status_code" })}`), "Instagram status");
    if (!s.status_code || s.status_code === "FINISHED") break;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error("Instagram could not process the pictures");
    if (i === tries - 1) throw new Error("Instagram took too long to process the pictures");
    await wait(5000);
  }
  const p = await ok(await fetchImpl(`${GRAPH}/${cfg.igUserId}/media_publish`, { method: "POST", body: q({ creation_id: id }) }), "Instagram publish");
  return { id: p.id, url: "" };
}
export async function postFacebookImages(cfg, files, post, { fetchImpl = fetch } = {}) {
  const upload = async (f, published, extra = {}) => {
    const fd = new FormData();
    fd.append("source", new Blob([await fs.readFile(f)], { type: "image/jpeg" }), "slide.jpg");
    fd.append("published", String(published)); fd.append("access_token", cfg.pageToken);
    for (const [k, v] of Object.entries(extra)) fd.append(k, v);
    return ok(await fetchImpl(`${GRAPH}/${cfg.pageId}/photos`, { method: "POST", body: fd }), "Facebook photo");
  };
  const message = post.caption.slice(0, 5000);
  if (files.length === 1) { const r = await upload(files[0], true, { caption: message }); return { id: r.post_id || r.id, url: `https://www.facebook.com/${r.post_id || r.id}` }; }
  const ids = [];
  for (const f of files.slice(0, 10)) ids.push((await upload(f, false)).id);
  const body = new URLSearchParams({ message, access_token: cfg.pageToken });
  ids.forEach((id, i) => body.append(`attached_media[${i}]`, JSON.stringify({ media_fbid: id })));
  const r = await ok(await fetchImpl(`${GRAPH}/${cfg.pageId}/feed`, { method: "POST", body }), "Facebook post");
  return { id: r.id, url: `https://www.facebook.com/${r.id}` };
}

export async function publishTo(platform, cfg, { file, publicUrl, post, images = null, imageUrls = null }, opts = {}) {
  if (images?.length && platform === "instagram") return postInstagramImages(cfg, imageUrls, post, opts);
  if (images?.length && platform === "facebook") return postFacebookImages(cfg, images, post, opts);
  if (platform === "youtube") return postYouTube(cfg, file, post, opts);
  if (platform === "facebook") return postFacebook(cfg, file, post, opts);
  if (platform === "instagram") return postInstagram(cfg, publicUrl, post, opts);
  throw new Error(`${PLATFORMS[platform]?.label || platform} can't be posted automatically`);
}
