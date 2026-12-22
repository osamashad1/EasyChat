// Online demo: answers the dashboard's API calls inside the browser, so everything can be tried without a server.
// Data is kept in this browser only. Videos are pre-made samples from the real ReelDesk engine.
(() => {
  const D = window.DEMO_DATA, KEY = "reeldesk-demo-v1";
  const now = () => Date.now();
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
  let S = load() || {
    users: [{ id: "u-owner", username: "demo", name: "Demo owner", role: "owner", password: "demo1234", created: new Date().toISOString() }],
    session: null,
    clients: [{ id: "c0demo0000000001", name: "Dhaka German Centre", pack: "de", topics: "visa interview, daily life in Germany", brand: { ...D.brand, cta: "Follow · প্রতিদিন একটি নতুন শব্দ", logo: "" }, used: [] }],
    batches: [], broll: {},
  };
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
    if (p === "/api/me") return json(pub(user));
    if (p === "/api/me/password") {
      const pw = body_().password || "";
      if (pw.length < 8) return json({ error: "Password needs at least 8 characters" }, 400);
      user.password = pw; save(); return json({ ok: true });
    }
    if (p === "/api/status") return json({ demo: false, voiceProvider: "azure", online: { pexels: true, pixabay: true }, packs: D.packs });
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
    if (p === "/api/clients" && method === "GET") return json(S.clients);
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
    if ((r = m(/^\/api\/clients\/([^/]+)\/broll$/))) {
      const list = (S.broll[r[1]] ||= []);
      if (method === "GET") return json(list);
      const tag = (u.searchParams.get("tag") || "clip").toLowerCase();
      const item = { name: `${tag.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "clip"}-${rid().slice(0, 8)}.mp4`, tag, description: "Demo: in the real version AI watches the clip and tags it", source: "upload", credit: "" };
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

  // Recordings play back from this browser: point the studio's audio players at them.
  new MutationObserver(() => {
    document.querySelectorAll('audio[src*="/rec-"]').forEach((a) => {
      const k = a.getAttribute("src").replace(/^\/files\//, "").replace(/\.wav.*$/, "");
      if (recs[k] && a.src !== recs[k]) a.src = recs[k];
    });
  }).observe(document.documentElement, { childList: true, subtree: true });

  document.addEventListener("DOMContentLoaded", () => {
    const n = document.createElement("div");
    n.className = "banner";
    n.style.background = "#1f5fbf";
    n.innerHTML = "ONLINE DEMO · log in with <b>demo</b> / <b>demo1234</b> · everything you do stays in this browser · each batch shows 3 pre-made sample reels from the real engine (the full version makes new ones on your server)";
    const main = document.querySelector("main");
    main.insertBefore(n, main.children[1]);
  });
})();
