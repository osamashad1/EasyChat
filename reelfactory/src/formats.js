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

// More kinds of videos. [id, label, format, emoji, group, short line, brief, review?]
const MORE = [
  ["study_abroad", "Study abroad & scholarships", "explainer", "🎓", "Abroad & Germany", "Admission, scholarships, blocked account", "How to study abroad (especially Germany/EU): admission, uni-assist, blocked account, scholarships like DAAD, language requirements. Only official facts; tell viewers to check the university/official page.", true],
  ["jobs_abroad", "Jobs & student jobs abroad", "tips", "💼", "Abroad & Germany", "Minijob, Werkstudent, CV", "Finding student jobs and full-time jobs abroad: Minijob, Werkstudent, German CV, cover letters, job portals, interviews. Practical and true."],
  ["culture_shock", "Culture shock & daily life", "tips", "🤯", "Abroad & Germany", "Things that surprise newcomers", "Funny and useful differences between Bangladesh and Germany/Europe: Sunday closing, Pfand, punctuality, recycling, greetings. Respectful, never mocking a culture."],
  ["europe_travel", "Travel Europe on a budget", "tips", "✈️", "Abroad & Germany", "Cheap trips, tickets, hidden places", "Budget travel in Germany and Europe: cheap tickets, Deutschlandticket trips, hidden places, Schengen travel basics for residents. Prices only as examples."],
  ["places", "Places to visit", "documentary", "🏰", "Abroad & Germany", "Cities, nature, history spots", "Short tours of beautiful or interesting places in Germany, Europe or Bangladesh: what it is, why it is special, best time, how to get there."],
  ["money_tips", "Money & budgeting", "tips", "💶", "Money & career", "Save, budget, bank, avoid fees", "Personal money tips for students and young workers: budgeting, saving, bank accounts, sending money home cheaply, avoiding fees and scams. Not investment advice."],
  ["side_income", "Side income ideas (legal)", "tips", "💸", "Money & career", "Freelance, skills, online work", "Realistic, legal ways to earn extra money with skills (freelancing, tutoring, design, content). No get-rich-quick, no guaranteed income, remind visa holders to check their work rules."],
  ["career", "Career & CV tips", "tips", "📈", "Money & career", "CV, LinkedIn, interviews", "Career advice: CV and LinkedIn tips, interview answers, skills that get jobs, first-job mistakes."],
  ["business_ideas", "Small business ideas", "tips", "🏪", "Money & career", "Start small, low budget", "Low-budget small business ideas and how to start them step by step, for Bangladesh and abroad. Honest about effort and risk."],
  ["ai_tools", "AI tools & prompts", "steps", "🤖", "Tech & AI", "ChatGPT, Claude, free AI tools", "Useful AI tools and prompts for study, work and content, with clear steps. Only real tools and features; no claims you are not sure of."],
  ["apps_gadgets", "Apps & gadgets", "tips", "🔌", "Tech & AI", "Best apps, phone features", "Useful apps, phone settings and gadgets: what it does, who it is for, free or paid. Honest, no fake reviews."],
  ["websites", "Useful websites", "tips", "🌐", "Tech & AI", "Free sites to learn & earn", "Free and useful websites (learning, tools, jobs, study). Only real, well-known sites."],
  ["tech_news", "Tech news explained", "explainer", "📰", "Tech & AI", "New tech in simple words", "Explain a recent tech or AI development in simple words: what happened, why it matters, what it means for normal people. Only well-known facts.", true],
  ["study_tips", "Study tips", "tips", "📚", "Learning", "Exams, focus, memory", "Study and exam tips that work: focus, memory techniques, time planning, exam preparation."],
  ["language_tips", "Learn German / English", "tips", "🗣️", "Learning", "Phrases, grammar, mistakes", "Learning German or English: useful phrases, common mistakes, pronunciation, everyday conversations. Show the phrase and its meaning."],
  ["book_summary", "Book summaries", "documentary", "📖", "Learning", "Big ideas in 60 seconds", "Summaries of famous non-fiction books: the 3-5 big ideas and one action to take. No long quotes."],
  ["science_facts", "Science & amazing facts", "documentary", "🔬", "Learning", "Space, body, nature", "Amazing true science facts: space, the human body, nature, inventions. Only well-established facts."],
  ["history", "History stories", "documentary", "🏛️", "Learning", "Events, people, empires", "Short history stories: famous events, people, inventions, Bangladesh and European history. Only true facts, no invented quotes."],
  ["motivation", "Motivation & personal growth", "documentary", "🔥", "Stories & entertainment", "Mindset, habits, life lessons", "Personal growth and motivation: mindset, habits, discipline, life lessons, short real-life examples. Warm, honest, no fake quotes or fake stories presented as true."],
  ["comedy", "Comedy skits", "story", "😂", "Stories & entertainment", "Funny relatable moments", "Short funny skits about student and expat life, family calls from home, flatmates, German bureaucracy. Kind humour, no insults."],
  ["pov", "POV videos", "story", "👀", "Stories & entertainment", "'POV: you just arrived…'", "POV-style relatable moments (POV: your first winter in Germany, POV: mom calls during class). Short, emotional or funny."],
  ["day_in_life", "Day in my life", "story", "☀️", "Stories & entertainment", "A day with my own footage", "A day in the life of a student/worker abroad, told in moments from morning to night, made with the creator's own footage."],
  ["cartoon_story", "Cartoon story", "cartoon", "🧕", "Stories & entertainment", "Characters, dialogue, a twist", "A short cartoon story with drawn characters (family at home, students abroad, office, landlord, friends): a relatable situation, real dialogue, emotions, a twist or a warm ending, and a small lesson. Like viral Bangla cartoon reels. Original stories only."],
  ["myth_fact", "Myth vs fact", "tips", "❌", "Stories & entertainment", "What people get wrong", "Common myths and the true facts (about life abroad, money, health habits, tech). Each beat: the myth, then the fact."],
  ["quiz", "Quiz & challenge", "tips", "❓", "Stories & entertainment", "Guess the answer", "Quiz videos: a question, a short pause, then the answer. Viewers comment their guess. Facts must be true."],
  ["top_list", "Top 5 lists", "tips", "🏆", "Stories & entertainment", "Rankings people argue about", "Top 3/5 lists (cheapest cities, best free apps, places, foods). Clear ranking, one line why for each."],
  ["cooking", "Easy cooking & recipes", "steps", "🍳", "Life", "Cheap student meals", "Quick, cheap recipes for students abroad, Bangladeshi dishes with ingredients from German supermarkets. Clear steps."],
  ["productivity", "Productivity & habits", "tips", "⏰", "Life", "Routines, focus, planning", "Productivity: routines, planning, focus, apps, beating procrastination."],
  ["health_habits", "Healthy habits", "tips", "🥗", "Life", "Sleep, food, fitness basics", "General healthy habits: sleep, walking, simple food, mental health basics. No medical advice or cures; tell people to see a doctor for health problems."],
  ["family", "Family & relationships", "tips", "❤️", "Life", "Living far from family", "Staying close to family while abroad, friendships, respect, communication. Warm and respectful."],
  ["bangladesh", "Bangladesh culture & food", "documentary", "🇧🇩", "Life", "Festivals, food, places", "Bangladeshi culture, food, festivals, places and history, also shown to foreigners. Proud and true."],
  ["news", "News explained (checked)", "explainer", "🗞️", "Life", "Important news, simple words", "Explain one important recent news topic in simple, neutral words: what happened, who is affected, what to do. Neutral, only well-known facts.", true],
  ["product_promo", "My product / service", "tips", "🛍️", "For a business", "Show what you sell", "Promote the creator's own product or service: the problem, how it helps, proof, a clear offer. Use only facts from the creator's files; no fake reviews or prices."],
  ["customer_story", "Customer story", "story", "⭐", "For a business", "Before → after", "A customer success story told as before → problem → solution → result. Only real details the creator gives; otherwise keep it clearly as an example."],
  ["behind_scenes", "Behind the scenes", "story", "🎥", "For a business", "How it's made, the team", "Behind the scenes of the creator's work or business: how things are made, the team, a normal day."],
];
const GROUP = { life_hacks: "Life", germany_life: "Abroad & Germany", immigration: "Abroad & Germany", tech_hacks: "Tech & AI", documentary: "Learning", story: "Stories & entertainment", vocab_de: "Learning", vocab_en: "Learning" };
const EMOJI = { life_hacks: ["💡", "Save money, time, stress"], germany_life: ["🇩🇪", "Living & studying abroad"], immigration: ["⚖️", "Visa & permit rules, checked by you"], tech_hacks: ["📱", "Phone, PC & AI tricks"], documentary: ["🎞️", "True stories"], story: ["🎬", "Rafi & Nusrat series"], vocab_de: ["🔤", "One German word a day"], vocab_en: ["📝", "One English/IELTS word a day"] };
for (const [k, t] of Object.entries(TOPICS)) Object.assign(t, { group: GROUP[k], e: EMOJI[k][0], short: EMOJI[k][1] });
for (const [id, label, format, e, group, short, brief, review] of MORE) TOPICS[id] = { label, format, review: Boolean(review), brief, group, e, short };
export const GROUPS = ["Abroad & Germany", "Money & career", "Tech & AI", "Learning", "Stories & entertainment", "Life", "For a business", "My own types"];
export const FORMAT_NAMES = { tips: "Tips / list", steps: "Step by step", explainer: "Explainer (facts & rules)", story: "Story with characters", documentary: "Narrated documentary", cartoon: "Cartoon story (drawn characters)" };

