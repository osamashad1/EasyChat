// 🌍 Travel map reel from your Google Maps Timeline: "N years. X km. One video."
// Reads every Timeline export format (phone export: iPhone array or Android `semanticSegments`; Google Takeout
// `Records.json` / Semantic Location History), works out the stats (km, countries, places, flights, years) and
// renders an animated vertical map video: the route draws itself year by year while the camera follows you,
// then the totals. Your home area is hidden by default (a Timeline shows where you live).
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { geoContains, geoBounds } from "d3-geo";
import { feature } from "topojson-client";
import { musicBed, FONTS } from "./motion.js";

const require = createRequire(import.meta.url);
const run = promisify(execFile);
const W = 1080, H = 1920, FPS = 30;
const MODS = path.join(path.dirname(fileURLToPath(import.meta.url)), "../node_modules");
const R_EARTH = 6371.0088;

// ---------- reading the export ----------
// "48.1351°, 11.5820°" | "geo:48.1351,11.5820" | { latitudeE7, longitudeE7 } | { latLng: "…" }
export function toLatLng(v) {
  if (!v) return null;
  if (typeof v === "object") {
    if (v.latitudeE7 != null && v.longitudeE7 != null) return { lat: v.latitudeE7 / 1e7, lng: v.longitudeE7 / 1e7 };
    if (v.latLng) return toLatLng(v.latLng);
    if (v.LatLng) return toLatLng(v.LatLng);
    if (v.placeLocation) return toLatLng(v.placeLocation);
    if (v.point) return toLatLng(v.point);
    return null;
  }
  const m = String(v).replace(/^geo:/, "").match(/(-?\d+(?:\.\d+)?)\s*°?\s*,\s*(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0) ? { lat, lng } : null;
}
const ms = (x) => { const t = Date.parse(x); return Number.isFinite(t) ? t : null; };

// Returns { points: [{ t, lat, lng, kind: "visit"|"path", fly? }], visits: [{ t, lat, lng, minutes }], format }
export function parseTimeline(data) {
  const points = [], visits = [];
  const add = (t, ll, kind = "path", extra = {}) => { if (ll && t != null) points.push({ t, lat: ll.lat, lng: ll.lng, kind, ...extra }); };
  const seg = (s) => {
    const t0 = ms(s.startTime), t1 = ms(s.endTime) ?? t0;
    if (s.visit) {
      const ll = toLatLng(s.visit.topCandidate?.placeLocation ?? s.visit.topCandidate);
      if (ll && t0 != null) { add(t0, ll, "visit"); visits.push({ t: t0, ...ll, minutes: Math.max(1, ((t1 ?? t0) - t0) / 6e4), type: s.visit.topCandidate?.semanticType || "" }); }
    }
    if (s.activity) {
      const type = String(s.activity.topCandidate?.type || "").toUpperCase();
      const fly = /FLY|PLANE/.test(type);
      add(t0, toLatLng(s.activity.start), "path", { fly }); add(t1, toLatLng(s.activity.end), "path", { fly });
    }
    for (const p of s.timelinePath || []) {
      const t = p.time ? ms(p.time) : t0 != null && p.durationMinutesOffsetFromStartTime != null ? t0 + Number(p.durationMinutesOffsetFromStartTime) * 6e4 : null;
      add(t, toLatLng(p.point ?? p), "path");
    }
  };
  let format = "unknown";
  if (Array.isArray(data)) { format = "phone-ios"; data.forEach(seg); }
  else if (data && typeof data === "object") {
    if (Array.isArray(data.semanticSegments)) { format = "phone-android"; data.semanticSegments.forEach(seg);
      for (const r of data.rawSignals || []) if (r.position) add(ms(r.position.timestamp), toLatLng(r.position.LatLng ?? r.position.latLng), "path"); }
    if (Array.isArray(data.locations)) { format = "takeout-records"; for (const l of data.locations) add(ms(l.timestamp) ?? (l.timestampMs ? Number(l.timestampMs) : null), toLatLng(l), "path"); }
    if (Array.isArray(data.timelineObjects)) { format = "takeout-semantic";
      for (const o of data.timelineObjects) {
        if (o.placeVisit) { const ll = toLatLng(o.placeVisit.location), t = ms(o.placeVisit.duration?.startTimestamp), t1 = ms(o.placeVisit.duration?.endTimestamp);
          if (ll && t != null) { add(t, ll, "visit"); visits.push({ t, ...ll, minutes: Math.max(1, ((t1 ?? t) - t) / 6e4) }); } }
        if (o.activitySegment) { const a = o.activitySegment, fly = /FLY/.test(a.activityType || "");
          add(ms(a.duration?.startTimestamp), toLatLng(a.startLocation), "path", { fly }); add(ms(a.duration?.endTimestamp), toLatLng(a.endLocation), "path", { fly }); }
      }
    }
  }
  points.sort((a, b) => a.t - b.t);
  return { points, visits, format };
}

export function km(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}

// ---------- countries (offline, from Natural Earth borders) ----------
let COUNTRIES = null;
function countries() {
  if (COUNTRIES) return COUNTRIES;
  const topo = require("world-atlas/countries-50m.json");
  COUNTRIES = feature(topo, topo.objects.countries).features.map((f) => ({ f, name: f.properties.name, b: geoBounds(f) }));
  return COUNTRIES;
}
const inBox = ([[x0, y0], [x1, y1]], lng, lat) => lat >= y0 - 0.1 && lat <= y1 + 0.1 && (x0 <= x1 ? lng >= x0 - 0.1 && lng <= x1 + 0.1 : lng >= x0 - 0.1 || lng <= x1 + 0.1);
const hit = (lat, lng) => { for (const c of countries()) if (inBox(c.b, lng, lat) && geoContains(c.f, [lng, lat])) return c.name; return ""; };
// coastal cities can fall "in the sea" on simplified borders: then look around (up to ~30 km)
export function countryOf(lat, lng) {
  const c = hit(lat, lng);
  if (c) return c;
  for (const r of [0.08, 0.16, 0.28]) for (let a = 0; a < 8; a++) {
    const x = hit(lat + r * Math.sin((a * Math.PI) / 4), lng + (r * Math.cos((a * Math.PI) / 4)) / Math.max(0.3, Math.cos((lat * Math.PI) / 180)));
    if (x) return x;
  }
  return "";
}

// ---------- cities (offline, GeoNames: every town over 1,000 people) ----------
let CITY = null;
function cityIndex() {
  if (CITY) return CITY;
  CITY = new Map();
  for (const c of require("all-the-cities")) {
    const [lng, lat] = c.loc.coordinates, k = `${Math.floor(lat)},${Math.floor(lng)}`;
    if (!CITY.has(k)) CITY.set(k, []);
    CITY.get(k).push({ name: c.name, cc: c.country, pop: c.population || 0, lat, lng });
  }
  return CITY;
}
const REGION = (() => { try { return new Intl.DisplayNames(["en"], { type: "region" }); } catch { return null; } })();
export const countryName = (cc) => { try { return (REGION && cc && REGION.of(cc)) || cc || ""; } catch { return cc || ""; } };
// The city a spot belongs to: a city of 100k+ you are inside, else the big city nearby (airports and suburbs count as it).
export function cityOf(lat, lng) {
  const idx = cityIndex(), near = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const c of idx.get(`${Math.floor(lat) + a},${Math.floor(lng) + b}`) || []) {
    const d = km({ lat, lng }, c); if (d <= 45) near.push({ ...c, d });
  }
  if (!near.length) return null;
  // a big city a little further away wins over a small town next door (airports, suburbs)
  const score = (c) => (c.pop + 1000) / (1 + (c.d / 15) ** 2);
  const inside = near.filter((c) => c.d <= 4 && c.pop >= 100000).sort((x, y) => y.pop - x.pop)[0];
  const close = inside || near.sort((x, y) => score(y) - score(x))[0];
  return { name: plainName(close.name), cc: close.cc, country: countryName(close.cc), lat: close.lat, lng: close.lng };
}
// "Cox’s Bāzār" → "Cox's Bazar" (keeps ü, é, ø: people know those)
const plainName = (n) => n.normalize("NFD").replace(/[\u0304\u0306\u0307\u0323\u0331\u0325\u032E]/g, "").normalize("NFC").replace(/’/g, "'");
// Stops: the cities you stayed in, in order (a new stop each time you arrive in another city).
export function cityStops({ points, visits }) {
  const src = visits.length ? visits : points.filter((p, i) => i % Math.max(1, Math.floor(points.length / 4000)) === 0);
  const stops = [], memo = new Map();
  for (const v of src) {
    const k = `${v.lat.toFixed(2)},${v.lng.toFixed(2)}`;
    if (!memo.has(k)) memo.set(k, cityOf(v.lat, v.lng));
    const c = memo.get(k);
    if (!c) continue;
    const last = stops.at(-1);
    if (last && last.name === c.name && last.cc === c.cc) { last.minutes += v.minutes || 1; continue; }
    stops.push({ t: v.t, name: c.name, cc: c.cc, country: c.country, lat: c.lat, lng: c.lng, minutes: v.minutes || 1 });
  }
  return stops;
}

