# Put ReelDesk online (phones and computers)

ReelDesk runs on one small cloud server. Everyone opens the same web address on a phone, tablet or computer,
logs in with their own username and password, and can add it to the home screen like an app.

## Why a server (and where Netlify fits)

Making a reel needs ffmpeg and a browser engine running 30–60 seconds per video, plus storage for footage.
Netlify only runs short functions (seconds) and has no storage for files, so **Netlify cannot make the videos**.
You have two choices:

| Choice | Address | What runs where | Recommended |
|---|---|---|---|
| **A. Server only** | `https://your-domain` or `https://1-2-3-4.sslip.io` | Everything on the server, free automatic HTTPS | Yes: simplest, everything works |
| **B. Netlify in front** | `https://reeldesk-yourname.netlify.app` | Netlify shows the pages and forwards everything else to the server | Optional, for the netlify.app address. Large footage uploads (over a few MB) should then use the server's own address |

Both need the server from step 1.

## 1. Rent a server (about €5–9 per month, 10 minutes)

Any provider with Ubuntu 24.04 works. Good value: **Hetzner Cloud** (hetzner.com/cloud).

1. Create an account and a project.
2. **Add server**: location Falkenstein/Nuremberg (Germany, good for GDPR), image **Ubuntu 24.04**,
   type **CX32** (4 vCPU, 8 GB RAM; makes 30 reels in about 20 minutes). CX22 (2 vCPU, 4 GB) also works, more slowly.
3. Add your SSH key, or choose a root password (sent by email).
4. Create. Note the server's **IP address**, e.g. `203.0.113.5`.

## 2. Copy ReelDesk to the server (5 minutes)

On your laptop (Windows PowerShell, Mac or Linux terminal), in the folder with `ReelDesk.zip`:

```bash
scp ReelDesk.zip root@203.0.113.5:
ssh root@203.0.113.5
apt-get update && apt-get install -y unzip && unzip ReelDesk.zip && cd ReelDesk
```

## 3. Run the setup (10 minutes, mostly waiting)

```bash
bash deploy/setup.sh
```

It installs Docker, adds extra memory, asks you for:
- the web address (press Enter to use the free `203-0-113-5.sslip.io` address, or type your own domain);
- the **owner password** (10+ characters);
- your API keys (Anthropic, ElevenLabs, Pexels). You can skip them all: after the first login, paste them in the app under
  **Settings → 🔑 Keys & voices** (from a phone too). They are saved on the server only and never shown again.

…then builds and starts everything. At the end it prints the address.

**Own domain?** In your domain's DNS, add an `A` record pointing to the server's IP before running setup.

## 4. First login and family accounts (5 minutes)

1. Open the address, log in as **owner** with your password.
2. **Account → Add a person**: name, username, password, role (Member or Owner).
3. Send each person the address, their username and password.
4. On a phone: open the address in Safari/Chrome → Share/menu → **Add to Home Screen**. It opens like an app.

Members can make reels for every client; only owners can add or remove people.

## Automatic posting (30-day autopilot)

1. In the app: **🔌 Accounts & alerts**. Each card lists the steps to get the keys:
   - **YouTube Shorts**: Google Cloud project with YouTube Data API v3, an OAuth client and a refresh token.
     New projects upload as *private* until Google approves the project (apply for the API audit in the console).
   - **Facebook Reels** and **Instagram Reels**: a Meta developer app, your Page, a long-lived Page token.
     Instagram must be a Business/Creator account linked to the Page.
   - **TikTok**: TikTok only lets approved apps post, so download the ZIP and upload in the TikTok app.
2. **📅 30-day autopilot**: pick kinds of videos → Plan my month → change any idea → Make all videos → check → switch on **Post automatically**.
3. Videos post on their day at their time (time zone `POST_TZ`, default Europe/Berlin). Failed posts are retried up to 3 times.
4. **Immigration/law videos are never posted until someone presses Approve**: the AI researches them on official sites
   (make-it-in-germany.com, bamf.de, auswaertiges-amt.de, …) and lists what to double-check.

`PUBLIC_URL` (set by setup.sh) must be the https address of the server; Instagram downloads each video from a signed link that expires after 3 hours.

### Video styles, languages, numbers check

- **Which style?** *Headline + list* (headline bar stays on top, rows/boxes pop up one by one, green/red value pills,
  word-by-word captions, "Comment KEYWORD 👇", small disclaimer), *Animated cards*, or *Mix both* (alternates).
  Any day can be switched with **🔁**.
- **Language per plan**: বাংলা, English or Deutsch.
- **Numbers check**: any video with money, tax, salary, visa or law numbers (and every immigration video) waits for
  **Approve**, shows what to check and the sources, and has a small "example · results vary" line on screen.

### Your own clips (talking head, screen recording)

Press **🎥 Use my clip** on a day (or **➕ Add my own video**), optionally type what you say, upload the video (max 300 MB, 5 min).
ReelDesk turns the speech into text, the AI picks the headline and the moments for the pop-up boxes, adds word-by-word captions,
and keeps your own sound. Speech-to-text, first that is set up:

