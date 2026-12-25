// Cartoon storytelling: flat-vector characters drawn in code (no images needed), places, speech bubbles.
// Characters blink, talk while their line types in, breathe, wave and hold phones. The motion engine
// (src/motion.js) animates them frame by frame through data-* attributes:
//   data-blink        eyes close for a moment every few seconds
//   data-talk="a,b"   mouth opens and closes between a and b seconds (scene time)
//   data-bob          slow breathing up and down
//   data-swing="deg"  an arm that waves
//   data-zoom="x"     slow camera push towards x (0..1)

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const SKINS = { light: "#f6d2b8", fair: "#eab994", tan: "#d29a6c", brown: "#b07848", deep: "#7d5232" };
export const HAIRS = ["short", "side", "curly", "long", "bun", "bald", "headcover", "hijab"];
export const OUTFITS = ["shirt", "hoodie", "kurta", "panjabi", "sari", "suit", "cardigan", "dress"];
export const POSES = ["stand", "phone", "wave", "point", "think", "hips", "shrug"];
export const EMOTIONS = ["neutral", "happy", "laugh", "sad", "surprised", "angry", "worried", "love"];
export const PLACES = ["room", "flat", "street", "office", "kitchen", "classroom", "park", "night", "station", "cafe"];

// Ready-made recurring cast (the "Rafi & Nusrat" stories); the writer may also design new people.
export const PRESETS = {
  rafi: { name: "Rafi", gender: "m", age: "young", skin: "brown", hair: "side", hairColor: "#1b1b1f", outfit: "hoodie", color: "#2f6bff", color2: "#1e293b" },
  nusrat: { name: "Nusrat", gender: "f", age: "young", skin: "tan", hair: "hijab", hairColor: "#111", outfit: "kurta", color: "#0f9d74", color2: "#f4c95d" },
  ma: { name: "Ma", gender: "f", age: "old", skin: "tan", hair: "headcover", hairColor: "#d9d9d9", outfit: "sari", color: "#f7f3ea", color2: "#1f8a4c", glasses: true },
  baba: { name: "Baba", gender: "m", age: "old", skin: "brown", hair: "bald", hairColor: "#e5e5e5", outfit: "panjabi", color: "#f2efe6", color2: "#7a5b3a", glasses: true, beard: true },
  frau_mueller: { name: "Frau Müller", gender: "f", age: "old", skin: "light", hair: "bun", hairColor: "#e8e4dc", outfit: "cardigan", color: "#8b5cf6", color2: "#f1f5f9", glasses: true },
  herr_weber: { name: "Herr Weber", gender: "m", age: "adult", skin: "fair", hair: "short", hairColor: "#c9a24a", outfit: "suit", color: "#334155", color2: "#e11d48" },
  bondhu: { name: "Tanvir", gender: "m", age: "young", skin: "tan", hair: "curly", hairColor: "#20160f", outfit: "shirt", color: "#f59e0b", color2: "#334155" },
  boss: { name: "Boss", gender: "m", age: "adult", skin: "fair", hair: "short", hairColor: "#3b2a20", outfit: "suit", color: "#111827", color2: "#2563eb", beard: true },
};

export function castOf(m) {
  const out = {};
  for (const c of m.cast || []) {
    const base = PRESETS[c.preset] || {};
    const id = String(c.id || c.preset || c.name || "c").toLowerCase().replace(/[^a-z0-9_]/g, "") || "c";
    out[id] = { ...base, ...Object.fromEntries(Object.entries(c).filter(([k, v]) => v !== "" && v !== null && v !== undefined && k !== "preset" && !(k in base && typeof v === "string" && v === "default"))) };
  }
  // anybody named in a scene but not in the cast: a preset by that id, else a friendly default
  for (const s of m.scenes || []) for (const ch of s.chars || []) {
    const id = String(ch.id || "").toLowerCase();
    if (id && !out[id]) out[id] = { ...(PRESETS[id] || PRESETS.rafi), name: PRESETS[id]?.name || ch.id };
  }
  return out;
}

