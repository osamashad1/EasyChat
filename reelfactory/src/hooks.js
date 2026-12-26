// Viral hooks: a library of proven opening patterns. For every video the AI writes several hooks in different
// patterns, scores each one (does it stop the scroll, open a loop, is it clear and specific, does it fit the
// audience), adds what this page has learned about each pattern, and the video opens with the best one.
import { topicOf } from "./formats.js";
import { demoMode, aiClient, MODEL } from "./content.js";

// id: [name, template, why it works, formats it suits best]
export const HOOKS = {
  curiosity: ["Curiosity gap", "Nobody tells you this about {x}", "opens a loop the viewer must close", "all"],
  mistake: ["Mistake warning", "Stop making this mistake with {x}", "fear of doing it wrong", "tips"],
  number: ["Number list", "3 {x} that change everything", "a clear promise with an end in sight", "tips"],
  contrarian: ["Contrarian", "{x} is a lie. Here's the truth", "challenges a belief, people argue in comments", "all"],
  pov: ["POV", "POV: {x}", "puts the viewer inside the scene", "story"],
  question: ["Direct question", "Why does nobody talk about {x}?", "the brain wants to answer", "all"],
  before_after: ["Before / after", "I went from {a} to {b}", "shows the transformation first", "story"],
  secret: ["Insider secret", "The {x} trick most people never learn", "exclusive knowledge", "tips"],
  warning: ["Warning", "Watch this before you start {x}", "urgency and loss aversion", "tips"],
  challenge: ["Challenge", "I tried {x} for 7 days. Here's what happened", "a mini story with a result at the end", "story"],
  storytime: ["Storytime", "The day {x} went wrong…", "people stay for the ending", "story"],
  stat: ["Shocking number", "{n}% of people get {x} wrong", "a surprising fact stops the scroll", "tips"],
  money: ["Money saved", "This saved me €{n} on {x}", "a concrete gain", "tips"],
  versus: ["You vs. them", "You vs. people who know {x}", "comparison and identity", "tips"],
  myth: ["Myth vs fact", "Myth: {x}. Fact: …", "corrects what people believe", "tips"],
  quick_win: ["Quick win", "Do this in 30 seconds to {x}", "small effort, fast result", "tips"],
  insider: ["Expert confession", "As a {role}, my honest take on {x}", "authority plus a confession", "all"],
  comparison: ["This or that", "{a} or {b}: which one is better?", "people pick a side", "tips"],
  regret: ["Regret", "I wish I knew this before {x}", "relatable regret, saves others the pain", "story"],
  deadline: ["Deadline", "Before {deadline}, do this", "time pressure", "news"],
  callout: ["Call-out", "If you're {audience}, this is for you", "the right people feel seen", "all"],
  unexpected: ["Pattern break", "This looks normal. It's not.", "something is off, so people look closer", "all"],
  steps: ["How-to", "{X} in 3 easy steps", "a clear, easy promise", "tips"],
  ranking: ["Ranking", "Ranking {x} from worst to best", "people stay to see number one", "tips"],
  last_one: ["Wait for it", "The last one surprised me", "holds people to the end", "tips"],
  promise: ["Promise", "By the end of this you'll know {x}", "a contract with the viewer", "all"],
  news: ["Breaking change", "{place} just changed {x}", "new information, act now", "news"],
  emotion: ["Emotional moment", "This made my mother cry", "feeling first, story after", "story"],
  quiz: ["Quiz", "Only 1 in 10 can answer this", "a challenge to the viewer's ego", "tips"],
  hot_take: ["Hot take", "Unpopular opinion: {x}", "invites debate and comments", "all"],
};
export const HOOK_NAMES = Object.fromEntries(Object.entries(HOOKS).map(([k, v]) => [k, v[0]]));

// Without AI the title is dropped into a fixed frame, so these are worded to fit any title.
const DEMO_T = { curiosity: "{X}: nobody tells you this", mistake: "{X}: the mistake almost everyone makes", number: "{X}: 3 things that change everything", contrarian: "{X}? Most advice is wrong",
  pov: "POV: {x}", question: "{X}? Why does nobody talk about this", secret: "{X}: the trick most people never learn", warning: "{X}? Watch this first", challenge: "I tried it for 7 days: {x}",
  storytime: "The day it went wrong: {x}", versus: "{X}: you vs. people who know", myth: "Myth or fact: {x}", quick_win: "{X} in 30 seconds", insider: "{X}: my honest take",
  comparison: "{X}: which way is better?", regret: "I wish I knew this earlier: {x}", callout: "New here? {X}", unexpected: "{X}. It's not what you think", steps: "{X} in 3 easy steps",
  ranking: "{X}, ranked from worst to best", last_one: "{X}: wait for the last one", promise: "{X}: by the end you'll know exactly what to do", quiz: "{X}: only 1 in 10 gets this right", hot_take: "Unpopular opinion: {x}" };

const fmtOf = (topic) => { const f = topicOf(topic).format; return f === "cartoon" || f === "story" ? "story" : f === "news" ? "news" : "tips"; };

