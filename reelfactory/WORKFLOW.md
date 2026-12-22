# ReelDesk: step-by-step workflow

## A. One-time setup (about 30 minutes)

1. Install Node.js 22+ and ffmpeg (Windows: `winget install OpenJS.NodeJS.LTS Gyan.FFmpeg`; Mac: `brew install node ffmpeg`).
2. Download this folder and open a terminal in it: `npm install`, then `npx playwright install chromium`.
3. Choose a password: `ADMIN_TOKEN=your-password`.
4. For AI-written scripts, add an Anthropic API key: `ANTHROPIC_API_KEY=...` (pay as you go, a few cents per reel).
5. Optional, for a natural AI voice in Bangla: create a free Azure Speech resource and set `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION`. Without it, choose "My own voice" or "No voice". (A robotic test voice is used only if `espeak-ng` is installed.)
6. Start: `npm start` and open http://localhost:3200. No keys yet? `npm run start:demo` shows the whole flow with sample words.

## B. For each client (5 minutes)

1. **+ New client**: name, what the reels teach (German or IELTS English), three brand colours, contact line, logo, default topics.
2. Check the phone preview on the right, then **Create client**.

## C. Each month, for each client

1. **Make a batch**: a topic ("visa interview") or your own word list, 7/14/30 reels, first post date and time.
2. **Voice**:
   - *My own voice*: the AI writes all scripts first. In the **Recording studio**, read each highlighted part, tap **Record**, speak, tap **Stop** (or press **R**). Listen back; **Record again** if needed. About 1 minute per reel.
   - *AI voice*: nothing to record.
   - *No voice*: text-only reels.
3. **Make videos**: about 10 seconds per reel.
4. Check a few videos in the dashboard, then **Download all (ZIP)**: every MP4 plus its caption, and **Posting calendar (CSV)** with the date and time for each.
5. Post or schedule them in Meta Business Suite (Facebook + Instagram) and YouTube Studio, using the calendar.
6. Send the client a short report: reels posted, views, comments.

## D. Selling it (your family in Bangladesh, or you)

1. Make 3 sample reels with the prospect's own logo and colours before the meeting.
2. Offer one free week, then 30 reels a month (about ৳8,000–15,000).
3. Invoice monthly; keep a simple sheet of clients, batches delivered and payments.

## Rules

- Only your own designs, your own voice or licensed voices, and royalty-free music. Never clips from films, anime or TV.
- Check AI-written words before posting; the AI can make mistakes.
- Get the Ausländerbehörde's permission before you earn money from Germany.
