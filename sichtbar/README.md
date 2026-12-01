# Sichtbar

An AI that does the work of a "get found in AI answers" service for local businesses.

You type in a business (name, city, type, website). The AI then:

1. **Asks like a customer.** Up to 15 real customer questions ("Best Bangladeshi restaurant in Duisburg?"), in German, English and the customers' own languages, answered by Claude with live web search from the business's city.
2. **Reads the answers.** Which businesses were recommended, at what position, and whether the client was one of them.
3. **Checks the website.** Title, structured data, address and phone as text, opening hours, readable text, FAQ, languages, mobile, reviews.
4. **Writes every fix.** A to-do list, business descriptions for Google, Bing and Apple (German and English), an FAQ page, review request messages, review reply templates, a listing checklist with links, and JSON-LD code for the website.
5. **Scores and reports.** Overall score out of 100, a private report link to send to the owner, and an automatic re-test every 30 days for clients on the monthly plan, showing the change.

## What still needs a human

These steps can't be automated, because the platforms require the owner to verify:

- **Claiming listings:** Google, Bing and Apple verify the owner by phone, postcard or video. The report gives the exact text to paste.
- **Posting review replies:** the AI writes them. The owner or you paste them, unless you later add the Google Business Profile API (which needs approval).
- **Website changes:** the report contains the code. The owner's web designer pastes it.

## Run it

```bash
cd sichtbar
npm install
cp .env.example .env      # set ADMIN_TOKEN and ANTHROPIC_API_KEY
export $(grep -v '^#' .env | xargs)
npm start                 # http://localhost:3100
```

Without an API key, `npm run demo` shows the whole flow with made-up data. Every demo report is labelled "DEMO DATA".

Tests: `npm test` (Node 22.5+).

## Cost per check (estimate)

A full report makes about 15 searches plus about 16 short Claude calls, roughly €1–3. A mini-check (5 questions, no fixes) costs about a third of that. Check current prices before you set your own.

## Rules built in

- Never promises rankings. Every report says AI answers vary.
- Never suggests fake, paid or "gated" reviews.
- The AI is told to use only the facts given and to write `[CHECK]` where a fact is missing.
- Business data and web text are treated as data, not instructions.
- The website checker refuses private and internal addresses.
- Report links are random, unlisted and marked noindex.

## Layout

```
src/questions.js  customer questions per category and language
src/ai.js         Claude calls: ask as customer (web search), extract mentions, write fixes; demo mode
src/audit.js      website check
src/listings.js   JSON-LD code and the listing checklist
src/engine.js     pipeline, scores, monthly re-test
src/report.js     the owner's HTML report
src/server.js     API, private report links, daily re-test loop
public/           dashboard
test/             unit and end-to-end tests (demo AI, local test site)
```
