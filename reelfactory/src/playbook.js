// How professional creators make each kind of video on YouTube Shorts, TikTok and Instagram Reels:
// the hook, the structure, the pacing, the on-screen design, the shots and the ending that the best
// accounts in that niche use. The writers follow it, and the design look comes from it.
// These are niche patterns (what works across many top accounts), never a copy of one creator.
import { topicOf } from "./formats.js";

// by format (every kind of video has one), then a few kinds get their own, sharper recipe
const BY_FORMAT = {
  tips: { look: "aurora", hook: "Promise one concrete result in the first line, with a number (\"3 ways…\", \"Save €60 a month…\")",
    beats: "hook → tip 1 (the strongest first) → tip 2 → tip 3 shown as a quick demo → recap in 1 line → ask which one they will try",
    pace: "a new visual every 1.5-2.5 s, each tip in one short sentence plus one proof (number, before/after, screen)",
    design: "big bold keyword captions (2-4 words), the number of the tip in a corner, one accent colour for the key word",
    shots: "hands doing the thing, close-ups of the result, phone screens, before/after", cta: "\"Save this for later\" + a question that is easy to answer in the comments" },
  steps: { look: "neon", hook: "Show the final result first, then \"here is how\" (result-first hook)",
    beats: "result → step 1 → step 2 → step 3 → common mistake to avoid → result again", pace: "one step per scene, screen recordings zoomed to the exact button",
    design: "step number badges (1/2/3), arrows and circles on the important button, short labels", shots: "screen recordings, phone in hand, close-ups of buttons",
    cta: "\"Follow for one tool a day\" + ask what they want explained next" },
  explainer: { look: "diagonal", hook: "A common wrong belief or a costly mistake (\"Most students get this rule wrong\")",
    beats: "hook → the rule in one simple sentence → who it applies to → the exact number/date (as of the month) → what to do now → official source on screen",
    pace: "calm and clear, one fact per scene, 2.5-3.5 s each so numbers can be read",
    design: "clean headline bar, facts as rows that stay on screen, green ✓ / red ✗ marks, the official source in small text",
    shots: "official buildings, documents, calendars, people at a desk; never fake documents", cta: "\"Check your own case on the official page\" + ask what they want explained next" },
  documentary: { look: "paper", hook: "A surprising true moment or date (\"In one night in 1989…\") said over the strongest image",
    beats: "cold open moment → background (when, where) → turning point → what happened next → why it matters today → open question",
    pace: "slower, cinematic: 3-4 s per shot, music swells on the turning point", design: "year/place labels like a film (small caps), maps and archive-style frames, minimal captions",
    shots: "places, maps, old photos style, slow pans", cta: "Ask what story they want next; invite a share with someone who loves history" },
  story: { look: "sunset", hook: "Drop into the middle of the conflict (\"7 am. The queue is already outside.\")",
    beats: "conflict in line 1 → stakes → it gets worse → twist → ending with a feeling or a lesson → cliffhanger for the next part",
    pace: "fast dialogue, each line a new shot, pause one beat before the twist", design: "speaker names or emoji next to lines, warm colours, captions word by word",
    shots: "POV shots, faces, reactions, the place of the story", cta: "\"Part 2 tomorrow — follow so you don't miss it\" + ask what they would have done" },
  vocab: { look: "paper", hook: "The word big on screen + where they will hear it this week", beats: "word → meaning → 2 real example sentences → a common mistake → quick quiz",
    pace: "slow enough to read and repeat", design: "the word in huge type, pronunciation under it, examples in two colours", shots: "everyday places where the word is used",
    cta: "Ask viewers to write a sentence with the word in the comments" },
  cartoon: { look: "pop", hook: "A relatable family/student moment in the first line, with a reaction face", beats: "set-up → conflict → escalation → twist → punchline or warm lesson",
    pace: "quick cuts between characters, punchline lands in the last 3 s", design: "bright flat colours, speech bubbles, big expressions", shots: "drawn characters in a home, office or street",
    cta: "\"Tag someone who does this\"" },
};
const BY_TOPIC = {
  money_tips: { look: "gold", hook: "A money number that hurts or surprises (\"Where your €100 really goes\")", design: "big € / ৳ numbers that count up, a simple bar or table, green for saved and red for wasted",
    shots: "receipts, wallet, supermarket shelves, banking app screens (no real account details)" },
  europe_travel: { look: "sunset", hook: "The place + the price in the first line (\"A day in Amsterdam for €25\")",
    beats: "hook over the best view → how to get there (ticket + price) → 3 spots → 1 food tip → total cost on screen → save for the trip",
    design: "price tags on screen, a small map pin with the place name, day/time labels", shots: "trains, platforms, wide views, street walking POV, food close-ups" },
  places: { look: "sunset", hook: "The most beautiful shot first + \"Most people skip this place\"", shots: "drone-style wide shots, walking POV, golden hour" },
  cooking: { look: "pop", hook: "The finished dish first + price per plate", beats: "finished dish → ingredients with prices → 3-5 fast steps → taste reaction → cost per portion",
    design: "ingredient labels with prices, step numbers, steam and sizzle close-ups", shots: "top-down cooking, close-ups of the pan, the plate at the end" },
  ai_tools: { look: "neon", hook: "\"This free tool does X in 10 seconds\" + show the result" }, tech_hacks: { look: "neon" }, apps_gadgets: { look: "neon" }, websites: { look: "neon" },
  tech_news: { look: "midnight", hook: "What happened in one line + why it matters to the viewer", design: "news-style headline bar, date label, 3 key points" },
  jobs_abroad: { look: "gold", hook: "A salary or hiring fact + a mistake that costs the job", shots: "office, laptop with CV, interview handshake" },
  career: { look: "gold" }, side_income: { look: "gold" }, business_ideas: { look: "gold" },
  motivation: { look: "midnight", hook: "A short hard truth in the first line", pace: "slower, one line per shot, music carries it", design: "one sentence on screen at a time, centred, white on dark" },
  comedy: { look: "pop", hook: "The awkward moment starts at second 0 — no intro", design: "big reaction captions, sound-effect moments" },
  pov: { look: "sunset", hook: "\"POV: …\" on screen at second 0" }, day_in_life: { look: "aurora", hook: "The time of day on screen + one surprising moment", design: "time stamps (07:00, 12:30…), soft captions" },
  myth_fact: { look: "diagonal", design: "MYTH in red ✗, FACT in green ✓, one per screen" }, quiz: { look: "neon", beats: "question → 3 options → 3-second countdown → answer → one-line why", design: "A/B/C options, a countdown timer" },
  top_list: { look: "midnight", beats: "hook → #5 → #4 → #3 → #2 → #1 (best saved for last) → ask what they would put at #1", design: "big rank numbers, one item per screen" },
  germany_life: { look: "diagonal" }, immigration: { look: "diagonal" }, study_abroad: { look: "diagonal" }, culture_shock: { look: "sunset", hook: "\"In Germany, this is normal…\" + the funniest difference" },
  product_promo: { look: "midnight", hook: "The customer's problem in their words", beats: "problem → product in use → 3 proof points → offer → clear call to action" },
  customer_story: { look: "midnight", beats: "before → problem → solution → result with a real number → how to get the same" },
};
const PLATFORM = "Best on all three: vertical 9:16, the key words in the centre safe area (away from the bottom 20% and the right edge), captions burned in for sound-off viewing, a loop-friendly last line on TikTok, a clear save/share reason on Instagram, and a strong first 3 seconds for YouTube Shorts.";

export function playbookOf(topic) {
  const t = topicOf(topic);
  return { ...(BY_FORMAT[t.format] || BY_FORMAT.tips), ...(BY_TOPIC[topic] || {}) };
}
export const playbookLook = (topic) => playbookOf(topic).look;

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
- ${PLATFORM}${title ? `
STAY ON THE HEADLINE: every scene, the on-screen title, the hook, the footage and the caption must be about exactly ${JSON.stringify(String(title).slice(0, 120))}. Keep its promise (if it says 3 trips, show 3 trips; if it names a place or a price, use it). Do not drift to another subject of the same topic.` : ""}`;
}
