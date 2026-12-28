// Online demo: answers the dashboard's API calls inside the browser, so everything can be tried without a server.
// Data is kept in this browser only. Videos are pre-made samples from the real ReelDesk engine.
(() => {
  const D = window.DEMO_DATA, SC = window.DEMO_SCRIPTS || { overlay: {}, classic: {} }, KEY = "reeldesk-demo-v4";
  const now = () => Date.now();
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
  let S = load() || {
    users: [{ id: "u-owner", username: "demo", name: "Demo owner", role: "owner", password: "demo1234", created: new Date().toISOString() }],
    session: null,
    clients: [{ id: "c0demo0000000001", name: "Dhaka German Centre", pack: "de", topics: "visa interview, daily life in Germany", brand: { ...D.brand, cta: "Follow · প্রতিদিন একটি নতুন শব্দ", logo: "" }, used: [] }],
    batches: [], broll: {}, plans: [], social: {},
  };
  S.plans ||= []; S.social ||= {}; S.activity ||= {}; S.drive ||= {}; S.notify ||= {};
  const log = (cid, text, kind = "info") => { (S.activity[cid] ||= []).unshift({ at: new Date().toISOString(), kind, text }); S.activity[cid] = S.activity[cid].slice(0, 150); };
  const EN_VOICES = { "uk-f": "🇬🇧 British · female (Sonia)", "uk-m": "🇬🇧 British · male (Ryan)", "us-f": "🇺🇸 American · female (Ava)", "us-m": "🇺🇸 American · male (Andrew)", "in-f": "🇮🇳 Indian English · female (Neerja)", "in-m": "🇮🇳 Indian English · male (Prabhat)" };
  // Example files for the Drive page (the real server reads your actual folder)
  const DRIVE_SAMPLE = [
    ["Offers & prices 2026.gdoc", "doc", 5400], ["Student questions from Instagram.gsheet", "doc", 8800], ["My Germany notes.pdf", "doc", 23100],
    ["Reels ideas/Hooks that worked.docx", "doc", 3100], ["Duisburg street.mp4", "video"], ["Uni campus.mp4", "video"], ["Me at the Bürgeramt.jpg", "image"], ["old-backup.zip", "skip"]];
  const driveView = (cid) => {
    const k = S.drive[cid]; if (!k) return { link: "", status: "none", error: "", progress: "", syncedAt: "", mode: "api", files: [] };
    const v = JSON.parse(JSON.stringify(k));
    if (v.status === "syncing") {
      const n = Math.floor((now() - v.startAt) / 700);
      if (n >= DRIVE_SAMPLE.length) { Object.assign(k, { status: "ok", syncedAt: new Date().toISOString(), files: DRIVE_SAMPLE.map(([path, kind, chars], i) => ({ id: "f" + i, name: path.split("/").pop(), path, kind, state: kind === "skip" ? "skipped" : "ok", error: kind === "skip" ? "This kind of file isn't used" : "", chars: chars || 0, library: kind === "video" || kind === "image" ? "drive-" + i + ".mp4" : "" })) });
        log(cid, "Google Drive synced (demo example files): 4 documents for facts, 3 clips/photos for footage", "drive"); save(); return driveView(cid); }
      v.progress = `Reading ${n + 1} of ${DRIVE_SAMPLE.length}: ${DRIVE_SAMPLE[n][0]}`;
    }
    return v;
  };
  const driveOn = (cid) => S.drive[cid]?.status === "ok";
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  const recs = {}; // recording blob URLs (this tab only)
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const me = () => S.users.find((u) => u.id === S.session);
  const pub = (u) => ({ id: u.id, username: u.username, name: u.name, role: u.role, created: u.created });

  // Progress is computed from time, like a real job running on a server.
  function view(b) {
    const out = { ...b };
    if (b.status !== "running") return out;
    const writing = 2.5, per = 2.2;
    const t = (now() - b.startedAt) / 1000;
    if (t < writing) { out.progress = "AI is writing the scripts"; return out; }
    if (b.voice === "own" && !b.renderRequested) { out.status = "script"; out.progress = "Record your voice, then press Make videos"; return out; }
    const t2 = b.voice === "own" ? (now() - b.renderAt) / 1000 : t - writing;
    const done = Math.min(b.items.length, Math.floor(t2 / per));
    out.done = done;
    out.progress = `Making video ${Math.min(done + 1, b.items.length)} of ${b.items.length}`;
    if (done >= b.items.length) { out.status = "done"; out.progress = "Done"; out.done = b.items.length; }
    return out;
  }

  const DT = window.DEMO_TOPICS || { topics: {}, groups: [], formats: {} };
  const TOPICS = new Proxy({}, { get: (_, k) => DT.topics[k] || (S.custom || {})[k], has: (_, k) => k in DT.topics || k in (S.custom || {}) });
  const allTopics = () => ({ ...DT.topics, ...(S.custom || {}) });
  const IDEAS = {
    life_hacks: ["3 ways to save 5000 taka a month", "Where your €100 student budget really goes", "What a student in Germany really spends in a month"],
    germany_life: ["First week in Germany? Do these 5 things", "POV: your first week in Germany", "A perfect weekend in Germany for almost €0", "What a student in Germany really spends in a month"],
    immigration: ["Student in Germany? How much can you work?", "Students get this work rule wrong"],
    tech_hacks: ["Read everything without knowing German", "I stopped editing reels by hand"],
    documentary: ["A wall fell in one night: the Berlin Wall", "How Bangladeshis came to Germany"],
    story: ["Rafi's first day, and one big mistake (Part 1)", "My first day at the Bürgeramt (Part 1)"],
    vocab_de: ["der Termin", "die Kündigung", "Danke schön"], vocab_en: ["significant", "nevertheless"] };
  const ideasFor = (topic) => IDEAS[topic] || [1, 2, 3, 4].map((n) => `${(TOPICS[topic] || {}).label || "Video"}: idea ${n}`);
  const SAMPLE = { life_hacks: "life_hacks", germany_life: "germany_life", immigration: "immigration", tech_hacks: "tech_hacks", documentary: "documentary", story: "story", vocab_de: "vocab_de", vocab_en: "vocab_de" };
  const SAMPLE_TITLE = { life_hacks: "3 hacks to save money every month", germany_life: "First week in Germany: 3 must-dos", immigration: "Student job hours in Germany", tech_hacks: "Translate any sign with your phone camera", documentary: "How the Berlin Wall fell in one night", story: "Rafi's first day at the Ausländerbehörde (Part 1)" };
  const OV = { // info-reel style samples: keyword + private message, numbers → person checks first
    life_hacks: { kw: "BUDGET", dm: "Here is the free budget sheet 👉 (your link)", money: true, title: "Where your €100 student budget really goes" },
    germany_life: { kw: "WEEK1", dm: "Here is the first-week checklist 👉 (your link)", money: false, title: "First week in Germany? Do these 5 things" },
    immigration: { kw: "WORK", dm: "The official page: https://www.make-it-in-germany.com/en/study-vocational-training/studies-in-germany/work", money: true, title: "Student in Germany? How much can you work?" },
    tech_hacks: { kw: "TOOL", dm: "Here is how it works 👉 (your link)", money: false, title: "I stopped editing reels by hand" },
    documentary: { kw: "", dm: "", money: false, title: "How Bangladeshis came to Germany" },
    story: { kw: "PART2", dm: "Part 2 is coming tomorrow 🙌", money: false, title: "My first day at the Bürgeramt (Part 1)" },
  };
  const CATALOG = [
    { file: "ov_life_hacks.mp4", style: "overlay", topic: "life_hacks", ov: "life_hacks", title: "Where your €100 student budget really goes", kw: "budget money €100 month spend save cost student cooking ticket coffee" },
    { file: "ov_germany_life.mp4", style: "overlay", topic: "germany_life", ov: "germany_life", title: "First week in Germany? Do these 5 things", kw: "first week germany anmeldung bank insurance sim register arrive" },
    { file: "ov_immigration.mp4", style: "overlay", topic: "immigration", ov: "immigration", title: "Student in Germany? How much can you work?", kw: "work hours student job visa permit days rule immigration" },
    { file: "ov_tech_hacks.mp4", style: "overlay", topic: "tech_hacks", ov: "tech_hacks", title: "I stopped editing reels by hand", kw: "reels editing ai tool automation content video time" },
    { file: "ov_documentary.mp4", style: "overlay", topic: "documentary", ov: "documentary", title: "How Bangladeshis came to Germany", kw: "bangladeshi history migration came germany story community" },
    { file: "ov_story.mp4", style: "overlay", topic: "story", ov: "story", title: "My first day at the Bürgeramt (Part 1)", kw: "first day bürgeramt queue form story part office" },
    { file: "mo_first-week.mp4", style: "motion", topic: "germany_life", title: "First week in Germany: 5 things to do", kw: "first week germany arrive things do anmeldung bank" },
    { file: "mo_monthly-cost.mp4", style: "motion", topic: "life_hacks", title: "What a student in Germany really spends in a month", kw: "month cost spend money budget student rent food price living" },
    { file: "mo_weekend.mp4", style: "motion", topic: "germany_life", title: "A perfect weekend in Germany for almost €0", kw: "weekend free trip travel cheap park city lake fun €0 visit" },
    { file: "life_hacks.mp4", style: "classic", topic: "life_hacks", sc: "life_hacks", title: "3 ways to save 5000 taka a month", kw: "save money taka month ways salary saving list" },
    { file: "germany_life.mp4", style: "classic", topic: "germany_life", sc: "germany_life", title: "POV: your first week in Germany", kw: "pov first week germany anmeldung termin bank" },
    { file: "immigration.mp4", style: "classic", topic: "immigration", sc: "immigration", title: "Students get this work rule wrong", kw: "rule work student days visa permit wrong" },
    { file: "tech_hacks.mp4", style: "classic", topic: "tech_hacks", sc: "tech_hacks", title: "Read everything without knowing German", kw: "translate camera phone google sign read german app" },
    { file: "documentary.mp4", style: "classic", topic: "documentary", sc: "documentary", title: "A wall fell in one night: the Berlin Wall", kw: "berlin wall night 1989 history fell" },
    { file: "story.mp4", style: "classic", topic: "story", sc: "story", title: "Rafi's first day, and one big mistake (Part 1)", kw: "rafi first day mistake termin story part" },
    { file: "toon_story.mp4", style: "cartoon", topic: "story", title: "You have surely seen this on your newsfeed", kw: "cartoon story family newsfeed phone character" },
  ];
  const cwords = (x) => String(x || "").toLowerCase().split(/[^\p{L}\p{N}€]+/u).filter((w) => w.length > 2 && !["the", "and", "for", "your", "you", "how", "what", "with", "from", "this", "these"].includes(w)).map((w) => w.replace(/(ies|es|s)$/, ""));
  // the sample whose headline fits the idea best (same style first); `exact` = it is that very video
  function sampleFor(it) {
    const want = cwords(it.title), style = it.style === "classic" || it.style === "motion" || it.style === "overlay" || it.style === "cartoon" ? it.style : "motion";
    const score = (c) => { const have = new Set(cwords(`${c.title} ${c.kw}`)); return want.filter((w) => have.has(w)).length + (c.topic === it.topic ? 0.5 : 0); };
    const pool = CATALOG.filter((c) => c.style === style);
    const best = pool.map((c) => [score(c), c]).sort((a, b) => b[0] - a[0])[0][1];
    return { ...best, exact: best.title.toLowerCase() === String(it.title).toLowerCase() };
  }
  const MONEY = /[€$£৳%]|\b(euro|tax|salary|gross|net|rent|visa|fee|loan)\b|টাকা|বেতন/i;
  const styleFor = (style, topic, i) => (topic.startsWith("vocab") ? "classic" : (TOPICS[topic] || {}).format === "cartoon" ? "cartoon" : ["classic", "overlay", "motion", "cartoon", "carousel", "image", "long"].includes(style) ? style : ["motion", "overlay", "classic"][i % 3]);
  // ----- viral hooks (the same library as the real server; without AI the title is put into each pattern)
  const HOOK_INFO = { curiosity: ["Curiosity gap", "Opens a question the brain wants closed"], mistake: ["Common mistake", "Fear of doing it wrong"], number: ["Number list", "Promises a clear, short payoff"], myth: ["Myth vs fact", "Corrects what people believe"],
    pov: ["POV", "Puts the viewer in the scene"], question: ["Direct question", "Makes the viewer answer in their head"], warning: ["Warning", "Stops the thumb with risk"], regret: ["Regret", "Saves the viewer from your pain"], ranking: ["Ranking", "People want to see the order"],
    quiz: ["Quiz", "A challenge people want to win"], hot_take: ["Hot take", "Disagreement makes people comment"], steps: ["Steps", "Feels easy and doable"], unexpected: ["Unexpected", "Breaks the pattern"] };
  const HOOK_T = { curiosity: "{X}: nobody tells you this", mistake: "{X}: the mistake almost everyone makes", number: "{X}: 3 things that change everything", myth: "Myth or fact: {x}", pov: "POV: {x}", question: "{X}? Why does nobody talk about this",
    warning: "{X}? Watch this first", regret: "I wish I knew this earlier: {x}", ranking: "{X}, ranked from worst to best", quiz: "{X}: only 1 in 10 gets this right", hot_take: "Unpopular opinion: {x}", steps: "{X} in 3 easy steps", unexpected: "{X}. It's not what you think" };
  function hooksFor(it) {
    const X = String(it.title).replace(/[.?!]+$/, ""), x = X.charAt(0).toLowerCase() + X.slice(1);
    const ids = Object.keys(HOOK_T), seed = [...String(it.title)].reduce((a, c) => a + c.charCodeAt(0), 0);
    const pick = [0, 1, 2, 3, 4].map((k) => ids[(seed + k * 3) % ids.length]).filter((v, i, a) => a.indexOf(v) === i);
    if (!pick.includes("question")) pick.unshift("question"); // the demo brand learned that question hooks work best
    return pick.slice(0, 5).map((p, i) => ({ pattern: p, text: HOOK_T[p].replace("{X}", X).replace("{x}", x), total: Number((8.4 - i * 0.45 - (seed % 3) * 0.1).toFixed(2)), why: HOOK_INFO[p][1] }));
  }
  function giveHooks(it) {
    if (it.clip || it.fromLong !== undefined || String(it.topic).startsWith("vocab")) return;
    if (!it.hooks || it.hooksFor !== it.title) { it.hooks = hooksFor(it); it.hooksFor = it.title; }
    it.hook = (it.hookPick && (it.hooks.find((h) => h.text === it.hookPick) || { pattern: "own", text: it.hookPick, total: 0 })) || it.hooks[0];
  }
  // ----- a YouTube long video (sample script)
  const LONG_V = (title) => ({ titles: [title, `${title}: the honest guide`, `I wish I knew this earlier: ${title}`], title, thumb: { text: "DON'T DO THIS", hl: "DON'T", emoji: "😱" },
    hook: `${title}. In the next minutes I'll show you exactly how it works, the mistakes almost everyone makes, and what I would do today. Stay to the end: the last tip saves the most time.`,
    chapters: [["Why this matters", "Most people only think about it when it is already late. If you understand the basics now, you save time, money and stress later."],
      ["The basics in 2 minutes", "Know what you need before you go anywhere. Write it down. Check the official source, not a random comment."],
      ["The 3 big mistakes", "Waiting until the last week. Trusting old information. Doing it alone when someone could check it in five minutes."],
      ["Step by step", "Make a short list. Book the appointment early. Bring everything on your list. Keep a copy of every paper."],
      ["What I would do today", "I would ask for help earlier. Five minutes of someone else's experience can save you weeks."]].map(([t, s]) => ({ title: t, say: s, points: [] })),
    cta: "Start early, check the official source, keep copies. Subscribe, and watch the next video where I show my exact checklist." });
  const longLines = (v) => [v.hook, ...v.chapters.map((c) => c.say), v.cta];
  const FOOT = [{"name": "demo-river-evening.mp4", "tag": "river", "description": "calm river at sunset with trees", "source": "drive", "credit": "", "kind": "video", "from": "Demo footage 1.MOV", "seconds": 4, "portrait": true, "shot": 1, "shots": 1, "ai": {"good_for": ["nature", "weekend", "calm"], "quality": 4, "people": false, "has_text": false, "watermark": false, "mood": "calm"}}, {"name": "demo-city-night.mp4", "tag": "city", "description": "city skyline at night with lit windows", "source": "drive", "credit": "", "kind": "video", "from": "Demo footage 2.MOV", "seconds": 4, "portrait": true, "shot": 1, "shots": 1, "ai": {"good_for": ["city", "night", "Germany"], "quality": 4, "people": false, "has_text": false, "watermark": false, "mood": "calm"}}, {"name": "demo-train-station.mp4", "tag": "train", "description": "train platform with an arriving train", "source": "drive", "credit": "", "kind": "video", "from": "Demo footage 3.MOV", "seconds": 4, "portrait": true, "shot": 1, "shots": 1, "ai": {"good_for": ["travel", "train", "station"], "quality": 4, "people": false, "has_text": false, "watermark": false, "mood": "calm"}}, {"name": "demo-park-walk.mp4", "tag": "park", "description": "green park path on a sunny day", "source": "drive", "credit": "", "kind": "video", "from": "Demo footage 4.MOV", "seconds": 4, "portrait": true, "shot": 1, "shots": 1, "ai": {"good_for": ["weekend", "walk", "nature"], "quality": 4, "people": false, "has_text": false, "watermark": false, "mood": "calm"}}, {"name": "demo-desk-study.mp4", "tag": "desk", "description": "student desk with laptop and notes", "source": "drive", "credit": "", "kind": "video", "from": "Demo footage 5.MOV", "seconds": 4, "portrait": true, "shot": 1, "shots": 1, "ai": {"good_for": ["study", "university", "work"], "quality": 4, "people": false, "has_text": false, "watermark": false, "mood": "calm"}}, {"name": "demo-market-street.mp4", "tag": "market", "description": "old town street with market stalls", "source": "drive", "credit": "", "kind": "video", "from": "Demo footage 6.MOV", "seconds": 4, "portrait": true, "shot": 1, "shots": 1, "ai": {"good_for": ["shopping", "food", "city"], "quality": 4, "people": false, "has_text": false, "watermark": false, "mood": "calm"}}, {"name": "demo-snow-street.mp4", "tag": "winter", "description": "snowy street with lamps in winter", "source": "drive", "credit": "", "kind": "video", "from": "Demo footage 7.MOV", "seconds": 4, "portrait": true, "shot": 1, "shots": 1, "ai": {"good_for": ["winter", "cold", "Germany"], "quality": 4, "people": false, "has_text": false, "watermark": false, "mood": "calm"}}, {"name": "demo-office-paper.mp4", "tag": "documents", "description": "documents and a pen on a table", "source": "drive", "credit": "", "kind": "video", "from": "Demo footage 8.MOV", "seconds": 4, "portrait": true, "shot": 1, "shots": 1, "ai": {"good_for": ["bureaucracy", "forms", "bank", "visa"], "quality": 4, "people": false, "has_text": false, "watermark": false, "mood": "calm"}}];
  const shotsFor = (it) => { const k = [...String(it.title)].reduce((a, c) => a + c.charCodeAt(0), 0); return [0, 1, 2, 3, 4, 5].map((i) => FOOT[(k + i * 3) % FOOT.length].name); };
  function finishItem(it, pl) {
    giveHooks(it);
    if (["motion", "overlay", "classic"].includes(it.style) && !it.voice) {
      const h = [...String(it.title)].reduce((a, ch) => a + ch.charCodeAt(0), 0), first = 6.4 + (h % 12) / 10, best = Math.min(9.3, first + 1.6 + (h % 5) / 10);
      it.review = { score: Number(best.toFixed(1)), parts: { hook: 9, readability: 9, design: 8, headline_match: 9, pacing: 8 }, issues: ["Keep the last line shorter so it fits on one row"],
        rounds: [{ round: 0, score: Number(first.toFixed(1)) }, { round: 1, score: Number(best.toFixed(1)) }], at: new Date().toISOString(), demo: true };
    }
    if (!["carousel", "image", "long"].includes(it.style) && !it.clip) { it.shots = shotsFor(it); for (const [i, n] of Object.entries(it.shotFix || {})) it.shots[i] = n; it.footage = it.shots.map((name, part) => ({ part, name })); }
    if (it.style === "carousel" || it.style === "image") {
      it.qa = { ok: true, issues: [], fixed: [], seconds: 16 };
      it.file = "carousel.mp4"; it.images = it.style === "image" ? ["car_3.jpg"] : [1, 2, 3, 4, 5, 6].map((k) => `car_${k}.jpg`);
      it.video = { title: it.title, style: it.style, has_numbers: false, review_note: "" };
      it.script = ["Cover: " + (it.hook?.text || it.title), "Start with the basics", "Bring these with you: passport, proof of address, phone number", "Do this, not that", "Small steps every day beat one big push.", "Want the full checklist? Comment LIST"];
      if (it.style === "carousel" && !it.dm) it.dm = { keyword: "LIST", text: "Here is the checklist you asked for ✅" };
      it.caption = `${it.hook?.text || it.title}\n\nSwipe → for all the steps. Which one did you not know? 👇\n\n#germany #students #tips`;
      it.state = "ready"; return;
    }
    if (it.style === "long") {
      const v = it.draft?.v || LONG_V(it.title);
      it.draft = { kind: "long", v }; it.script = longLines(v);
      it.qa = { ok: true, issues: [], fixed: [], seconds: it.longRec ? 562 : 618 };
      it.file = "long.mp4"; it.thumb = "long-thumb.jpg";
      const at = it.longRec ? [24, 121, 236, 352, 470] : [27, 133, 258, 384, 512];
      it.chapters = v.chapters.map((c, i) => ({ title: c.title, at: at[i] }));
      const mm = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      it.video = { title: v.title, titles: v.titles, style: "long", has_numbers: false, review_note: "" };
      it.caption = `${v.title}. The basics, the 3 big mistakes and a step-by-step plan.\n\nChapters:\n0:00 Intro\n${it.chapters.map((c) => `${mm(c.at)} ${c.title}`).join("\n")}\n\n#germany #guide #students`;
      if (pl && !pl.items.some((x) => x.fromLong === it.n)) {
        ["3 mistakes almost everyone makes", "Step by step in 30 seconds", "What I would do differently"].forEach((t, k) => {
          const d = new Date(it.date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + k + 1);
          pl.items.push({ n: pl.items.length, fromLong: it.n, date: d.toISOString().slice(0, 10), time: it.time, topic: it.topic, title: t, angle: `Short from day ${it.n + 1}`, state: "ready", style: "overlay", posts: {},
            file: "long_short.mp4", video: { title: t, style: "short", has_numbers: false, review_note: "" }, caption: `${t}\n\n▶ Full video on our channel: ${v.title}`, qa: { ok: true, issues: [], fixed: [], seconds: 21 }, script: [] });
        });
      }
      it.state = "ready"; return;
    }
    it.qa = { ok: true, issues: [], fixed: [], seconds: it.voice ? Math.max(12, Math.round(it.voice.seconds + 2)) : 28 };
    if (pl && driveOn(pl.client) && !it.clip && it.n % 2 === 0) it.sources = ["Offers & prices 2026.gdoc", "My Germany notes.pdf"].slice(0, 1 + (it.n % 4 ? 1 : 0));
    if (!it.clip && !it.script) it.script = scriptFor(it);
    it.caption ||= `${it.title}\n\n#germany #students #bangladesh`;
    if (it.clip) {
      const money = MONEY.test(it.clipText || "") && /\d/.test(it.clipText || "");
      it.file = "own_clip.mp4"; it.video = { title: it.title === "My own video" ? "My screen recording, edited by AI" : it.title, has_numbers: money, style: "overlay",
        review_note: money ? "Demo: your clip mentions money numbers. Check them, then approve." : "" };
      it.state = money ? "needs_review" : "ready"; it.stt = it.clipText ? "typed" : "azure";
      const kw = ((it.clipText || "").match(/comment\s+["“]?([A-Za-z0-9]{2,16})/i) || [])[1];
      if (kw && !it.dm) it.dm = { keyword: kw.toUpperCase(), text: "Thanks for your comment! Here is the link: (add it here)" };
      return;
    }
    const base = OV[it.topic] ? it.topic : ["life_hacks", "germany_life", "tech_hacks", "documentary", "story"][[...String(it.topic)].reduce((a, c) => a + c.charCodeAt(0), 0) % 5];
    const o = OV[base];
    // the demo can't make a new video in the browser: it shows the sample video that fits the idea best,
    // with that video's real headline, and says so when it isn't exactly the idea
    const smp = sampleFor(it);
    it.demoSample = smp.exact ? "" : `Demo: this is the closest sample video (“${smp.title}”). On your own server ReelDesk makes a new video for exactly “${it.title}”.`;
    if (!it.ownCaption && (!it.caption || it.captionFor !== smp.file)) { it.caption = `${smp.title}\n\nSave this and share it with a friend who needs it. Follow for more 👇\n\n#germany #students #bangladesh`; it.captionFor = smp.file; }
    if (smp.sc && SC.classic[smp.sc]) it.script = SC.classic[smp.sc].slice(); else if (smp.ov && SC.overlay[smp.ov]) it.script = SC.overlay[smp.ov].slice();
    if (it.style === "cartoon") {
      it.file = smp.file;
      it.video = { title: smp.title, style: "cartoon", has_numbers: false, review_note: "" };
      it.state = "ready"; return;
    }
    if (it.style === "motion") {
      it.file = smp.file;
      it.video = { title: smp.title, style: "motion", has_numbers: false, review_note: TOPICS[it.topic]?.review ? "Demo: check the facts before posting." : "" };
      if (o?.kw && !it.dm) it.dm = { keyword: o.kw, text: o.dm };
      it.state = TOPICS[it.topic]?.review ? "needs_review" : "ready";
      return;
    }
    if (it.style === "overlay") {
      const o = OV[smp.ov];
      it.file = smp.file;
      it.video = { title: o.title, has_numbers: o.money, style: "overlay", review_note: o.money || TOPICS[it.topic]?.review ? "Demo: check every number and rule against the official page before posting." : "",
        sources: it.topic === "immigration" ? [{ title: "Make it in Germany: working while studying", url: "https://www.make-it-in-germany.com/en/study-vocational-training/studies-in-germany/work" }] : [] };
      if (o.kw && !it.dm) it.dm = { keyword: o.kw, text: o.dm };
      it.state = o.money || TOPICS[it.topic]?.review ? "needs_review" : "ready";
      return;
    }
    it.file = smp.file;
    const money = smp.topic === "life_hacks";
    it.video = { title: smp.title, has_numbers: money, review_note: TOPICS[it.topic]?.review || money ? "Demo: check the current rules and numbers on the official page, then approve." : "" };
    it.state = TOPICS[it.topic]?.review || money ? "needs_review" : "ready";
  }
  // the kind of video an idea is about (the real server asks the AI; the demo matches words)
  const GUESS = { europe_travel: "travel trip trips weekend train ticket holiday visit tour", money_tips: "money budget save saving spend spends cost costs price euro € taka rent month",
    cooking: "cook cooking recipe food meal biryani dish", ai_tools: "ai chatgpt claude prompt tool tools", tech_hacks: "phone app translate camera laptop", immigration: "visa permit blue card residence",
    jobs_abroad: "job jobs werkstudent minijob cv interview salary", germany_life: "germany german anmeldung bürgeramt flat room duisburg berlin first week", documentary: "history wall story true came",
    story: "rafi nusrat part", study_abroad: "university admission scholarship blocked" };
  function guessTopic(idea) {
    const w = String(idea).toLowerCase().split(/[^\p{L}\p{N}€]+/u);
    let best = null, n = 0;
    for (const [k, words] of Object.entries(GUESS)) { if (!TOPICS[k]) continue; const set = new Set(words.split(" ")); const s = w.filter((x) => set.has(x)).length; if (s > n) { best = k; n = s; } }
    return best;
  }
  const SUGGEST = [
    { topic: "europe_travel", title: "3 cheap weekend trips from Duisburg", angle: "Under €20 each with the Deutschlandticket", style: "motion", why: "Fits your own footage" },
    { topic: "money_tips", title: "Where your €100 student budget really goes", angle: "A real month, line by line", style: "overlay", why: "This kind did best on your page" },
    { topic: "germany_life", title: "First week in Germany? Do these 5 things", angle: "Anmeldung, bank, insurance, SIM, ticket", style: "overlay", why: "From your Google Drive notes and your kinds of videos" },
    { topic: "germany_life", title: "A perfect weekend in Germany for almost €0", angle: "Parks, free museums, lakes", style: "motion", why: "Fits your own footage" },
    { topic: "immigration", title: "Student in Germany? How much can you work?", angle: "140 full / 280 half days, as of this month", style: "overlay", why: "Fits your kinds of videos" },
    { topic: "tech_hacks", title: "Read everything without knowing German", angle: "Google Translate camera in 3 taps", style: "classic", why: "Fits your kinds of videos" },
    { topic: "life_hacks", title: "What a student in Germany really spends in a month", angle: "Rent, food, ticket, phone", style: "motion", why: "This kind did best on your page" },
    { topic: "documentary", title: "How Bangladeshis came to Germany", angle: "From the 1970s to today", style: "overlay", why: "Fits your kinds of videos" },
    { topic: "story", title: "Rafi's first day, and one big mistake (Part 1)", angle: "No Termin at the office", style: "classic", why: "Fits your kinds of videos" },
    { topic: "life_hacks", title: "3 ways to save 5000 taka a month", angle: "Save first, list before shopping, cook at home", style: "classic", why: "This kind did best on your page" },
    { topic: "cooking", title: "Biryani for 4 with German supermarket rice", angle: "€2.50 a plate", style: "motion", why: "Fits your kinds of videos" },
    { topic: "jobs_abroad", title: "Werkstudent interview: 3 questions they always ask", angle: "With answers that work", style: "overlay", why: "Fits your kinds of videos" },
  ];
  function quickAdd(cid, b) {
      const idea = String(b.idea || "").trim();
      if (idea.length < 3) return { error: "Write what the video is about" };
      const c = S.clients.find((x) => x.id === cid), topic = TOPICS[b.topic] ? b.topic : guessTopic(idea) || "life_hacks";
      let pl = S.plans.find((x) => x.client === cid && x.quick);
      const today = new Date().toISOString().slice(0, 10);
      if (!pl) { pl = { id: rid(), client: cid, created: new Date().toISOString(), by: (me() || {}).username || "demo", quick: true, status: "scheduled", progress: "Quick videos: made one by one", topics: ["life_hacks"], days: 0, start: today, time: "19:00", platforms: [], lang: "bn", style: "motion", dm: true, voice: "ai", background: "auto", items: [] }; S.plans.unshift(pl); }
      const style = ["motion", "overlay", "classic", "cartoon", "carousel", "image", "long"].includes(b.style) ? b.style : "motion";
      const it = { n: pl.items.length, date: b.date || today, time: pl.time, topic, title: idea.slice(0, 90), angle: "", state: "writing", posts: {}, style, quick: true, clipAt: now(), ...(Array.isArray(b.clips) && b.clips.length ? { useClips: b.clips } : {}) };
      pl.items.push(it); pl.days = pl.items.length; if (!pl.topics.includes(topic)) pl.topics.push(topic); log(cid, `${b.fromIdeas ? "💡 Approved idea" : "⚡ Quick video"}: "${it.title}"`, "make"); save();
    return { pl, it };
  }
  function scriptFor(it) {
    const list = (it.style === "overlay" ? SC.overlay[it.topic] : SC.classic[it.topic]) || SC.overlay[it.topic] || [it.title, "Here is what you need to know.", "Save this video and share it with a friend.", "Comment your question below."];
    return list.slice();
  }
  const keepState = (it) => (it.approvedAt || !(it.video?.has_numbers || TOPICS[it.topic]?.review) ? "ready" : "needs_review");
  // Plans progress with time, like the real server: planning ~2.5 s, then ~1.5 s per video.
  function planView(pl) {
    const v = JSON.parse(JSON.stringify(pl));
    if (v.status === "planning") { if (now() - v.plannedAt > 2500) { v.status = "review-ideas"; v.progress = "Check the ideas, then press Make all videos"; } else v.progress = "AI is planning the month"; }
    if (v.status === "making") {
      const k = Math.floor((now() - v.makeAt) / 1500);
      (v.queue || []).forEach((n, j) => {
        const it = v.items[n];
        if (j < k) { finishItem(it, v); return; }
        if (false) { it.file = SAMPLE[it.topic] + ".mp4"; it.video = { title: SAMPLE_TITLE[it.topic] ? `${it.title}` : it.title, review_note: TOPICS[it.topic]?.review ? "Demo: check the current rules and numbers on the official page before posting." : "", sources: TOPICS[it.topic]?.review ? [{ title: "Make it in Germany", url: "https://www.make-it-in-germany.com" }] : [] }; it.state = TOPICS[it.topic]?.review ? "needs_review" : "ready"; }
        else if (j === k) it.state = "making";
      });
      v.progress = k < v.queue.length ? `Making video ${k + 1} of ${v.queue.length} (demo: shows a sample video for each kind)` : "Ready: turn on automatic posting or download";
      if (k >= v.queue.length) v.status = "scheduled";
    }
    for (const it of v.items) if (it.clipAt && (it.state === "writing" || it.state === "making")) {
      const t = now() - it.clipAt;
      if (t > 6000) { finishItem(it, v); } else it.state = t > 2500 ? "making" : "writing";
    }
    for (const it of v.items) {
      if (it.scriptAt && it.state === "writing") { if (now() - it.scriptAt > 2000) { it.script = scriptFor(it); it.state = it.file ? keepState(it) : "script"; } }
      if (it.remakeAt && it.state === "making") { if (now() - it.remakeAt > 4000) { if (!it.file) finishItem(it, v); else it.state = keepState(it); it.qa = { ok: true, issues: [], fixed: [], seconds: it.voice ? Math.max(12, Math.round(it.voice.seconds + 2)) : 28 }; } }
    }
    if (v.status === "scheduled") v.progress = v.auto ? "Posting automatically on each day" : "Ready: turn on automatic posting or download";
    return v;
  }

  async function handle(method, url, body) {
    const u = new URL(url, location.href), p = u.pathname;
    const body_ = () => (typeof body === "string" ? JSON.parse(body || "{}") : {});
    if (p === "/api/login" && method === "POST") {
      const { username, password } = body_();
      const user = S.users.find((x) => x.username === String(username || "").trim().toLowerCase() && x.password === password);
      if (!user) return json({ error: "Wrong username or password (demo: demo / demo1234)" }, 401);
      S.session = user.id; save(); return json(pub(user));
    }
    if (p === "/api/logout") { S.session = null; save(); return json({ ok: true }); }
    const user = me();
    if (!user) return json({ error: "login required" }, 401);
    const m = (re) => p.match(re);
    let r;
    if (p === "/api/topics" && method === "POST") {
      const b = body_(), label = String(b.label || "").trim().slice(0, 50), brief = String(b.brief || "").trim().slice(0, 800);
      if (!label || brief.length < 10) return json({ error: "Give the type a name and a sentence about what the videos should be." }, 400);
      const id = "my_" + Math.random().toString(16).slice(2, 10);
      (S.custom ||= {})[id] = { label, brief, format: DT.formats[b.format] ? b.format : "tips", review: !!b.review, group: "My own types", e: [...String(b.e || "✍️")].slice(0, 2).join("") || "✍️", short: brief.slice(0, 40), custom: true };
      save(); return json({ id, ...S.custom[id] });
    }
    if ((r = m(/^\/api\/topics\/([^/]+)$/)) && method === "DELETE") { if (S.custom) delete S.custom[r[1]]; save(); return json({ ok: true }); }
    if ((r = m(/^\/api\/clients\/([^/]+)\/broll\/scan$/))) return method === "POST" ? json({ error: "Demo: on your own server the AI looks at every clip (needs the Anthropic key)" }, 400) : json({ state: "idle" });
    if (p === "/api/keys") {
      if (method !== "GET") return json({ error: "Demo: keys are pasted on your own ReelDesk server (Settings → Keys & voices there)" }, 400);
      const K = [["ANTHROPIC_API_KEY", "Anthropic (Claude) – AI writer, footage detection", "ai", 1], ["ELEVENLABS_API_KEY", "ElevenLabs – most natural voices, your own cloned voice", "voice"], ["ELEVENLABS_VOICE", "ElevenLabs default voice ID (optional, e.g. your clone)", "voice"], ["AZURE_SPEECH_KEY", "Azure Speech key – Bangla neural voices, speech-to-text", "voice"], ["PEXELS_API_KEY", "Pexels – free stock footage", "footage"], ["GOOGLE_API_KEY", "Google API key – read big Google Drive folders", "footage"], ["TELEGRAM_BOT_TOKEN", "Telegram bot token – alerts for all brands", "alerts"]];
      return json({ keys: K.map(([key, label, group, need]) => ({ key, label, group, need: !!need, set: false, from: "", tail: "", url: "" })) });
    }
    if (p === "/api/voices/eleven") return json({ voices: [], ready: false });
    if (p === "/api/me") return json(pub(user));
    if (p === "/api/me/password") {
      const pw = body_().password || "";
      if (pw.length < 8) return json({ error: "Password needs at least 8 characters" }, 400);
      user.password = pw; save(); return json({ ok: true });
    }
    if (p === "/api/status") return json({ aiVideo: "fal", aiModes: { off: "Off", gaps: "Only where my footage has no good shot", hook: "Gaps + always an AI opening shot", all: "Every scene AI-made" },
      aiModels: { kling: ["Kling 2.1 (realistic people & motion)", 0.3, 5], seedance: ["Seedance (fast, cheap, cinematic)", 0.2, 5], hailuo: ["MiniMax Hailuo 02 (strong physics)", 0.3, 6], veo: ["Google Veo 3 Fast (top quality, costly)", 1.6, 8], wan: ["Wan 2.2 (open model, cheapest)", 0.1, 5] }, styles: { mix: "Mix all styles", motion: "Motion graphics + my footage", cartoon: "Cartoon story (characters)", overlay: "Headline + list style", classic: "Animated cards style", carousel: "Carousel post (swipe slides)", image: "Single image post", long: "YouTube long video (8-15 min)" }, hooks: HOOK_INFO, groups: DT.groups, formats: DT.formats, themes: DT.themes, looks: DT.looks, langs: { bn: "বাংলা", en: "English", de: "Deutsch" }, stt: "azure", demo: false, voiceProvider: "azure", online: { pexels: true, pixabay: true }, packs: D.packs, topics: allTopics(), platforms: { youtube: "YouTube Shorts", facebook: "Facebook Reels", instagram: "Instagram Reels", tiktok: "TikTok (manual upload)" }, publicUrl: true, postTz: "Europe/Berlin", enVoices: EN_VOICES, demoSite: true });
    if (p === "/api/users") {
      if (user.role !== "owner") return json({ error: "only the owner can do this" }, 403);
      if (method === "GET") return json(S.users.map(pub));
      const b = body_(), un = String(b.username || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
      if (un.length < 3) return json({ error: "Username needs at least 3 letters or digits" }, 400);
      if (String(b.password || "").length < 8) return json({ error: "Password needs at least 8 characters" }, 400);
      if (S.users.some((x) => x.username === un)) return json({ error: "That username is taken" }, 409);
      const nu = { id: "u-" + rid(), username: un, name: b.name || un, role: b.role === "owner" ? "owner" : "member", password: b.password, created: new Date().toISOString() };
      S.users.push(nu); save(); return json(pub(nu), 201);
    }
    if ((r = m(/^\/api\/users\/([^/]+)$/)) && method === "DELETE") {
      if (user.role !== "owner") return json({ error: "only the owner can do this" }, 403);
      S.users = S.users.filter((x) => x.id !== r[1] || x.id === user.id); save(); return json({ ok: true });
    }
    if (p === "/api/clients" && method === "GET") return json(S.clients.map((c) => ({ ...c, connected: { ...(S.social[c.id] || {}), telegram: !!S.notify[c.id] }, notifyChat: S.notify[c.id]?.chat || "" })));
    if ((r = m(/^\/api\/clients\/([^/]+)\/social$/))) {
      if (user.role !== "owner") return json({ error: "only the owner can do this" }, 403);
      const b = body_(), cn = (S.social[r[1]] ||= {});
      for (const [k, v] of Object.entries(b)) { if (v === "remove") delete cn[k]; else if (v && Object.values(v).some((x) => String(x).length > 3)) cn[k] = true; }
      save(); const c = S.clients.find((x) => x.id === r[1]); return json({ ...c, connected: cn });
    }
    if ((r = m(/^\/api\/clients\/([^/]+)\/plans$/))) {
      if (method === "GET") return json(S.plans.filter((x) => x.client === r[1]).map(planView).sort((a, b) => b.created.localeCompare(a.created)));
      const b = body_(), topics = [...new Set((b.topics || []).filter((t) => t in TOPICS))];
      if (!topics.length) return json({ error: "Choose at least one kind of video" }, 400);
      const days = Math.min(31, Math.max(1, Number(b.days) || 30)), start = b.start || new Date().toISOString().slice(0, 10), time = b.time || "19:00";
      const items = Array.from({ length: days }, (_, i) => {
        const topic = topics[i % topics.length], pool = ideasFor(topic), d = new Date(start + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + i);
        return { n: i, date: d.toISOString().slice(0, 10), time, topic, title: pool[Math.floor(i / topics.length) % pool.length], angle: "", state: "idea", posts: {}, style: styleFor(b.style || "mix", topic, i) };
      });
      const pl = { id: rid(), client: r[1], created: new Date().toISOString(), plannedAt: now(), status: "planning", topics, days, start, time, style: b.style || "mix", lang: b.lang || "bn", dm: b.dm !== false, platforms: b.platforms || [], series: String(b.series || "").trim(), notes: String(b.notes || "").slice(0, 800), auto: false, items, aiVoice: EN_VOICES[b.aiVoice] ? b.aiVoice : "uk-f", continuous: !!b.continuous };
      S.plans.push(pl); log(r[1], `Planned ${days} days from ${start}${driveOn(r[1]) ? " (about half the ideas from your Drive files)" : ""}`, "plan"); save(); return json(planView(pl), 202);
    }
    if ((r = m(/^\/api\/plans\/([^/]+)\/items\/(\d+)\/(cut|recheck|final)$/)) && method === "POST") {
      const pl = S.plans.find((x) => x.id === r[1]), it = pl?.items[Number(r[2])], b = body_();
      // the demo computes "made" from the time: keep the made state on the stored day before changing it
      if (it && !it.file) { const v = planView(pl).items[it.n]; if (v.file) { Object.assign(it, v); delete it.clipAt; delete it.remakeAt; } }
      if (it && it.remakeAt && now() - it.remakeAt > 4000) { it.state = "ready"; delete it.remakeAt; }
      if (!it) return json({ error: "not found" }, 404);
      if (!it.file) return json({ error: "Make the video first" }, 400);
      if (r[3] === "final") {
        if (b.on === false) { delete it.final; log(pl.client, `🔓 Day ${it.n + 1} unlocked for changes`, "make"); save(); return json({ item: it }); }
        it.final = { at: new Date().toISOString(), by: user.username, score: it.check?.score ?? 9 }; it.state = "ready"; it.approvedAt = it.final.at;
        log(pl.client, `🔒 Day ${it.n + 1} saved as final`, "make"); save(); return json({ item: it });
      }
      if (r[3] === "recheck") {
        const items = [];
        const all = [it.title, ...(it.script || []), it.caption || ""].join(" ");
        const dup = all.match(/\b(\p{L}+)\s+\1\b/iu); if (dup) items.push({ level: "fix", text: `Repeated word: “${dup[0]}”`, from: dup[0], to: dup[1] });
        if (!/follow|save|comment|subscribe|ফলো|সেভ|কমেন্ট/i.test(all)) items.push({ level: "tip", text: "No call to action at the end (follow, save, comment, link)." });
        if (/germany/.test(it.caption || "") && !/Germany/.test(it.caption || "")) items.push({ level: "fix", text: "Spelling: country names start with a capital letter", by: "ai", from: "germany ", to: "Germany " });
        items.push({ level: "tip", by: "ai", text: "Demo: on your own server the AI editor also checks spelling, facts and the hook, with one-click corrections." });
        it.check = { at: new Date().toISOString(), ok: !items.some((x) => x.level === "fix"), score: 10 - items.filter((x) => x.level === "fix").length * 2 - 1, by: "ai", items };
        it.qa = { ...(it.qa || {}), ok: true, issues: [] }; save(); return json({ item: it, check: it.check });
      }
      if (it.final) return json({ error: "This video is saved as final: unlock it first" }, 409);
      const changed = []; let remake = false;
      if (typeof b.caption === "string" && b.caption.trim()) { it.caption = it.ownCaption = b.caption.trim(); changed.push("caption"); }
      if (b.caption === null) { delete it.ownCaption; changed.push("caption reset"); }
      if (b.trim) { it.trim = { start: Number(b.trim.start) || 0, end: Number(b.trim.end) || 0 }; it.seconds = Math.max(3, (it.qa?.seconds || 28) - it.trim.start - it.trim.end); changed.push("trim"); }
      if (b.shot) { it.shotFix ||= {}; if (b.shot.name) it.shotFix[b.shot.i] = b.shot.name; else delete it.shotFix[b.shot.i]; if (it.shots) it.shots[b.shot.i] = b.shot.name || shotsFor(it)[b.shot.i]; remake = true; changed.push(`shot ${b.shot.i + 1}`); }
      for (const f of b.fixes || []) { if (!f.from) continue; const rp = (x) => (typeof x === "string" ? x.split(f.from).join(f.to) : x); it.title = rp(it.title); it.caption = rp(it.caption); if (it.ownCaption) it.ownCaption = rp(it.ownCaption); it.script = (it.script || []).map(rp); if (it.video) it.video.title = rp(it.video.title); remake = true; changed.push(`“${f.from}” → “${f.to}”`); }
      delete it.check; it.cuts = [...(it.cuts || []), { at: new Date().toISOString(), by: user.username, changed }];
      if (remake) { it.state = "making"; it.remakeAt = now(); }
      log(pl.client, `🎬 Day ${it.n + 1} final cut: ${changed.join(", ")}`, "make"); save();
      return json({ item: it, remake, changed });
    }
    if ((r = m(/^\/api\/plans\/([^/]+)(\/.*)?$/))) {
      const pl = S.plans.find((x) => x.id === r[1]); if (!pl) return json({ error: "not found" }, 404);
      const rest = r[2] || "", v = planView(pl); Object.assign(pl, { status: v.status, items: v.items });
      let q;
      if (!rest && method === "PUT") { const b = body_(); if (b.auto !== undefined) pl.auto = !!b.auto; if (b.continuous !== undefined) pl.continuous = !!b.continuous; if (b.autoTime !== undefined) { pl.autoTime = !!b.autoTime; if (pl.autoTime) pl.items.forEach((x) => { if (x.state !== "posted") x.time = "18:00"; }); } if (EN_VOICES[b.aiVoice]) pl.aiVoice = b.aiVoice; }
      else if (rest === "/items" && method === "POST") {
        const b = body_(), last = pl.items[pl.items.length - 1], d = new Date((last?.date || pl.start) + "T12:00:00Z"); if (last) d.setUTCDate(d.getUTCDate() + 1);
        pl.items.push({ n: pl.items.length, date: d.toISOString().slice(0, 10), time: pl.time, topic: pl.topics[0], title: String(b.title || "My own video").slice(0, 90), angle: "", state: "idea", posts: {}, style: "overlay" });
      }
      else if (rest === "/make") { pl.status = "making"; pl.makeAt = now(); pl.queue = pl.items.filter((x) => x.state === "idea" || x.state === "failed" || x.state === "script").map((x) => x.n); log(pl.client, `Making ${pl.queue.length} videos`, "make"); }
      else if ((q = rest.match(/^\/voice\/(.+)$/))) { return json({ error: "played from this browser" }, 404); }
      else if ((q = rest.match(/^\/items\/(\d+)(\/\w[\w-]*)?$/))) {
        const it = pl.items[+q[1]], act = q[2] || ""; if (!it) return json({ error: "not found" }, 404);
        if (act === "/approve") { it.state = "ready"; it.approvedAt = new Date().toISOString(); log(pl.client, `Day ${it.n + 1} approved by ${user.username}`, "approve"); }
        else if (act === "/script") {
          if (it.clip) return json({ error: "This day uses your own clip" }, 400);
          giveHooks(it);
          if (it.style === "long" && !it.draft) { it.draft = { kind: "long", v: LONG_V(it.title) }; it.script = longLines(it.draft.v); }
          if (it.script && !body_().again) { /* already there */ } else { it.state = "writing"; it.scriptAt = now(); }
        }
        else if (act === "/recording") {
          if (it.style !== "long") return json({ error: "This day is not a YouTube long video" }, 400);
          if (method === "DELETE") { delete it.longRec; delete it.longEdit; log(pl.client, `Day ${it.n + 1}: back to the AI voice version`, "make"); }
          else {
            if (!(body instanceof Blob) || body.size < 2000) return json({ error: "The file is empty" }, 400);
            it.longRec = "rec.upload"; it.longEdit = { before: 641, after: 562, retakes: 4, fillers: 11, isolated: true }; it.state = "making"; it.remakeAt = now();
            log(pl.client, `Day ${it.n + 1}: your recording edited (10:41 → 9:22, 4 retakes and 11 “umm” removed)`, "make");
          }
        }
        else if (act === "/voice") {
          if (method === "PUT") { const u = !!body_().useRaw; if (it.voice && u !== !!it.voice.useRaw) { it.voice.useRaw = u; if (it.file) { it.state = "making"; it.remakeAt = now(); } } }
          else if (method === "DELETE") { delete it.voice; if (it.file) { it.state = "making"; it.remakeAt = now(); } log(pl.client, `Day ${it.n + 1}: back to the AI voice`, "make"); }
          else {
            if (!it.script) return json({ error: "Make the script first (press 📝 Show the script)" }, 400);
            if (!(body instanceof Blob) || body.size < 2000) return json({ error: "The recording is empty" }, 400);
            const name = `voice-${it.n + 1}-${rid().slice(0, 6)}.wav`; recs["voice/" + name] = URL.createObjectURL(body);
            const seconds = await new Promise((ok) => { const a = new Audio(); a.preload = "metadata"; a.onloadedmetadata = () => ok(isFinite(a.duration) ? a.duration : 20); a.onerror = () => ok(20); a.src = recs["voice/" + name]; setTimeout(() => ok(20), 3000); });
            // the demo shows what the AI edit reports on your own server (the sound itself is not cut in the browser)
            const ai = name.replace(/\.wav$/, "-ai.wav"); recs["voice/" + ai] = recs["voice/" + name];
            const cut = Math.min(Math.round(seconds * 0.15 * 10) / 10, 6);
            it.voice = { file: ai, raw: name, seconds: Math.round((seconds - cut) * 10) / 10, rawSeconds: Math.round(seconds * 10) / 10, at: new Date().toISOString(),
              edit: { retakes: seconds > 8 ? 1 : 0, fillers: seconds > 5 ? 2 : 0, cut, isolated: true, provider: "elevenlabs" } };
            it.state = "making"; it.remakeAt = now();
            log(pl.client, `Voiceover recorded for day ${it.n + 1} (${Math.round(seconds)} s): AI edit, then the video`, "make");
          }
        }
        else if (act === "/speakable") {
          if (!it.script?.length) return json({ error: "Make the script first (press 📝 Show the script)" }, 400);
          // demo: short spoken sentences; on your own server the AI rewrites them in natural spoken language
          it.speak = it.script.map((l) => String(l).replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, "").replace(/\s*[;:]\s*/g, ". ").replace(/\s+/g, " ").trim());
          it.script = it.speak;
        }
        else if (act === "/clip") {
          if (!(body instanceof Blob) || body.size < 2000) return json({ error: "The file is empty" }, 400);
          if (!/^video\//.test(body.type || "video/mp4")) return json({ error: "Upload a video file" }, 400);
          it.clip = "own"; it.style = "overlay"; it.state = "writing"; it.clipAt = now(); delete it.file; delete it.video;
        }
        else if (act === "/post-now") {
          if (it.state === "needs_review") return json({ error: "Approve this video first: it is about rules and laws" }, 409);
          if (it.state === "needs_review") return json({ error: "Approve this video first: it has rules, laws or money numbers" }, 409);
          for (const pf of pl.platforms.filter((x) => x !== "tiktok")) it.posts[pf] = (S.social[pl.client] || {})[pf] ? { status: "simulated", at: new Date().toISOString() } : { status: "not-connected", at: new Date().toISOString() };
          if (Object.values(it.posts).some((x) => x.status === "simulated")) { it.state = "posted"; const v0 = 800 + Math.floor(Math.random() * 9000); it.stats = { views: v0, likes: Math.round(v0 * 0.07), comments: Math.round(v0 * 0.012), at: new Date().toISOString(), instagram: { views: v0, likes: Math.round(v0 * 0.07), comments: Math.round(v0 * 0.012) } }; log(pl.client, `Day ${it.n + 1} posted (demo: simulated)`, "post"); }
          if (it.dm?.keyword && it.posts.instagram?.status === "simulated") { it.dm.log = [{ user: "anna.k", ok: true }, { user: "rafi_de", ok: true }, { user: "nusrat.b", ok: true }]; it.dm.checked = new Date().toISOString(); }
        } else { const b = body_();
          if (b.myText !== undefined) { it.myText = String(b.myText).slice(0, 4000); if (it.myText) it.script = it.myText.split(/(?<=[.!?।])\s+/).filter(Boolean).slice(0, 8); }
          if (["overlay", "classic", "motion", "cartoon", "carousel", "image", "long"].includes(b.style)) { if (it.style !== b.style && !it.clip) { it.style = b.style; delete it.draft; delete it.images; delete it.thumb; delete it.chapters; if (it.file) { it.state = "idea"; delete it.file; delete it.video; } } }
          if (b.hook !== undefined && String(b.hook).trim()) { it.hookPick = String(b.hook).trim().slice(0, 120); giveHooks(it); if (it.file && it.state !== "posted") { it.state = "making"; it.remakeAt = now(); } }
          if (b.videoTitle !== undefined && it.draft?.kind === "long" && it.draft.v.titles.includes(b.videoTitle)) { it.draft.v.title = b.videoTitle; if (it.video) it.video.title = b.videoTitle; }
          if (b.clipText !== undefined) it.clipText = String(b.clipText).slice(0, 5000);
          if (b.dm) { it.dm ||= {}; if (b.dm.text !== undefined) it.dm.text = String(b.dm.text).slice(0, 1000); if (b.dm.off !== undefined) it.dm.off = !!b.dm.off; }
          if (EN_VOICES[b.aiVoice] && b.aiVoice !== it.aiVoice) { it.aiVoice = b.aiVoice; if (it.file && !it.voice) { it.state = "making"; it.remakeAt = now(); } }
          if (b.title && b.title !== it.title) { it.title = String(b.title).slice(0, 90); it.state = "idea"; delete it.file; delete it.video; delete it.script; delete it.voice; delete it.approvedAt; } if (b.skip !== undefined) it.state = b.skip ? "skipped" : it.file ? (it.video?.has_numbers || TOPICS[it.topic]?.review ? "needs_review" : "ready") : "idea"; }
      }
      save(); return json(planView(pl));
    }
    if (p === "/api/clients" && method === "POST") {
      const b = body_();
      if (!String(b.name || "").trim()) return json({ error: "name required" }, 400);
      const c = { id: rid(), name: b.name.trim(), pack: b.pack || "de", topics: b.topics || "", brand: { ...b.brand, name: b.name.trim() }, used: [] };
      S.clients.push(c); save(); return json(c, 201);
    }
    if ((r = m(/^\/api\/clients\/([^/]+)$/)) && method === "PUT") {
      const c = S.clients.find((x) => x.id === r[1]);
      if (!c) return json({ error: "not found" }, 404);
      const b = body_();
      Object.assign(c, { name: b.name || c.name, pack: b.pack || c.pack, topics: b.topics ?? c.topics, brand: { ...c.brand, ...b.brand } });
      save(); return json(c);
    }
    if ((r = m(/^\/api\/clients\/([^/]+)\/batches$/))) {
      if (method === "GET") return json(S.batches.filter((b) => b.client === r[1]).map(view).sort((a, b) => b.created.localeCompare(a.created)));
      const b = body_();
      const start = /^\d{4}-\d{2}-\d{2}$/.test(b.start || "") ? b.start : new Date().toISOString().slice(0, 10);
      const items = D.items.map((it, i) => {
        const d = new Date(start + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + i);
        return { ...it, date: d.toISOString().slice(0, 10), recorded: it.script.map(() => false), rendered: false };
      });
      const batch = { id: rid(), client: r[1], created: new Date().toISOString(), status: "running", startedAt: now(), progress: "Waiting", total: items.length, done: 0, demo: false,
        voice: b.voice || "ai", voiceProvider: b.voice === "ai" ? "azure" : b.voice, background: b.background || "auto", series: String(b.series || "").trim(), seriesStart: Number(b.seriesStart) || 1,
        start, time: b.time || "19:00", items, error: null };
      S.batches.push(batch); save(); return json(batch, 202);
    }
    if ((r = m(/^\/api\/batches\/([^/]+)$/))) { const b = S.batches.find((x) => x.id === r[1]); return b ? json(view(b)) : json({ error: "not found" }, 404); }
    if ((r = m(/^\/api\/batches\/([^/]+)\/items\/(\d+)\/scenes\/(\d+)\/audio$/))) {
      const b = S.batches.find((x) => x.id === r[1]);
      if (!b || !b.items[+r[2]]) return json({ error: "not found" }, 404);
      const it = b.items[+r[2]];
      if (method === "DELETE") { it.recorded[+r[3]] = false; save(); return json({ ok: true }); }
      if (!(body instanceof Blob) || body.size < 500) return json({ error: "recording is empty" }, 400);
      recs[`${b.id}/rec-${r[2]}-${r[3]}`] = URL.createObjectURL(body);
      it.recorded[+r[3]] = true;
      if (view(b).status === "done") { b.status = "running"; b.renderRequested = false; }
      save(); return json({ ok: true, seconds: 1 });
    }
    if ((r = m(/^\/api\/batches\/([^/]+)\/render$/))) {
      const b = S.batches.find((x) => x.id === r[1]);
      if (!b) return json({ error: "not found" }, 404);
      b.renderRequested = true; b.renderAt = now(); b.status = "running"; save(); return json({ ok: true }, 202);
    }
    if ((r = m(/^\/api\/clients\/([^/]+)\/learn(ed)?$/))) {
      // demo: what the learning panel looks like after a month of posting (on your server it comes from your own results)
      return json({ updated: new Date().toISOString(), videos: 24, ready: true, feedback: { approved: 19, skipped: 2, changed: 3, rewritten: 1 }, apply: { hour: "18", style: "motion", hook: "question" },
        ai: ["Videos that name a real cost in euros in the first line got the most saves: keep money numbers in the hook.", "Cartoon stories about family abroad get 3× more comments than tips: one per week works well."],
        lessons: [{ kind: "more", text: "Motion graphics videos get 1.8× your usual results (9 videos): make more of them." }, { kind: "more", text: "Question hooks get 1.6× your usual results (11 videos): make more of them." },
          { kind: "more", text: "Posting at 18:00 gets 1.4× your usual results (7 videos): make more of them." }, { kind: "less", text: "Videos of over 50 s get only 0.6× your usual results (4 videos): fewer of them, or a stronger hook." }] });
    }
    if ((r = m(/^\/api\/clients\/([^/]+)\/activity$/))) return json(S.activity[r[1]] || []);
    if ((r = m(/^\/api\/clients\/([^/]+)\/results$/))) {
      const plans = S.plans.filter((x) => x.client === r[1]).map(planView), items = plans.flatMap((pl) => pl.items.map((it) => ({ ...it, plan: pl.id })));
      const sum = (k) => items.reduce((t, it) => t + (it.stats?.[k] || 0), 0), today = new Date().toISOString().slice(0, 10);
      return json({ totals: { views: sum("views"), likes: sum("likes"), comments: sum("comments"), posted: items.filter((x) => x.state === "posted").length, waiting: items.filter((x) => x.state === "needs_review").length, scheduled: items.filter((x) => x.state === "ready").length, failed: items.filter((x) => x.state === "failed").length, dms: items.reduce((t, x) => t + (x.dm?.log || []).length, 0) },
        platforms: { youtube: { views: 0, likes: 0, comments: 0 }, instagram: { views: sum("views"), likes: sum("likes"), comments: sum("comments") }, facebook: { views: 0, likes: 0, comments: 0 } },
        best: items.filter((x) => x.stats).sort((a, b) => b.stats.views - a.stats.views).slice(0, 5).map((x) => ({ title: x.video?.title || x.title, topic: x.topic, style: x.style, ...x.stats })),
        next: items.filter((x) => (x.state === "ready" || x.state === "needs_review") && x.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 5).map((x) => ({ plan: x.plan, n: x.n, date: x.date, time: x.time, title: x.video?.title || x.title, state: x.state })) });
    }
    if ((r = m(/^\/api\/clients\/([^/]+)\/health$/))) {
      const cn = S.social[r[1]] || {}, k = driveView(r[1]);
      const row = (id, label, state, detail, fix = "") => ({ id, label, state, detail, fix });
      const checks = [row("ffmpeg", "Video engine (ffmpeg)", "ok", "demo"), row("browser", "Text renderer (Chromium)", "ok", "demo"), row("disk", "Free disk space", "ok", "demo"),
        row("ai", "AI writer (Claude)", "warn", "Demo site: sample scripts", "On your server: add ANTHROPIC_API_KEY in .env"),
        row("voice", "AI voice", "warn", "Demo site: sample voices", "On your server: add AZURE_SPEECH_KEY + AZURE_SPEECH_REGION for natural voices"),
        row("stt", "Speech-to-text (own clips & voiceovers)", "warn", "Demo site", "On your server: WHISPER=1 (free) or AZURE_SPEECH_KEY"),
        row("drive", "Google Drive source folder", k.link ? (k.status === "ok" ? "ok" : "warn") : "off", k.link ? (k.status === "ok" ? "4 documents (facts), 3 clips/photos (footage) · demo example files" : "reading") : "No folder", k.link ? "" : "Google Drive sources page: paste a folder link"),
        ...["youtube", "facebook", "instagram"].map((pf) => row(pf, { youtube: "YouTube Shorts", facebook: "Facebook Reels", instagram: "Instagram Reels + comment replies" }[pf], cn[pf] ? "ok" : "off", cn[pf] ? "connected (demo)" : "Not connected", cn[pf] ? "" : "Accounts & alerts page")),
        row("telegram", "Telegram alerts", S.notify[r[1]] ? "ok" : "off", S.notify[r[1]] ? "set (demo)" : "Not set up", S.notify[r[1]] ? "" : "Accounts & alerts page: make a bot with @BotFather")];
      return json({ state: "warn", checks, at: new Date().toISOString() });
    }
    if ((r = m(/^\/api\/clients\/([^/]+)\/drive(\/sync)?$/))) {
      if (method === "GET") return json(driveView(r[1]));
      if (method === "DELETE") { delete S.drive[r[1]]; log(r[1], "Google Drive folder removed", "drive"); save(); return json({ ok: true }); }
      const link = r[2] ? S.drive[r[1]]?.link : String(body_().link || "").trim();
      if (!/drive\.google\.com\/(drive\/)?(u\/\d+\/)?folders\/[\w-]{10,}|[?&]id=[\w-]{10,}/.test(link || "")) return json({ error: r[2] ? "Add a Google Drive folder link first" : "Paste a Google Drive folder link, like https://drive.google.com/drive/folders/…" }, 400);
      S.drive[r[1]] = { ...(S.drive[r[1]] || {}), link, status: "syncing", startAt: now(), error: "", files: S.drive[r[1]]?.files || [], mode: "api" }; save(); return json(driveView(r[1]), 202);
    }
    if ((r = m(/^\/api\/clients\/([^/]+)\/notify(\/test)?$/))) {
      if (r[2]) return S.notify[r[1]] ? json({ ok: true }) : json({ error: "Add the bot token and chat ID first" }, 400);
      if (user.role !== "owner") return json({ error: "only the owner can do this" }, 403);
      const b = body_(); if (b.remove) delete S.notify[r[1]]; else if (String(b.botToken || "").length > 8 && String(b.chatId || "").length > 3) S.notify[r[1]] = { chat: String(b.chatId).replace(/.(?=.{3})/g, "•") }; else if (!S.notify[r[1]]) return json({ error: "Paste the bot token and the chat ID" }, 400);
      save(); const c = S.clients.find((x) => x.id === r[1]); return json({ ...c, connected: { ...(S.social[r[1]] || {}), telegram: !!S.notify[r[1]] }, notifyChat: S.notify[r[1]]?.chat || "" });
    }
    if ((r = m(/^\/api\/clients\/([^/]+)\/ai-video$/))) { const b = S.clients.find((x) => x.id === r[1])?.brand?.aiVideo || {}; return json({ mode: b.mode || "off", provider: "fal", model: b.model || "kling", budget: b.budget ?? 30, month: "demo", spent: 0, clips: 0 }); }
    if ((r = m(/^\/api\/clients\/([^/]+)\/quick$/)) && method === "POST") {
      const q = quickAdd(r[1], body_());
      return q.error ? json({ error: q.error }, 400) : json({ plan: q.pl.id, n: q.it.n, item: q.it }, 202);
    }
    // 🌍 travel map reel (demo: the file is checked, then a sample made from made-up trips is shown)
    if ((r = m(/^\/api\/clients\/([^/]+)\/travelmap$/))) {
      S.travel ||= {};
      if (method === "GET") return json(S.travel[r[1]] || {});
      const txt = typeof body === "string" ? body : body && body.text ? await body.text() : "";
      let data; try { data = JSON.parse(txt); } catch { return json({ error: "This is not a Timeline file (JSON). In Google Maps choose Export Timeline data, then upload the file it makes." }, 400); }
      const n = Array.isArray(data) ? data.length : (data?.semanticSegments || data?.timelineObjects || data?.locations || []).length;
      if (!n) return json({ error: "This Timeline file has no locations. Export it again from Google Maps (see the guide in ReelDesk)." }, 400);
      const stats = { km: 49545, flights: 25, longest: 4844, countries: ["Bangladesh", "United Arab Emirates", "Germany", "Netherlands", "Belgium", "France", "Czechia", "Austria", "Italy", "Spain", "Portugal", "Switzerland", "Denmark", "Turkey"],
        places: 24, cities: 24, topCities: ["Duisburg", "Dhaka", "Dubai", "Frankfurt am Main", "Cox's Bazar", "Rome", "Barcelona", "Istanbul"], years: 3.9, from: "2018-01-05", to: "2021-11-22", aroundEarth: 1.2, toMoon: 0.13, points: 460, demo: true };
      const q = quickAdd(r[1], { idea: `${stats.years} years. 49,545 km. One video.`, topic: "europe_travel", style: "motion", later: true });
      if (q.error) return json({ error: q.error }, 400);
      delete q.it.clipAt; Object.assign(q.it, { state: "needs_review", travel: true, file: "travelmap.mp4", thumb: "travelmap.jpg", final: { at: new Date().toISOString(), by: "travel map" },
        video: { title: q.it.title, style: "travelmap", has_numbers: false, review_note: "Check the map before you post: a Timeline shows where you go (your home area is hidden)." },
        caption: `${q.it.title}\n\n14 countries · 25 flights · 1.2× around the Earth 🌍\n\nHow many years of Timeline do you have? 👇`, script: [q.it.title, "Demo: a sample made from made-up trips. Your own file makes your own map."] });
      S.travel[r[1]] = { at: new Date().toISOString(), stats, plan: q.pl.id, n: q.it.n, state: "ready", demo: true };
      save(); return json({ stats, plan: q.pl.id, n: q.it.n }, 202);
    }
    // 🔥 market scan (demo: a fixed example of what a live scan returns)
    if ((r = m(/^\/api\/clients\/([^/]+)\/market$/))) {
      S.mkt ||= {};
      if (method === "GET") return json({ ...(S.mkt[r[1]] || {}), busy: false });
      const scan = { at: new Date().toISOString(), by: "built-in", videos: [], formats: [
        { name: "Secret formula (open loop)", score: 9, why: "Promises one simple answer and hides it until the end, so people watch to the end and save it.", evidence: "Demo example. With an AI key the scan searches TikTok, Reels and Shorts trends live." },
        { name: "Shocking number", score: 8.5, why: "One huge, true number with a chart stops the thumb and gets comments asking how.", evidence: "Demo example. With a Google API key it also reads YouTube's most-viewed shorts of the last 30 days." },
        { name: "\"These N apps are enough\"", score: 8, why: "A short, savable list that saves money or time; people share it with friends.", evidence: "Demo example" },
        { name: "Mistakes almost everyone makes", score: 7.5, why: "Fear of doing it wrong; people check themselves and comment.", evidence: "Demo example" }],
        ideas: SUGGEST.slice(0, 5).map((x, i) => ({ ...x, score: Number((9.2 - i * 0.4).toFixed(1)), why: ["A list people save before the weekend", "A real number in the first second", "A savable checklist for newcomers", "Free + Germany: people share it with friends", "A rule many get wrong: fear of a costly mistake"][i] })) };
      S.mkt[r[1]] = scan;
      const sug = (S.sug ||= {})[r[1]] || { ideas: [], rejected: [] };
      sug.ideas = [...scan.ideas.map((x, i) => ({ id: `m${Date.now().toString(36)}${i}`, topic: x.topic, title: x.title, angle: x.angle, style: x.style, format: "demo", score: x.score, why: `🔥 ${x.why}` })), ...sug.ideas.filter((x) => !x.format && !scan.ideas.some((y) => y.title === x.title))].slice(0, 30);
      S.sug[r[1]] = sug; save(); return json({ ...scan, suggestions: sug.ideas.length });
    }
    // 💡 ideas for you: suggest, tick, approve
    if ((r = m(/^\/api\/clients\/([^/]+)\/suggest$/))) {
      S.sug ||= {};
      if (method === "GET") return json({ ...(S.sug[r[1]] || { ideas: [] }), busy: false });
      const b = body_(), old = S.sug[r[1]] || { ideas: [], rejected: [] };
      if (b.fresh) old.rejected = [...(old.rejected || []), ...old.ideas.map((x) => x.title)];
      const made = new Set([...S.plans.filter((p) => p.client === r[1]).flatMap((p) => p.items.map((x) => x.title)), ...(old.rejected || [])]);
      const pool = SUGGEST.filter((x) => !made.has(x.title));
      const pick = (pool.length >= 4 ? pool : SUGGEST).slice(0, Math.min(10, Number(b.count) || 10));
      S.sug[r[1]] = { at: new Date().toISOString(), rejected: old.rejected || [], ideas: pick.map((x, i) => ({ id: `${Date.now().toString(36)}${i}`, ...x })) };
      save(); return json(S.sug[r[1]]);
    }
    if ((r = m(/^\/api\/clients\/([^/]+)\/suggest\/approve$/)) && method === "POST") {
      const b = body_(), saved = (S.sug ||= {})[r[1]] || { ideas: [] };
      const picks = (b.picks || []).map((p) => [p, saved.ideas.find((x) => x.id === p.id)]).filter(([, x]) => x);
      if (!picks.length) return json({ error: "Tick at least one idea" }, 400);
      const made = [];
      picks.forEach(([p, x], k) => {
        const d = new Date(Date.now() + (k + 1) * 864e5).toISOString().slice(0, 10);
        const q = quickAdd(r[1], { idea: p.title || x.title, topic: x.topic, style: p.style || x.style, date: b.when === "today" ? new Date().toISOString().slice(0, 10) : d, fromIdeas: true });
        if (!q.error) made.push({ plan: q.pl.id, n: q.it.n, title: q.it.title, date: q.it.date });
      });
      const chosen = new Set(picks.map(([, x]) => x.id)); saved.ideas = saved.ideas.filter((x) => !chosen.has(x.id)); save();
      return json({ made, plan: made[0]?.plan }, 202);
    }
    if ((r = m(/^\/api\/clients\/([^/]+)\/broll$/))) {
      const list = (S.broll[r[1]] ||= FOOT.map((x) => ({ ...x })));
      if (method === "GET") return json(list);
      const tag = (u.searchParams.get("tag") || "clip").toLowerCase();
      const pick = FOOT[list.length % FOOT.length];
      const item = { ...pick, name: pick.name, tag, from: u.searchParams.get("name") || "upload", description: "Demo: on your own server your file is cut into its best shots and the AI describes each one", source: "upload", credit: "" };
      if (list.some((x) => x.name === item.name)) return json(item, 201);
      list.push(item); save(); return json(item, 201);
    }
    if ((r = m(/^\/api\/clients\/([^/]+)\/broll\/(.+)$/)) && method === "DELETE") {
      S.broll[r[1]] = (S.broll[r[1]] || []).filter((x) => x.name !== decodeURIComponent(r[2])); save(); return json({ ok: true });
    }
    return json({ error: "not available in the demo" }, 404);
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    if (new URL(url, location.href).pathname.startsWith("/api/")) {
      await new Promise((ok) => setTimeout(ok, 120));
      return handle((init.method || "GET").toUpperCase(), url, init.body);
    }
    return realFetch(input, init);
  };

  // Uploads with a progress bar use XMLHttpRequest: answer those in the browser too.
  const XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, url, ...rest) { this._demo = new URL(url, location.href).pathname.startsWith("/api/") ? [m.toUpperCase(), url] : null; return this._demo ? undefined : XO.call(this, m, url, ...rest); };
  XMLHttpRequest.prototype.setRequestHeader = new Proxy(XMLHttpRequest.prototype.setRequestHeader, { apply: (f, x, a) => (x._demo ? undefined : f.apply(x, a)) });
  XMLHttpRequest.prototype.send = function (body) {
    if (!this._demo) return XS.call(this, body);
    const x = this;
    let pct = 0;
    const step = () => {
      pct = Math.min(100, pct + 25);
      x.upload.onprogress?.({ lengthComputable: true, loaded: pct, total: 100 });
      if (pct < 100) return setTimeout(step, 250);
      handle(x._demo[0], x._demo[1], body).then(async (r) => {
        const text = await r.text();
        Object.defineProperty(x, "status", { value: r.status }); Object.defineProperty(x, "responseText", { value: text });
        x.onload?.();
      });
    };
    setTimeout(step, 100);
  };

  // Recordings play back from this browser: point the studio's audio players at them.
  new MutationObserver(() => {
    document.querySelectorAll('audio[src*="/voice/voice-"]').forEach((a) => {
      const k = "voice/" + a.getAttribute("src").split("/voice/")[1];
      if (recs[k] && a.src !== recs[k]) a.src = recs[k];
    });
    document.querySelectorAll('audio[src*="/rec-"]').forEach((a) => {
      const k = a.getAttribute("src").replace(/^\/files\//, "").replace(/\.wav.*$/, "");
      if (recs[k] && a.src !== recs[k]) a.src = recs[k];
    });
  }).observe(document.documentElement, { childList: true, subtree: true });

  document.addEventListener("DOMContentLoaded", () => {
    const n = document.createElement("div");
    n.className = "banner";
    n.style.background = "#1f5fbf";
    n.innerHTML = "ONLINE DEMO · log in with <b>demo</b> / <b>demo1234</b> · everything you do stays in this browser · videos are samples made by the real engine, one per kind (the full version makes new ones and posts them from your server)";
    const main = document.querySelector("main");
    main.insertBefore(n, main.children[1]);
  });
})();
