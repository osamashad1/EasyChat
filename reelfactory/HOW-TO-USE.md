# ReelDesk: how to use it (laptop or phone)

Log in → pick your brand on the left → the menu shows every part.

## Once
1. **🎨 Brand look**: name, colours, logo, contact line.
2. **📁 Google Drive sources**: paste your folder link
   (in Drive: right-click the folder → Share → *Anyone with the link* → Viewer → Copy link).
   Put anything there, any time: offers, price lists, notes, PDFs, student questions, clips, photos.
   ReelDesk checks the folder every few minutes and uses new files from the next video it writes.
3. **🔌 Accounts & alerts**: connect YouTube / Facebook / Instagram, and Telegram for alerts with Approve buttons.
4. **🎞️ Footage library → 🔍 Scan with AI**: the AI looks at every clip and photo (place, objects, people, mood, quality,
   text or watermark on screen) so each scene gets footage that fits its topic. New uploads and Drive files are scanned by themselves.
5. **🩺 System check**: green = works. Anything yellow/red says exactly which key is missing.

## Every month (10 minutes)
1. **📅 30-day autopilot → New plan**:
   - **Kinds of videos**: tick any of the 40+ types (in groups, with a search box). Missing one? **✍️ Write your own type**:
     give it a name and one or two sentences about what the videos should be; it is saved and can be ticked every month.
   - **Anything you want the AI to know** (optional): e.g. "show my life in Duisburg, talk like a friend".
   - **Style**: ✨ *Motion graphics* (your own footage in frames, animated words, counters, glass cards; a different look
     every video), 🧕 *Cartoon story* (drawn characters talking in speech bubbles, inside a newsfeed phone or comic
     panels: the AI writes the characters and the dialogue), 🧾 *Headline + list*, 🎴 *Animated cards*, or 🔀 *Mix all*.
     Tip: tick the type **🧕 Cartoon story** to get cartoon days whatever style you choose.
   - Every **cartoon story is new**: the AI invents a new situation, conflict, twist and ending each time and remembers
     every story your page had, so it never repeats one (plot, twist or ending), even months later.
   - language, AI voice (with ElevenLabs: any voice in any language, including **your own cloned voice**; cartoon
     characters get their own voices automatically), time, platforms, *Keep going* → **Plan my month**.
2. Click any day to open it. Change the idea if you like, or **✍️ Write the words myself**: type what the video should say,
   the AI keeps your words and builds the scenes and graphics around them.
3. Want your own voice on a day? In the day: **📝 Show the script**, then
   - **✨ Make it easier to say (AI)**: the AI rewrites the lines as short, natural spoken sentences (same facts), and
     the AI voice and captions use the new words too;
   - **📜 Teleprompter**: the script fills the screen in big letters and scrolls with you while you read. Tap a line to
     start there, change the speed, *Mirror* for a glass teleprompter, **Space** starts/stops;
   - **● Record** (or upload a sound file). Made a mistake? Don't stop: just say the sentence again. The **AI edit**
     keeps your last take of every sentence, cuts "umm/äh/মানে" and long pauses, and (with ElevenLabs) removes
     background noise. The day shows what it did ("1 retake removed · 2 umm cut · 4 s of pauses cut · background
     noise removed") with a player; **↩ Use my original recording** switches back. Then the video is made with your voice.
4. **🎬 Make all videos**.
5. Days with numbers, rules or a quality problem wait for you (✋ on the menu, and in Telegram). Open → watch → **✓ Approve** (key **A**).
6. Switch on **Post automatically**. With *Keep going* on, it never runs out.

## Brand look: fixed design per video type
**🎨 Brand look → Design of each video type**: each type of video always uses the same design (colours, background
style, transitions), so followers recognise your series: e.g. money videos black & gold, Germany videos diagonal purple,
cartoon stories cartoon pop. Change any type's design there. **Cartoon characters**: *3D look* (light, shadow, depth,
blurred background; the default) or *Flat 2D drawing*. Both are drawn by ReelDesk itself, at no extra cost.

## It learns by itself
ReelDesk gets better every week without you doing anything. Every 6 hours it reads the views, likes and comments of
your posted videos, and it notices what you do (approve, skip, change an idea, ask for a new script). From that it
learns which topics, styles, hook types, lengths, days and hours work for *your* audience. **🏠 Overview → 🧠 What the
AI learned** shows the lessons in plain words. They are used automatically:
- the month planner makes more of what works and avoids ideas like the ones you rejected;
- every new script gets the lessons (e.g. "question hooks work here", "write short spoken sentences");
- with the *Mix* style, more days get the style that works best;
- switch on **⏰ Best time** on a plan and unposted days move to your best posting hour.
Lessons need about 6 posted videos with results; **🧠 Learn now** updates them at once.

**Self-repair:** a failed video is tried again (3 times); after 2 failures a heavy style switches to the simplest one so the
day still gets a video; if the main voice fails (e.g. ElevenLabs credit is used up) a backup voice says the line.
**🩺 System check** shows when that happened.

## Every day (1 minute)
- Telegram: approve or skip the videos it sends you.
- **🏠 Overview**: views, likes, comments, private replies sent, what's next, what failed.

## Keyboard (laptop)
In an open day: **← →** previous/next day · **A** approve · **R** start/stop recording · **Esc** close.

## Keys & voices (owner)

**Settings → 🔑 Keys & voices**: paste your service keys there, from a laptop or phone. Only Anthropic is required.
- **ElevenLabs** (elevenlabs.io → Settings → API keys) gives the most natural voices. To use **your own voice**: on
  elevenlabs.io open Voices → Add a new voice → Instant voice clone, upload 1–2 minutes of you talking clearly. It then
  appears first in every voice picker in ReelDesk, and can speak Bangla, German and English.
- Keys are stored on your server only; the page shows just the last 4 characters. *Remove* goes back to the server's `.env` value.
- The **System check** shows whether each key works and how many ElevenLabs characters are left this month
  (one reel uses about 400–700).