// ---------- the numbers ----------
export function travelStats({ points, visits }, { hideHome = true } = {}) {
  if (points.length < 2) throw new Error("This Timeline file has no locations. Export it again from Google Maps (see the guide in ReelDesk).");
  let total = 0, flights = 0, longest = { km: 0 };
  // drop GPS noise: a jump faster than 1000 km/h that is not marked as a flight is still counted (it was a flight)
  for (let i = 1; i < points.length; i++) {
    const d = km(points[i - 1], points[i]);
    if (d < 0.05) continue;
    total += d;
    const hours = Math.max(1 / 60, (points[i].t - points[i - 1].t) / 36e5);
    if (points[i].fly || (d > 300 && d / hours > 250)) { flights++; points[i].fly = true; if (d > longest.km) longest = { km: d, from: points[i - 1], to: points[i] }; }
  }
  // places: visit clusters (~1 km), home = where most time was spent
  const cell = (p, k = 100) => `${Math.round(p.lat * k)},${Math.round(p.lng * k)}`;
  const time = new Map();
  for (const v of visits.length ? visits : points) time.set(cell(v), (time.get(cell(v)) || 0) + (v.minutes || 1));
  const homeKey = [...time.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const home = homeKey ? { lat: Number(homeKey.split(",")[0]) / 100, lng: Number(homeKey.split(",")[1]) / 100 } : null;
  const places = new Set((visits.length ? visits : points).map((v) => cell(v, 20))).size; // ~5 km apart
  // countries: one lookup per ~50 km cell
  const seen = new Map(), order = [];
  for (const p of points) {
    const k = cell(p, 2);
    if (seen.has(k)) continue;
    const c = countryOf(p.lat, p.lng); seen.set(k, c);
    if (c && !order.includes(c)) order.push(c);
  }
  const stops = cityStops({ points, visits }), byCity = new Map();
  for (const st of stops) { const k = `${st.name}|${st.cc}`; const o = byCity.get(k) || { name: st.name, country: st.country, cc: st.cc, visits: 0, minutes: 0 }; o.visits++; o.minutes += st.minutes; byCity.set(k, o); }
  const cities = [...byCity.values()];
  const topCities = cities.slice().sort((a, b) => b.visits - a.visits || b.minutes - a.minutes).slice(0, 8).map((c) => c.name);
  const first = new Date(points[0].t), last = new Date(points.at(-1).t);
  const years = Math.max(1, Math.round(((last - first) / 3.15576e10) * 10) / 10);
  return { km: Math.round(total), flights, longest: Math.round(longest.km), countries: order, places, cities: cities.length, topCities, stops, years, from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10),
    aroundEarth: Number((total / 40075).toFixed(1)), toMoon: Number((total / 384400).toFixed(2)), home: hideHome ? home : null, points: points.length };
}