// Types the owner writes themselves (kept in data/custom-topics.json, loaded by the server).
export const CUSTOM = {};
export const isTopic = (id) => Object.hasOwn(TOPICS, id) || Object.hasOwn(CUSTOM, id);
export const allTopics = () => ({ ...TOPICS, ...CUSTOM });
export const topicOf = (id) => (Object.hasOwn(TOPICS, id) && TOPICS[id]) || (Object.hasOwn(CUSTOM, id) && CUSTOM[id]) || TOPICS.life_hacks;
export function makeCustom(b = {}) {
  const label = String(b.label || "").trim().slice(0, 50);
  const brief = String(b.brief || "").trim().slice(0, 800);
  if (!label || brief.length < 10) throw new Error("Give the type a name and a sentence about what the videos should be.");
  return { label, brief, format: FORMAT_NAMES[b.format] ? b.format : "tips", review: Boolean(b.review), group: "My own types", e: [...String(b.e || "✍️")].slice(0, 2).join("") || "✍️", short: brief.slice(0, 40), custom: true };
}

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
export const STYLES = { mix: "Mix all styles", motion: "Motion graphics + my footage", cartoon: "Cartoon story (characters)", overlay: "Headline + list/table style", classic: "Animated cards style", carousel: "Carousel post (swipe slides)", image: "Single image post", long: "YouTube long video (8-15 min)" };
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

