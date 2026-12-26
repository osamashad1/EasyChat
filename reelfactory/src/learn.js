// ReelDesk learns from its own results, per brand: no model is retrained. It reads what happened to every video
// (views, likes, comments from the platforms, and what you did: approved, skipped, changed the idea, rewrote the
// script) and turns that into short lessons and settings that the planner, the writers and the scheduler use.
import { topicOf, STYLES } from "./formats.js";
import { HOOKS, HOOK_NAMES as LIB_NAMES } from "./hooks.js";

const MIN_EACH = 3; // at least this many videos with results for one value before it counts
const MIN_ALL = 6; // and this many videos with results in all

// What kind of hook a title opens with.
export function hookKind(title = "") {
  const t = String(title).toLowerCase();
  if (/^pov\b|^pov:/.test(t)) return "pov";
  if (/\?|^(why|how|what|which|did you|do you|can you|কেন|কিভাবে|কীভাবে|কি |কী |warum|wie |was )/.test(t)) return "question";
  if (/\d|[০-৯]/.test(t)) return "number";
  if (/(mistake|wrong|never|stop|don't|ভুল|কখনো|না করে|fehler|nie )/.test(t)) return "mistake";
  if (/(story|গল্প|geschichte|when i|যখন)/.test(t)) return "story";
  return "statement";
}
export const HOOK_NAMES = { ...Object.fromEntries(Object.entries(LIB_NAMES).map(([k, v]) => [k, `"${v}" hooks`])), pov: "POV hooks", question: "question hooks", number: "hooks with a number", mistake: "\"mistake / never do this\" hooks", story: "story openings", statement: "plain statement hooks" };

const postedAt = (it) => Object.values(it.posts || {}).filter((p) => p.status === "posted" || p.status === "simulated").map((p) => p.at).filter(Boolean).sort()[0];
const lenBucket = (s) => (!s ? "" : s < 20 ? "under 20 s" : s < 35 ? "20–35 s" : s < 50 ? "35–50 s" : "over 50 s");

// One row per posted video that has results.
export function rows(plans, tz = "Europe/Berlin") {
  const out = [];
  for (const pl of plans) for (const it of pl.items || []) {
    const st = it.stats || {};
    if (!(st.views > 0 || st.likes > 0)) continue;
    const at = postedAt(it) || `${it.date}T${it.time || pl.time || "19:00"}:00Z`;
    const d = new Date(at);
    const parts = Number.isNaN(+d) ? {} : Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", weekday: "long", hourCycle: "h23" }).formatToParts(d).map((p) => [p.type, p.value]));
    out.push({
      title: it.video?.title || it.title, views: Number(st.views) || 0, likes: Number(st.likes) || 0, comments: Number(st.comments) || 0,
      topic: it.topic, group: topicOf(it.topic).group || "", style: it.style || "classic", hook: HOOKS[it.hook?.pattern] ? it.hook.pattern : hookKind(it.video?.title || it.title),
      hour: parts.hour !== undefined ? String(Number(parts.hour)) : "", weekday: parts.weekday || "", len: lenBucket(it.seconds), voice: it.voice ? "own" : pl.voice === "ai" ? "ai" : "none",
    });
  }
  return out;
}

// A video's score: views, with likes and comments counting extra (they push reach); log so one viral hit can't decide alone.
const score = (r) => Math.log1p(r.views + 8 * r.likes + 20 * r.comments);

// For each feature value: how much better or worse than this page's average (×), from how many videos.
export function lifts(data) {
  if (data.length < MIN_ALL) return {};
  const mean = data.reduce((t, r) => t + score(r), 0) / data.length;
  const out = {};
  for (const key of ["topic", "style", "hook", "hour", "weekday", "len", "voice"]) {
    const by = {};
    for (const r of data) if (r[key]) (by[r[key]] ||= []).push(score(r));
    out[key] = Object.entries(by).filter(([, v]) => v.length >= MIN_EACH)
      .map(([value, v]) => ({ value, n: v.length, x: Number(Math.exp(v.reduce((t, s) => t + s, 0) / v.length - mean).toFixed(2)) }))
      .sort((a, b) => b.x - a.x);
  }
  return out;
}

// What you did yourself: the strongest signal of what you want.
export function feedback(plans) {
  const f = { approved: 0, skipped: [], changed: [], rewritten: 0, ownWords: 0, easier: 0, failed: 0, made: 0 };
  for (const pl of plans) for (const it of pl.items || []) {
    if (it.file) f.made++;
    if (it.approvedAt) f.approved++;
    if (it.state === "skipped") f.skipped.push({ title: it.title, topic: it.topic });
    for (const t of it.rejected || []) f.changed.push({ title: t, topic: it.topic });
    f.rewritten += it.rewrites || 0;
    if (it.myText) f.ownWords++;
    if (it.speak) f.easier++;
    if (it.state === "failed") f.failed++;
  }
  return f;
}

const label = (key, v) => key === "topic" ? `"${topicOf(v).label.replace(/ \(.*\)/, "")}" videos` : key === "style" ? `${(STYLES[v] || v).replace(/ \(.*\)/, "")} videos`
  : key === "hook" ? HOOK_NAMES[v] || v : key === "hour" ? `posting at ${String(v).padStart(2, "0")}:00` : key === "weekday" ? `posting on ${v}s` : key === "len" ? `videos of ${v}` : key === "voice" ? (v === "own" ? "your own voice" : v === "ai" ? "the AI voice" : "videos without a voice") : v;

// Everything learned for one brand: plain-language lessons + settings the system applies by itself.
export function learnFrom(plans, { tz = "Europe/Berlin", now = Date.now() } = {}) {
  const data = rows(plans, tz), L = lifts(data), fb = feedback(plans);
  const lessons = [], avoid = [];
  for (const [key, list] of Object.entries(L)) {
    const top = list[0], low = list[list.length - 1];
    if (top && top.x >= 1.25) lessons.push({ kind: "more", key, value: top.value, x: top.x, n: top.n, text: `${label(key, top.value)} get ${top.x}× your usual results (${top.n} videos): make more of them.` });
    if (low && low !== top && low.x <= 0.75) lessons.push({ kind: "less", key, value: low.value, x: low.x, n: low.n, text: `${label(key, low.value)} get only ${low.x}× your usual results (${low.n} videos): fewer of them, or a stronger hook.` });
  }
  // what you rejected: types you skip or change again and again
  const rejected = [...fb.skipped, ...fb.changed];
  const byTopic = {};
  for (const r of rejected) byTopic[r.topic] = (byTopic[r.topic] || 0) + 1;
  for (const [t, k] of Object.entries(byTopic)) if (k >= 3) lessons.push({ kind: "less", key: "feedback", value: t, n: k, text: `You skipped or changed ${k} "${topicOf(t).label.replace(/ \(.*\)/, "")}" ideas: the planner makes them more specific and fewer.` });
  for (const r of rejected.slice(-40)) avoid.push(r.title);
  if (fb.rewritten >= 3) lessons.push({ kind: "style", key: "feedback", n: fb.rewritten, text: `You asked for a new script ${fb.rewritten} times: scripts are written shorter, more concrete and more personal.` });
  if (fb.easier >= 2) lessons.push({ kind: "style", key: "feedback", n: fb.easier, text: "You often made scripts easier to say: new scripts are written in short, spoken sentences from the start." });
  lessons.sort((a, b) => Math.abs(Math.log(b.x || 1.5)) - Math.abs(Math.log(a.x || 1.5)));
  const best = (key) => (L[key]?.[0]?.x >= 1.15 ? L[key][0].value : "");
  return {
    updated: new Date(now).toISOString(), videos: data.length, feedback: { approved: fb.approved, skipped: fb.skipped.length, changed: fb.changed.length, rewritten: fb.rewritten },
    lifts: L, lessons: lessons.slice(0, 10), avoid: [...new Set(avoid)].slice(-40),
    apply: { hour: best("hour"), style: best("style"), styleLow: (L.style || []).filter((x) => x.x <= 0.75).map((x) => x.value), hook: best("hook"), spoken: fb.easier >= 2 || fb.rewritten >= 3 },
    ready: data.length >= MIN_ALL,
  };
}

// The text the AI writers and the planner get. Empty until there is something worth saying.
export function lessonsText(learned) {
  if (!learned?.lessons?.length && !learned?.ai?.length) return "";
  const lines = [...(learned.ai || []), ...learned.lessons.map((l) => l.text)].slice(0, 12);
  return `What this page's own results and the owner's choices taught so far (follow it):\n${lines.map((l) => `- ${l}`).join("\n")}${learned.apply?.hook ? `\nBest hook type here: ${HOOK_NAMES[learned.apply.hook]}.` : ""}${learned.apply?.spoken ? "\nWrite in short, natural spoken sentences." : ""}`;
}

// With the mixed style: more days in the style that works, none in one that clearly doesn't (when there is a choice).
export function learnedStyle(learned, i, fallback) {
  const a = learned?.apply;
  if (!a?.style || !learned.ready) return fallback;
  if (a.styleLow?.includes(fallback) || i % 2 === 0) return a.style;
  return fallback;
}
