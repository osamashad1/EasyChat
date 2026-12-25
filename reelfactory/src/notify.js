// Telegram alerts for the family: "a video needs your check" (with the video and Approve / Skip buttons),
// posted, failed, new month planned. Free: make a bot with @BotFather, send it a message, paste token + chat id.
// The buttons are read back by polling getUpdates (no public webhook needed). Only the saved chat can approve.
const API = "https://api.telegram.org";

export const telegramReady = (cfg) => Boolean(cfg?.botToken && cfg?.chatId);
const esc = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
export { esc as tgEscape };

async function call(cfg, method, body, { fetchImpl = fetch, form = false } = {}) {
  const r = await fetchImpl(`${API}/bot${cfg.botToken}/${method}`, form ? { method: "POST", body } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description || r.status}`);
  return j.result;
}

// buttons: [[text, data], ...] in one row
export async function sendText(cfg, html, { buttons = [], fetchImpl } = {}) {
  return call(cfg, "sendMessage", { chat_id: cfg.chatId, text: html.slice(0, 4000), parse_mode: "HTML", disable_web_page_preview: true,
    ...(buttons.length ? { reply_markup: { inline_keyboard: [buttons.map(([text, data]) => ({ text, callback_data: data.slice(0, 64) }))] } } : {}) }, { fetchImpl });
}

// The video itself (Telegram bots may send up to 50 MB), with the buttons under it.
export async function sendVideo(cfg, buffer, html, { buttons = [], fetchImpl } = {}) {
  if (buffer.length > 48e6) return sendText(cfg, html, { buttons, fetchImpl });
  const form = new FormData();
  form.append("chat_id", String(cfg.chatId));
  form.append("caption", html.slice(0, 1000));
  form.append("parse_mode", "HTML");
  form.append("supports_streaming", "true");
  if (buttons.length) form.append("reply_markup", JSON.stringify({ inline_keyboard: [buttons.map(([text, data]) => ({ text, callback_data: data.slice(0, 64) }))] }));
  form.append("video", new Blob([buffer], { type: "video/mp4" }), "video.mp4");
  return call(cfg, "sendVideo", form, { fetchImpl, form: true });
}

// New button presses since `offset`. Returns { offset, actions: [{ action, plan, n, from, id }] } from the saved chat only.
export async function readButtons(cfg, offset = 0, { fetchImpl } = {}) {
  const updates = await call(cfg, "getUpdates", { offset, timeout: 0, allowed_updates: ["callback_query"] }, { fetchImpl });
  let next = offset;
  const actions = [];
  for (const u of updates) {
    next = Math.max(next, u.update_id + 1);
    const q = u.callback_query;
    if (!q || String(q.message?.chat?.id) !== String(cfg.chatId)) continue;
    const m = String(q.data || "").match(/^(ok|skip):([a-f0-9]{16}):(\d+)$/);
    if (m) actions.push({ action: m[1], plan: m[2], n: Number(m[3]), from: q.from?.first_name || q.from?.username || "Telegram", id: q.id });
  }
  return { offset: next, actions };
}

export async function answerButton(cfg, id, text, { fetchImpl } = {}) {
  try { await call(cfg, "answerCallbackQuery", { callback_query_id: id, text: text.slice(0, 190) }, { fetchImpl }); } catch { /* the press is old */ }
}

export async function checkBot(cfg, { fetchImpl } = {}) {
  const me = await call(cfg, "getMe", {}, { fetchImpl });
  return me.username;
}