// fewer points for drawing (keeps flights and the shape of every trip)
export function simplify(points, max = 12000) {
  const out = [];
  let last = null;
  const step = points.length > max * 4 ? 3 : points.length > max ? 1 : 0.2; // km between kept points
  for (const p of points) if (!last || p.fly || km(last, p) >= step) { out.push(p); last = p; }
  if (out.length <= max) return out;
  const k = out.length / max;
  return out.filter((p, i) => p.fly || Math.floor(i / k) !== Math.floor((i - 1) / k));
}

// ---------- the video ----------
const TXT = {
  en: { cities: "cities", years: (y) => `${y} years.`, km: (k) => `${k.toLocaleString("en")} km.`, one: "One video.", kmL: "km travelled", ctr: "countries", pl: "places", fl: "flights", earth: (x) => `${x}× around the Earth`, moon: (x) => `${x}× the way to the Moon`, cta: "How many years of Timeline do you have? 👇", home: "home area hidden" },
  bn: { cities: "শহর", years: (y) => `${y} বছর।`, km: (k) => `${k.toLocaleString("en")} কিমি।`, one: "একটা ভিডিও।", kmL: "কিমি ভ্রমণ", ctr: "দেশ", pl: "জায়গা", fl: "ফ্লাইট", earth: (x) => `পৃথিবী ${x} বার ঘোরা`, moon: (x) => `চাঁদের পথের ${x} গুণ`, cta: "আপনার টাইমলাইন কত বছরের? 👇", home: "বাসার এলাকা লুকানো" },
};

