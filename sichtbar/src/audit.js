// Website check: what an AI crawler can read on the business's own site.
// Plain fetch + regex on purpose (no browser); good enough for small business sites.

const UA = "SichtbarCheck/0.1 (+website visibility check)";

export async function fetchSite(url, { timeoutMs = 12000 } = {}) {
  if (!url) return { ok: false, error: "no website" };
  let u = url.trim();
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  const parsed = new URL(u);
  if (!["http:", "https:"].includes(parsed.protocol)) return { ok: false, error: "unsupported URL" };
  if (isPrivateHost(parsed.hostname) && process.env.SICHTBAR_ALLOW_PRIVATE !== "1") return { ok: false, error: "private address not allowed" };
  try {
    const res = await fetch(parsed, { redirect: "follow", signal: AbortSignal.timeout(timeoutMs), headers: { "user-agent": UA } });
    const type = res.headers.get("content-type") || "";
    if (!type.includes("html")) return { ok: false, status: res.status, error: `not an HTML page (${type || "unknown"})` };
    const html = (await res.text()).slice(0, 2_000_000);
    return { ok: res.ok, status: res.status, finalUrl: res.url, html };
  } catch (err) {
    return { ok: false, error: err.name === "TimeoutError" ? "site did not answer in time" : String(err.message || err) };
  }
}

// Basic guard so the checker can't be pointed at internal services (no DNS-rebinding protection).
export function isPrivateHost(h) {
  h = h.toLowerCase().replace(/^\[|\]$/g, "");
  return h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h === "::1" ||
    /^(127|10|0)\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^f[cd]/.test(h) && h.includes(":");
}

const strip = (h) =>
  h.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

function jsonLdTypes(html) {
  const types = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (n) => {
        if (Array.isArray(n)) return n.forEach(walk);
        if (n && typeof n === "object") {
          if (n["@type"]) [].concat(n["@type"]).forEach((t) => types.push(String(t)));
          if (n["@graph"]) walk(n["@graph"]);
        }
      };
      walk(JSON.parse(m[1].trim()));
    } catch { types.push("(invalid JSON-LD)"); }
  }
  return types;
}

const LOCAL_TYPES = /LocalBusiness|Restaurant|FoodEstablishment|CafeOrCoffeeShop|Bakery|HairSalon|BeautySalon|Dentist|Physician|MedicalClinic|Hotel|LodgingBusiness|Store|GroceryStore|HomeAndConstructionBusiness|Plumber|Electrician|AutoRepair|ProfessionalService/;

// Each check: id, label, pass (bool), weight, fix (plain-language instruction for the owner/team).
export function auditHtml(html, biz = {}, finalUrl = "") {
  const text = strip(html);
  const lower = text.toLowerCase();
  const types = jsonLdTypes(html);
  const imgs = (html.match(/<img\b/gi) || []).length;
  const phoneDigits = (biz.phone || "").replace(/\D/g, "").slice(-7);
  const has = (re) => re.test(html);
  const checks = [
    { id: "https", label: "Secure site (https)", pass: finalUrl.startsWith("https://"), weight: 5, fix: "Turn on HTTPS with your web host (usually free)." },
    { id: "title", label: "Page title names business and city", pass: titleOk(html, biz), weight: 10, fix: `Set the page title to "${biz.name || "Name"} – ${biz.specialty || "service"} in ${biz.city || "city"}".` },
    { id: "meta", label: "Meta description", pass: has(/<meta[^>]+name=["']description["'][^>]+content=["'][^"']{50,}/i), weight: 5, fix: "Add a 1–2 sentence description of what you offer and where." },
    { id: "schema", label: "LocalBusiness structured data (JSON-LD)", pass: types.some((t) => LOCAL_TYPES.test(t)), weight: 20, fix: "Paste the generated JSON-LD code into the page <head>." },
    { id: "nap", label: "Address and phone visible as text", pass: addressOk(text, biz) && (!phoneDigits || text.replace(/\D/g, "").includes(phoneDigits)), weight: 15, fix: "Show the full address and phone number as text (not inside an image) on every page footer." },
    { id: "hours", label: "Opening hours as text", pass: /(öffnungszeiten|opening hours|mo\s*[-–]\s*(fr|so)|montag|monday|\b\d{1,2}[:.]\d{2}\s*[-–]\s*\d{1,2}[:.]\d{2})/i.test(text), weight: 10, fix: "Write the opening hours as text on the homepage." },
    { id: "content", label: "Enough readable text for AI (300+ words)", pass: text.split(" ").length >= 300, weight: 10, fix: "Write the menu, services and prices as text. AI cannot read photos of menus." },
    { id: "faq", label: "FAQ section", pass: /(faq|häufige fragen|frequently asked)/i.test(lower) || types.includes("FAQPage"), weight: 10, fix: "Add the generated FAQ page (questions customers really ask)." },
    { id: "lang", label: "Language declared / more than one language", pass: has(/<html[^>]+lang=/i) && (has(/hreflang=/i) || /(english|deutsch|\ben\b\/|\/en\/)/i.test(html)), weight: 5, fix: "Add an English page and pages in your customers' languages." },
    { id: "viewport", label: "Works on phones (viewport tag)", pass: has(/<meta[^>]+name=["']viewport["']/i), weight: 5, fix: "Ask your web designer to make the site mobile-friendly." },
    { id: "reviews", label: "Mentions reviews or links to a review profile", pass: /(google\.[a-z.]+\/maps|g\.page|bewertung|reviews?|yelp\.|tripadvisor\.)/i.test(html), weight: 5, fix: "Link to your Google reviews and show a few real ones." },
  ];
  const max = checks.reduce((s, c) => s + c.weight, 0);
  const score = Math.round((checks.reduce((s, c) => s + (c.pass ? c.weight : 0), 0) / max) * 100);
  return { score, checks, words: text.split(" ").length, images: imgs, schemaTypes: types };
}

function titleOk(html, biz) {
  const t = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").toLowerCase();
  if (!t) return false;
  const nameWord = (biz.name || "").toLowerCase().split(/\s+/).find((w) => w.length > 2) || "";
  return (!nameWord || t.includes(nameWord)) && (!biz.city || t.includes(biz.city.toLowerCase()));
}

function addressOk(text, biz) {
  if (biz.address) {
    const street = biz.address.toLowerCase().split(/[,\d]/)[0].trim();
    if (street.length > 3) return text.toLowerCase().includes(street);
  }
  return /\b\d{5}\b/.test(text); // a German postcode at least
}

export async function auditWebsite(biz) {
  const site = await fetchSite(biz.website);
  if (!site.ok || !site.html) {
    return { reachable: false, error: site.error || `HTTP ${site.status}`, score: 0, checks: [
      { id: "site", label: "Website reachable", pass: false, weight: 100, fix: biz.website ? "The website could not be opened. Fix it or build a simple one-page site." : "Build a simple one-page website. AI answers rely heavily on business websites." },
    ] };
  }
  return { reachable: true, url: site.finalUrl, ...auditHtml(site.html, biz, site.finalUrl) };
}
