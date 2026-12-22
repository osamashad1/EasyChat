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
