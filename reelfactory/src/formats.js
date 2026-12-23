// Video types beyond word reels. Each topic has a format (how the video is built) and rules for the AI.
// Formats: tips (3 numbered hacks), steps (how-to), explainer (rules/facts with sources), story (characters, cliffhanger),
// documentary (narrated true story/history), vocab (the original word-of-the-day reel, see packs.js).

export const TOPICS = {
  life_hacks: { label: "Life hacks", format: "tips", review: false,
    brief: "Everyday life hacks that save money, time or stress, useful for students and young workers in Bangladesh and abroad. Each hack must be safe, legal and actually work." },
  germany_life: { label: "Life & study in Germany", format: "tips", review: false,
    brief: "Practical tips for Bangladeshis living, studying or working in Germany: Anmeldung, bank, health insurance, housing, jobs, transport, culture, saving money. General and true; no fees or deadlines unless certain." },
  immigration: { label: "Immigration rules (checked by a person)", format: "explainer", review: true,
    brief: "Explain one German/EU immigration rule (student visa, work permits, Blue Card, Opportunity Card, family reunion, residence permits, working hours for students). Use only official sources, say which date the information is from, and tell viewers to check the official page or an advisor for their case. Never give individual legal advice." },
  tech_hacks: { label: "Tech & phone hacks", format: "steps", review: false,
    brief: "Useful phone, computer, AI-tool and internet hacks with clear steps. No hacking of other people's accounts, no piracy, nothing against a platform's rules." },
  documentary: { label: "Mini documentary", format: "documentary", review: false,
    brief: "A short true documentary: history, migration stories, inventions, places in Germany or Bangladesh, surprising facts. Only true, well-known facts; no invented quotes." },
  story: { label: "Story with characters", format: "story", review: false,
    brief: "A short story with recurring characters: রাফি (Rafi, Bangladeshi student who just moved to Germany), নুসরাত (Nusrat, his friend who has lived there for years), Frau Müller, Herr Weber. Real situations abroad, a small lesson, and a cliffhanger for the next part. Fiction, clearly a story." },
  vocab_de: { label: "German word of the day", format: "vocab", pack: "de", review: false, brief: "" },
  vocab_en: { label: "English/IELTS word of the day", format: "vocab", pack: "en", review: false, brief: "" },
};

export const FORMAT_RULES = {
  tips: "3 beats, each one hack: label like 'Hack 1', text = the hack in max 12 words, sub = why/how in max 12 words.",
  steps: "4-5 beats, each one step: label 'Step 1'..., text = the action in max 12 words, sub = where to tap/what you see, max 12 words.",
  explainer: "4-5 beats: what the rule is, who it applies to, the key condition/number, a common mistake, where to check. text max 14 words, sub max 12 words. Put the official source in sources.",
  story: "4-5 beats, each a moment of the story: label = place/time (e.g. 'Berlin, 7am'), text = what happens or a line of dialogue (max 16 words), sub = the line in the other language or a feeling (max 10 words). End on a cliffhanger.",
  documentary: "5 beats: label = year or place, text = one fact (max 16 words), sub = context (max 10 words). Narration (say) a bit longer and dramatic.",
};

export const topicOf = (id) => TOPICS[id] || TOPICS.life_hacks;

// Official sources the AI may use for immigration videos (searched live before writing).
export const OFFICIAL_DOMAINS = ["make-it-in-germany.com", "bamf.de", "auswaertiges-amt.de", "bundesregierung.de", "germany.info", "daad.de", "arbeitsagentur.de", "gesetze-im-internet.de", "dhaka.diplo.de"];

