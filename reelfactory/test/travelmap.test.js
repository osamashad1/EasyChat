// 🌍 Travel map reel from a Google Maps Timeline export.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

process.env.REEL_DEMO = "1";
const run = promisify(execFile);
const { parseTimeline, travelStats, toLatLng, countryOf, simplify, km, cityOf, cityStops } = await import("../src/travelmap.js");
const { createApp } = await import("../src/server.js");

let dir;
before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "travel-")); });
after(async () => { await fs.rm(dir, { recursive: true, force: true }); });

// made-up trips: Dhaka (home, long stays) → Dubai → Frankfurt (flights) → Duisburg (train) → Copenhagen (flight)
const iso = (d) => new Date(Date.UTC(2019, 0, 1) + d * 864e5).toISOString();
const ios = [
  { startTime: iso(0), endTime: iso(200), visit: { topCandidate: { placeLocation: "geo:23.780600,90.407000" } } },
  { startTime: iso(200), endTime: iso(200.2), activity: { start: "geo:23.780600,90.407000", end: "geo:25.253200,55.365700", topCandidate: { type: "flying" } } },
  { startTime: iso(200.3), endTime: iso(200.6), activity: { start: "geo:25.253200,55.365700", end: "geo:50.037900,8.562200", topCandidate: { type: "flying" } } },
  { startTime: iso(200.7), endTime: iso(200.8), activity: { start: "geo:50.037900,8.562200", end: "geo:51.434400,6.762300", topCandidate: { type: "in train" } } },
  { startTime: iso(200.7), endTime: iso(200.8), timelinePath: [{ point: "geo:50.500000,8.000000", durationMinutesOffsetFromStartTime: "40" }, { point: "geo:51.000000,7.200000", durationMinutesOffsetFromStartTime: "90" }] },
  { startTime: iso(201), endTime: iso(400), visit: { topCandidate: { placeLocation: "geo:51.434400,6.762300" } } },
  { startTime: iso(400), endTime: iso(400.1), activity: { start: "geo:51.434400,6.762300", end: "geo:55.676100,12.568300", topCandidate: { type: "flying" } } },
  { startTime: iso(400.1), endTime: iso(403), visit: { topCandidate: { placeLocation: "geo:55.676100,12.568300" } } },
];

test("reads every Timeline export format", () => {
  assert.deepEqual(toLatLng("48.1351°, 11.5820°"), { lat: 48.1351, lng: 11.582 });
  assert.deepEqual(toLatLng({ latitudeE7: 514344000, longitudeE7: 67623000 }), { lat: 51.4344, lng: 6.7623 });
  assert.equal(toLatLng("geo:0,0"), null);
  assert.equal(toLatLng("hello"), null);
  const a = parseTimeline(ios);
  assert.equal(a.format, "phone-ios");
  assert.ok(a.points.length >= 12 && a.visits.length === 3);
  assert.ok(a.points.every((p, i) => i === 0 || p.t >= a.points[i - 1].t), "sorted by time");
  const b = parseTimeline({ semanticSegments: [{ startTime: iso(0), endTime: iso(1), visit: { topCandidate: { placeLocation: { latLng: "23.78°, 90.40°" } } } },
    { startTime: iso(1), endTime: iso(2), timelinePath: [{ point: "24.00°, 90.50°", time: iso(1.5) }] }] });
  assert.equal(b.format, "phone-android"); assert.equal(b.points.length, 2);
  const c = parseTimeline({ locations: [{ latitudeE7: 237806000, longitudeE7: 904070000, timestamp: iso(0) }, { latitudeE7: 252532000, longitudeE7: 553657000, timestampMs: String(Date.parse(iso(1))) }] });
  assert.equal(c.format, "takeout-records"); assert.equal(c.points.length, 2);
  const d = parseTimeline({ timelineObjects: [{ placeVisit: { location: { latitudeE7: 237806000, longitudeE7: 904070000 }, duration: { startTimestamp: iso(0), endTimestamp: iso(1) } } },
    { activitySegment: { activityType: "FLYING", startLocation: { latitudeE7: 237806000, longitudeE7: 904070000 }, endLocation: { latitudeE7: 252532000, longitudeE7: 553657000 }, duration: { startTimestamp: iso(1), endTimestamp: iso(1.2) } } }] });
  assert.equal(d.format, "takeout-semantic"); assert.ok(d.points.some((p) => p.fly));
});

test("stats: km, flights, countries (coastal cities too), years; home is the place you stay longest", () => {
  const s = travelStats(parseTimeline(ios));
  const direct = km({ lat: 23.7806, lng: 90.407 }, { lat: 25.2532, lng: 55.3657 }) + km({ lat: 25.2532, lng: 55.3657 }, { lat: 50.0379, lng: 8.5622 });
  assert.ok(s.km > direct && s.km < direct + 1500, `km ${s.km}`);
  assert.equal(s.flights, 3);
  assert.deepEqual(s.countries, ["Bangladesh", "United Arab Emirates", "Germany", "Denmark"]);
  assert.ok(Math.abs(s.home.lat - 51.43) < 0.02 || Math.abs(s.home.lat - 23.78) < 0.02);
  assert.equal(travelStats(parseTimeline(ios), { hideHome: false }).home, null, "home only kept when it is to be hidden");
  assert.equal(countryOf(41.0082, 28.9784), "Turkey");
  assert.equal(countryOf(30, -40), "");
  assert.throws(() => travelStats(parseTimeline([])), /no locations/);
});

