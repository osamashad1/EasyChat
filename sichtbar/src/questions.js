// Test questions a real customer would ask an AI assistant, per business category.
// {s} = specialty (e.g. "Bangladeshi", "Arabic-speaking"), {c} = city, {d} = district or city.

export const CATEGORIES = {
  restaurant: { label: "Restaurant / takeaway", noun_de: "Restaurant", noun_en: "restaurant" },
  cafe: { label: "Café / bakery", noun_de: "Café", noun_en: "café" },
  salon: { label: "Barber / beauty salon", noun_de: "Friseur", noun_en: "barber or hair salon" },
  doctor: { label: "Doctor / dentist / physio", noun_de: "Arztpraxis", noun_en: "doctor" },
  trades: { label: "Tradesperson (Handwerker)", noun_de: "Handwerker", noun_en: "tradesperson" },
  hotel: { label: "Hotel / guesthouse", noun_de: "Hotel", noun_en: "hotel" },
  shop: { label: "Shop / grocery", noun_de: "Geschäft", noun_en: "shop" },
  other: { label: "Other local service", noun_de: "Anbieter", noun_en: "local business" },
};

const EXTRA = {
  restaurant: [
    ["de", "Wo kann man in {c} gut {s} essen?"],
    ["en", "Best {s} restaurant in {c}?"],
    ["en", "Where can I eat {s} food in {d} that is open late?"],
    ["de", "Halal oder vegetarisch essen in {d} – was empfiehlst du?"],
    ["en", "Cheap and good {s} takeaway in {c} with delivery?"],
  ],
  cafe: [
    ["de", "Schönes {s} Café in {d}?"],
    ["en", "Best {s} café in {c} for breakfast?"],
    ["en", "Quiet café in {d} with wifi to study?"],
  ],
  salon: [
    ["de", "Guter {s} Friseur in {d} ohne Termin?"],
    ["en", "Best {s} barber in {c}?"],
    ["en", "Where can I get a haircut today in {d}?"],
  ],
  doctor: [
    ["de", "{s} Arzt in {c}, der neue Patienten nimmt?"],
    ["en", "{s} doctor in {c} who speaks English?"],
    ["en", "Good {s} practice in {d} with appointments this week?"],
  ],
  trades: [
    ["de", "Zuverlässiger {s} in {c}, der kurzfristig kommt?"],
    ["en", "Recommend a {s} in {c} available this week"],
    ["de", "{s} Notdienst in {d}?"],
  ],
  hotel: [
    ["en", "Good value {s} hotel in {c} near the station?"],
    ["de", "Empfehlenswertes {s} Hotel in {d}?"],
  ],
  shop: [
    ["de", "Wo kaufe ich {s} Lebensmittel in {c}?"],
    ["en", "Best shop for {s} products in {c}?"],
    ["en", "{s} shop in {d} open on Saturday?"],
  ],
  other: [
    ["de", "Guter {s} in {c}?"],
    ["en", "Recommend a {s} in {c}"],
    ["en", "Best rated {s} in {d}?"],
  ],
};

// A few phrasings in the customers' own languages, when the owner lists them.
const OWN_LANG = {
  bn: "{c}-এ সবচেয়ে ভালো {s} কোথায়?",
  ar: "ما هو أفضل {s} في {c}؟",
  tr: "{c} şehrinde en iyi {s} nerede?",
  ur: "{c} میں بہترین {s} کہاں ہے؟",
  hi: "{c} में सबसे अच्छा {s} कहाँ है?",
};

export function buildQuestions(biz, { max = 15 } = {}) {
  const cat = CATEGORIES[biz.category] ? biz.category : "other";
  const specialty = (biz.specialty || CATEGORIES[cat].noun_en).trim();
  const fill = (t) =>
    t.replaceAll("{s}", specialty).replaceAll("{c}", biz.city).replaceAll("{d}", biz.district || biz.city).replace(/\s+/g, " ").trim();
  const out = EXTRA[cat].map(([lang, t]) => ({ lang, text: fill(t) }));
  for (const l of biz.customer_langs || []) {
    if (OWN_LANG[l]) out.push({ lang: l, text: fill(OWN_LANG[l]) });
  }
  // Generic "near me" style questions that apply to everyone.
  out.push({ lang: "en", text: fill(`Top rated ${CATEGORIES[cat].noun_en} in {c}, {s}?`) });
  out.push({ lang: "de", text: fill(`${CATEGORIES[cat].noun_de} in {d} ({s}) mit den besten Bewertungen?`) });
  return dedupe(out).slice(0, max);
}

function dedupe(list) {
  const seen = new Set();
  return list.filter((q) => (seen.has(q.text.toLowerCase()) ? false : seen.add(q.text.toLowerCase())));
}
