// Results of posted videos: views, likes, comments from each platform's official API.
// Used for the Results page and to tell the planner what worked ("more like these").
import { GRAPH, ok } from "./publish.js";

const n = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);

export async function youtubeStats(cfg, ids, { fetchImpl = fetch } = {}) {
  if (!ids.length) return {};
  const tok = await ok(await fetchImpl("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, refresh_token: cfg.refreshToken, grant_type: "refresh_token" }) }), "YouTube login");
  const out = {};
  for (let i = 0; i < ids.length; i += 50) {
    const r = await ok(await fetchImpl(`https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${ids.slice(i, i + 50).join(",")}`, { headers: { authorization: `Bearer ${tok.access_token}` } }), "YouTube stats");
    for (const v of r.items || []) out[v.id] = { views: n(v.statistics?.viewCount), likes: n(v.statistics?.likeCount), comments: n(v.statistics?.commentCount) };
  }
  return out;
}

export async function instagramStats(cfg, id, { fetchImpl = fetch } = {}) {
  const q = (o) => new URLSearchParams({ ...o, access_token: cfg.pageToken });
  const m = await ok(await fetchImpl(`${GRAPH}/${id}?${q({ fields: "like_count,comments_count" })}`), "Instagram stats");
  let views = 0;
  try {
    const ins = await ok(await fetchImpl(`${GRAPH}/${id}/insights?${q({ metric: "views" })}`), "Instagram views");
    views = n(ins.data?.[0]?.values?.[0]?.value ?? ins.data?.[0]?.total_value?.value);
  } catch { /* views need instagram_manage_insights */ }
  return { views, likes: n(m.like_count), comments: n(m.comments_count) };
}

export async function facebookStats(cfg, id, { fetchImpl = fetch } = {}) {
  const q = (o) => new URLSearchParams({ ...o, access_token: cfg.pageToken });
  const m = await ok(await fetchImpl(`${GRAPH}/${id}?${q({ fields: "likes.summary(true).limit(0),comments.summary(true).limit(0)" })}`), "Facebook stats");
  let views = 0;
  try {
    const ins = await ok(await fetchImpl(`${GRAPH}/${id}/video_insights?${q({ metric: "blue_reels_play_count" })}`), "Facebook views");
    views = n(ins.data?.[0]?.values?.[0]?.value);
  } catch { /* needs read_insights */ }
  return { views, likes: n(m.likes?.summary?.total_count), comments: n(m.comments?.summary?.total_count) };
}

// Fill it.stats for the posted items of one plan. Returns how many items were updated.
export async function updatePlanStats(social, items, { fetchImpl = fetch, now = Date.now() } = {}) {
  const live = items.filter((it) => Object.values(it.posts || {}).some((p) => p.status === "posted" && p.id && now - Date.parse(p.at || 0) < 60 * 864e5));
  let done = 0;
  const yt = live.filter((it) => it.posts.youtube?.status === "posted" && it.posts.youtube.id);
  let ytStats = {};
  if (yt.length && social?.youtube) { try { ytStats = await youtubeStats(social.youtube, yt.map((it) => it.posts.youtube.id), { fetchImpl }); } catch { /* try next time */ } }
  for (const it of live) {
    const s = { ...(it.stats || {}) };
    if (ytStats[it.posts.youtube?.id]) s.youtube = ytStats[it.posts.youtube.id];
    if (it.posts.instagram?.status === "posted" && social?.instagram) { try { s.instagram = await instagramStats(social.instagram, it.posts.instagram.id, { fetchImpl }); } catch { /* keep the last numbers */ } }
    if (it.posts.facebook?.status === "posted" && social?.facebook) { try { s.facebook = await facebookStats(social.facebook, it.posts.facebook.id, { fetchImpl }); } catch { /* keep */ } }
    const sum = (k) => ["youtube", "instagram", "facebook"].reduce((t, p) => t + n(s[p]?.[k]), 0);
    s.views = sum("views"); s.likes = sum("likes"); s.comments = sum("comments"); s.at = new Date(now).toISOString();
    it.stats = s; done++;
  }
  return done;
}

// The best videos so far (by views, then likes): what the planner should make more of.
export function winners(plans, k = 5) {
  return plans.flatMap((pl) => pl.items.filter((it) => it.stats?.views || it.stats?.likes).map((it) => ({ title: it.video?.title || it.title, topic: it.topic, style: it.style, ...it.stats })))
    .sort((a, b) => b.views - a.views || b.likes - a.likes).slice(0, k);
}
