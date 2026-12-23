// Comment → private message on Instagram (official Graph API, "private replies").
// When someone comments the video's keyword (e.g. "TAX"), they get ONE private message with what was promised.
// Needs the Instagram connection (page token with instagram_manage_comments + instagram_manage_messages).
// Instagram allows one private reply per comment, within 7 days of the comment.
import { GRAPH, ok } from "./publish.js";

const norm = (s) => String(s || "").normalize("NFKC").toLowerCase();
// The keyword as its own word: "tax", "TAX!", "tax pls" match; "taxi" does not.
export function matchesKeyword(text, keyword) {
  const k = norm(keyword).trim();
  if (!k) return false;
  return norm(text).split(/[^\p{L}\p{N}]+/u).includes(k);
}

export async function listComments(cfg, mediaId, { fetchImpl = fetch } = {}) {
  const q = new URLSearchParams({ fields: "id,text,username,timestamp", limit: "50", access_token: cfg.pageToken });
  const r = await ok(await fetchImpl(`${GRAPH}/${mediaId}/comments?${q}`), "Instagram comments");
  return r.data || [];
}

export async function privateReply(cfg, commentId, text, { fetchImpl = fetch } = {}) {
  return ok(await fetchImpl(`${GRAPH}/me/messages?access_token=${encodeURIComponent(cfg.pageToken)}`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ recipient: { comment_id: commentId }, message: { text: String(text).slice(0, 1000) } }),
  }), "Instagram private reply");
}

// One round for one posted video. Changes item.dm in place; returns how many messages were sent.
export async function replyToComments(cfg, item, { fetchImpl = fetch, max = 30, now = Date.now() } = {}) {
  const media = item.posts?.instagram?.id, kw = item.dm?.keyword, text = item.dm?.text;
  if (!media || !kw || !text || item.dm?.off) return 0;
  item.dm.done ||= [];
  item.dm.log ||= [];
  let sent = 0;
  const comments = await listComments(cfg, media, { fetchImpl });
  for (const c of comments) {
    if (sent >= max) break;
    if (item.dm.done.includes(c.id) || !matchesKeyword(c.text, kw)) continue;
    if (c.timestamp && now - Date.parse(c.timestamp) > 7 * 864e5) { item.dm.done.push(c.id); continue; }
    try { await privateReply(cfg, c.id, text, { fetchImpl }); item.dm.log.push({ user: c.username || "", at: new Date(now).toISOString(), ok: true }); sent++; }
    catch (err) { item.dm.log.push({ user: c.username || "", at: new Date(now).toISOString(), ok: false, error: String(err.message || err).slice(0, 160) }); }
    item.dm.done.push(c.id);
  }
  item.dm.done = item.dm.done.slice(-2000);
  item.dm.log = item.dm.log.slice(-200);
  item.dm.checked = new Date(now).toISOString();
  return sent;
}