1. **Azure Speech** (`AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`: the same key as the AI voice; about €1 per hour of audio).
2. **faster-whisper**, free, on your server: set `WHISPER=1` in `.env`, then `docker compose up -d --build`
   (bigger image; the first clip downloads the model). Smaller/faster: `WHISPER_MODEL=base`; better: `medium`.
3. Neither: the words you typed are timed to where you speak. With no text and no speech-to-text, the video gets the headline and boxes but no word captions.

### Comment → private message (Instagram)

When a video ends with "Comment TAX 👇", every Instagram comment with that word gets **one private message** with the text on the
day card (edit it there: put your link or guide in it). ReelDesk checks comments every 5 minutes for 7 days after posting.
Needs, in the Meta app: `instagram_manage_comments` and `instagram_manage_messages` (plus the posting permissions), and in the
Instagram app: Settings → Messages → Connected tools → allow access to messages. Instagram allows one private reply per comment,
within 7 days. Turn it off per video (**Turn off**) or per plan (the switch when planning).

### Google Drive source folder

**📁 Google Drive sources**: paste one folder link (share it as *Anyone with the link → Viewer*).
Documents (Google Docs/Sheets/Slides, PDF, Word, text, CSV) become the brand's facts and ideas: for every video the parts that fit
are given to the AI, and about half of each month's ideas come from them. Videos and photos go into the footage library.
The folder is checked every `DRIVE_EVERY_MIN` minutes (default 5): new and changed files are read, removed ones dropped.
Set `GOOGLE_API_KEY` (free: Google Cloud → enable *Google Drive API* → Credentials → API key) to read sub-folders and big files;
without it only the top folder's public page is read. Scanned PDFs (pictures of text) can't be read: export them as text PDFs.

### Your own voiceover, English AI voices

Open a day → **🎙 My voiceover** → **📝 Show the script** → **● Record** (read it in one go) or **⬆ Upload a sound file**.
ReelDesk cleans the sound, finds where each scene starts, times the text boxes and captions to your voice and makes the video again.
**🤖 Use the AI voice again** undoes it. English AI voice: choose per plan, or per day (the day is made again, no new AI writing).
Natural voices need an **ElevenLabs** key (best: Bangla, German, English, your own cloned voice, a voice per cartoon
character; the Starter plan, about $5 a month, covers roughly 50 reels) or `AZURE_SPEECH_KEY` / `GOOGLE_TTS_KEY`.
Without any of them a robotic test voice is used. The System check shows how many ElevenLabs characters are left.

### Quality check, Telegram, results, system check

- Every finished video is checked automatically (vertical 1080×1920, length, sound present and not silent, not black, text fits).
  Text that is too long is made smaller first; anything still wrong waits for **Approve** with the reason.
- **Telegram** (Accounts & alerts): a bot from @BotFather + your chat ID. Videos to check arrive *as videos* with ✅ Approve / ⏭ Skip
  buttons; posted/failed/new-videos messages too. One bot for all brands: `TELEGRAM_BOT_TOKEN` in `.env`.
- **🏠 Overview**: views, likes, comments (read every 6 hours from the platforms), private replies sent, what is next, what waits for
  you, best videos and everything ReelDesk did. The planner gets the best videos and makes more ideas like them.
- **🔁 Keep going** (per plan): when fewer than 7 days are left, the next 2 weeks are planned and made automatically.
- Failed videos are made again automatically (up to 3 tries); after a restart the server carries on where it stopped.
- **🩺 System check**: tests every key and connection live and says exactly what to fix.

## Everyday server tasks

| Task | Command (in the ReelDesk folder on the server) |
|---|---|
| See if it's running | `docker compose ps` |
| See the log | `docker compose logs -f app` |
| Change keys or password | `nano .env`, then `docker compose up -d` |
| Back up all data | `bash deploy/backup.sh` (then copy the file to your laptop) |
| Update to a new version | copy the new ZIP over, unzip, then `docker compose up -d --build` |
| Restart | `docker compose restart` |

The owner password in `.env` is only used the first time. To change it later, log in and use **Account → Change password**.

## Optional: Netlify in front (choice B)

1. Finish steps 1–4 first, using a real domain or the sslip.io address.
2. In `deploy/netlify/netlify.toml`, replace `YOUR-SERVER-ADDRESS` with the server's address (e.g. `203-0-113-5.sslip.io`).
3. In Netlify: **Add new site → Deploy manually**, and drag in a folder that contains `public/` and that `netlify.toml`
   (or connect the GitHub repository with base directory `reelfactory` and the toml in place).
4. Open your `…netlify.app` address and log in as usual.

## Safety

- Every page, video and recording needs a login; passwords are stored hashed; sessions last 30 days.
- After 10 wrong passwords, logins from that address pause for 15 minutes.
- Back up regularly (`deploy/backup.sh`). Footage and recordings are on the server only.
- Data stays in Germany if you pick a German server location. Client footage and student voices are personal data:
  only upload what you're allowed to use.