// The score of a hook: the AI's marks, with what this page learned about the pattern on top.
const WEIGHTS = { scroll_stop: 0.3, curiosity: 0.25, clarity: 0.15, specific: 0.15, fit: 0.15 };
export function total(h, learned) {
  const base = Object.entries(WEIGHTS).reduce((t, [k, w]) => t + w * Math.max(0, Math.min(10, Number(h.scores?.[k]) || 0)), 0);
  const lift = (learned?.lifts?.hook || []).find((x) => x.value === h.pattern)?.x || 1;
  return Number((base * Math.min(1.5, Math.max(0.6, lift))).toFixed(2));
}

// Without AI: fill the templates of the patterns that suit this kind of video (best learned pattern first).
export function demoHooks({ title = "", topic = "life_hacks", learned = null, n = 5 } = {}) {
  const fmt = fmtOf(topic), x = String(title).replace(/[.!?:]+$/, "").slice(0, 60) || topicOf(topic).label;
  // patterns that need a real number or a real news fact are left to the AI, which knows the facts
  const ids = Object.keys(HOOKS).filter((k) => (HOOKS[k][3] === "all" || HOOKS[k][3] === fmt) && DEMO_T[k]);
  const best = learned?.apply?.hook && HOOKS[learned.apply.hook] ? [learned.apply.hook] : [];
  const seed = [...String(title)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const pick = [...new Set([...best, ...ids.map((_, i) => ids[(seed + i * 7) % ids.length])])].slice(0, n);
  const fill = (t) => t.replace("{X}", x).replace("{x}", x.charAt(0).toLowerCase() + x.slice(1)).replace("{n}", "73").replace("{a}", "zero").replace("{b}", "confident").replace("{role}", "student abroad")
    .replace("{audience}", "new in Germany").replace("{deadline}", "the end of the month").replace("{place}", "Germany");
  const hooks = pick.map((p, i) => ({ pattern: p, text: fill(DEMO_T[p] || HOOKS[p][1]), scores: { scroll_stop: 8 - (i % 3), curiosity: 8 - (i % 2), clarity: 8, specific: 6 + (i % 3), fit: 7 }, why: HOOKS[p][2] }));
  for (const h of hooks) h.total = total(h, learned);
  return hooks.sort((a, b) => b.total - a.total);
}


// Write n hooks in different patterns for one video, score them, best first.
export async function writeHooks({ title = "", angle = "", topic = "life_hacks", lang = "bn", learned = null, n = 5, format = "reel" } = {}) {
  if (demoMode()) return demoHooks({ title, topic, learned, n });
  const client = aiClient();
  const fmt = fmtOf(topic);
  const lib = Object.entries(HOOKS).map(([k, v]) => `${k}: ${v[0]}: "${v[1]}" (${v[2]})`).join("\n");
  const good = (learned?.lifts?.hook || []).filter((x) => HOOKS[x.value]).map((x) => `${x.value} ${x.x}×`).join(", ");
  const schema = { type: "object", properties: { hooks: { type: "array", items: { type: "object", properties: {
    pattern: { type: "string", enum: Object.keys(HOOKS) }, text: { type: "string", description: "The hook as said and shown, max 12 words" },
    scores: { type: "object", properties: Object.fromEntries(Object.keys(WEIGHTS).map((k) => [k, { type: "integer", minimum: 1, maximum: 10 }])), required: Object.keys(WEIGHTS), additionalProperties: false },
    why: { type: "string", description: "One short reason" } }, required: ["pattern", "text", "scores", "why"], additionalProperties: false } } }, required: ["hooks"], additionalProperties: false };
  const msg = await client.beta.messages.create({
    model: MODEL(), max_tokens: 6000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    system: `You write the opening hook of a ${format === "carousel" ? "carousel post (the cover slide text)" : format === "long" ? "YouTube video (the first sentence and the title idea)" : "short vertical video (first 1-2 seconds, said and shown)"}.
Write ${n} hooks, each in a DIFFERENT pattern from the library, in ${lang === "bn" ? "natural spoken Bangla (চলিত ভাষা)" : lang === "de" ? "German" : "English"}. Every hook must be true to the video (no fake numbers, no clickbait the video can't keep), concrete (a real thing, number, place or feeling), and under 12 words.
Then mark each one honestly from 1 to 10: scroll_stop (would a thumb stop?), curiosity (does it open a loop?), clarity (understood in one second?), specific (concrete, not generic?), fit (right for this audience and topic?). Be strict: a generic hook gets 4-5.
Hook patterns:\n${lib}${good ? `\nOn this page these patterns did better or worse than usual (× results): ${good}` : ""}`,
    messages: [{ role: "user", content: `Video idea: ${JSON.stringify(`${title}. ${angle}`)}\nKind of video: ${topicOf(topic).label} (${fmt})` }],
  });
  const out = JSON.parse(msg.content.find((b) => b.type === "text")?.text || "{}").hooks || [];
  const hooks = out.filter((h) => HOOKS[h.pattern] && h.text).map((h) => ({ ...h, text: String(h.text).slice(0, 120), total: 0 }));
  for (const h of hooks) h.total = total(h, learned);
  return hooks.length ? hooks.sort((a, b) => b.total - a.total) : demoHooks({ title, topic, learned, n });
}

// The line the writers get.
export const hookLine = (h, format = "reel") => (h?.text ? `\nOpen ${format === "carousel" ? "the cover slide" : format === "long" ? "the video (first sentence) and base the title on" : "the video (first words on screen and spoken)"} with this hook, adapted only to fit the language: "${h.text}"` : "");