const shade = (hex, f) => {
  const n = parseInt(String(hex).replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f))));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
};
const col = (v, d) => (/^#[0-9a-f]{3,8}$/i.test(String(v || "")) ? v : d);

// One character as SVG (viewBox 500 x 900, feet at the bottom). id is used for unique element ids.
// 3D look: light from the top left falls on a soft rounded surface made from the drawing's own shape
// (blurred outline as a height map → diffuse + specular light), thin outlines, a soft shadow on the floor.
const light3d = (id) => `<defs><filter id="t3${id}" x="-15%" y="-10%" width="130%" height="120%" color-interpolation-filters="sRGB">
  <feGaussianBlur in="SourceAlpha" stdDeviation="16" result="b"/>
  <feOffset in="b" dx="-16" dy="-18" result="bs"/><feComposite in="SourceAlpha" in2="bs" operator="arithmetic" k2="1" k3="-1" result="rimS"/>
  <feFlood flood-color="#1a1030" flood-opacity=".42"/><feComposite in2="rimS" operator="in" result="shadow"/>
  <feOffset in="b" dx="12" dy="14" result="bh"/><feComposite in="SourceAlpha" in2="bh" operator="arithmetic" k2="1" k3="-1" result="rimH"/>
  <feFlood flood-color="#fff6e0" flood-opacity=".5"/><feComposite in2="rimH" operator="in" result="hi"/>
  <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="shadow"/><feMergeNode in="hi"/></feMerge>
  <feComposite in2="SourceAlpha" operator="in"/></filter>
  <radialGradient id="g3${id}"><stop offset="0" stop-color="#000" stop-opacity=".38"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>`;
export function characterSvg(look = {}, { pose = "stand", emotion = "neutral", talk = null, flip = false, id = "c", d3 = false } = {}) {
  const L = { gender: "m", age: "young", skin: "tan", hair: "short", hairColor: "#1b1b1f", outfit: "shirt", color: "#2f6bff", color2: "#1e293b", ...look };
  const skin = SKINS[L.skin] || col(L.skin, SKINS.tan), skinD = shade(skin, -0.14);
  const hairC = col(L.hairColor, "#1b1b1f"), c1 = col(L.color, "#2f6bff"), c2 = col(L.color2, "#1e293b");
  const ink = "#1d1a24", old = L.age === "old", f = L.gender === "f";
  const cx = 250, hy = 178, hr = old ? 92 : 96;
  const P = POSES.includes(pose) ? pose : "stand", E = EMOTIONS.includes(emotion) ? emotion : "neutral";
  const parts = [];
  const sleeve = ["sari"].includes(L.outfit) ? skin : L.outfit === "cardigan" ? c1 : L.outfit === "panjabi" || L.outfit === "kurta" ? c1 : c1;
  // arms: [shoulder, elbow, hand] for the right arm (viewer's right), the left mirrors unless the pose says otherwise
  const AR = { stand: [[312, 300], [338, 430], [332, 545]], phone: [[312, 300], [398, 330], [356, 196]], wave: [[312, 300], [380, 235], [372, 118]],
    point: [[312, 300], [390, 330], [478, 300]], think: [[312, 300], [346, 430], [282, 278]], hips: [[312, 300], [372, 405], [318, 486]], shrug: [[312, 300], [386, 360], [452, 300]] };
  const ALd = { stand: [[188, 300], [162, 430], [168, 545]], hips: [[188, 300], [128, 405], [182, 486]], shrug: [[188, 300], [114, 360], [48, 300]] };
  const right = AR[P], left = ALd[P] || ALd.stand;
  const arm = ([s, e, h], swing) => {
    const fore = `<path d="M${e[0]},${e[1]} L${h[0]},${h[1]}" stroke="${sleeve}" stroke-width="44" stroke-linecap="round"/><circle cx="${h[0]}" cy="${h[1]}" r="24" fill="${skin}" stroke="${ink}" stroke-width="5"/>${d3 ? `<circle cx="${h[0] - 7}" cy="${h[1] - 8}" r="9" fill="#fff" opacity=".3"/>` : ""}`;
    const upper = `<path d="M${s[0]},${s[1]} L${e[0]},${e[1]}" stroke="${sleeve}" stroke-width="48" stroke-linecap="round"/>`;
    const sk = L.outfit === "sari" ? `<path d="M${s[0]},${s[1]} L${e[0]},${e[1]} L${h[0]},${h[1]}" stroke="${skin}" stroke-width="38" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` : "";
    return swing ? `${upper}${sk}<g data-swing="${swing}" style="transform-box:view-box;transform-origin:${e[0]}px ${e[1]}px">${fore}</g>` : upper + sk + fore;
  };
  // legs + shoes
  const long = ["sari", "dress"].includes(L.outfit) || (f && ["kurta"].includes(L.outfit));
  const pants = L.outfit === "suit" ? c1 : L.outfit === "panjabi" ? "#f5f2ea" : L.outfit === "kurta" ? c2 : "#2b3242";
  if (!long || L.outfit === "kurta") parts.push(`<rect x="196" y="560" width="46" height="300" rx="20" fill="${pants}" stroke="${ink}" stroke-width="5"/><rect x="258" y="560" width="46" height="300" rx="20" fill="${pants}" stroke="${ink}" stroke-width="5"/>`);
  parts.push(`<ellipse cx="214" cy="872" rx="40" ry="18" fill="${ink}"/><ellipse cx="288" cy="872" rx="40" ry="18" fill="${ink}"/>`);
  // left arm behind the body
  parts.push(arm(left));
  // body by outfit
  const torso = (fill) => `<path d="M178,282 Q250,262 322,282 L340,580 Q250,600 160,580 Z" fill="${fill}" stroke="${ink}" stroke-width="6" stroke-linejoin="round"/>`;
  switch (L.outfit) {
    case "sari":
      parts.push(`<path d="M168,300 Q250,280 332,300 L392,866 Q250,890 108,866 Z" fill="${c1}" stroke="${ink}" stroke-width="6" stroke-linejoin="round"/>
        <path d="M118,820 Q250,846 384,820 L392,866 Q250,890 108,866 Z" fill="${c2}"/>
        <path d="M178,290 Q250,272 322,290 L326,380 Q250,396 174,380 Z" fill="${c2}" stroke="${ink}" stroke-width="5"/>
        <path d="M196,282 L330,300 L344,620 L292,640 L214,330 Z" fill="${c1}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>
        <path d="M300,298 L330,300 L344,620 L320,630 Z" fill="${c2}"/>`);
      break;
    case "dress":
      parts.push(`<path d="M180,284 Q250,264 320,284 L380,820 Q250,846 120,820 Z" fill="${c1}" stroke="${ink}" stroke-width="6" stroke-linejoin="round"/><path d="M200,470 Q250,480 300,470" stroke="${c2}" stroke-width="16" fill="none"/>`);
      break;
    case "kurta":
    case "panjabi":
      parts.push(`<path d="M176,282 Q250,262 324,282 L350,${f ? 760 : 700} Q250,${f ? 782 : 722} 150,${f ? 760 : 700} Z" fill="${c1}" stroke="${ink}" stroke-width="6" stroke-linejoin="round"/>
        <path d="M250,276 L250,380" stroke="${c2}" stroke-width="10"/><circle cx="250" cy="318" r="5" fill="${c2}"/><circle cx="250" cy="348" r="5" fill="${c2}"/>
        ${f ? `<path d="M182,290 Q250,330 318,290 L312,330 Q250,370 188,330 Z" fill="${c2}" stroke="${ink}" stroke-width="4"/>` : ""}`);
      break;
    case "hoodie":
      parts.push(torso(c1) + `<path d="M196,290 Q250,330 304,290" stroke="${shade(c1, -0.3)}" stroke-width="10" fill="none"/><rect x="200" y="460" width="100" height="60" rx="18" fill="${shade(c1, -0.15)}" stroke="${ink}" stroke-width="4"/><path d="M232,300 L228,380 M268,300 L272,380" stroke="#fff" stroke-width="6"/>`);
      break;
    case "suit":
      parts.push(torso(c1) + `<path d="M222,276 L250,360 L278,276 Z" fill="#fff"/><path d="M244,300 L256,300 L262,420 L250,440 L238,420 Z" fill="${c2}"/><path d="M200,282 L250,400 M300,282 L250,400" stroke="${shade(c1, 0.25)}" stroke-width="6" fill="none"/>`);
      break;
    case "cardigan":
      parts.push(torso(c2) + `<path d="M178,282 Q214,276 232,286 L226,590 Q190,590 160,580 Z M322,282 Q286,276 268,286 L274,590 Q310,590 340,580 Z" fill="${c1}" stroke="${ink}" stroke-width="5"/><circle cx="234" cy="380" r="6" fill="${ink}"/><circle cx="234" cy="450" r="6" fill="${ink}"/>`);
      break;
    default:
      parts.push(torso(c1) + `<path d="M222,276 L250,312 L278,276" stroke="#fff" stroke-width="10" fill="none" stroke-linejoin="round"/><path d="M250,312 L250,580" stroke="${shade(c1, -0.25)}" stroke-width="5"/>`);
  }
  // head covering behind the head
  if (L.hair === "hijab" || L.hair === "headcover") {
    const hc = L.hair === "hijab" ? c2 === "#111" ? c1 : col(L.hijabColor, shade(c1, -0.1)) : c1;
    parts.push(`<path d="M${cx - 128},${hy + 40} Q${cx - 130},${hy - 140} ${cx},${hy - 142} Q${cx + 130},${hy - 140} ${cx + 128},${hy + 40} L${cx + 120},${hy + 150} Q${cx},${hy + 190} ${cx - 120},${hy + 150} Z" fill="${hc}" stroke="${ink}" stroke-width="6"/>${L.hair === "headcover" ? `<path d="M${cx + 104},${hy - 60} Q${cx + 140},${hy + 60} ${cx + 116},${hy + 150}" stroke="${c2}" stroke-width="16" fill="none"/>` : ""}`);
  }
  if (L.hair === "long") parts.push(`<path d="M${cx - 104},${hy - 10} Q${cx - 120},${hy + 170} ${cx - 92},${hy + 190} L${cx + 92},${hy + 190} Q${cx + 120},${hy + 170} ${cx + 104},${hy - 10} Z" fill="${hairC}" stroke="${ink}" stroke-width="5"/>`);
  if (L.hair === "bun") parts.push(`<circle cx="${cx}" cy="${hy - hr - 18}" r="44" fill="${hairC}" stroke="${ink}" stroke-width="5"/>`);
  // neck, ears, head
  parts.push(`<rect x="${cx - 26}" y="${hy + 70}" width="52" height="54" fill="${skinD}"/>`);
  const covered = L.hair === "hijab" || L.hair === "headcover";
  if (!covered) parts.push(`<circle cx="${cx - hr + 2}" cy="${hy + 12}" r="20" fill="${skin}" stroke="${ink}" stroke-width="5"/><circle cx="${cx + hr - 2}" cy="${hy + 12}" r="20" fill="${skin}" stroke="${ink}" stroke-width="5"/>`);
  parts.push(`<ellipse cx="${cx}" cy="${hy}" rx="${covered ? hr - 12 : hr}" ry="${covered ? hr - 4 : hr + 4}" fill="${skin}" stroke="${ink}" stroke-width="6"/>`);
  // 3D look: a round face, lit from the top left
  if (d3) parts.push(`<defs><radialGradient id="hf${id}" cx="0.36" cy="0.3" r="0.8"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset=".8" stop-color="#3a1a10" stop-opacity=".12"/><stop offset="1" stop-color="#3a1a10" stop-opacity=".3"/></radialGradient></defs><ellipse cx="${cx}" cy="${hy}" rx="${covered ? hr - 12 : hr}" ry="${covered ? hr - 4 : hr + 4}" fill="url(#hf${id})"/>`);
  if (L.beard) parts.push(`<path d="M${cx - hr + 10},${hy + 20} Q${cx - hr + 20},${hy + hr + 30} ${cx},${hy + hr + 36} Q${cx + hr - 20},${hy + hr + 30} ${cx + hr - 10},${hy + 20} Q${cx},${hy + 70} ${cx - hr + 10},${hy + 20} Z" fill="${hairC}" stroke="${ink}" stroke-width="5"/>`);
  // hair on top
  const top = { short: `<path d="M${cx - hr - 4},${hy - 4} Q${cx - hr},${hy - hr - 30} ${cx},${hy - hr - 26} Q${cx + hr},${hy - hr - 30} ${cx + hr + 4},${hy - 4} Q${cx + 40},${hy - 70} ${cx - hr - 4},${hy - 4} Z" fill="${hairC}" stroke="${ink}" stroke-width="5"/>`,
    side: `<path d="M${cx - hr - 6},${hy + 6} Q${cx - hr - 10},${hy - hr - 36} ${cx + 10},${hy - hr - 28} Q${cx + hr + 16},${hy - hr - 14} ${cx + hr + 6},${hy + 4} Q${cx + 30},${hy - 90} ${cx - 40},${hy - 40} Q${cx - 70},${hy - 30} ${cx - hr - 6},${hy + 6} Z" fill="${hairC}" stroke="${ink}" stroke-width="5"/>`,
    curly: Array.from({ length: 9 }, (_, i) => { const a = Math.PI + (i / 8) * Math.PI; return `<circle cx="${cx + Math.cos(a) * (hr - 6)}" cy="${hy - 18 + Math.sin(a) * (hr - 2)}" r="34" fill="${hairC}" stroke="${ink}" stroke-width="5"/>`; }).join(""),
    long: `<path d="M${cx - hr - 6},${hy + 20} Q${cx - hr - 4},${hy - hr - 30} ${cx},${hy - hr - 26} Q${cx + hr + 4},${hy - hr - 30} ${cx + hr + 6},${hy + 20} Q${cx + 60},${hy - 60} ${cx},${hy - 64} Q${cx - 60},${hy - 60} ${cx - hr - 6},${hy + 20} Z" fill="${hairC}" stroke="${ink}" stroke-width="5"/>`,
    bun: `<path d="M${cx - hr - 2},${hy + 4} Q${cx - hr},${hy - hr - 24} ${cx},${hy - hr - 22} Q${cx + hr},${hy - hr - 24} ${cx + hr + 2},${hy + 4} Q${cx},${hy - 60} ${cx - hr - 2},${hy + 4} Z" fill="${hairC}" stroke="${ink}" stroke-width="5"/>`,
    bald: `<path d="M${cx - hr + 4},${hy + 10} Q${cx - hr - 6},${hy - 40} ${cx - hr + 26},${hy - 40}" stroke="${hairC}" stroke-width="18" fill="none" stroke-linecap="round"/><path d="M${cx + hr - 4},${hy + 10} Q${cx + hr + 6},${hy - 40} ${cx + hr - 26},${hy - 40}" stroke="${hairC}" stroke-width="18" fill="none" stroke-linecap="round"/>`,
    headcover: `<path d="M${cx - hr + 4},${hy - 20} Q${cx},${hy - hr - 10} ${cx + hr - 4},${hy - 20}" stroke="${hairC}" stroke-width="16" fill="none" stroke-linecap="round"/><path d="M${cx - hr - 22},${hy - 30} Q${cx},${hy - hr - 74} ${cx + hr + 22},${hy - 30}" stroke="${c1 === "#f7f3ea" ? c2 : shade(c1, -0.2)}" stroke-width="12" fill="none"/>`,
    hijab: `<path d="M${cx - hr + 4},${hy - 34} Q${cx},${hy - hr - 30} ${cx + hr - 4},${hy - 34}" stroke="${shade(c2 === "#111" ? c1 : col(L.hijabColor, shade(c1, -0.1)), -0.2)}" stroke-width="14" fill="none" stroke-linecap="round"/>` };
  parts.push(top[L.hair] || top.short);
  // face: brows, eyes (blink), nose, cheeks, mouth (talk), glasses
  const ey = hy + 4, ex = 36;
  const brow = { neutral: [0, 0], happy: [-4, 0], laugh: [-6, 0], sad: [8, -14], surprised: [-14, 0], angry: [6, 16], worried: [4, -12], love: [-4, 0] }[E];
  parts.push([-1, 1].map((sgn) => `<path d="M${cx + sgn * ex - 20},${ey - 34 + brow[0] + (sgn < 0 ? brow[1] / 2 : -brow[1] / 2) * -1} L${cx + sgn * ex + 20},${ey - 34 + brow[0] + (sgn < 0 ? -brow[1] / 2 : brow[1] / 2) * -1}" stroke="${old ? "#9b9b9b" : hairC}" stroke-width="9" stroke-linecap="round"/>`).join(""));
  const eye = (x) => E === "laugh" ? `<path d="M${x - 15},${ey + 4} Q${x},${ey - 14} ${x + 15},${ey + 4}" stroke="${ink}" stroke-width="7" fill="none" stroke-linecap="round"/>`
    : E === "love" ? `<path d="M${x},${ey + 14} C${x - 30},${ey - 6} ${x - 12},${ey - 26} ${x},${ey - 10} C${x + 12},${ey - 26} ${x + 30},${ey - 6} ${x},${ey + 14} Z" fill="#ef4444"/>`
    : `<g data-blink style="transform-box:fill-box;transform-origin:center"><ellipse cx="${x}" cy="${ey}" rx="${E === "surprised" ? 17 : 14}" ry="${E === "surprised" ? 20 : old ? 13 : 17}" fill="#fff" stroke="${ink}" stroke-width="4"/><circle cx="${x + (P === "phone" ? 3 : 0)}" cy="${ey + 2}" r="${E === "surprised" ? 7 : 9}" fill="${ink}"/><circle cx="${x + 3}" cy="${ey - 3}" r="3" fill="#fff"/></g>`;
  parts.push(eye(cx - ex), eye(cx + ex));
  if (old) parts.push(`<path d="M${cx - ex - 20},${ey + 24} q10,6 20,0 M${cx + ex},${ey + 24} q10,6 20,0" stroke="${skinD}" stroke-width="4" fill="none"/>`);
  if (E === "sad" || E === "worried") parts.push(`<path d="M${cx + ex + 18},${ey + 6} q8,18 0,26 q-8,-8 0,-26 Z" fill="#60a5fa"/>`);
  parts.push(`<path d="M${cx - 4},${ey + 18} Q${cx + 10},${ey + 36} ${cx - 8},${ey + 40}" stroke="${skinD}" stroke-width="6" fill="none" stroke-linecap="round"/>`);
  parts.push(`<circle cx="${cx - 62}" cy="${ey + 38}" r="15" fill="#ff7a8a" opacity=".35"/><circle cx="${cx + 62}" cy="${ey + 38}" r="15" fill="#ff7a8a" opacity=".35"/>`);
  if (L.glasses) parts.push(`<g fill="none" stroke="${ink}" stroke-width="5"><circle cx="${cx - ex}" cy="${ey}" r="27"/><circle cx="${cx + ex}" cy="${ey}" r="27"/><path d="M${cx - 9},${ey} L${cx + 9},${ey}"/></g>`);
  const my = hy + 58;
  const shut = { neutral: `<path d="M${cx - 22},${my} Q${cx},${my + 10} ${cx + 22},${my}" stroke="${ink}" stroke-width="7" fill="none" stroke-linecap="round"/>`,
    happy: `<path d="M${cx - 28},${my - 4} Q${cx},${my + 24} ${cx + 28},${my - 4}" stroke="${ink}" stroke-width="7" fill="none" stroke-linecap="round"/>`,
    laugh: `<path d="M${cx - 32},${my - 6} Q${cx},${my + 44} ${cx + 32},${my - 6} Z" fill="#7a1f2b" stroke="${ink}" stroke-width="5"/><path d="M${cx - 16},${my + 18} Q${cx},${my + 30} ${cx + 16},${my + 18}" fill="#ff7a8a"/>`,
    sad: `<path d="M${cx - 22},${my + 10} Q${cx},${my - 8} ${cx + 22},${my + 10}" stroke="${ink}" stroke-width="7" fill="none" stroke-linecap="round"/>`,
    surprised: `<ellipse cx="${cx}" cy="${my + 6}" rx="14" ry="18" fill="#7a1f2b" stroke="${ink}" stroke-width="5"/>`,
    angry: `<path d="M${cx - 24},${my + 8} L${cx + 24},${my + 4}" stroke="${ink}" stroke-width="8" stroke-linecap="round"/>`,
    worried: `<path d="M${cx - 22},${my + 6} q11,-8 22,0 t22,0" stroke="${ink}" stroke-width="7" fill="none" stroke-linecap="round"/>`,
    love: `<path d="M${cx - 26},${my - 2} Q${cx},${my + 22} ${cx + 26},${my - 2}" stroke="${ink}" stroke-width="7" fill="none" stroke-linecap="round"/>` }[E];
  const openM = `<path d="M${cx - 22},${my - 2} Q${cx},${my + 38} ${cx + 22},${my - 2} Z" fill="#7a1f2b" stroke="${ink}" stroke-width="5"/><path d="M${cx - 10},${my + 18} Q${cx},${my + 26} ${cx + 10},${my + 18}" fill="#ff7a8a"/>`;
  parts.push(talk ? `<g class="mc">${shut}</g><g class="mo" style="opacity:0">${openM}</g>` : shut);
  // right arm in front (phone, wave…)
  const phone = P === "phone" ? `<rect x="${right[2][0] - 18}" y="${right[2][1] - 54}" width="40" height="76" rx="9" fill="#111827" stroke="${ink}" stroke-width="4"/>` : "";
  parts.push(arm(right, P === "wave" ? "16" : ""), phone);
  const talkAttr = talk ? ` data-talk="${talk[0].toFixed(2)},${talk[1].toFixed(2)}"` : "";
  let body = parts.join("");
  if (d3) body = body.replace(new RegExp(`stroke="${ink}" stroke-width="[4-6]"`, "g"), `stroke="${ink}" stroke-opacity=".32" stroke-width="2.5"`);
  return d3
    ? `<svg class="toon t3d" viewBox="0 0 500 900" width="500" height="900" style="overflow:visible${flip ? ";transform:scaleX(-1)" : ""}"${talkAttr}>${light3d(id)}<ellipse cx="250" cy="884" rx="190" ry="34" fill="url(#g3${id})"/><g data-bob><g filter="url(#t3${id})">${body}</g></g></svg>`
    : `<svg class="toon" viewBox="0 0 500 900" width="500" height="900" style="overflow:visible${flip ? ";transform:scaleX(-1)" : ""}"${talkAttr}><g data-bob>${body}</g></svg>`;
}

// Places drawn in a 1080 x 1920 box (floor from about y 1450).
export function placeSvg(place = "room", { id = "p" } = {}) {
  const P = PLACES.includes(place) ? place : "room";
  const floor = (c1, c2) => `<rect y="1450" width="1080" height="470" fill="${c1}"/>${Array.from({ length: 6 }, (_, i) => `<path d="M0,${1490 + i * 76} H1080" stroke="${c2}" stroke-width="4"/>`).join("")}`;
  const win = (x, y, w, h, sky = "#bfe3ff", bars = false) => `<rect x="${x - 14}" y="${y - 14}" width="${w + 28}" height="${h + 28}" rx="10" fill="#2e7d4f"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${sky}"/>
    <circle cx="${x + w * 0.3}" cy="${y + h * 0.78}" r="${w * 0.22}" fill="#5fae5a"/><circle cx="${x + w * 0.7}" cy="${y + h * 0.84}" r="${w * 0.26}" fill="#4a9a4b"/>
    ${bars ? Array.from({ length: 7 }, (_, i) => `<rect x="${x + 10 + i * ((w - 20) / 6) - 5}" y="${y}" width="10" height="${h}" fill="#3c3f46"/>`).join("") : `<path d="M${x + w / 2},${y} V${y + h} M${x},${y + h / 2} H${x + w}" stroke="#2e7d4f" stroke-width="12"/>`}`;
  switch (P) {
    case "room": return `<rect width="1080" height="1920" fill="#f3dfb8"/><rect y="1200" width="1080" height="250" fill="#e7cb98"/><path d="M0,1200 H1080" stroke="#c9a56b" stroke-width="10"/>
      ${win(110, 520, 360, 460, "#cfeaff", true)}<rect x="660" y="640" width="320" height="18" rx="6" fill="#8a5a2b"/><path d="M720,640 q-30,-80 20,-110 q60,-10 50,110 Z" fill="#c2410c" stroke="#7c2d12" stroke-width="5"/>
      <rect x="860" y="560" width="70" height="80" rx="8" fill="#fff" stroke="#8a5a2b" stroke-width="5"/><rect x="700" y="820" width="220" height="260" rx="10" fill="#fff" stroke="#c9a56b" stroke-width="6"/><rect x="700" y="820" width="220" height="56" fill="#ef4444"/>
      ${Array.from({ length: 12 }, (_, i) => `<rect x="${716 + (i % 4) * 50}" y="${900 + Math.floor(i / 4) * 56}" width="34" height="34" fill="#f1e4cc"/>`).join("")}${floor("#c8955a", "#b07d46")}`;
    case "flat": return `<rect width="1080" height="1920" fill="#e9edf2"/>${win(560, 420, 420, 560, "#9fd0ff")}<rect x="560" y="460" width="420" height="80" fill="#cbd5e1" opacity=".0"/>
      <path d="M600,980 L620,800 L660,820 L700,760 L760,800 L800,700 L860,780 L940,740 L940,980 Z" fill="#7aa2c8" opacity=".6"/>
      <rect x="80" y="1080" width="380" height="24" rx="8" fill="#6b4f3a"/><rect x="100" y="1104" width="20" height="346" fill="#6b4f3a"/><rect x="420" y="1104" width="20" height="346" fill="#6b4f3a"/>
      <rect x="160" y="960" width="160" height="120" rx="10" fill="#1f2937"/><path d="M380,1080 L360,960 L420,940" stroke="#111" stroke-width="8" fill="none"/><circle cx="420" cy="940" r="26" fill="#fde68a"/>
      <path d="M980,1450 q-40,-160 0,-260 q40,100 0,260 M1000,1450 q30,-120 60,-160" stroke="#16a34a" stroke-width="18" fill="none"/><rect x="950" y="1380" width="90" height="70" rx="12" fill="#d97706"/>${floor("#d6c3a5", "#c4ae8c")}`;
    case "street": return `<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc3ff"/><stop offset="1" stop-color="#d9f0ff"/></linearGradient></defs><rect width="1080" height="1920" fill="url(#${id}s)"/>
      <circle cx="860" cy="260" r="80" fill="#fff6c8"/>${[["#f2b8a2", 0, 520], ["#f6d58b", 260, 600], ["#a7c7e7", 520, 480], ["#c9e4b4", 780, 560]].map(([c, x, y]) => `<path d="M${x},1450 V${y + 140} L${x + 130},${y} L${x + 260},${y + 140} V1450 Z" fill="${c}" stroke="#3b3b46" stroke-width="6"/>${Array.from({ length: 6 }, (_, i) => `<rect x="${x + 40 + (i % 2) * 110}" y="${y + 200 + Math.floor(i / 2) * 230}" width="70" height="110" fill="#fefce8" stroke="#3b3b46" stroke-width="5"/>`).join("")}`).join("")}
      <rect y="1450" width="1080" height="160" fill="#cbd5e1"/><rect y="1610" width="1080" height="310" fill="#475569"/>${Array.from({ length: 5 }, (_, i) => `<rect x="${60 + i * 220}" y="1750" width="120" height="16" fill="#f8fafc"/>`).join("")}
      <rect x="980" y="900" width="16" height="560" fill="#334155"/><circle cx="988" cy="890" r="30" fill="#fde68a" stroke="#334155" stroke-width="6"/>`;
    case "office": return `<rect width="1080" height="1920" fill="#dbeafe"/><rect x="380" y="300" width="320" height="150" rx="16" fill="#111827"/><text x="540" y="400" font-family="Inter" font-weight="900" font-size="84" fill="#ef4444" text-anchor="middle">A 042</text>
      <rect x="90" y="560" width="230" height="300" rx="10" fill="#fff" stroke="#93c5fd" stroke-width="6"/>${Array.from({ length: 5 }, (_, i) => `<rect x="120" y="${600 + i * 46}" width="${170 - (i % 2) * 50}" height="18" rx="9" fill="#bfdbfe"/>`).join("")}
      <rect x="0" y="1160" width="1080" height="80" fill="#94a3b8"/><rect x="0" y="1240" width="1080" height="210" fill="#cbd5e1"/>${Array.from({ length: 4 }, (_, i) => `<rect x="${640 + i * 100}" y="1080" width="80" height="80" rx="8" fill="#f8fafc" stroke="#64748b" stroke-width="4"/>`).join("")}${floor("#e2e8f0", "#cbd5e1")}`;
    case "kitchen": return `<rect width="1080" height="1920" fill="#fef3c7"/>${Array.from({ length: 48 }, (_, i) => `<rect x="${(i % 8) * 135}" y="${760 + Math.floor(i / 8) * 70}" width="133" height="68" fill="#fff" opacity=".65"/>`).join("")}
      <rect x="0" y="1140" width="1080" height="40" fill="#78350f"/><rect x="0" y="1180" width="1080" height="270" fill="#b45309"/>${Array.from({ length: 4 }, (_, i) => `<rect x="${30 + i * 265}" y="1210" width="240" height="210" rx="10" fill="#d97706" stroke="#78350f" stroke-width="5"/>`).join("")}
      <rect x="760" y="420" width="250" height="720" rx="20" fill="#e2e8f0" stroke="#64748b" stroke-width="6"/><path d="M780,700 H990" stroke="#64748b" stroke-width="6"/><ellipse cx="300" cy="1120" rx="120" ry="30" fill="#334155"/><rect x="200" y="1020" width="200" height="100" rx="20" fill="#475569"/>
      <path d="M260,990 q-20,-50 0,-90 M300,990 q-20,-60 0,-110 M340,990 q-20,-50 0,-90" stroke="#fff" stroke-width="10" fill="none" opacity=".8"/>${floor("#e7d3b5", "#d2bd9d")}`;
    case "classroom": return `<rect width="1080" height="1920" fill="#fdf6e3"/><rect x="90" y="380" width="900" height="520" rx="16" fill="#1f5135" stroke="#8a5a2b" stroke-width="22"/>
      ${Array.from({ length: 4 }, (_, i) => `<path d="M160,${480 + i * 100} H${700 - i * 90}" stroke="#e5f5e9" stroke-width="12" stroke-linecap="round" opacity=".8"/>`).join("")}<text x="780" y="560" font-family="Inter" font-weight="900" font-size="90" fill="#e5f5e9">A+</text>
      ${Array.from({ length: 3 }, (_, i) => `<rect x="${80 + i * 340}" y="1300" width="280" height="30" rx="8" fill="#a16207"/><rect x="${100 + i * 340}" y="1330" width="16" height="120" fill="#78350f"/><rect x="${324 + i * 340}" y="1330" width="16" height="120" fill="#78350f"/>`).join("")}${floor("#d6b98b", "#c19f6d")}`;
    case "park": return `<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd3ff"/><stop offset="1" stop-color="#e6f7ff"/></linearGradient></defs><rect width="1080" height="1920" fill="url(#${id}s)"/>
      <ellipse cx="200" cy="1250" rx="520" ry="260" fill="#86c97a"/><ellipse cx="900" cy="1280" rx="520" ry="280" fill="#6fb866"/>${[[140, 900], [430, 820], [880, 880]].map(([x, y]) => `<rect x="${x - 16}" y="${y}" width="32" height="300" fill="#7c4a26"/><circle cx="${x}" cy="${y - 40}" r="130" fill="#3f9b4a"/><circle cx="${x + 70}" cy="${y + 10}" r="90" fill="#4caf50"/>`).join("")}
      <rect y="1450" width="1080" height="470" fill="#9ccf7e"/><path d="M380,1920 Q520,1600 700,1450" stroke="#e8d7b0" stroke-width="160" fill="none"/><rect x="700" y="1360" width="300" height="24" rx="8" fill="#8a5a2b"/><rect x="700" y="1300" width="300" height="20" rx="8" fill="#8a5a2b"/>`;
    case "night": return `<rect width="1080" height="1920" fill="#1e1b4b"/>${win(560, 420, 400, 520, "#0b1026")}<circle cx="840" cy="560" r="60" fill="#fef3c7"/>${Array.from({ length: 14 }, (_, i) => `<circle cx="${590 + ((i * 97) % 360)}" cy="${450 + ((i * 53) % 300)}" r="4" fill="#fff"/>`).join("")}
      <circle cx="220" cy="980" r="260" fill="#fde68a" opacity=".18"/><rect x="190" y="860" width="60" height="240" fill="#a16207"/><path d="M150,860 L290,860 L250,760 L190,760 Z" fill="#fbbf24"/>${floor("#3b2f6b", "#2e245a")}`;
    case "station": return `<rect width="1080" height="1920" fill="#e5e7eb"/><rect x="0" y="560" width="1080" height="640" fill="#dc2626"/><rect x="0" y="620" width="1080" height="20" fill="#fff"/>
      ${Array.from({ length: 4 }, (_, i) => `<rect x="${40 + i * 270}" y="700" width="210" height="220" rx="20" fill="#bae6fd" stroke="#7f1d1d" stroke-width="8"/>`).join("")}<rect x="0" y="1180" width="1080" height="40" fill="#111827"/>
      <rect x="380" y="260" width="320" height="120" rx="14" fill="#1e3a8a"/><text x="540" y="345" font-family="Inter" font-weight="900" font-size="64" fill="#fff" text-anchor="middle">Gleis 3</text><rect y="1220" width="1080" height="230" fill="#9ca3af"/><rect y="1430" width="1080" height="24" fill="#facc15"/>${floor("#d1d5db", "#bfc4cc")}`;
    case "cafe": return `<rect width="1080" height="1920" fill="#f5e6d3"/><path d="M0,300 H1080 V420 Q1000,470 920,420 Q840,470 760,420 Q680,470 600,420 Q520,470 440,420 Q360,470 280,420 Q200,470 120,420 Q60,460 0,420 Z" fill="#dc2626"/>
      ${win(120, 560, 360, 420, "#cfeaff")}<rect x="600" y="600" width="380" height="300" rx="14" fill="#3f2a1d"/><text x="790" y="680" font-family="Inter" font-weight="900" font-size="48" fill="#fde68a" text-anchor="middle">MENU</text>${Array.from({ length: 4 }, (_, i) => `<rect x="650" y="${720 + i * 40}" width="${260 - i * 30}" height="14" rx="7" fill="#f5e6d3"/>`).join("")}
      <ellipse cx="540" cy="1330" rx="260" ry="40" fill="#8a5a2b"/><rect x="525" y="1330" width="30" height="120" fill="#5b3a1f"/><rect x="470" y="1270" width="50" height="60" rx="8" fill="#fff"/>${floor("#b98b5e", "#a4774d")}`;
  }
  return "";
}

const EMOTE = { surprised: "❗", angry: "💢", sad: "💧", worried: "💦", laugh: "😂", happy: "✨", love: "❤️" };

// One story moment on a stage of w x h: place, up to 3 characters, a speech bubble that types in, a narrator box.
// `lt0` = when the line starts (scene time); `dur` = scene length.
export function stageHtml(s, cast, { w = 1080, h = 1920, dur = 4, id = "s", lineStart = 0.35, cps = 14, d3 = false } = {}) {
  const chars = (s.chars || []).slice(0, 3);
  const scale = (h / 1920) * 1.18;
  const n = chars.length;
  const slots = n === 1 ? [0.5] : n === 2 ? [0.3, 0.7] : [0.2, 0.5, 0.8];
  const text = String(s.line?.text || "");
  const talkEnd = Math.min(dur - 0.2, lineStart + Math.max(0.8, text.length / cps));
  const speaker = String(s.line?.who || "").toLowerCase();
  const cw = 500 * scale, chh = 900 * scale, feet = h - (h > 1500 ? 170 : 90);
  const people = chars.map((ch, i) => {
    const key = String(ch.id || "").toLowerCase(), look = cast[key] || PRESETS.rafi;
    const x = w * (ch.side === "left" ? 0.28 : ch.side === "right" ? 0.72 : slots[i]);
    const flip = (ch.side === "right" || (n > 1 && i === n - 1 && ch.side !== "left"));
    const talking = key === speaker && text;
    const svg = characterSvg(look, { pose: ch.pose, emotion: ch.emotion, talk: talking ? [lineStart, talkEnd] : null, flip, id: `${id}${i}`, d3 });
    const emo = EMOTE[ch.emotion] ? `<div class="a emote" data-in="${(0.25 + i * 0.1).toFixed(2)}" data-fx="pop" style="left:${(cw * 0.62).toFixed(0)}px;top:${(-chh * 0.02).toFixed(0)}px">${EMOTE[ch.emotion]}</div>` : "";
    const name = ch.label !== false && look.name ? `<div class="a nametag" data-in="${(0.4 + i * 0.12).toFixed(2)}" data-fx="up" style="left:50%;bottom:${(-40 * scale).toFixed(0)}px">${esc(look.name)}</div>` : "";
    return { x, key, html: `<div class="a toonwrap" data-in="${(0.05 + i * 0.12).toFixed(2)}" data-fx="${x < w / 2 ? "left" : "right"}" style="left:${(x - cw / 2).toFixed(0)}px;top:${(feet - chh).toFixed(0)}px;width:${cw.toFixed(0)}px;height:${chh.toFixed(0)}px"><div style="transform:scale(${scale.toFixed(3)});transform-origin:0 0;width:500px;height:900px">${svg}</div>${emo}${name}</div>` };
  });
  const sp = people.find((p) => p.key === speaker) || people[0];
  // speech bubble above the speaker
  let bubble = "";
  if (text) {
    const bw = Math.min(w * 0.86, Math.max(w * 0.5, text.length * 30 * (h / 1920) + 120));
    const bx = Math.max(w * 0.05, Math.min(w * 0.95 - bw, (sp?.x ?? w / 2) - bw / 2));
    const by = feet - chh - (h > 1500 ? 330 : 250) * (h / 1920) * 1.6;
    const tailX = Math.max(bx + 50, Math.min(bx + bw - 50, sp?.x ?? w / 2));
    bubble = `<div class="a bubble${s.line?.kind === "think" ? " think" : s.line?.kind === "shout" ? " shout" : ""}" data-in="${(lineStart - 0.15).toFixed(2)}" data-fx="pop" style="left:${bx.toFixed(0)}px;top:${Math.max(40, by).toFixed(0)}px;width:${bw.toFixed(0)}px;font-size:${Math.round(58 * (h / 1920) * 1.25)}px;transform-origin:${(tailX - bx).toFixed(0)}px 100%">
      <span class="typed" data-text="${esc(text)}" data-in="${lineStart}" data-cps="${cps}"></span><span class="tail" style="left:${(tailX - bx - 26).toFixed(0)}px"></span></div>`;
  }
  const cap = s.caption ? `<div class="a narr" data-in="0.1" data-fx="down" style="font-size:${Math.round(40 * (h / 1920) * 1.3)}px">${esc(s.caption)}</div>` : "";
  const focus = sp ? (sp.x / w).toFixed(2) : "0.5";
  return `<div class="stage" style="width:${w}px;height:${h}px"><div class="cam" data-zoom="${focus}" style="width:${w}px;height:${h}px"><svg class="place" viewBox="0 0 1080 1920" width="${w}" height="${h}" preserveAspectRatio="xMidYMax slice"${d3 ? ` style="filter:blur(${h > 1500 ? 5 : 4}px) saturate(1.08) brightness(.97)"` : ""}>${placeSvg(s.place, { id })}</svg>${d3 ? `<div class="lit3d"></div>` : ""}${people.map((p) => p.html).join("")}</div>${d3 ? `<div class="vig3d"></div>` : ""}${bubble}${cap}</div>`;
}

export const CARTOON_CSS = `
.stage{position:relative;overflow:hidden}.cam{position:absolute;left:0;top:0;transform-origin:50% 70%}.place{position:absolute;left:0;top:0}
.toonwrap{position:absolute}.toon{display:block}
.lit3d{position:absolute;inset:0;background:radial-gradient(ellipse 70% 45% at 30% 18%,rgba(255,244,214,.35),transparent 70%),linear-gradient(180deg,transparent 62%,rgba(20,12,40,.22));pointer-events:none}
.vig3d{position:absolute;inset:0;background:radial-gradient(ellipse 85% 75% at 50% 52%,transparent 60%,rgba(0,0,0,.38));pointer-events:none}
.t3d{filter:drop-shadow(0 18px 22px rgba(0,0,0,.28))}
.emote{position:absolute;font:900 110px "Noto Color Emoji",Inter;filter:drop-shadow(0 6px 8px rgba(0,0,0,.25))}
.nametag{position:absolute;transform:translateX(-50%);background:#16161d;color:#fff;font:800 30px Inter,NotoBn;padding:6px 18px;border-radius:30px;white-space:nowrap}
.bubble{position:absolute;background:#fff;color:#16161d;border:6px solid #16161d;border-radius:44px;padding:26px 34px;font-family:NotoBn,Inter;font-weight:800;line-height:1.3;box-shadow:8px 10px 0 rgba(0,0,0,.25);text-align:center}
.bubble .tail{position:absolute;bottom:-40px;width:0;height:0;border-left:26px solid transparent;border-right:26px solid transparent;border-top:42px solid #16161d}
.bubble .tail::after{content:"";position:absolute;left:-17px;top:-50px;border-left:17px solid transparent;border-right:17px solid transparent;border-top:30px solid #fff}
.bubble.think{border-radius:80px;border-style:dashed}.bubble.shout{background:#fff36b;transform:rotate(-2deg)}
.narr{position:absolute;left:4%;top:3%;max-width:70%;background:#ffd23f;color:#16161d;font-family:NotoBn,Inter;font-weight:900;padding:12px 22px;border:5px solid #16161d;box-shadow:6px 7px 0 #16161d}
.feedbg{position:absolute;inset:0;background:radial-gradient(circle at 20% 20%,#3b2a12,transparent 50%),radial-gradient(circle at 80% 80%,#1e2a5a,transparent 50%),#0a0a14}
.feedbg::after{content:"";position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.28) 2px,transparent 2.5px);background-size:44px 44px}
.fphone{position:absolute;background:#fff;border:16px solid #111;border-radius:70px;overflow:hidden;box-shadow:0 40px 100px rgba(0,0,0,.6),0 0 0 3px #444}
.fphone .isl{position:absolute;left:50%;top:14px;transform:translateX(-50%);width:170px;height:46px;background:#111;border-radius:30px;z-index:3}
.fhead{height:110px;display:flex;align-items:flex-end;padding:0 30px 14px;font:900 40px NotoBn,Inter;color:#1d4ed8;gap:14px}
.fhead span{margin-left:auto;display:flex;gap:10px}.fhead span b{width:34px;height:34px;border-radius:50%;background:#e5e7eb}
.fpost{display:flex;align-items:center;gap:16px;padding:12px 26px}.fpost i{width:56px;height:56px;border-radius:50%;background:linear-gradient(135deg,#ef4444,#f59e0b)}.fpost u{display:block;height:16px;border-radius:8px;background:#d1d5db;text-decoration:none}
.fimg{position:relative;overflow:hidden;margin:6px 0}.fhl{position:absolute;inset:0;border:8px solid #facc15;border-radius:10px;box-shadow:0 0 30px #facc15aa}
.freact{display:flex;gap:16px;padding:14px 26px;align-items:center;font-size:34px}.freact u{flex:1;height:14px;border-radius:7px;background:#e5e7eb;margin-left:30px;text-decoration:none}
.eyeicon{position:absolute;width:150px;height:150px;border-radius:50%;background:#ef4444;display:grid;place-items:center;box-shadow:0 0 50px #ef444488}
.eyeicon svg{width:96px;height:96px}
.panel{position:absolute;border:12px solid #16161d;border-radius:18px;overflow:hidden;box-shadow:18px 20px 0 #16161d;background:#fff}
.ftitle{position:absolute;left:60px;right:60px;font:900 92px/1.15 NotoBn,Inter;color:#fff;text-shadow:0 6px 30px rgba(0,0,0,.6)}
.ftitle i{color:#facc15!important;background:none!important;box-shadow:none!important;border:0!important;transform:none!important;padding:0!important}.ftitle em{color:#ef4444;font-style:normal}`;

// A story scene in one of three framings: "stage" (full screen), "feed" (inside a phone's newsfeed post,
// headline above, like viral cartoon reels), "panel" (comic panel on the theme background).
export function storySceneHtml(s, frame, cast, { dur, i, title, d3 = false }) {
  if (frame === "feed") {
    const pw = 660, ph = 1160, px = (1080 - pw) / 2, py = 640;
    const iw = pw - 32, ih = Math.round(iw * 1.25), sc = iw / 1080;
    const head = title ? `<div class="a ftitle" data-in="0.05" data-fx="blur" style="top:180px">${title}</div>` : "";
    return `<div class="feedbg"></div>${head}
      <div class="a eyeicon" data-in="0.5" data-fx="pop" data-pulse="1" style="left:80px;top:${py + 120}px"><svg viewBox="0 0 24 24"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" fill="#fff"/><circle cx="12" cy="12" r="4" fill="#111"/></svg></div>
      <div class="a fphone" data-in="0.15" data-fx="up" style="left:${px}px;top:${py}px;width:${pw}px;height:${ph}px"><div class="isl"></div>
        <div class="fhead">${esc(s.feedName || "নিউজফিড")}<span><b></b><b></b><b></b></span></div>
        <div class="fpost"><i></i><div style="flex:1"><u style="width:60%"></u><u style="width:35%;margin-top:10px"></u></div></div>
        <div class="fimg" style="width:${iw}px;height:${ih}px"><div style="transform:scale(${sc.toFixed(4)});transform-origin:0 0;width:1080px;height:1350px">${stageHtml(s, cast, { w: 1080, h: 1350, dur, id: `f${i}`, d3 })}</div><div class="a fhl" data-in="0.9" data-fx="pop" data-pulse="1"></div></div>
        <div class="freact">👍 ❤️ 😂<u></u></div><div class="fpost"><i style="background:#facc15"></i><div style="flex:1"><u style="width:50%"></u></div></div></div>`;
  }
  if (frame === "panel") {
    const w = 940, h = 1180, x = 70, y = 470;
    return `${title ? `<div class="a ftitle" data-in="0.05" data-fx="blur" style="top:150px;color:#16161d;text-shadow:none">${title}</div>` : ""}<div class="a panel" data-in="0.1" data-fx="pop" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;transform-origin:50% 50%"><div style="transform:scale(${(w / 1080).toFixed(4)});transform-origin:0 0;width:1080px;height:1356px">${stageHtml(s, cast, { w: 1080, h: 1356, dur, id: `p${i}`, d3 })}</div></div>`;
  }
  return stageHtml(s, cast, { w: 1080, h: 1920, dur, id: `s${i}`, d3 });
}