test("city names: airports count as their city, neighbours stay apart, stops in order", () => {
  const at = (a, b) => cityOf(a, b)?.name;
  assert.equal(at(25.2532, 55.3657), "Dubai");
  assert.equal(at(50.0379, 8.5622), "Frankfurt am Main");
  assert.equal(at(23.8433, 90.3978), "Dhaka");
  assert.equal(at(51.4344, 6.7623), "Duisburg");
  assert.equal(at(51.4271, 6.8825), "Mülheim");
  assert.equal(at(21.4272, 92.0058), "Cox's Bazar");
  assert.equal(cityOf(30, -40), null);
  assert.equal(cityOf(55.6761, 12.5683).country, "Denmark");
  const st = cityStops(parseTimeline(ios));
  assert.deepEqual(st.map((x) => x.name), ["Dhaka", "Duisburg", "Copenhagen"]);
  const s = travelStats(parseTimeline(ios));
  assert.equal(s.cities, 3); assert.ok(s.topCities.includes("Copenhagen"));
});

test("simplify keeps flights and caps the drawing size", () => {
  const pts = Array.from({ length: 50000 }, (_, i) => ({ t: i, lat: 50 + i * 1e-4, lng: 7, fly: i % 9000 === 0 }));
  const s = simplify(pts, 2000);
  assert.ok(s.length <= 2000 + 10);
  assert.ok(pts.filter((p) => p.fly).every((p) => s.includes(p)));
});

test("upload route: stats at once, video made in the background, file not kept, empty file explained", async () => {
  const vert = path.join(dir, "v.mp4");
  await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1080x1920:d=2:r=30", "-pix_fmt", "yuv420p", vert]);
  let got = null;
  const app = createApp({ dataDir: path.join(dir, "srv"), token: "owner-pass-123", postTz: "UTC",
    travelRender: async (data, out, o) => { got = { n: data.length, o }; await fs.copyFile(vert, out); return { file: out, seconds: 2 }; } });
  await app.ready;
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const r = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "owner", password: "owner-pass-123" }) });
    const ck = r.headers.get("set-cookie").split(";")[0];
    const c = await (await fetch(`${base}/api/clients`, { method: "POST", headers: { cookie: ck, "content-type": "application/json" }, body: JSON.stringify({ name: "Bangla Abroad", topics: "travel" }) })).json();
    const up = (body, q = "") => fetch(`${base}/api/clients/${c.id}/travelmap${q}`, { method: "POST", headers: { cookie: ck, "content-type": "application/octet-stream" }, body });
    const empty = await up("[\n\n]");
    assert.equal(empty.status, 400); assert.match((await empty.json()).error, /no locations/);
    assert.equal((await up("not json")).status, 400);
    const ok = await up(JSON.stringify(ios), "?lang=bn");
    assert.equal(ok.status, 202);
    const d = await ok.json();
    assert.equal(d.stats.countries.length, 4); assert.equal(d.stats.home, undefined, "home spot never sent back");
    assert.equal(d.stats.stops, undefined, "city stops (with coordinates) never sent back"); assert.equal(d.stats.cities, 3);
    let st = {};
    for (let i = 0; i < 50 && st.state !== "ready"; i++) { await new Promise((z) => setTimeout(z, 100)); st = await (await fetch(`${base}/api/clients/${c.id}/travelmap`, { headers: { cookie: ck } })).json(); }
    assert.equal(st.state, "ready", JSON.stringify(st));
    assert.deepEqual(got, { n: ios.length, o: { brand: got.o.brand, lang: "bn", hideHome: true } });
    const pl = await (await fetch(`${base}/api/plans/${d.plan}`, { headers: { cookie: ck } })).json();
    const it = pl.items[d.n];
    assert.equal(it.state, "needs_review"); assert.ok(it.final && it.travel && it.file);
    assert.match(it.title, /বছর/);
    assert.match(it.video.caption, /📍 .*Copenhagen/);
    const files = await fs.readdir(path.join(dir, "srv"), { recursive: true });
    assert.ok(!files.some((f) => /timeline/i.test(f) && f.endsWith(".json") && !f.endsWith("travelmap.json")), "the location file is not kept");
    const saved = await fs.readFile(path.join(dir, "srv", "clients", c.id, "travelmap.json"), "utf8");
    assert.ok(!saved.includes("90.407") && !saved.includes("\"home\""), "no coordinates stored");
  } finally { srv.close(); }
});