// Demo content (shown without an API key).
export const DEMO_VIDEOS = {
  life_hacks: { format: "tips", title: "3 hacks to save money every month", hook_style: "curiosity", hook_bn: "মাসে ৫০০০ টাকা বাঁচানোর ৩টা উপায়", hook_sub: "৩ নম্বরটা কেউ জানে না", emoji: "💸",
    beats: [
      { label: "Hack 1", text: "বেতন পেলেই আগে সঞ্চয়ের টাকা আলাদা করুন", sub: "যা বাকি থাকে, সেটাই খরচ করুন", say: "এক নম্বর: বেতন পেলেই আগে সঞ্চয়ের টাকা আলাদা করুন, তারপর বাকিটা খরচ করুন।", query: "saving money piggy bank" },
      { label: "Hack 2", text: "বাজারে যাওয়ার আগে তালিকা বানান", sub: "অপ্রয়োজনীয় কেনাকাটা কমে যায়", say: "দুই নম্বর: বাজারে যাওয়ার আগে তালিকা বানান। হঠাৎ কেনাকাটা অনেক কমে যাবে।", query: "grocery shopping list" },
      { label: "Hack 3", text: "সাবস্ক্রিপশন মাসে একবার চেক করুন", sub: "যা ব্যবহার করেন না, বাতিল করুন", say: "তিন নম্বর: মাসে একবার সব সাবস্ক্রিপশন চেক করুন, যেটা ব্যবহার করেন না বাতিল করুন।", query: "phone apps subscription" }],
    question_bn: "আপনার সেরা সঞ্চয়ের কৌশল কী?", cta_bn: "Follow · প্রতিদিন নতুন হ্যাক", caption: "মাসে টাকা বাঁচানোর ৩টা সহজ উপায় 💸\n3 easy ways to save money every month\nআপনার কৌশল কমেন্টে লিখুন!", hashtags: ["LifeHacks", "MoneyTips", "Bangladesh", "SaveMoney"], sources: [], review_note: "" },
  germany_life: { format: "tips", title: "First week in Germany: 3 must-dos", hook_style: "pov", hook_bn: "POV: জার্মানিতে আপনার প্রথম সপ্তাহ", hook_sub: "এই ৩টা কাজ আগে করুন", emoji: "🇩🇪",
    beats: [
      { label: "১", text: "Anmeldung: বাসার ঠিকানা রেজিস্টার করুন", sub: "Bürgeramt-এ আগে থেকে Termin নিন", say: "প্রথমে Anmeldung, মানে ঠিকানা রেজিস্ট্রেশন। Bürgeramt-এ আগে থেকে Termin নিন।", query: "city hall office germany" },
      { label: "২", text: "ব্যাংক অ্যাকাউন্ট খুলুন", sub: "অনেক অনলাইন ব্যাংকে ফ্রি অ্যাকাউন্ট আছে", say: "তারপর একটা ব্যাংক অ্যাকাউন্ট খুলুন। অনেক অনলাইন ব্যাংকে ফ্রি অ্যাকাউন্ট পাওয়া যায়।", query: "mobile banking app" },
      { label: "৩", text: "Deutschlandticket নিন", sub: "সারা দেশে লোকাল ট্রেন-বাস এক টিকিটে", say: "আর Deutschlandticket নিন, এক টিকিটে সারা দেশের লোকাল ট্রেন আর বাস।", query: "german train station" }],
    question_bn: "আপনার প্রথম সপ্তাহ কেমন ছিল?", cta_bn: "Follow · জার্মানি জীবনের টিপস", caption: "জার্মানিতে প্রথম সপ্তাহে যা করবেন 🇩🇪\nFirst week in Germany: 3 must-dos", hashtags: ["Germany", "StudyInGermany", "BangladeshiInGermany", "Deutschland"], sources: [], review_note: "" },
  immigration: { format: "explainer", title: "Student job hours in Germany", hook_style: "mistake", hook_bn: "স্টুডেন্টরা এই নিয়ম ভুল জানে", hook_sub: "ভুল করলে ভিসায় সমস্যা হতে পারে", emoji: "⚖️",
    beats: [
      { label: "নিয়ম", text: "নন-ইইউ স্টুডেন্টরা বছরে নির্দিষ্ট দিন কাজ করতে পারেন", sub: "সংখ্যা ও শর্ত অফিসিয়াল পেজে দেখুন", say: "জার্মানিতে নন-ইইউ স্টুডেন্টরা বছরে নির্দিষ্ট সংখ্যক দিন কাজ করতে পারেন। সঠিক সংখ্যা অফিসিয়াল পেজে দেখুন।", query: "student working part time cafe" },
      { label: "কারা", text: "স্টুডেন্ট রেসিডেন্স পারমিট যাদের আছে", sub: "ভাষা কোর্সে নিয়ম আলাদা হতে পারে", say: "এটা স্টুডেন্ট রেসিডেন্স পারমিটধারীদের জন্য। ভাষা কোর্সে থাকলে নিয়ম আলাদা হতে পারে।", query: "university students campus" },
      { label: "সাধারণ ভুল", text: "সীমার বেশি কাজ করা", sub: "পারমিটে সমস্যা হতে পারে", say: "সবচেয়ে বড় ভুল হলো সীমার বেশি কাজ করা, এতে পারমিটে সমস্যা হতে পারে।", query: "calendar planning work" },
      { label: "কোথায় দেখবেন", text: "make-it-in-germany.com ও আপনার Ausländerbehörde", sub: "নিজের ক্ষেত্রে পরামর্শ নিন", say: "নিজের ক্ষেত্রে নিশ্চিত হতে make it in germany ওয়েবসাইট দেখুন বা Ausländerbehörde-তে জিজ্ঞেস করুন।", query: "laptop reading website" }],
    question_bn: "আপনি কি এই নিয়ম জানতেন?", cta_bn: "Follow · সঠিক তথ্য, সহজ ভাষায়", caption: "জার্মানিতে স্টুডেন্টদের কাজের নিয়ম ⚖️\nNot legal advice: check the official page for your case.", hashtags: ["StudyInGermany", "GermanyVisa", "Bangladesh"],
    sources: [{ title: "Make it in Germany: working while studying", url: "https://www.make-it-in-germany.com" }], review_note: "Demo text: check the current numbers on the official page before posting." },
  tech_hacks: { format: "steps", title: "Translate any sign with your phone camera", hook_style: "challenge", hook_bn: "জার্মান না জেনেও সব পড়ুন", hook_sub: "৫ সেকেন্ডের ট্রিক", emoji: "📱",
    beats: [
      { label: "Step 1", text: "Google Translate অ্যাপ খুলুন", sub: "ফ্রি, Android ও iPhone-এ", say: "প্রথমে Google Translate অ্যাপ খুলুন।", query: "smartphone app opening" },
      { label: "Step 2", text: "Camera বাটনে চাপ দিন", sub: "ভাষা: German থেকে Bangla", say: "ক্যামেরা বাটনে চাপুন, ভাষা দিন জার্মান থেকে বাংলা।", query: "phone camera pointing" },
      { label: "Step 3", text: "লেখার দিকে ক্যামেরা ধরুন", sub: "লাইভ অনুবাদ দেখাবে", say: "লেখার দিকে ক্যামেরা ধরুন, সাথে সাথে অনুবাদ দেখাবে।", query: "street sign germany" },
      { label: "Step 4", text: "অফলাইনেও কাজ করে", sub: "আগে ভাষা ডাউনলোড করে রাখুন", say: "আগে ভাষা ডাউনলোড করে রাখলে ইন্টারনেট ছাড়াও কাজ করে।", query: "phone offline airplane mode" }],
    question_bn: "আর কোন ট্রিক জানতে চান?", cta_bn: "Follow · প্রতিদিন টেক হ্যাক", caption: "ক্যামেরা দিয়ে যেকোনো লেখা অনুবাদ 📱", hashtags: ["TechHacks", "GoogleTranslate", "PhoneTips"], sources: [], review_note: "" },
  documentary: { format: "documentary", title: "How the Berlin Wall fell in one night", hook_style: "story", hook_bn: "এক রাতে ভেঙে গেল একটা দেয়াল", hook_sub: "৯ নভেম্বর ১৯৮৯", emoji: "🧱",
    beats: [
      { label: "১৯৬১", text: "বার্লিন শহরের মাঝখানে দেয়াল তোলা হয়", sub: "পরিবারগুলো আলাদা হয়ে যায়", say: "উনিশশো একষট্টি সালে বার্লিন শহরের মাঝখানে একটা দেয়াল তোলা হয়। রাতারাতি পরিবারগুলো আলাদা হয়ে যায়।", query: "berlin wall history" },
      { label: "২৮ বছর", text: "দেয়ালটা দাঁড়িয়ে ছিল প্রায় ২৮ বছর", sub: "পূর্ব আর পশ্চিম আলাদা", say: "প্রায় আঠাশ বছর এই দেয়াল পূর্ব আর পশ্চিম বার্লিনকে আলাদা রেখেছিল।", query: "old city wall concrete" },
      { label: "৯ নভেম্বর ১৯৮৯", text: "এক ঘোষণায় হাজারো মানুষ সীমান্তে ছুটে যায়", sub: "রাতেই গেট খুলে দেওয়া হয়", say: "উনিশশো উননব্বইয়ের নয় নভেম্বর, এক ঘোষণার পর হাজারো মানুষ সীমান্তে ছুটে যায়, আর রাতেই গেট খুলে দেওয়া হয়।", query: "crowd celebration night" },
      { label: "১৯৯০", text: "পরের বছর জার্মানি আবার এক হয়", sub: "৩ অক্টোবর: ঐক্য দিবস", say: "পরের বছর তেসরা অক্টোবর জার্মানি আবার এক দেশ হয়।", query: "german flag reichstag" },
      { label: "আজ", text: "দেয়ালের কিছু অংশ এখনও দেখা যায়", sub: "East Side Gallery, Berlin", say: "আজও বার্লিনে দেয়ালের কিছু অংশ দাঁড়িয়ে আছে, যেমন ইস্ট সাইড গ্যালারি।", query: "east side gallery berlin" }],
    question_bn: "পরের পর্বে কোন ইতিহাস জানতে চান?", cta_bn: "Follow · ১ মিনিটের ইতিহাস", caption: "এক রাতে ভেঙে গেল বার্লিন দেয়াল 🧱", hashtags: ["History", "Berlin", "Documentary", "Germany"], sources: [{ title: "Bundesregierung: Fall of the Wall", url: "https://www.bundesregierung.de" }], review_note: "" },
  story: { format: "story", title: "Rafi's first day at the Ausländerbehörde (Part 1)", hook_style: "story", hook_bn: "রাফির প্রথম দিন, আর একটা বড় ভুল", hook_sub: "পর্ব ১", emoji: "🎬",
    beats: [
      { label: "বার্লিন, সকাল ৭টা", text: "রাফি লাইনে দাঁড়িয়ে, হাতে সব কাগজ", sub: "মনে হচ্ছে আজ সব ঠিক হবে", say: "বার্লিন, সকাল সাতটা। রাফি লাইনে দাঁড়িয়ে, হাতে সব কাগজ। মনে হচ্ছে আজ সব ঠিক হবে।", query: "people waiting queue office" },
      { label: "কাউন্টারে", text: "„Haben Sie einen Termin?“", sub: "আপনার কি অ্যাপয়েন্টমেন্ট আছে?", say: "কাউন্টারে অফিসার জিজ্ঞেস করলেন, হাবেন জি আইনেন টেরমিন? মানে, অ্যাপয়েন্টমেন্ট আছে?", query: "office counter clerk" },
      { label: "রাফি", text: "টেরমিন? সেটা আবার কী?", sub: "রাফির মুখ শুকিয়ে গেল", say: "রাফি অবাক, টেরমিন? সেটা আবার কী? তার মুখ শুকিয়ে গেল।", query: "confused young man" },
      { label: "নুসরাতের ফোন", text: "„জার্মানিতে Termin ছাড়া কিছুই হয় না!“", sub: "কিন্তু তখন অনেক দেরি…", say: "তখনই নুসরাতের ফোন। জার্মানিতে টেরমিন ছাড়া কিছুই হয় না! কিন্তু তখন অনেক দেরি হয়ে গেছে।", query: "phone call city street" }],
    question_bn: "রাফি এখন কী করবে? পর্ব ২-এ দেখুন", cta_bn: "Follow · পর্ব ২ আসছে", caption: "রাফির প্রথম দিন, পর্ব ১ 🎬\nRafi's first day at the Ausländerbehörde\nপর্ব ২ কবে চান?", hashtags: ["Story", "StudyInGermany", "Bangladeshi", "Series"], sources: [], review_note: "" },
};

