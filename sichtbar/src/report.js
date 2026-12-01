// Self-contained HTML report the owner receives (via a private link). Everything user- or AI-supplied is escaped.
const e = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const verdict = (s) => (s >= 70 ? ["Strong", "good"] : s >= 40 ? ["Partly visible", "mid"] : ["Hard to find", "bad"]);

export function renderReport(run) {
  const r = run.result;
  const b = r.business;
  const [label, tone] = verdict(r.scores.overall);
  const delta = r.previous ? r.scores.overall - r.previous.scores.overall : null;
  const fx = r.fixes;
  const rows = r.answers.map((a) => `<tr><td>${e(a.question)}</td><td class="n">${a.error ? "error" : a.position ? `#${a.position}` : "–"}</td><td>${e(a.businesses.slice(0, 4).join(", "))}</td></tr>`).join("");
  const checks = r.audit.checks.map((c) => `<li class="${c.pass ? "ok" : "no"}"><b>${c.pass ? "✓" : "✗"}</b> ${e(c.label)}${c.pass ? "" : `<br><span>${e(c.fix)}</span>`}</li>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AI visibility report: ${e(b.name)}</title>
<style>
:root{--bg:#fff;--ink:#1a1817;--mute:#5b4f4a;--line:#e6dcd7;--good:#0d7680;--mid:#b26b00;--bad:#990f3d;--soft:#faf5f2}
@media(prefers-color-scheme:dark){:root{--bg:#15100e;--ink:#f3e9e4;--mute:#bfb0a8;--line:#3a2e29;--good:#4fc1c6;--mid:#f0a830;--bad:#ff6f91;--soft:#211915}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,sans-serif}
main{max-width:980px;margin:0 auto;padding:28px max(4vw,16px) 60px}
h1{font-size:clamp(26px,4vw,38px);line-height:1.1;margin:0 0 6px}h2{font-size:22px;margin:34px 0 10px}
.meta{color:var(--mute);font-size:14px}.demo{background:var(--mid);color:#fff;padding:6px 10px;border-radius:4px;font-weight:600;display:inline-block;margin-bottom:12px}
.scores{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px;margin:20px 0}
.sc{border:1px solid var(--line);border-radius:6px;padding:14px;background:var(--soft)}.sc b{display:block;font-size:34px;line-height:1}.sc span{font-size:13px;color:var(--mute)}
.good{color:var(--good)}.mid{color:var(--mid)}.bad{color:var(--bad)}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--mute);font-weight:600}td.n{white-space:nowrap;font-weight:700}
ul.ck{list-style:none;padding:0;margin:0;display:grid;gap:8px}ul.ck li span{color:var(--mute);font-size:14px}li.ok b{color:var(--good)}li.no b{color:var(--bad)}
ol.act li{margin-bottom:8px}ol.act small{color:var(--mute);display:block}
pre{background:var(--soft);border:1px solid var(--line);padding:12px;overflow-x:auto;font-size:13px;white-space:pre-wrap;word-break:break-word}
.box{background:var(--soft);border:1px solid var(--line);border-radius:6px;padding:14px;margin-bottom:10px}
.note{font-size:13px;color:var(--mute)}a{color:var(--good)}
</style></head><body><main>
${run.demo ? '<div class="demo">DEMO DATA: made without the AI connected. Not a real result.</div>' : ""}
<h1>Can AI assistants find ${e(b.name)}?</h1>
<div class="meta">${e(b.specialty || "")} · ${e(b.city)} · checked ${e(r.checked_at.slice(0, 10))}</div>
<div class="scores">
 <div class="sc"><b class="${tone}">${r.scores.overall}</b><span>Overall score / 100 · ${label}${delta !== null ? ` · ${delta >= 0 ? "+" : ""}${delta} since ${e(r.previous.checked_at.slice(0, 10))}` : ""}</span></div>
 <div class="sc"><b>${r.summary.mentioned}/${r.summary.answered}</b><span>AI answers that recommended you</span></div>
 <div class="sc"><b>${r.scores.ai}</b><span>AI visibility / 100</span></div>
 <div class="sc"><b>${r.scores.website}</b><span>Website readability / 100</span></div>
</div>
${fx ? `<div class="box">${e(fx.owner_summary)}</div>` : ""}
<h2>Who AI recommends instead</h2>
<p>${r.summary.competitors.map((c) => `<b>${e(c.name)}</b> (${c.count}×)`).join(" · ") || "No other businesses found."}</p>
${fx ? `<p class="note">${e(fx.competitor_insight)}</p>` : ""}
<h2>The questions we asked</h2>
<div class="scroll"><table><thead><tr><th>Customer question</th><th>You</th><th>Recommended</th></tr></thead><tbody>${rows}</tbody></table></div>
<h2>Website check</h2>
${r.audit.reachable ? "" : `<p class="bad">${e(r.audit.error)}</p>`}
<ul class="ck">${checks}</ul>
${fx ? `
<h2>To-do list</h2>
<ol class="act">${[...fx.actions].sort((x, y) => x.priority - y.priority).map((a) => `<li><b>${e(a.action)}</b> <span class="note">(${e(a.who)})</span><small>${e(a.why)}</small></li>`).join("")}</ol>
<h2>Listings to claim or fix</h2>
<p class="note">Use exactly the same details everywhere: <b>${e(r.listings.nap)}</b></p>
<div class="scroll"><table><thead><tr><th>Where</th><th>Why</th></tr></thead><tbody>${r.listings.items.map((i) => `<tr><td><a href="${e(i.url)}" rel="noopener">${e(i.name)}</a></td><td>${e(i.why)}</td></tr>`).join("")}</tbody></table></div>
<h2>Ready-to-paste texts</h2>
<h3>Business description (German)</h3><pre>${e(fx.profile_description_de)}</pre>
<h3>Business description (English)</h3><pre>${e(fx.profile_description_en)}</pre>
<h3>FAQ for your website</h3>
${fx.faq.map((f) => `<div class="box"><b>${e(f.q_de)}</b><br>${e(f.a_de)}<br><br><b>${e(f.q_en)}</b><br>${e(f.a_en)}</div>`).join("")}
<h3>Asking customers for a review</h3><pre>${e(fx.review_request.de)}\n\n${e(fx.review_request.en)}\n\n${e(fx.review_request.owner_lang)}</pre>
<h3>Review reply templates</h3>
${fx.review_replies.map((x) => `<div class="box"><b>${e(x.situation)}</b><br>${e(x.reply_de)}<br><br>${e(x.reply_en)}</div>`).join("")}
<h3>Code for your web designer (structured data)</h3><pre>${e(r.jsonld)}</pre>
<p class="note">Replace every [CHECK] with the real fact before publishing.</p>` : `<h2>Next step</h2><p>The full report adds a to-do list, ready-to-paste texts for Google, Bing and Apple, an FAQ page, review messages and website code.</p>`}
<p class="note" style="margin-top:30px">AI answers change from day to day and differ between apps and accounts. This report shows a sample of answers on one day; no one can guarantee placement in AI answers. Reviews must be genuine: never buy or fake them.</p>
</main></body></html>`;
}
