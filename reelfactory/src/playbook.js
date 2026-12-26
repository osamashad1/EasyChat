// How professional creators make each kind of video on YouTube Shorts, TikTok and Instagram Reels:
// the hook, the structure, the pacing, the on-screen design, the shots and the ending that the best
// accounts in that niche use. The writers follow it, and the design look comes from it.
// These are niche patterns (what works across many top accounts), never a copy of one creator.
import { topicOf, TOPICS } from "./formats.js";

// by format (every kind of video has one), then a few kinds get their own, sharper recipe
const BY_FORMAT = {
  tips: { hook: "Promise one concrete result in the first line, with a number (\"3 ways…\", \"Save €60 a month…\")",
    beats: "hook → tip 1 (the strongest first) → tip 2 → tip 3 shown as a quick demo → recap in 1 line → ask which one they will try",
    pace: "a new visual every 1.5-2.5 s, each tip in one short sentence plus one proof (number, before/after, screen)",
    design: "big bold keyword captions (2-4 words), the number of the tip in a corner, one accent colour for the key word",
    shots: "hands doing the thing, close-ups of the result, phone screens, before/after", cta: "\"Save this for later\" + a question that is easy to answer in the comments" },
  steps: { hook: "Show the final result first, then \"here is how\" (result-first hook)",
    beats: "result → step 1 → step 2 → step 3 → common mistake to avoid → result again", pace: "one step per scene, screen recordings zoomed to the exact button",
    design: "step number badges (1/2/3), arrows and circles on the important button, short labels", shots: "screen recordings, phone in hand, close-ups of buttons",
    cta: "\"Follow for one tool a day\" + ask what they want explained next" },
  explainer: { hook: "A common wrong belief or a costly mistake (\"Most students get this rule wrong\")",
    beats: "hook → the rule in one simple sentence → who it applies to → the exact number/date (as of the month) → what to do now → official source on screen",
    pace: "calm and clear, one fact per scene, 2.5-3.5 s each so numbers can be read",
    design: "clean headline bar, facts as rows that stay on screen, green ✓ / red ✗ marks, the official source in small text",
    shots: "official buildings, documents, calendars, people at a desk; never fake documents", cta: "\"Check your own case on the official page\" + ask what they want explained next" },
  documentary: { hook: "A surprising true moment or date (\"In one night in 1989…\") said over the strongest image",
    beats: "cold open moment → background (when, where) → turning point → what happened next → why it matters today → open question",
    pace: "slower, cinematic: 3-4 s per shot, music swells on the turning point", design: "year/place labels like a film (small caps), maps and archive-style frames, minimal captions",
    shots: "places, maps, old photos style, slow pans", cta: "Ask what story they want next; invite a share with someone who loves history" },
  story: { hook: "Drop into the middle of the conflict (\"7 am. The queue is already outside.\")",
    beats: "conflict in line 1 → stakes → it gets worse → twist → ending with a feeling or a lesson → cliffhanger for the next part",
    pace: "fast dialogue, each line a new shot, pause one beat before the twist", design: "speaker names or emoji next to lines, warm colours, captions word by word",
    shots: "POV shots, faces, reactions, the place of the story", cta: "\"Part 2 tomorrow — follow so you don't miss it\" + ask what they would have done" },
  vocab: { hook: "The word big on screen + where they will hear it this week", beats: "word → meaning → 2 real example sentences → a common mistake → quick quiz",
    pace: "slow enough to read and repeat", design: "the word in huge type, pronunciation under it, examples in two colours", shots: "everyday places where the word is used",
    cta: "Ask viewers to write a sentence with the word in the comments" },
  cartoon: { hook: "A relatable family/student moment in the first line, with a reaction face", beats: "set-up → conflict → escalation → twist → punchline or warm lesson",
    pace: "quick cuts between characters, punchline lands in the last 3 s", design: "bright flat colours, speech bubbles, big expressions", shots: "drawn characters in a home, office or street",
    cta: "\"Tag someone who does this\"" },
};
const BY_TOPIC = {
  money_tips: { hook: "A money number that hurts or surprises (\"Where your €100 really goes\")", design: "big € / ৳ numbers that count up, a simple bar or table, green for saved and red for wasted",
    shots: "receipts, wallet, supermarket shelves, banking app screens (no real account details)" },
  europe_travel: { hook: "The place + the price in the first line (\"A day in Amsterdam for €25\")",
    beats: "hook over the best view → how to get there (ticket + price) → 3 spots → 1 food tip → total cost on screen → save for the trip",
    design: "price tags on screen, a small map pin with the place name, day/time labels", shots: "trains, platforms, wide views, street walking POV, food close-ups" },
  places: { hook: "The most beautiful shot first + \"Most people skip this place\"", shots: "drone-style wide shots, walking POV, golden hour" },
  cooking: { hook: "The finished dish first + price per plate", beats: "finished dish → ingredients with prices → 3-5 fast steps → taste reaction → cost per portion",
    design: "ingredient labels with prices, step numbers, steam and sizzle close-ups", shots: "top-down cooking, close-ups of the pan, the plate at the end" },
  ai_tools: { hook: "\"This free tool does X in 10 seconds\" + show the result" }, tech_hacks: {}, apps_gadgets: {}, websites: {},
  tech_news: { hook: "What happened in one line + why it matters to the viewer", design: "news-style headline bar, date label, 3 key points" },
  jobs_abroad: { hook: "A salary or hiring fact + a mistake that costs the job", shots: "office, laptop with CV, interview handshake" },
  career: {}, side_income: {}, business_ideas: {},
  motivation: { hook: "A short hard truth in the first line", pace: "slower, one line per shot, music carries it", design: "one sentence on screen at a time, centred, white on dark" },
  comedy: { hook: "The awkward moment starts at second 0 — no intro", design: "big reaction captions, sound-effect moments" },
  pov: { hook: "\"POV: …\" on screen at second 0" }, day_in_life: { hook: "The time of day on screen + one surprising moment", design: "time stamps (07:00, 12:30…), soft captions" },
  myth_fact: { design: "MYTH in red ✗, FACT in green ✓, one per screen" }, quiz: { beats: "question → 3 options → 3-second countdown → answer → one-line why", design: "A/B/C options, a countdown timer" },
  top_list: { beats: "hook → #5 → #4 → #3 → #2 → #1 (best saved for last) → ask what they would put at #1", design: "big rank numbers, one item per screen" },
  germany_life: {}, immigration: {}, study_abroad: {}, culture_shock: { hook: "\"In Germany, this is normal…\" + the funniest difference" },
  product_promo: { hook: "The customer's problem in their words", beats: "problem → product in use → 3 proof points → offer → clear call to action" },
  customer_story: { beats: "before → problem → solution → result with a real number → how to get the same" },
};
const PLATFORM = "Best on all three: vertical 9:16, the key words in the centre safe area (away from the bottom 20% and the right edge), captions burned in for sound-off viewing, a loop-friendly last line on TikTok, a clear save/share reason on Instagram, and a strong first 3 seconds for YouTube Shorts.";

