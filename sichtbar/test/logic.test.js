import { test } from "node:test";
import assert from "node:assert/strict";
import { buildQuestions } from "../src/questions.js";
import { auditHtml, isPrivateHost } from "../src/audit.js";
import { localExtract } from "../src/ai.js";
import { summarize, positionPoints, overallScore } from "../src/engine.js";
import { jsonLd } from "../src/listings.js";
import { validateClient } from "../src/server.js";

const biz = { name: "Rupsha Kitchen", city: "Duisburg", district: "Hochfeld", category: "restaurant", specialty: "Bangladeshi", address: "Wanheimer Str. 12", phone: "+49 203 555 0101", customer_langs: ["bn"] };

test("questions fill city, specialty and own-language phrasing", () => {
  const qs = buildQuestions(biz);
  assert.ok(qs.length >= 6 && qs.length <= 15);
  assert.ok(qs.every((q) => !q.text.includes("{")));
  assert.ok(qs.some((q) => q.text === "Best Bangladeshi restaurant in Duisburg?"));
  assert.ok(qs.some((q) => q.lang === "bn"));
  assert.equal(buildQuestions(biz, { max: 5 }).length, 5);
});

test("website audit finds schema, address, hours and gaps", () => {
  const good = `<html lang="de"><head><title>Rupsha Kitchen – Bangladeshi in Duisburg</title>
    <meta name="viewport" content="width=device-width"><meta name="description" content="Authentic Bangladeshi food in Duisburg Hochfeld, open daily with halal options.">
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"Restaurant","name":"Rupsha Kitchen"}</script></head>
    <body>${"Curry rice dal biryani ".repeat(80)} Wanheimer Str. 12, 47053 Duisburg. Tel +49 203 555 0101. Öffnungszeiten Mo-So 12:00-23:00. FAQ. English menu. Google reviews.</body></html>`;
  const a = auditHtml(good, biz, "https://rupsha.example/");
  assert.deepEqual(a.checks.filter((c) => !c.pass).map((c) => c.id), []);
  assert.equal(a.score, 100);
  const bad = auditHtml(`<html><title>Home</title><body><img src=menu.jpg></body></html>`, biz, "http://x.example/");
  assert.ok(bad.score < 15);
  assert.ok(bad.checks.find((c) => c.id === "schema").fix.includes("JSON-LD"));
  assert.equal(auditHtml(`<script type="application/ld+json">{bad</script>`, biz, "").schemaTypes[0], "(invalid JSON-LD)");
});

test("private hosts are blocked", () => {
  for (const h of ["localhost", "127.0.0.1", "10.1.2.3", "192.168.0.5", "172.20.1.1", "169.254.169.254", "[::1]"]) assert.ok(isPrivateHost(h), h);
  for (const h of ["example.de", "8.8.8.8", "172.32.0.1"]) assert.ok(!isPrivateHost(h), h);
});

test("local extraction finds list position, with spelling differences", () => {
  const ans = "Options:\n1. **Spice Garden** – nice\n2. **Rupsha-Kitchen** – authentic\n3. Curry Haus";
  assert.deepEqual(localExtract(ans, biz), { businesses: ["Spice Garden", "Rupsha-Kitchen", "Curry Haus"], position: 2 });
  assert.equal(localExtract("1. Spice Garden\n2. Curry Haus", biz).position, 0);
});

test("scores and competitor counts", () => {
  const answers = [
    { businesses: ["Spice Garden", "Rupsha Kitchen"], position: 2 },
    { businesses: ["Spice Garden", "Curry Haus"], position: 0 },
    { error: "x", businesses: [], position: 0 },
  ];
  const s = summarize(answers, biz);
  assert.equal(s.answered, 2);
  assert.equal(s.mentioned, 1);
  assert.equal(s.aiScore, 40);
  assert.deepEqual(s.competitors[0], { name: "Spice Garden", count: 2 });
  assert.ok(!s.competitors.some((c) => c.name === "Rupsha Kitchen"));
  assert.equal(positionPoints(1), 100);
  assert.equal(overallScore(50, 100), 70);
});

test("JSON-LD is valid and cannot break out of the script tag", () => {
  const code = jsonLd({ ...biz, name: "Evil</script><script>alert(1)</script>", hours: "Mo-Su 12:00-23:00" });
  assert.ok(!code.slice(0, -9).includes("</script>"));
  const data = JSON.parse(code.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, ""));
  assert.equal(data["@type"], "Restaurant");
  assert.equal(data.servesCuisine, "Bangladeshi");
  assert.deepEqual(data.openingHours, ["Mo-Su 12:00-23:00"]);
});

test("client validation", () => {
  assert.match(validateClient({ city: "Duisburg" }).error, /required/);
  assert.match(validateClient({ name: "A", city: "B", website: "javascript:alert(1)" }).error, /Website/);
  const { client } = validateClient({ name: " A ", city: "B", category: "nope", owner_lang: "xx", customer_langs: ["bn", "zz"] });
  assert.deepEqual([client.name, client.category, client.owner_lang, client.customer_langs], ["A", "other", "en", ["bn"]]);
});
