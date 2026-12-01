# PayNudge

WhatsApp-first, multilingual reminders that get small businesses' invoices paid. You add an invoice, and PayNudge sends polite, well-timed reminders in the customer's language with a pay link. It reads the customer's replies and tells you what needs your attention.

**Status:** working MVP for pilots. Single business per install; run one install per pilot customer, or use it for your own invoices.

## What it does

| Feature | Details |
|---|---|
| Reminder schedule | 3 days before due → due day → +3 → +7 → +14 → +30 days. Polite first, firmer later. |
| Languages | English, German, Bangla, Arabic, Hindi (`src/templates.js`) |
| Channels | WhatsApp Cloud API (approved templates) with email fallback |
| Safety rules | Only customers who agreed to WhatsApp; no messages 20:00–08:00 in the customer's time zone; Friday off in Gulf time zones; at most one reminder per invoice every ~3 days; STOP opts out |
| Replies | Understands *paid*, *promise date*, *dispute*, *ask someone else*, *pay in parts*, *stop*, in 5 languages. Unclear replies go to Claude if an API key is set, otherwise to your to-do list |
| Owner to-do list | Call this customer (+14 days), disputes, claimed payments, payment-plan requests, unclear replies, final notices without payment |
| Payments | Pay link on every reminder; the Stripe webhook marks invoices paid automatically |
| Dashboard | Outstanding totals, overdue by age, average days to get paid, invoices, message history, reply tester |

PayNudge never holds money and never acts as a debt collector: it sends the business's own reminders.

## Quick start (test mode)

```bash
cd paynudge
npm install
cp .env.example .env            # then edit ADMIN_TOKEN
export $(grep -v '^#' .env | xargs)
npm run dev                     # DRY_RUN: logs messages instead of sending
```

Open http://localhost:3000, enter your admin token, set your business name, add a customer and an invoice, then click **Send due reminders now**. Messages appear under **Messages** for each invoice. Paste a reply there to see how it is understood.

Run the tests: `npm test` (Node 22.5+; uses the built-in `node:sqlite`).

## Going live

1. **Business setup:** register your business, and get the self-employment permit first if you are a student (see `docs/workflow.md`).
2. **WhatsApp:** in Meta Business Manager, create an app with the WhatsApp product, verify the business, add a phone number, and submit the templates in `docs/whatsapp-templates.md`. Set `WA_TOKEN` and `WA_PHONE_NUMBER_ID`.
3. **Webhook:** point Meta's webhook to `https://your-domain/webhooks/whatsapp`, with the same `WA_VERIFY_TOKEN`. Set `WA_APP_SECRET` so signatures are checked. Subscribe to `messages`.
4. **Email:** set the SMTP variables and `OWNER_EMAIL`.
5. **Stripe (optional):** create Payment Links with `client_reference_id` (or metadata `paynudge_invoice_id`) set to the PayNudge invoice id, and point a webhook for `checkout.session.completed` to `/webhooks/stripe`.
6. **Claude (optional):** set `ANTHROPIC_API_KEY` to understand replies the rules can't. Each unclear reply costs a fraction of a cent.
7. Set `DRY_RUN=0` and deploy (any Node host with a persistent disk; keep the database in the EU for GDPR).

## Data protection checklist

- Sign a data processing agreement (Art. 28 GDPR) with every business that uses PayNudge.
- Host in the EU. If support staff outside the EU can see data, use EU Standard Contractual Clauses.
- Only message customers with a real invoice and WhatsApp consent. Every message includes an opt-out.
- Back up the database file, and delete old paid invoices on a schedule.

## Project layout

```
src/templates.js   reminder texts (5 languages x 6 steps), formatting
src/schedule.js    pure decision logic: which step, quiet hours, weekends, gaps
src/classify.js    reply understanding: multilingual rules + optional Claude
src/channels.js    WhatsApp Cloud API, SMTP email, owner alerts, DRY_RUN
src/engine.js      runs reminders, handles replies, marks payments, dashboard summary
src/server.js      API, webhooks (WhatsApp, Stripe), reminder loop
public/index.html  dashboard
test/              unit + API tests
docs/              WhatsApp templates, business workflow
```