// Demo 30-day plan ideas, rotated per topic.
export const DEMO_IDEAS = {
  life_hacks: ["3 hacks to save money every month", "Cook for a whole week in 2 hours", "Never lose your keys again", "Make your phone battery last all day"],
  germany_life: ["First week in Germany: 3 must-dos", "Find a room in Germany without scams", "Cheapest way to travel across Germany", "Grocery shopping in Germany on a budget"],
  immigration: ["Student job hours in Germany", "What is the Opportunity Card?", "Blue Card basics", "Extending your residence permit"],
  tech_hacks: ["Translate any sign with your phone camera", "Free AI tools for students", "Scan documents with your phone", "Stop apps tracking your location"],
  documentary: ["How the Berlin Wall fell in one night", "The first Bangladeshis in Germany", "Why German trains are punctual (or not)", "The story of the Autobahn"],
  story: ["Rafi's first day at the Ausländerbehörde (Part 1)", "Rafi finds a flat (Part 2)", "Rafi's first German exam (Part 3)", "Nusrat's secret job tip (Part 4)"],
  vocab_de: ["der Termin", "die Kündigung", "Danke schön"],
  vocab_en: ["significant", "nevertheless"],
};

// ---------------------------------------------------------------------------------------------
// Info-reel style ("overlay"): headline that stays, rows that build up, captions word by word, "Comment X" ending.
// Which layout suits which topic when the AI is free to choose.
export const STYLES = { mix: "Mix both styles", overlay: "Headline + list/table style", classic: "Animated cards style" };
export const LANGS = { bn: "বাংলা", en: "English", de: "Deutsch" };
export const LAYOUT_HINT = {
  tips: "stack (label = 'Hack 1', one cell with the short result) or card",
  steps: "ui (terminal/stat/caption cards showing the steps) or stack",
  explainer: "stack (a comparison table with columns) or card (a cream list)",
  story: "side (short callouts appearing one by one)",
  documentary: "stack with years as labels",
};
export const DISCLAIMER = { bn: "উদাহরণ · ফলাফল ভিন্ন হতে পারে", en: "Example · results vary by situation", de: "Beispiel · Ergebnisse können abweichen" };
export const NOT_ADVICE = { bn: "আইনি পরামর্শ নয় · অফিসিয়াল পেজ দেখুন", en: "Not legal advice · check the official page", de: "Keine Rechtsberatung · offizielle Seite prüfen" };