// Sample motion-graphics scripts (used without an AI key, and in tests).
export const MOTION_DEMOS = [
 { title: "first-week", lang: "bn", theme: "diagonal", scenes: [
  { type: "hook", tag: "Germany · Student life", lines: ["জার্মানিতে প্রথম সপ্তাহে", "এই ৫টা কাজ করুন"], hl: "৫টা কাজ", say: "জার্মানিতে আসার প্রথম সপ্তাহে এই পাঁচটা কাজ না করলে পরে অনেক ঝামেলা হবে।", footage: "city street people" },
  { type: "app", tag: "Step 1", title: "Anmeldung: ঠিকানা নিবন্ধন", hl: "Anmeldung", chip: "১৪ দিনের মধ্যে Bürgeramt-এ যান", say: "প্রথম কাজ, চৌদ্দ দিনের মধ্যে Bürgeramt এ গিয়ে ঠিকানা নিবন্ধন করুন।", footage: "city building" },
  { type: "list", title: "এরপর বাকি ৪টা কাজ", hl: "৪টা", items: ["ব্যাংক অ্যাকাউন্ট খুলুন", "হেলথ ইন্স্যুরেন্স ঠিক করুন", "SIM কার্ড নিন", "Deutschlandticket কিনুন"], say: "তারপর ব্যাংক অ্যাকাউন্ট, হেলথ ইন্স্যুরেন্স, সিম কার্ড আর ডয়েচল্যান্ড টিকিট।" },
  { type: "frame", tag: "Tip", badge: "!", title: "সব কাগজের কপি রাখুন", hl: "কপি", chip: "পাসপোর্ট · ভিসা · ভর্তির চিঠি", say: "আর সব কাগজের একটা করে কপি সবসময় সাথে রাখুন।" },
  { type: "cta", text: "পুরো চেকলিস্ট চাইলে কমেন্ট করুন", keyword: "WEEK1", sub: "ইনবক্সে পাঠিয়ে দেব ✅" } ] },
 { title: "monthly-cost", lang: "bn", theme: "pop", scenes: [
  { type: "hook", tag: "Duisburg · 2026", lines: ["জার্মানিতে স্টুডেন্টের", "মাসে আসলে কত খরচ?"], hl: "কত খরচ?", say: "জার্মানিতে একজন স্টুডেন্টের মাসে আসলে কত খরচ হয়? আমার হিসাবটা দেখুন।" },
  { type: "frame", badge: "1", sticker: "WG রুম", title: "সবচেয়ে বড় খরচ: ভাড়া", hl: "ভাড়া", chip: "শেয়ার করা রুম · প্রায় €420", say: "সবচেয়ে বড় খরচ রুম ভাড়া, শেয়ার করা রুমে প্রায় চারশো বিশ ইউরো।", footage: "house street" },
  { type: "compare", title: "টাকা বাঁচানোর উপায়", hl: "বাঁচানোর", left: { title: "বেশি খরচ", items: ["রোজ বাইরে খাওয়া", "সিঙ্গেল টিকিট"] }, right: { title: "কম খরচ", items: ["বাসায় রান্না", "Deutschlandticket"] }, say: "বাইরে না খেয়ে বাসায় রান্না করুন, আর সিঙ্গেল টিকিটের বদলে মাসিক টিকিট নিন।" },
  { type: "number", label: "মোট মাসিক খরচ · উদাহরণ", value: 950, prefix: "€", sub: "ভাড়া, খাবার, ইন্স্যুরেন্স, টিকিট", note: "উদাহরণ মাত্র · আপনার খরচ আলাদা হতে পারে", say: "সব মিলিয়ে মাসে প্রায় সাড়ে নয়শো ইউরো লাগে।" },
  { type: "cta", text: "আমার বাজেট শিট পেতে কমেন্ট করুন", keyword: "BUDGET", sub: "ফ্রি Google Sheet 📊" } ] },
 { title: "weekend", lang: "en", theme: "aurora", scenes: [
  { type: "hook", tag: "Weekend in Germany", lines: ["A perfect weekend", "for almost €0"], hl: "€0", say: "Here is how I spend a perfect weekend in Germany for almost nothing.", footage: "river sunset" },
  { type: "search", text: "Find free spots near", hl: "YOU", title: "Rhine promenade", items: ["Free · open all day", "Best light: 1 hour before sunset"], chip: "€0", say: "First, find the free spots near you. My favourite is the river promenade.", footage: "river walk" },
  { type: "windows", title: "3 free things on Sunday", hl: "free", items: ["Lake", "City events", "Cook-up"], say: "Sunday: the lake with friends, free city events, then cook together at home." },
  { type: "frame", tag: "Tip", sticker: "Saves €15", title: "Bring your own snacks", hl: "own snacks", say: "Bring your own snacks and drinks. It saves around fifteen euros a day." },
  { type: "cta", text: "Want my list of free spots? Comment", keyword: "FREE", sub: "I'll send it to you 📍" } ] },
];

