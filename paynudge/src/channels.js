// Sending: WhatsApp Cloud API (approved templates) and email (SMTP).
// DRY_RUN=1 logs messages instead of sending, so you can test safely.
import nodemailer from "nodemailer";
import { LANGS, PLACEHOLDERS } from "./templates.js";

const dryRun = () => process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true";
export const whatsappConfigured = () => Boolean(process.env.WA_TOKEN && process.env.WA_PHONE_NUMBER_ID);
export const emailConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);

export async function sendWhatsAppTemplate({ to, stepKey, lang, values }) {
  if (dryRun() || !whatsappConfigured()) return { status: "dry_run", channel: "dry_run" };
  const version = process.env.WA_API_VERSION || "v21.0";
  const prefix = process.env.WA_TEMPLATE_PREFIX || "paynudge_";
  const res = await fetch(`https://graph.facebook.com/${version}/${process.env.WA_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WA_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: `${prefix}${stepKey}`,
        language: { code: (LANGS[lang] || LANGS.en).waCode },
        components: [{ type: "body", parameters: PLACEHOLDERS.map((k) => ({ type: "text", text: String(values[k]) })) }],
      },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { status: "failed", channel: "whatsapp", error: data?.error?.message || `HTTP ${res.status}` };
  return { status: "sent", channel: "whatsapp", id: data?.messages?.[0]?.id };
}

let transporter = null;
export async function sendEmail({ to, subject, text }) {
  if (dryRun() || !emailConfigured()) return { status: "dry_run", channel: "dry_run" };
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "1",
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  try {
    const info = await transporter.sendMail({ from: process.env.SMTP_FROM, to, subject, text });
    return { status: "sent", channel: "email", id: info.messageId };
  } catch (err) {
    return { status: "failed", channel: "email", error: err.message };
  }
}

// Owner alerts (call this customer, dispute, claimed paid ...). Email if configured, else console.
export async function alertOwner(subject, text) {
  const to = process.env.OWNER_EMAIL;
  if (!to || dryRun() || !emailConfigured()) {
    console.log(`[owner alert] ${subject} — ${text}`);
    return;
  }
  await sendEmail({ to, subject: `[PayNudge] ${subject}`, text });
}