function page({ pts, stats, lang, brand, seconds, journey }) {
  const T = TXT[lang] || TXT.en, nm = (f) => pathToFileURL(path.join(MODS, f)).href;
  const land = require("world-atlas/land-50m.json"), borders = require("world-atlas/countries-110m.json");
  const { stops = [], ...st } = stats;
  const top = new Set(stats.topCities || []), stay = new Map();
  for (const c of stops) stay.set(c.name, (stay.get(c.name) || 0) + c.minutes);
  const homeCity = [...stay.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  const data = { pts: pts.map((p) => [Number(p.lng.toFixed(4)), Number(p.lat.toFixed(4)), Math.round(p.t / 1000), p.fly ? 1 : 0]), stats: st, seconds, journey, home: stats.home,
    stops: stops.map((c) => [Number(c.lng.toFixed(3)), Number(c.lat.toFixed(3)), Math.round(c.t / 1000), c.name, c.country, top.has(c.name) ? 1 : 0, c.name === homeCity ? 1 : 0]) };
  const L = { years: T.years(stats.years), km: T.km(stats.km), one: T.one, kmL: T.kmL, ctr: T.ctr, pl: T.pl, fl: T.fl, earth: T.earth(stats.aroundEarth), moon: T.moon(stats.toMoon), cta: T.cta, home: T.home };
  const hl = brand?.accent || "#ffb020";
  return `<!doctype html><html><head><meta charset="utf-8"><style>${FONTS}
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#05070d}
canvas{position:absolute;inset:0}
.t{position:absolute;left:70px;right:70px;color:#fff;font:900 128px/1.05 Inter,NotoBn,sans-serif;text-shadow:0 6px 30px #000;opacity:0}
.t b{color:${hl}}
#hook{top:260px}#hook div{opacity:0;transform:translateY(30px)}
#yr{top:150px;font-size:150px;letter-spacing:-4px}
#ct{top:330px;font:800 54px Inter,NotoBn,sans-serif;color:#cfd6e6}
#cards{position:absolute;left:70px;right:70px;bottom:300px;display:grid;grid-template-columns:1fr 1fr;gap:22px;opacity:0}
.c{background:rgba(12,16,28,.72);border:2px solid rgba(255,255,255,.12);border-radius:30px;padding:26px 30px;backdrop-filter:blur(8px)}
.c b{display:block;font:900 84px/1 Inter,sans-serif;color:${hl}}.c span{font:700 38px Inter,NotoBn,sans-serif;color:#dfe5f2}
.wide{grid-column:span 2}.wide b{font-size:58px;color:#fff}
#list{font:700 34px/1.35 Inter,NotoBn,sans-serif;color:#cfd6e6;margin-top:10px}
#cta{bottom:118px;top:auto;font-size:50px;line-height:1.15;text-align:center}
#brand{position:absolute;bottom:52px;left:0;right:0;text-align:center;font:800 34px Inter,sans-serif;color:rgba(255,255,255,.55);letter-spacing:3px}
#tops{font:800 34px/1.35 Inter,NotoBn,sans-serif;color:${hl};margin-top:10px}
#city{position:absolute;left:70px;bottom:250px;opacity:0;transform-origin:left bottom}
#city .pin{display:inline-flex;align-items:center;gap:18px;background:rgba(8,11,20,.78);border:3px solid ${hl};border-radius:999px;padding:18px 38px 18px 26px;box-shadow:0 12px 40px rgba(0,0,0,.55)}
#city .nm{font:900 78px/1 Inter,NotoBn,sans-serif;color:#fff;letter-spacing:-1px;max-width:820px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#city .co{display:block;font:700 34px Inter,NotoBn,sans-serif;color:#cfd6e6;margin:12px 0 0 30px}
#homeNote{position:absolute;top:60px;right:60px;font:700 28px Inter,NotoBn,sans-serif;color:rgba(255,255,255,.5)}
</style></head><body>
<canvas id="cv" width="${W}" height="${H}"></canvas>
<div class="t" id="hook"><div>${L.years}</div><div><b>${L.km}</b></div><div>${L.one}</div></div>
<div class="t" id="yr"></div><div class="t" id="ct"></div>
<div id="city"><div class="pin"><span style="font-size:64px">📍</span><span class="nm" id="cityN"></span></div><span class="co" id="cityC"></span></div>
<div id="cards"><div class="c"><b id="cK">0</b><span>${L.kmL}</span></div><div class="c"><b>${stats.countries.length}</b><span>${L.ctr}</span></div>
<div class="c"><b>${stats.cities || stats.places}</b><span>${stats.cities ? T.cities : L.pl}</span></div><div class="c"><b>${stats.flights}</b><span>${L.fl}</span></div>
<div class="c wide"><b>🌍 ${L.earth}</b><div id="list">${stats.countries.slice(0, 14).join(" · ")}${stats.countries.length > 14 ? " …" : ""}</div>${(stats.topCities || []).length ? `<div id="tops">📍 ${stats.topCities.slice(0, 6).map((x) => x.replace(/[<&]/g, "")).join(" · ")}</div>` : ""}</div></div>
<div class="t" id="cta">${L.cta}</div><div id="brand">${(brand?.name || "").replace(/[<&]/g, "")}</div>
${stats.home ? `<div id="homeNote">🔒 ${L.home}</div>` : ""}
<script src="${nm("d3-array/dist/d3-array.min.js")}"></script><script src="${nm("d3-geo/dist/d3-geo.min.js")}"></script><script src="${nm("topojson-client/dist/topojson-client.min.js")}"></script>
<script>
const D=${JSON.stringify(data)}, LAND=topojson.feature(${JSON.stringify(land)},"land"), BORD=topojson.mesh(${JSON.stringify(borders)},${JSON.stringify(borders)}.objects.countries,(a,b)=>a!==b);
const cv=document.getElementById("cv"),ctx=cv.getContext("2d"),HL=${JSON.stringify(hl)};
const P=D.pts, n=P.length, [J0,J1]=D.journey, END=D.seconds;
const ease=(x)=>x<0?0:x>1?1:x<.5?2*x*x:1-Math.pow(-2*x+2,2)/2, clamp=(x)=>Math.max(0,Math.min(1,x));
// camera keyframes: the bounds of the recent route, smoothed
function boundsOf(a,b){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=a;i<=b;i++){const p=P[i];x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1]);}
  const cx=(x0+x1)/2,cy=(y0+y1)/2,s=Math.max(x1-x0,(y1-y0)*1.2,1.5);return [cx,cy,s];}
const KEYS=[];for(let k=0;k<=60;k++){const i=Math.round((n-1)*k/60);KEYS.push(boundsOf(Math.max(0,i-Math.max(8,Math.round(n*.08))),i));}
const ALL=boundsOf(0,n-1);
function cam(f){if(f<=0)return [ALL[0],ALL[1],Math.min(300,ALL[2]*1.6)];const x=f*60,k=Math.min(59,Math.floor(x)),u=x-k;const a=KEYS[k],b=KEYS[k+1];
  // smooth: average of neighbours
  return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,(a[2]+(b[2]-a[2])*u)*1.5];}
function proj(c,dy=0){const p=d3.geoMercator().rotate([-c[0],0]).center([0,c[1]]).translate([${W}/2,${H}/2+80-dy]);const s=Math.min(1e6,(${W}*0.62)/(c[2]*Math.PI/180));return p.scale(Math.max(150,s));}
function lerpCam(a,b,u){return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,Math.exp(Math.log(a[2])+(Math.log(b[2])-Math.log(a[2]))*u)];}
// when the head reaches each city (video seconds), and which arrivals get the big name card (no flicker)
const easeInv=(y)=>y<.5?Math.sqrt(y/2):1-Math.sqrt(2*(1-y))/2;
const idxAt=(ts)=>{let lo=0,hi=n-1;while(lo<hi){const m=(lo+hi)>>1;if(P[m][2]<ts)lo=m+1;else hi=m;}return lo;};
const S=D.stops.map((s)=>({lng:s[0],lat:s[1],name:s[3],country:s[4],top:s[5],home:s[6],at:J0+easeInv(idxAt(s[2])/Math.max(1,n-1))*(J1-J0)}));
const CARDS=[];for(const s of S){const last=CARDS.at(-1);if(last&&last.name===s.name)continue;if(last&&s.at-last.at<0.75){if((last.home&&!s.home)||(s.top&&!last.top&&!s.home))CARDS[CARDS.length-1]=s;continue;}if(s.home&&last&&!last.home&&s.at-last.at<1.1)continue;CARDS.push(s);}
window.seek=(t)=>{
  const f=clamp((t-J0)/(J1-J0)), fe=ease(f);
  // camera: world → follow the route → world again at the end
  let c; const start=[ALL[0],ALL[1],Math.max(160,ALL[2]*2.2)], fin=[ALL[0],ALL[1],Math.max(8,ALL[2]*1.05)];
  if(t<J0) c=lerpCam([20,20,360],start,ease(t/J0)); else if(t<=J1) c=lerpCam(start,cam(f),Math.min(1,(t-J0)/1.2)); else c=lerpCam(cam(1),fin,ease((t-J1)/1.6));
  const pr=proj(c,t>J1?470*ease((t-J1)/1.6):0), path=d3.geoPath(pr,ctx);
  ctx.fillStyle="#05070d";ctx.fillRect(0,0,${W},${H});
  const g=ctx.createRadialGradient(${W}/2,${H}*.45,100,${W}/2,${H}*.45,1100);g.addColorStop(0,"#0d1630");g.addColorStop(1,"#05070d");ctx.fillStyle=g;ctx.fillRect(0,0,${W},${H});
  ctx.beginPath();path(LAND);ctx.fillStyle="#18223a";ctx.fill();ctx.strokeStyle="#2b3a5c";ctx.lineWidth=1.2;ctx.stroke();
  ctx.beginPath();path(BORD);ctx.strokeStyle="rgba(120,140,190,.25)";ctx.lineWidth=1;ctx.stroke();
  // home area: a soft blur instead of the exact spot
  if(D.home){const h=pr([D.home.lng,D.home.lat]);if(h){const r=Math.max(18,pr.scale()*0.0016);const hg=ctx.createRadialGradient(h[0],h[1],0,h[0],h[1],r*2.4);hg.addColorStop(0,"rgba(255,255,255,.22)");hg.addColorStop(1,"rgba(255,255,255,0)");ctx.fillStyle=hg;ctx.beginPath();ctx.arc(h[0],h[1],r*2.4,0,7);ctx.fill();}}
  const upto=t>J1?n-1:Math.floor(fe*(n-1));
  // the route: ground in the accent colour, flights as thin white arcs
  ctx.lineCap="round";ctx.lineJoin="round";
  const near=(p)=>D.home&&Math.abs(p[1]-D.home.lat)<0.02&&Math.abs(p[0]-D.home.lng)<0.03;
  ctx.shadowColor=HL;ctx.shadowBlur=14;ctx.strokeStyle=HL;ctx.lineWidth=t>J1?5:4;ctx.beginPath();
  let pen=false;for(let i=1;i<=upto;i++){const a=P[i-1],b=P[i];if(b[3]||near(a)||near(b)){pen=false;continue;}const A=pr(a),B=pr(b);if(!pen){ctx.moveTo(A[0],A[1]);pen=true;}ctx.lineTo(B[0],B[1]);}ctx.stroke();
  ctx.shadowBlur=8;ctx.shadowColor="#fff";ctx.strokeStyle="rgba(255,255,255,.75)";ctx.lineWidth=2.2;
  for(let i=1;i<=upto;i++){const b=P[i];if(!b[3])continue;ctx.beginPath();path({type:"LineString",coordinates:[P[i-1].slice(0,2),b.slice(0,2)]});ctx.stroke();}
  ctx.shadowBlur=0;
  // the head: where you are now
  if(t>=J0&&t<=J1+0.3){const h=pr(P[upto]);const pulse=10+6*Math.sin(t*9);ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(h[0],h[1],9,0,7);ctx.fill();ctx.strokeStyle=HL;ctx.lineWidth=4;ctx.beginPath();ctx.arc(h[0],h[1],pulse+8,0,7);ctx.stroke();}
  // city dots and names (the most visited ones are named on the map)
  ctx.textAlign="center";ctx.textBaseline="bottom";
  const named=new Set(),boxes=[];ctx.font="800 30px Inter, sans-serif";
  for(const s of S){if(s.at>t||(t<J0))break;const q=pr([s.lng,s.lat]);if(!q)continue;ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(q[0],q[1],5,0,7);ctx.fill();
    if(s.top&&!named.has(s.name)){named.add(s.name);const w=ctx.measureText(s.name).width+16,bx=[q[0]-w/2,q[1]-50,q[0]+w/2,q[1]-8];if(boxes.some((b)=>bx[0]<b[2]&&bx[2]>b[0]&&bx[1]<b[3]&&bx[3]>b[1]))continue;boxes.push(bx);const a=clamp((t-s.at)*3);ctx.globalAlpha=a;ctx.font="800 30px Inter, sans-serif";ctx.lineWidth=7;ctx.strokeStyle="rgba(5,7,13,.85)";ctx.strokeText(s.name,q[0],q[1]-14);ctx.fillStyle="#fff";ctx.fillText(s.name,q[0],q[1]-14);ctx.globalAlpha=1;}}
  // the big name card for the city you just arrived in
  const cityEl=document.getElementById("city");let cur=null;for(const s of CARDS){if(s.at<=t)cur=s;else break;}
  if(cur&&t>J0+0.3&&t<J1+0.5){const k=clamp((t-cur.at)*5);cityEl.style.opacity=Math.min(1,0.25+k)*(t>J1?clamp((J1+0.5-t)*2):1);cityEl.style.transform="scale("+(0.86+0.14*(1-Math.pow(1-k,3)))+")";
    document.getElementById("cityN").textContent=cur.name;document.getElementById("cityC").textContent=cur.country;}else cityEl.style.opacity=0;
  // texts
  const hook=document.getElementById("hook");hook.style.opacity=t<J0+0.4?1:Math.max(0,1-(t-J0-0.4)*3);
  [...hook.children].forEach((d,i)=>{const u=clamp((t-0.25-i*0.55)*3);d.style.opacity=u;d.style.transform="translateY("+(30-30*u)+"px)";});
  const yr=document.getElementById("yr"),ct=document.getElementById("ct"),inJ=t>J0+0.5&&t<J1+0.4;
  yr.style.opacity=ct.style.opacity=inJ?1:0;
  if(inJ){const d=new Date(P[upto][2]*1000);yr.textContent=d.getUTCFullYear();ct.textContent=Math.round(D.stats.km*fe).toLocaleString("en")+" "+${JSON.stringify(lang === "bn" ? "কিমি" : "km")}+(S.length?" · "+new Set(S.filter((s)=>s.at<=t).map((s)=>s.name)).size+" "+(new Set(S.filter((s)=>s.at<=t).map((s)=>s.name)).size===1?${JSON.stringify(lang === "bn" ? "শহর" : "city")}:${JSON.stringify(T.cities)}):"");}
  const cards=document.getElementById("cards"),u=clamp((t-J1-1.2)*2.5);cards.style.opacity=u;cards.style.transform="translateY("+(60-60*u)+"px)";
  document.getElementById("cK").textContent=Math.round(D.stats.km*ease(clamp((t-J1-1.2)/1.4))).toLocaleString("en");
  document.getElementById("cta").style.opacity=clamp((t-END+2.6)*3);
  return [Math.round(t*30)].join();
};
</script></body></html>`;
}

// data: the parsed JSON of the export. Returns { file, seconds, stats }.
export async function renderTravelMap(data, outFile, { brand = {}, lang = "en", hideHome = true, seconds = 24, music = true, workDir } = {}) {
  const parsed = parseTimeline(data);
  const stats = travelStats(parsed, { hideHome });
  const pts = simplify(parsed.points);
  const journey = [3.2, Math.max(9, seconds - 7.5)];
  const dir = workDir || (await fs.mkdtemp(path.join(os.tmpdir(), "travel-")));
  const html = path.join(dir, "map.html");
  await fs.writeFile(html, page({ pts, stats, lang, brand, seconds, journey }));
  const { chromium } = require("playwright");
  const frames = Math.round(seconds * FPS), browser = await chromium.launch();
  try {
    const K = Math.max(1, Math.min(4, os.cpus().length));
    const per = Math.ceil(frames / K);
    await Promise.all(Array.from({ length: K }, async (_, w) => {
      const p = await browser.newPage({ viewport: { width: W, height: H } });
      await p.goto(pathToFileURL(html).href);
      await p.evaluate(() => document.fonts.ready);
      for (let i = w * per; i < Math.min(frames, (w + 1) * per); i++) {
        await p.evaluate((x) => window.seek(x), i / FPS);
        await p.screenshot({ path: path.join(dir, `f${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 90 });
      }
      await p.close();
    }));
  } finally { await browser.close(); }
  const args = ["-v", "error", "-y", "-framerate", String(FPS), "-i", path.join(dir, "f%05d.jpg")];
  if (music) { await musicBed(seconds, "midnight", path.join(dir, "m.wav")); args.push("-i", path.join(dir, "m.wav")); }
  args.push("-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", "-crf", "19", "-movflags", "+faststart", ...(music ? ["-c:a", "aac", "-b:a", "160k", "-shortest"] : []), outFile);
  await run("ffmpeg", args);
  if (!workDir) await fs.rm(dir, { recursive: true, force: true });
  return { file: outFile, seconds, stats };
}
