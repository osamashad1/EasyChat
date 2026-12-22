// Subject packs: what the reels teach. Each client picks one. Learners read Bangla.
export const PACKS = {
  de: {
    label: "German for Bangladeshis (A1–B1)",
    voiceLang: "de",
    hook: ["আজকের জার্মান শব্দ", "German word of the day"],
    system: `You write short "German word of the day" reels for Bangladeshis learning German (A1-B1), many planning to study or work in Germany.
Be correct: articles der/die/das for nouns, spelling with ä ö ü ß, natural everyday examples (max 9 words). Tips must be general and true; never invent laws, fees or deadlines.`,
    demo: [
      { word: "der Termin", part: "noun", pron_bn: "ডেয়া টেরমিন", meaning_bn: "অ্যাপয়েন্টমেন্ট", meaning_en: "appointment", example: "Ich habe morgen einen Termin.", example_bn: "আগামীকাল আমার একটা অ্যাপয়েন্টমেন্ট আছে।", example_en: "I have an appointment tomorrow.", tip_bn: "জার্মানিতে প্রায় সব অফিসে আগে থেকে Termin নিতে হয়।", caption: "আজকের জার্মান শব্দ: der Termin 📅\nToday's German word: der Termin (appointment)\nআপনি শেষ কবে Termin নিয়েছেন?", hashtags: ["LearnGerman", "DeutschLernen", "GermanA1", "WordOfTheDay"] },
      { word: "die Kündigung", part: "noun", pron_bn: "ডি ক্যুন্ডিগুং", meaning_bn: "চুক্তি বাতিল", meaning_en: "cancellation, notice", example: "Ich schicke die Kündigung per Post.", example_bn: "আমি বাতিলের চিঠি ডাকে পাঠাব।", example_en: "I'll send the cancellation by post.", tip_bn: "চুক্তি বাতিলের আগে notice period দেখে নিন।", caption: "আজকের শব্দ: die Kündigung ✉️\nGerman word: die Kündigung (cancellation)\nআপনি কি কখনো কোনো চুক্তি বাতিল করেছেন?", hashtags: ["LearnGerman", "DeutschLernen", "GermanA2"] },
      { word: "Danke schön", part: "phrase", pron_bn: "ডাংকে শ্যোন", meaning_bn: "অনেক ধন্যবাদ", meaning_en: "thank you very much", example: "Danke schön für Ihre Hilfe!", example_bn: "আপনার সাহায্যের জন্য অনেক ধন্যবাদ!", example_en: "Thank you very much for your help!", tip_bn: "উত্তরে বলুন: Bitte schön (বিটে শ্যোন)।", caption: "Danke schön 🙏 = অনেক ধন্যবাদ\nআজ কাকে Danke বলবেন?", hashtags: ["LearnGerman", "GermanPhrases"] },
    ],
  },
  en: {
    label: "English / IELTS vocabulary for Bangladeshis",
    voiceLang: "en",
    hook: ["আজকের ইংরেজি শব্দ", "IELTS word of the day"],
    system: `You write short "English word of the day" reels for Bangladeshi students preparing for IELTS or improving spoken English (B1-C1).
Pick words that are useful in IELTS speaking and writing. Give a simple English meaning, a natural example sentence (max 12 words) and a short Bangla tip on how to use it. Never promise band scores.`,
    demo: [
      { word: "significant", part: "adjective", pron_bn: "সিগনিফিকেন্ট", meaning_bn: "গুরুত্বপূর্ণ, উল্লেখযোগ্য", meaning_en: "important or large enough to notice", example: "There was a significant increase in prices.", example_bn: "দামে উল্লেখযোগ্য বৃদ্ধি হয়েছিল।", example_en: "", tip_bn: "IELTS Writing Task 1-এ graph বর্ণনায় খুব কাজে লাগে।", caption: "আজকের IELTS শব্দ: significant 📈\nUse it in Writing Task 1!\nএকটা বাক্য কমেন্টে লিখুন।", hashtags: ["IELTS", "IELTSVocabulary", "SpokenEnglish", "Bangladesh"] },
      { word: "nevertheless", part: "adverb", pron_bn: "নেভারদালেস", meaning_bn: "তবুও", meaning_en: "in spite of that", example: "It was raining; nevertheless, we went out.", example_bn: "বৃষ্টি হচ্ছিল, তবুও আমরা বাইরে গেলাম।", example_en: "", tip_bn: "but-এর বদলে লিখলে essay আরও formal শোনায়।", caption: "but না বলে বলুন nevertheless ✍️\nIELTS essay-তে কাজে লাগবে।\nআপনার বাক্যটা লিখুন!", hashtags: ["IELTS", "IELTSWriting", "EnglishVocabulary"] },
    ],
  },
};

export const packOf = (id) => PACKS[id] || PACKS.de;
