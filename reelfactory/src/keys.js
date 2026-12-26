// Service keys the owner can paste in the app (Settings → Keys) instead of editing .env on the server.
// Saved in DATA_DIR/keys.json (readable only by the server), applied at once, never sent back to a browser:
// the page only learns whether a key is set and its last 4 characters.
import fs from "node:fs/promises";
import path from "node:path";

export const KEYS = {
  ANTHROPIC_API_KEY: { label: "Anthropic (Claude) – AI writer, footage detection", group: "ai", secret: true, need: true, url: "https://console.anthropic.com/settings/keys", re: /^[\w-]{20,300}$/ },
  ELEVENLABS_API_KEY: { label: "ElevenLabs – most natural voices, your own cloned voice", group: "voice", secret: true, url: "https://elevenlabs.io/app/settings/api-keys", re: /^[\w-]{20,200}$/ },
  ELEVENLABS_VOICE: { label: "ElevenLabs default voice ID (optional, e.g. your clone)", group: "voice", re: /^[A-Za-z0-9]{8,40}$/ },
  AZURE_SPEECH_KEY: { label: "Azure Speech key – Bangla neural voices, speech-to-text", group: "voice", secret: true, url: "https://portal.azure.com", re: /^[\w-]{20,200}$/ },
  AZURE_SPEECH_REGION: { label: "Azure Speech region (e.g. westeurope)", group: "voice", re: /^[a-z0-9]{3,30}$/ },
  PEXELS_API_KEY: { label: "Pexels – free stock footage", group: "footage", secret: true, url: "https://www.pexels.com/api/", re: /^[\w-]{20,200}$/ },
  PIXABAY_API_KEY: { label: "Pixabay – free stock footage", group: "footage", secret: true, url: "https://pixabay.com/api/docs/", re: /^[\w-]{10,200}$/ },
  GOOGLE_API_KEY: { label: "Google API key – read big Google Drive folders + YouTube market scan (enable YouTube Data API v3)", group: "footage", secret: true, url: "https://console.cloud.google.com/apis/credentials", re: /^[\w-]{20,200}$/ },
  TELEGRAM_BOT_TOKEN: { label: "Telegram bot token – alerts for all brands", group: "alerts", secret: true, url: "https://t.me/BotFather", re: /^\d{5,15}:[\w-]{20,80}$/ },
};

const original = Object.fromEntries(Object.keys(KEYS).map((k) => [k, process.env[k]]));

export function createKeys(dataDir) {
  const file = path.join(dataDir, "keys.json");
  const read = async () => { try { return JSON.parse(await fs.readFile(file, "utf8")); } catch { return {}; } };
  // keys saved in the app win over .env; a removed one falls back to the server's own value (or none)
  const apply = (saved, removed = []) => {
    for (const k of Object.keys(saved)) if (KEYS[k] && saved[k]) process.env[k] = saved[k];
    for (const k of removed) if (original[k] !== undefined) process.env[k] = original[k]; else delete process.env[k];
  };
  return {
    async load() { apply(await read()); },
    // what the page may see
    async list() {
      const saved = await read();
      return Object.entries(KEYS).map(([k, d]) => {
        const v = process.env[k] || "";
        return { key: k, label: d.label, group: d.group, url: d.url || "", need: !!d.need, set: !!v, from: saved[k] ? "app" : v ? "server" : "", tail: v ? (d.secret ? "…" + v.slice(-4) : v) : "" };
      });
    },
    // values: { KEY: "new value" | "" (remove the one saved in the app) }; unknown keys are ignored
    async save(values = {}) {
      const saved = await read(), removed = [];
      for (const [k, raw] of Object.entries(values || {})) {
        if (!KEYS[k]) continue;
        const v = String(raw ?? "").trim();
        if (!v) { if (saved[k]) removed.push(k); delete saved[k]; continue; }
        if (!KEYS[k].re.test(v)) throw Object.assign(new Error(`That doesn't look like a ${KEYS[k].label.split(" –")[0]} value`), { status: 400 });
        saved[k] = v;
      }
      await fs.mkdir(dataDir, { recursive: true });
      const tmp = file + ".tmp";
      await fs.writeFile(tmp, JSON.stringify(saved, null, 1), { mode: 0o600 });
      await fs.rename(tmp, file);
      apply(saved, removed);
    },
  };
}