// Money, tax, salary, visa or law numbers on screen → a person must approve before posting.
const MONEY_EN = /[€$£৳§%]|\b(eur|euro|euros|usd|taka|tk|brutto|netto|gross|net|tax|taxes|steuer|steuern|salary|gehalt|lohn|visa|visum|blue ?card|permit|aufenthalt|law|gesetz|fee|fees|gebühr|rent|miete|loan|kredit|interest|zins|price|preis|cost|costs|kosten)\b/i;
const MONEY_BN = /(?<![\p{L}\p{M}])(টাকা|বেতন|কর|ট্যাক্স|ভিসা|আইন|ফি|ভাড়া|ইউরো|দাম|খরচ|ঋণ|সুদ)(?![\p{L}\p{M}])/u;
const MONEY = { test: (x) => MONEY_EN.test(x) || MONEY_BN.test(x) };
export function hasNumbers(v) {
  if (v.has_numbers) return true;
  const bits = [v.headline, v.title, v.hook_bn, v.hook_sub, ...(v.rows || []).flatMap((r) => [r.label, r.note, ...(r.cells || []).map((c) => c.text), ...(r.lines || [])]),
    ...(v.beats || []).flatMap((b) => [b.label, b.text, b.sub])].map((x) => String(x || ""));
  const digit = /[0-9০-৯]/, digits2 = /[0-9০-৯]{2,}/;
  return bits.some((x) => digit.test(x) && MONEY.test(x)) || (MONEY.test(bits.join(" ")) && bits.some((x) => digits2.test(x)));
}

