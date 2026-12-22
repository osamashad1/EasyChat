# ReelDesk: how it works and how to use it

ReelDesk makes short vertical videos ("reels") that teach one German or English word, branded for a client
(a coaching centre, an agency, or your own page). AI writes everything; the studio turns it into finished MP4s
with captions and a posting calendar.

## 1. What is inside every reel (about 18–24 seconds)

Each part is designed to stop the scroll and keep people watching to the end:

| # | Part | What happens | Why it holds viewers |
|---|---|---|---|
| 1 | **Hook** (0–2 s) | Flash, camera shake, a big hook line pops in with an emoji, plus an "open loop" line ("শেষে একটা বোনাস টিপ আছে") | The first second decides if people stay. 7 hook styles rotate: curiosity, mistake, quiz, POV, versus, challenge, story |
| 2 | **Quiz** | The word pops in with pronunciation in Bangla letters, then "মানে কী? অনুমান করুন" and a ticking 3-2-1 countdown | Viewers play along and wait for the answer |
| 3 | **Reveal** | Flash + "ding", the meaning pops in, green ✓ | Pay-off moment, feels rewarding |
| 4 | **Real-life scenario** | A place (🏢 Ausländerbehörde, 🍞 bakery…) and a 2-line chat between recurring characters (Rafi, Nusrat, Frau Müller…), with the word highlighted | Shows the word in real life; recurring characters make people come back for the next episode |
| 5 | **Bonus tip** | The tip promised in the hook | Closes the open loop, so people watch to the end |
| 6 | **Engage** | A comment question, follow button, "Save · ↻ আবার দেখুন" | Comments, saves and replays push the reel to more people |

Running through the whole reel: a **progress bar**, **moving background**, **varied transitions**
(zoom, slide, circle), **sound effects** (whoosh, pop, tick, ding) and an optional **series badge**
("30 দিনে জার্মান · Day 12") that turns single reels into a habit.

**Backgrounds (B-roll)**, picked automatically in this order:
1. the client's own clips or pictures (classroom, students, city; or illustrated European scenes and your story characters). Pictures get slow camera motion, which gives them a 3D feel;
2. free stock video from Pexels, matched to each reel by AI keywords (needs a free Pexels key);
3. an animated gradient in the client's colours.

**Voice**, chosen per batch:
- **Your own voice**: the AI writes the script; you record each part in the dashboard's recording studio while reading it.
- **AI voice**: natural Bangla, German and English with a Microsoft Azure Speech key.
- **No voice**: text only.

## 2. One-time setup (about 30 minutes)

1. Install Node.js 22+ and ffmpeg (Windows: `winget install OpenJS.NodeJS.LTS Gyan.FFmpeg`; Mac: `brew install node ffmpeg`).
2. Unzip ReelDesk, open a terminal in the folder: `npm install`, then `npx playwright install chromium`.
3. Keys (set them as environment variables before starting):
   - `ADMIN_TOKEN`: your dashboard password (required)
   - `ANTHROPIC_API_KEY`: AI writes the scripts (a few cents per reel)
   - `AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION`: natural AI voice (optional; Azure has a free monthly allowance)
   - `PEXELS_API_KEY`: free stock video backgrounds (optional, free at pexels.com/api)
4. Start: `npm start`, open http://localhost:3200. Without keys, `npm run start:demo` shows everything with sample words.

## 3. Add a client (5 minutes)

1. **+ New client**: name, subject (German or IELTS English), three brand colours, contact line, last-scene button, logo, default topics.
2. Check the phone preview, then **Create client**.
3. **Background library**: upload their own clips or pictures and tag them ("office", "bakery", "train").
   Good pictures: European streets, offices, train stations, cafés, and your story characters in one consistent 3D cartoon style.

## 4. Every month, for every client (about 1 hour for 30 reels)

1. **Make a batch**: a topic ("visa interview") or your own words; 7, 14 or 30 reels; first post date and time;
   a series name (optional); background; voice.
2. AI writes all scripts (hooks, scenarios, tips, captions) in about a minute.
3. With **your own voice**: open the recording studio, read each highlighted part, tap **Record/Stop** or press **R**,
   listen back, **Record again** if needed. About 1 minute per reel.
4. **Make videos**: about 30–50 seconds per reel on a normal laptop.
5. Watch 2–3 reels to check the AI didn't make a mistake.
6. **Download all (ZIP)**: MP4s plus captions, and **Posting calendar (CSV)**.
7. Schedule in Meta Business Suite (Facebook + Instagram), YouTube Studio (Shorts) and TikTok, using the calendar.

## 5. After posting: what makes reels spread

- Reply to every comment in the first hour (the end question invites comments).
- Pin a comment with the answer to the quiz or a mini challenge.
- Post at the same time every day; keep the series numbering going.
- Every 2 weeks, look at which hook style got the most views (YouTube Studio / Meta insights: 3-second hold and average watch time) and ask the AI for more of that style.
- Add trending music inside the app when you post (licensed by the platform), not in ReelDesk.

## 6. Selling it

1. Make 3 sample reels with the prospect's own logo and colours before the meeting.
2. Offer one free week, then 30 reels a month (about ৳8,000–15,000, or €100–200 in Europe).
3. Send a monthly report: reels posted, views, new followers, comments.

## Rules

- Only your own designs, your own voice or licensed voices, your own or properly licensed footage and pictures.
  Never clips from films, anime or TV.
- Check AI-written words and scenarios before posting.
- Hooks must be true: no fake numbers or false promises.
- Get the Ausländerbehörde's permission before you earn money from Germany.