// Demo cartoon stories (shown without an API key).
export const CARTOON_DEMOS = [
 { title: "মায়ের জমানো টাকা", lang: "bn", cast: [{ id: "ma", preset: "ma" }, { id: "rafi", preset: "rafi" }], scenes: [
  { type: "story", frame: "feed", title: "আপনার নিউজফিডে নিশ্চয়ই চোখে পড়েছে", hl: "নিউজফিডে", hl2: "চোখে পড়েছে", place: "room", chars: [{ id: "ma", pose: "phone", emotion: "worried" }], line: { who: "ma", text: "এত টাকা পাঠাস কেন রে? আমার তো কিছু লাগে না!" }, say: "এত টাকা পাঠাস কেন রে? আমার তো কিছু লাগে না!" },
  { type: "story", place: "flat", caption: "জার্মানি, রাত ১১টা", chars: [{ id: "rafi", pose: "phone", emotion: "happy" }], line: { who: "rafi", text: "মা, তুমি ভালো থাকলেই আমি ভালো থাকি।" }, say: "মা, তুমি ভালো থাকলেই আমি ভালো থাকি।" },
  { type: "story", place: "station", caption: "এক বছর পর", chars: [{ id: "rafi", pose: "think", emotion: "sad" }], line: { who: "rafi", text: "টিকিটের টাকা নেই... এবার ঈদে বাড়ি যাওয়া হবে না।", kind: "think" }, say: "টিকিটের টাকা নেই। এবার ঈদে বাড়ি যাওয়া হবে না।" },
  { type: "story", place: "room", chars: [{ id: "ma", pose: "wave", emotion: "happy" }], line: { who: "ma", text: "তোর পাঠানো সব টাকা জমিয়ে রেখেছি। টিকিট কেটে চলে আয়!", kind: "shout" }, say: "তোর পাঠানো সব টাকা জমিয়ে রেখেছি। টিকিট কেটে চলে আয়!" },
  { type: "story", place: "street", chars: [{ id: "rafi", pose: "wave", emotion: "laugh" }, { id: "ma", pose: "hips", emotion: "love" }], line: { who: "ma", text: "দেখলি? মা সব জানে।" }, say: "দেখলি? মা সব জানে।" },
  { type: "cta", text: "আপনার মা-ও কি এমন? কমেন্টে লিখুন", keyword: "", sub: "শেয়ার করুন মায়ের সাথে ❤️", say: "আপনার মা-ও কি এমন? কমেন্টে লিখুন, আর ভিডিওটা মাকে পাঠিয়ে দিন।" } ],
  story: { logline: "A son abroad sends money home but can't afford a ticket for Eid", twist: "Ma saved every euro for his ticket", lesson: "Parents save for us, not for themselves" } },
 { title: "বাড়িওয়ালীর চিঠি", lang: "bn", cast: [{ id: "rafi", preset: "rafi" }, { id: "frau_mueller", preset: "frau_mueller" }, { id: "bondhu", preset: "bondhu" }], scenes: [
  { type: "story", frame: "feed", title: "জার্মানিতে প্রথম চিঠি পেয়ে যা হলো", hl: "প্রথম চিঠি", hl2: "যা হলো", place: "flat", chars: [{ id: "rafi", pose: "think", emotion: "worried" }], line: { who: "rafi", text: "হলুদ খামে চিঠি... আমি কি কোনো ভুল করেছি?", kind: "think" }, say: "হলুদ খামে চিঠি... আমি কি কোনো ভুল করেছি?" },
  { type: "story", place: "street", chars: [{ id: "bondhu", pose: "point", emotion: "surprised" }, { id: "rafi", pose: "shrug", emotion: "worried" }], line: { who: "bondhu", text: "নিশ্চয়ই জরিমানা! এখনই বাড়িওয়ালীর কাছে যা।", kind: "shout" }, say: "নিশ্চয়ই জরিমানা! এখনই বাড়িওয়ালীর কাছে যা।" },
  { type: "story", place: "kitchen", caption: "পরের দিন সকালে", chars: [{ id: "rafi", pose: "stand", emotion: "worried" }, { id: "frau_mueller", pose: "hips", emotion: "neutral" }], line: { who: "rafi", text: "Entschuldigung! আমি সব টাকা দিয়ে দেবো!" }, say: "Entschuldigung! আমি সব টাকা দিয়ে দেবো!" },
  { type: "story", place: "kitchen", chars: [{ id: "frau_mueller", pose: "wave", emotion: "laugh" }, { id: "rafi", pose: "shrug", emotion: "surprised" }], line: { who: "frau_mueller", text: "Nein! এটা তো উঠানের পার্টির দাওয়াত!" }, say: "নাইন! এটা তো উঠানের পার্টির দাওয়াত!" },
  { type: "story", place: "park", chars: [{ id: "rafi", pose: "wave", emotion: "happy" }, { id: "frau_mueller", pose: "hips", emotion: "love" }], caption: "শিক্ষা: আগে চিঠিটা পড়ুন 😄", line: { who: "rafi", text: "এরপর থেকে আগে চিঠি পড়বো, তারপর ভয় পাবো!" }, say: "এরপর থেকে আগে চিঠি পড়বো, তারপর ভয় পাবো!" },
  { type: "cta", text: "আপনার প্রথম জার্মান চিঠির গল্প লিখুন", keyword: "", sub: "ফলো করুন আরও গল্পের জন্য", say: "আপনার প্রথম জার্মান চিঠির গল্পটা কমেন্টে লিখুন।" } ],
  story: { logline: "A new student panics over a yellow letter and rushes to apologise to his landlady", twist: "The letter is an invitation to the courtyard party", lesson: "Read the letter before you panic" } },
 { title: "বসের সামনে অনুবাদ", lang: "bn", cast: [{ id: "nusrat", preset: "nusrat" }, { id: "boss", preset: "boss" }, { id: "herr_weber", preset: "herr_weber" }], scenes: [
  { type: "story", frame: "feed", title: "এক শব্দের ভুলে চাকরি যাচ্ছিল প্রায়", hl: "এক শব্দের", hl2: "চাকরি", place: "office", chars: [{ id: "nusrat", pose: "stand", emotion: "neutral" }, { id: "boss", pose: "point", emotion: "angry" }], line: { who: "boss", text: "নুসরাত, মিটিংয়ে তুমি অনুবাদ করবে। ভুল হলে চলবে না!", kind: "shout" }, say: "নুসরাত, মিটিংয়ে তুমি অনুবাদ করবে। ভুল হলে চলবে না!" },
  { type: "story", place: "office", chars: [{ id: "herr_weber", pose: "stand", emotion: "happy" }, { id: "nusrat", pose: "think", emotion: "worried" }], line: { who: "herr_weber", text: "Das Angebot ist bekommen. Wir sind sehr zufrieden." }, say: "Das Angebot ist bekommen. Wir sind sehr zufrieden." },
  { type: "story", place: "office", chars: [{ id: "nusrat", pose: "think", emotion: "worried" }], line: { who: "nusrat", text: "Bekommen মানে পাওয়া... become না! ভুল করলে সব শেষ।", kind: "think" }, say: "বেকোমেন মানে পাওয়া, বিকাম না! ভুল করলে সব শেষ।" },
  { type: "story", place: "office", chars: [{ id: "nusrat", pose: "point", emotion: "happy" }, { id: "boss", pose: "stand", emotion: "surprised" }], line: { who: "nusrat", text: "উনি বলছেন, অফার পেয়েছেন আর খুব খুশি!" }, say: "উনি বলছেন, অফার পেয়েছেন আর খুব খুশি!" },
  { type: "story", place: "cafe", caption: "এক সপ্তাহ পর", chars: [{ id: "boss", pose: "wave", emotion: "laugh" }, { id: "nusrat", pose: "hips", emotion: "love" }], line: { who: "boss", text: "পরের মাস থেকে তুমিই টিমের জার্মান এক্সপার্ট!" }, say: "পরের মাস থেকে তুমিই টিমের জার্মান এক্সপার্ট!" },
  { type: "cta", text: "bekommen ≠ become · আর কোন শব্দে ভুল হয়?", keyword: "", sub: "সেভ করে রাখুন", say: "বেকোমেন মানে পাওয়া। আর কোন শব্দে আপনি ভুল করেন, কমেন্টে লিখুন।" } ],
  story: { logline: "A student translating in her first business meeting almost mistranslates one German word", twist: "She catches the false friend 'bekommen' just in time", lesson: "Watch out for false friends" } },
];