export const OVERLAY_DEMOS = {
  life_hacks: { layout: "stack", title: "Where your €100 student budget really goes", headline: "Same €100. Very different month. 💸", headline_style: "dark", columns: [],
    rows: [
      { label: "Cooking at home 🍳", cells: [{ text: "-€60", tone: "good" }], note: "", say: "Cooking at home instead of eating out can save you around sixty euros.", kind: "caption", struck: false, lines: [] },
      { label: "Deutschlandticket 🚆", cells: [{ text: "-€40", tone: "good" }], note: "", say: "One monthly ticket instead of single tickets saves another forty.", kind: "caption", struck: false, lines: [] },
      { label: "Coffee to go ☕", cells: [{ text: "+€45", tone: "bad" }], note: "", say: "But a coffee to go every day quietly eats forty five euros.", kind: "caption", struck: false, lines: [] },
    ],
    hook_say: "Same hundred euros, very different month.", cta_keyword: "BUDGET", cta_say: "Comment budget and I'll send you my free budget sheet.", dm_text: "Here is the free budget sheet 👉 (add your link in ReelDesk)",
    question: "", disclaimer: "Example prices · your city may differ", has_numbers: true, broll: "student cooking kitchen",
    caption: "Small habits, big difference. Which one do you already do?", hashtags: ["studentlife", "germany", "budget", "moneytips"], sources: [], review_note: "Check that the example prices are realistic for your city." },
  germany_life: { layout: "card", title: "5 things to do in your first week in Germany", headline: "First week in Germany? Do these 5 things 🇩🇪", headline_style: "light", columns: [],
    rows: [
      { label: "Anmeldung", cells: [{ text: "register your address", tone: "plain" }], note: "Bürgeramt", say: "One: register your address at the Bürgeramt.", kind: "caption", struck: false, lines: [] },
      { label: "Bank account", cells: [{ text: "for rent and salary", tone: "plain" }], note: "", say: "Two: open a bank account for rent and salary.", kind: "caption", struck: false, lines: [] },
      { label: "Health insurance", cells: [{ text: "required", tone: "bad" }], note: "", say: "Three: sort out your health insurance. It is required.", kind: "caption", struck: false, lines: [] },
      { label: "SIM card", cells: [{ text: "bring your passport", tone: "plain" }], note: "", say: "Four: get a SIM card. Bring your passport.", kind: "caption", struck: false, lines: [] },
      { label: "Rundfunkbeitrag", cells: [{ text: "one per flat", tone: "good" }], note: "", say: "Five: the broadcasting fee is paid once per flat, not per person.", kind: "caption", struck: false, lines: [] },
    ],
    hook_say: "First week in Germany? Do these five things.", cta_keyword: "WEEK1", cta_say: "Comment week one and I'll send you the checklist.", dm_text: "Here is the first-week checklist 👉 (add your link in ReelDesk)",
    question: "", disclaimer: "", has_numbers: false, broll: "berlin street people",
    caption: "Save this for your first week. What surprised you most?", hashtags: ["germany", "studyingermany", "expat", "anmeldung"], sources: [], review_note: "" },
  immigration: { layout: "stack", title: "Student jobs in Germany: how many days?", headline: "Student in Germany? How much can you work? 🛑", headline_style: "dark", columns: ["📅", "ℹ️"],
    rows: [
      { label: "Full days", cells: [{ text: "140 / year", tone: "good" }, { text: "or 280 half days", tone: "plain" }], note: "", say: "Non-EU students may work one hundred forty full days or two hundred eighty half days per year.", kind: "caption", struck: false, lines: [] },
      { label: "HiWi job", cells: [{ text: "often extra", tone: "good" }, { text: "check rules", tone: "plain" }], note: "", say: "Student assistant jobs at the university are often handled differently. Check the rules.", kind: "caption", struck: false, lines: [] },
      { label: "Self-employed", cells: [{ text: "needs OK", tone: "bad" }, { text: "Ausländerbehörde", tone: "plain" }], note: "", say: "Freelance or self-employed work needs permission from the foreigners office first.", kind: "caption", struck: false, lines: [] },
    ],
    hook_say: "Student in Germany? Here is how much you can work.", cta_keyword: "WORK", cta_say: "Comment work and I'll send you the official page.", dm_text: "The official page: https://www.make-it-in-germany.com/en/study-vocational-training/studies-in-germany/work",
    question: "", disclaimer: "Not legal advice · check the official page for your case", has_numbers: true, broll: "student laptop library",
    caption: "Rules for non-EU students. Always check your own permit.", hashtags: ["studyingermany", "studentjob", "germany", "visa"],
    sources: [{ title: "Make it in Germany: working while studying", url: "https://www.make-it-in-germany.com/en/study-vocational-training/studies-in-germany/work" }], review_note: "Check the 140/280 days rule and the HiWi exception on the official page before posting." },
  tech_hacks: { layout: "ui", title: "Make 30 reels with one click", headline: "I stopped editing reels by hand 🤯", headline_style: "dark", columns: [],
    rows: [
      { label: "Editing by hand", cells: [{ text: "3 h", tone: "bad" }], note: "per video", say: "Editing one reel by hand used to take me three hours.", kind: "price", struck: true, emoji: "⏱️", lines: [] },
      { label: "reeldesk", cells: [], note: "", say: "Now I type the topics once.", kind: "terminal", struck: false, lines: ["plan --days 30", "30 ideas written", "videos rendered"] },
      { label: "Time per video", cells: [{ text: "5 min", tone: "good" }], note: "to check and approve", say: "And I only spend about five minutes checking each video.", kind: "stat", struck: false, lines: [] },
      { label: "Posted on schedule ✅", cells: [], note: "", say: "It posts on schedule.", kind: "stamp", struck: false, lines: [] },
    ],
    hook_say: "I stopped editing reels by hand.", cta_keyword: "TOOL", cta_say: "Comment tool and I'll show you how.", dm_text: "Here is how it works 👉 (add your link in ReelDesk)",
    question: "", disclaimer: "", has_numbers: false, broll: "",
    caption: "Work smarter, not longer. Want the setup?", hashtags: ["productivity", "ai", "contentcreator", "techtips"], sources: [], review_note: "" },
  documentary: { layout: "stack", title: "How Bangladeshis came to Germany", headline: "How Bangladeshis came to Germany 🇧🇩➡️🇩🇪", headline_style: "dark", columns: [],
    rows: [
      { label: "1970s", cells: [{ text: "first students", tone: "plain" }], note: "", say: "In the nineteen seventies, the first students arrived.", kind: "caption", struck: false, lines: [] },
      { label: "1990s", cells: [{ text: "small communities", tone: "plain" }], note: "", say: "In the nineties, small communities grew in big cities.", kind: "caption", struck: false, lines: [] },
      { label: "2010s", cells: [{ text: "English master's", tone: "good" }], note: "", say: "In the twenty tens, English-taught master's programmes brought many more.", kind: "caption", struck: false, lines: [] },
      { label: "Today", cells: [{ text: "skilled workers", tone: "good" }], note: "", say: "Today, skilled workers and nurses are joining them.", kind: "caption", struck: false, lines: [] },
    ],
    hook_say: "How did Bangladeshis come to Germany?", cta_keyword: "", cta_say: "When did your family move? Tell me in the comments.", dm_text: "",
    question: "When did you or your family move? 👇", disclaimer: "", has_numbers: false, broll: "old city germany train station",
    caption: "A short story of a growing community. When did you move?", hashtags: ["bangladesh", "germany", "history", "migration"], sources: [], review_note: "" },
  story: { layout: "side", title: "Rafi's first day at the Bürgeramt (Part 1)", headline: "My first day at the Bürgeramt 😅", headline_style: "light", columns: [],
    rows: [
      { label: "7:00 queue 🕖", cells: [], note: "", say: "Seven in the morning. The queue is already outside.", kind: "caption", struck: false, lines: [] },
      { label: "Wrong form 📄", cells: [], note: "", say: "My form was the wrong one.", kind: "caption", struck: false, lines: [] },
      { label: "Frau Müller helps 🙏", cells: [], note: "", say: "Then Frau Müller helped me fill it in.", kind: "caption", struck: false, lines: [] },
      { label: "But then… 😱", cells: [], note: "", say: "But then she asked for one more document.", kind: "caption", struck: false, lines: [] },
    ],
    hook_say: "My first day at the Bürgeramt.", cta_keyword: "PART2", cta_say: "Comment part two if you want to know what happened.", dm_text: "Part 2 is coming tomorrow 🙌",
    question: "", disclaimer: "Story · characters are fictional", has_numbers: false, broll: "city hall office waiting",
    caption: "Part 1. Has this happened to you?", hashtags: ["germany", "studentlife", "story", "buergeramt"], sources: [], review_note: "" },
};