export function playbookOf(topic) {
  const t = topicOf(topic);
  return { ...(BY_FORMAT[t.format] || BY_FORMAT.tips), ...(BY_TOPIC[topic] || {}) };
}

// ---------- each kind of video gets its own look ----------
// Editing elements learned from popular reels (not their colours or layouts): keyword tapes, a series header with a
// chapter line, karaoke pill captions, two-colour headlines, a hidden "? + ? + ?" open loop, a data hero with a
// counting number and rising bars, a sound wave, words landing one by one beside the product, a 2×2 showcase grid.
// Each kind mixes them differently, and its colour comes from its own place on the colour wheel.
const FORMAT_STYLE = {
  tips: { mode: "dark", deco: "ribbons", cap: "pill", twoTone: true, elements: ["hook", "locked", "list", "number", "compare", "cta"] },
  steps: { mode: "dark", deco: "stars", cap: "", twoTone: true, elements: ["hook", "kinetic", "search", "app", "windows", "list", "cta"] },
  explainer: { mode: "light", deco: "", cap: "pill", chrome: true, grid: true, elements: ["hook", "stat", "list", "compare", "number", "cta"] },
  documentary: { mode: "dark", deco: "curve", cap: "", twoTone: true, elements: ["hook", "stat", "frame", "quote", "number", "cta"] },
  story: { mode: "dark", deco: "", cap: "pill", elements: ["hook", "frame", "quote", "locked", "cta"] },
  vocab: { mode: "light", deco: "", cap: "", elements: ["hook", "frame", "list", "cta"] },
  cartoon: { mode: "light", deco: "pop", cap: "", elements: ["story", "cta"] },
};
const TOPIC_STYLE = {
  money_tips: { deco: "curve", elements: ["hook", "stat", "number", "compare", "locked", "cta"] },
  side_income: { mode: "dark", deco: "curve", chrome: true, elements: ["hook", "stat", "locked", "list", "cta"] },
  business_ideas: { chrome: true, deco: "ribbons", elements: ["hook", "locked", "list", "stat", "cta"] },
  product_promo: { mode: "solid", deco: "", elements: ["hook", "kinetic", "grid", "list", "cta"] },
  customer_story: { mode: "light", elements: ["hook", "frame", "stat", "quote", "cta"] },
  behind_scenes: { mode: "dark", deco: "", elements: ["hook", "grid", "frame", "kinetic", "cta"] },
  ai_tools: { deco: "stars", elements: ["hook", "wave", "search", "app", "locked", "cta"] },
  apps_gadgets: { mode: "solid", elements: ["hook", "kinetic", "grid", "list", "cta"] },
  websites: { mode: "light", elements: ["hook", "search", "windows", "grid", "cta"] },
  tech_news: { deco: "curve", chrome: true, elements: ["hook", "stat", "list", "frame", "cta"] },
  europe_travel: { mode: "dark", deco: "", cap: "pill", elements: ["hook", "grid", "kinetic", "number", "list", "cta"] },
  places: { mode: "dark", deco: "", elements: ["hook", "frame", "grid", "kinetic", "cta"] },
  cooking: { mode: "solid", elements: ["hook", "kinetic", "list", "number", "cta"] },
  jobs_abroad: { mode: "light", chrome: true, elements: ["hook", "stat", "list", "locked", "cta"] },
  career: { mode: "light", chrome: true, elements: ["hook", "locked", "list", "compare", "cta"] },
  motivation: { mode: "dark", deco: "stars", cap: "", elements: ["hook", "quote", "kinetic", "frame", "cta"] },
  comedy: { mode: "solid", elements: ["hook", "frame", "kinetic", "cta"] },
  quiz: { mode: "dark", deco: "ribbons", elements: ["hook", "locked", "number", "cta"] },
  top_list: { mode: "dark", deco: "diagonal", elements: ["hook", "grid", "list", "locked", "cta"] },
  myth_fact: { mode: "light", elements: ["hook", "compare", "stat", "cta"] },
  day_in_life: { mode: "light", deco: "", cap: "pill", elements: ["hook", "frame", "grid", "kinetic", "cta"] },
  history: { mode: "dark", deco: "curve", elements: ["hook", "stat", "frame", "quote", "cta"] },
  science_facts: { mode: "dark", deco: "stars", elements: ["hook", "stat", "wave", "frame", "cta"] },
  language_tips: { mode: "light", elements: ["hook", "kinetic", "compare", "list", "cta"] },
  podcast: { deco: "stars", elements: ["hook", "wave", "quote", "cta"] },
};
const TRANS = ["wipe", "streak", "pixel"];
export function topicStyle(topic, topics = TOPICS) {
  const t = topicOf(topic), keys = Object.keys(topics || {});
  let i = keys.indexOf(topic);
  if (i < 0) i = [...String(topic)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 97;
  const hue = Math.round((i * 137.508 + 12) % 360);           // golden angle: neighbours never share a colour
  // accent: its own golden-angle sequence (offset start), so two topics rarely share a highlight colour either
  const accent = Math.round((i * 97.31 + 200) % 360);
  const gap = Math.abs(((accent - hue + 540) % 360) - 180); // keep the accent away from the background hue
  return { ...(FORMAT_STYLE[t.format] || FORMAT_STYLE.tips), ...(TOPIC_STYLE[topic] || {}), hue, accent: gap < 60 ? (accent + 150) % 360 : accent, transition: TRANS[i % 3] };
}

// text for the writers' prompts
export function proBrief(topic, title = "") {
  const p = playbookOf(topic);
  return `How the best creators in this niche make it on YouTube Shorts, TikTok and Instagram Reels (follow this recipe, in your own words):
- Hook: ${p.hook}
- Structure: ${p.beats}
- Pacing: ${p.pace}
- On-screen design: ${p.design}
- Shots: ${p.shots}
- Ending: ${p.cta}
- Scene elements this niche uses (choose from these scene types, in this spirit): ${(topicStyle(topic).elements || []).join(", ")}
- ${PLATFORM}${title ? `
STAY ON THE HEADLINE: every scene, the on-screen title, the hook, the footage and the caption must be about exactly ${JSON.stringify(String(title).slice(0, 120))}. Keep its promise (if it says 3 trips, show 3 trips; if it names a place or a price, use it). Do not drift to another subject of the same topic.` : ""}`;
}
