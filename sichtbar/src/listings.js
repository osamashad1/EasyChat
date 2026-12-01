// Deterministic outputs (no AI needed): JSON-LD code and the listing checklist.

const SCHEMA_TYPE = {
  restaurant: "Restaurant", cafe: "CafeOrCoffeeShop", salon: "HairSalon", doctor: "MedicalBusiness",
  trades: "HomeAndConstructionBusiness", hotel: "Hotel", shop: "Store", other: "LocalBusiness",
};

export function jsonLd(biz) {
  const data = {
    "@context": "https://schema.org",
    "@type": SCHEMA_TYPE[biz.category] || "LocalBusiness",
    name: biz.name,
    ...(biz.website && { url: biz.website.startsWith("http") ? biz.website : `https://${biz.website}` }),
    ...(biz.phone && { telephone: biz.phone }),
    address: {
      "@type": "PostalAddress",
      streetAddress: biz.address || "[CHECK]",
      addressLocality: biz.city,
      ...(biz.postcode && { postalCode: biz.postcode }),
      addressCountry: biz.country || "DE",
    },
    ...(biz.hours && { openingHours: biz.hours.split(/[;\n]/).map((s) => s.trim()).filter(Boolean) }),
    ...(biz.category === "restaurant" && biz.specialty && { servesCuisine: biz.specialty }),
    ...(biz.languages?.length && { knowsLanguage: biz.languages }),
  };
  // Escape "<" so the JSON can't close the script tag.
  return `<script type="application/ld+json">\n${JSON.stringify(data, null, 2).replace(/</g, "\\u003c")}\n</script>`;
}

const COMMON = [
  { id: "google", name: "Google Business Profile", url: "https://business.google.com", why: "Google Maps, Google AI answers, and a source other assistants read" },
  { id: "bing", name: "Bing Places", url: "https://www.bingplaces.com", why: "ChatGPT search uses Bing data. Most small businesses skip this." },
  { id: "apple", name: "Apple Business Connect", url: "https://businessconnect.apple.com", why: "Apple Maps and Siri" },
  { id: "gelbeseiten", name: "Gelbe Seiten", url: "https://www.gelbeseiten.de", why: "German directory often cited as a source" },
  { id: "oertliche", name: "Das Örtliche", url: "https://www.dasoertliche.de", why: "German directory" },
  { id: "facebook", name: "Facebook page", url: "https://www.facebook.com/pages/create", why: "Hours and photos; often indexed" },
];

const BY_CATEGORY = {
  restaurant: [
    { id: "tripadvisor", name: "Tripadvisor", url: "https://www.tripadvisor.de/Owners", why: "Tourists and AI travel answers" },
    { id: "yelp", name: "Yelp", url: "https://biz.yelp.de", why: "Yelp licenses its data to AI assistants" },
  ],
  cafe: [{ id: "yelp", name: "Yelp", url: "https://biz.yelp.de", why: "Yelp licenses its data to AI assistants" }],
  salon: [{ id: "treatwell", name: "Treatwell", url: "https://www.treatwell.de/partners/", why: "Booking platform people search for salons" }],
  doctor: [{ id: "jameda", name: "Jameda", url: "https://www.jameda.de", why: "Germany's main doctor rating site" }],
  trades: [{ id: "myhammer", name: "MyHammer", url: "https://www.my-hammer.de", why: "Where people look for tradespeople" }],
  hotel: [{ id: "tripadvisor", name: "Tripadvisor", url: "https://www.tripadvisor.de/Owners", why: "Travel answers" }],
  shop: [{ id: "yelp", name: "Yelp", url: "https://biz.yelp.de", why: "Yelp licenses its data to AI assistants" }],
};

export function listingChecklist(biz) {
  const items = [...COMMON, ...(BY_CATEGORY[biz.category] || [])];
  const nap = [biz.name, biz.address, [biz.postcode, biz.city].filter(Boolean).join(" "), biz.phone].filter(Boolean).join(", ");
  return { nap, items: items.map((i) => ({ ...i, step: `Claim or update the listing. Use exactly: ${nap}. Add hours, category, photos and the description below.` })) };
}
