# ReelDesk (ReelFactory)

**ReelDesk** is the web app: add a client (coaching centre, agency or your own page) with logo, colours and contact line, pick what the reels teach (German or IELTS English for Bangladeshi learners), and make 7, 14 or 30 reels at once. You get a ZIP of MP4s with captions and a posting calendar (CSV).

```bash
cd reelfactory && npm install
ADMIN_TOKEN=choose-a-password npm run start:demo   # http://localhost:3200, sample words
ADMIN_TOKEN=... ANTHROPIC_API_KEY=... npm start   # real AI
```

**Voice:** each batch can use your own voice (the AI writes the script; you record each part in the dashboard's recording studio), an AI voice (**ElevenLabs**: the most natural Bangla/German/English, your own cloned voice, a different voice for every
cartoon character; or Azure / Google Text-to-Speech; espeak-ng as a robotic offline test voice), or no voice.
Keys can be pasted in the app (**Settings → 🔑 Keys & voices**, owner only, stored in `DATA_DIR/keys.json`, never sent back). **Online for phones and computers:** see [DEPLOY.md](DEPLOY.md) (one server, family logins, automatic HTTPS). Step-by-step guide: [WORKFLOW.md](WORKFLOW.md), and the full product workflow as a PDF: [docs/ReelDesk-Workflow.pdf](docs/ReelDesk-Workflow.pdf).

**Footage:** upload many clips or pictures per client (AI tags them automatically), and let the AI find matching footage on Pexels/Pixabay (free keys). Every clip is re-cut per scene (crop, pan, speed, colour grade, grain, brand tint) so the result is new content; a credits list goes into each ZIP.

The command-line tool below makes single reels without the web app.

Turns a list of German words (or a topic) into ready-to-post vertical reels for Bangladeshi learners: 1080×1920 MP4, about 14 seconds, plus a Bangla/English caption with hashtags.

The pipeline from the video, without the copyright problem: instead of cutting other people's anime or film clips, every frame is our own design, so the reels can be monetised.

```
words / topic → Claude writes each card (meaning, Bangla pronunciation, example, tip, caption)
              → Chromium renders 5 scenes (correct Bangla script)
              → ffmpeg: slow zoom + crossfades → MP4
              → out/<word>.mp4 + out/<word>.txt (caption) + out/<word>.json
```

## 30-day autopilot (any kind of video)

Pick the kinds of videos (life hacks, life & study in Germany, immigration rules, tech hacks, mini documentaries,
stories with recurring characters, German or English word reels). The AI plans one idea per day, you edit the ideas,
ReelDesk writes and renders every video (hook, beats, ending, voice, footage, brand), and posts each one on its day to
YouTube Shorts, Facebook Reels and Instagram Reels (`src/publish.js`). TikTok: download and upload by hand.
Immigration videos are researched on official government sites only (`OFFICIAL_DOMAINS` in `src/formats.js`) and wait for a person's approval.
Code: `src/formats.js` (types), `writeVideo`/`planMonth` in `src/content.js`, `videoScenes` in `src/render.js`, plans + scheduler in `src/server.js`.

**Info-reel style** (headline bar that stays, rows/tables/callouts/UI cards building up one by one, word-by-word captions,
"Comment KEYWORD 👇", disclaimer): `writeOverlay` in `src/content.js`, `overlayScenes` + `renderOverlay` in `src/render.js`
(one continuous background, every element its own layer on one timeline). Layouts: `stack` (tables, green/red pills),
`side` (callouts beside a talking head), `card` (cream list), `ui` (price/terminal/stat/stamp cards).
**Own clips**: upload a talking-head or screen recording → `src/transcribe.js` (Azure fast transcription, faster-whisper, or typed text)
→ `editTalk` (AI places headline and callouts at the moments they're said) → rendered over the clip with its own sound.
**Comment → DM**: `src/dm.js` sends one Instagram private reply per keyword comment. **Numbers check**: `hasNumbers` in `src/formats.js`.

**Motion-graphics style** (default, `src/motion.js` + `writeMotion` in `src/content.js`): one HTML timeline per video rendered
frame by frame (Playwright) over the brand's own footage (ffmpeg). Scene kinds: hook, frame, number (counter), list, compare,
quote, search (glass search bar, typing, cursor click), app (editor window with timeline bars), windows (3 glass browser windows), cta.
Themes: midnight, neon, gold, paper, sunset, pop (cartoon stickers, dotted blobs), aurora, diagonal (purple + lime labels).
Frames: full, split, window, phone, circle, duo, photo, app. Transitions: light streak, pixel blocks, colour wipe.
Each video type has a fixed design system (`lookOf` in `src/server.js`: theme + transition by group, cartoon stories = pop;
the brand can override per type in `brand.looks`); frames, clips and the parts of each clip still change every video (`motion-usage.json`).

**Cartoon stories** (`src/cartoon.js`, style `cartoon`, type "Cartoon story"): characters drawn in code (8 ready recurring
characters such as Rafi, Nusrat, Ma, Baba, Frau Müller, Herr Weber, or custom: skin, hair, sari/hijab/kurta/panjabi/suit…,
glasses, beard), 7 poses, 8 emotions, 10 drawn places. They blink, breathe, wave, and their mouth moves while the line types
into a speech bubble; emotion pops (❗💢💧😂❤️), narrator boxes, slow camera push to the speaker. Framings: *feed* (inside a
phone newsfeed post under a big two-colour headline, like viral cartoon reels), *stage* (full screen), *panel* (comic panel).
The AI writes the cast and the dialogue (`cast`, `story` scenes); the ending shows the cast waving under the comment card.
*3D look* (default, `brand.toon`): SVG light filter (soft shadow and highlight rims), shaded faces, floor shadows,
depth-of-field blur on the place, warm key light and vignette. *Story memory*: every cartoon story (title, logline, twist,
cast, places) is saved in `data/clients/<id>/stories.json`; the writer and the month planner get the list and must not repeat it.

**Learning** (`src/learn.js`): no model is retrained. Every 6 h after the platform numbers are read, each brand's posted
videos are scored (log of views + 8×likes + 20×comments) and compared per topic, style, hook type, hour, weekday, length
and voice (lift vs. the page average, at least 3 videos per value, 6 in all). Owner signals: approvals, skipped days,
changed ideas (`it.rejected`), new-script requests (`it.rewrites`), easier-to-say use. With an Anthropic key the AI adds
its own reading of the table once a day (`teachLessons`). Saved in `data/clients/<id>/learned.json`; used by the planner
(notes + avoid list), every writer (lessons in the idea), the mixed style (`learnedStyle`) and *Best time* (`plan.autoTime`).
**Self-repair**: retries; `it.fails >= 2` → headline + list style; voice fallback chain (`speak` → `backupProviders`).

**Voiceover AI edit** (`src/voiceedit.js`): record or upload → (ElevenLabs audio isolation) → speech-to-text with word times
(ElevenLabs Scribe, Azure or Whisper) → the last take of each sentence is kept (restarts found by matching the script),
fillers and long pauses cut → ffmpeg joins the parts with short fades. The original stays (`voice.raw`, *Use my original*).
**Teleprompter** and **✨ easier to say** (`speakable` in `src/content.js`) are on the day panel.

**AI footage detection** (`describeClip`/`scanLibrary` in `src/broll.js`): 3 frames per clip → description, tags, what it is good
for, people, on-screen text, watermark, quality, mood. The writer sees that list and names a clip per scene; `pickClips` prefers
that clip, then matching words, and uses clips with text/watermark/low quality last.

**Hooks** (`src/hooks.js`): a library of 30 hook patterns (name, template, why it works, which formats). `writeHooks`
asks the AI for 5 hooks in different patterns, each scored 1-10 on scroll-stop, curiosity, clarity, specific and fit; the
total is multiplied by the brand's learned lift for that pattern (0.6-1.5×). The best one (or `it.hookPick`) goes into
the writer's idea as a fixed opening (`hookLine`). Posted videos record `it.hook.pattern`, which `src/learn.js` scores.
Without an AI key, title-safe templates (no invented numbers).

**Carousels / image posts** (`src/carousel.js`, styles `carousel` and `image`): `writeCarousel` (slide types cover, point,
list, stat, compare, quote, cta), `carouselHtml` in the type's fixed theme, `renderCarousel` → `NN-title-K.jpg` per slide
(1080×1350) + a 9:16 swipe video with music (`it.file`, so QA, ZIP and YouTube keep working). Posting: Instagram
`is_carousel_item` containers → `CAROUSEL` → `media_publish` (pictures fetched from signed `/pub/` links, so `PUBLIC_URL`
is needed); Facebook unpublished photos → `/feed` with `attached_media` (`src/publish.js`).

**YouTube long videos** (`src/longvideo.js`, style `long`): `writeLong` (3 titles, thumbnail text, hook, 5-8 chapters
with `say` + screen points, ending, description, tags, 3 Short candidates). The teleprompter shows `longLines`.
`editRecording` (camera take uploaded to `POST /api/plans/:id/items/:n/recording`): clean sound (ElevenLabs isolation
when set), speech-to-text, `editTake` + `planCuts` on the audio applied to the picture too (`select`/`aselect`), title,
chapter and end cards as alpha overlays. `renderFaceless`: AI voice (or the recorded voiceover) over one designed slide per
part with a slow push-in and music. `chapterTimes` finds each chapter's first words in the transcript; `describe` writes
the description with chapter stamps; `renderThumb` 1280×720 (frame from the recording); `shortSegments` + `cutShort` make
up to 3 Shorts (centre crop, or blurred fit for slides) as new plan items (`fromLong`). QA checks 1920×1080 up to 60 min.
`postYouTube` with `post.long`: no #Shorts, youtu.be link, `thumbnails.set`. Long items post to YouTube only (`platsFor`).

**Your own footage, like a video editor** (`src/broll.js`, `src/editor.js`): every photo and video from Google Drive or an
upload goes into the library. iPhone HEIC photos are decoded in JavaScript (`heic-convert`); videos get one upright proxy
(rotation read, HDR tone-mapped), are split into shots at scene changes (`findShots`, up to 8 per file, 2-8 s each), and
every shot is kept three ways: vertical 9:16 (`NAME.mp4`), wide 16:9 with a blurred fill (`NAME.wide.mp4`) and a still
(`NAME.still.jpg`). Photos become a 12 s slow zoom. `editFootage` chooses a shot per scene: one AI call over the best
candidates (what the AI saw, quality, text/watermark, used lately), else the same rules locally (`editLocally`): meaning
first, no shot twice, no two shots of the same original file back to back, overused shots rest. Used by every reel style
(motion fills `scene.clip`), carousel covers and quote slides (stills), YouTube long videos (wide shots behind see-through
chapter slides; cutaways over your camera recording after each chapter card). `it.useClips` = make it only from ticked shots.

**⚡ Quick video** (`POST /api/clients/:id/quick {idea, style, clips?, words?}`): one idea → a finished video at once, in
the brand's "Quick videos" plan (`pl.quick`). Button on Home and in the footage library (tick shots to use only those).

**AI video shots** (`src/genvideo.js`): the top video models (Kling 2.1, Veo 3 Fast, Seedance, Hailuo 02, Wan 2.2) through
fal.ai (`FAL_KEY`) or Replicate (`REPLICATE_API_TOKEN`). Per brand (`brand.aiVideo`): off / only gaps your footage doesn't
cover / gaps + an AI opening shot / every scene; "bring my photos to life" (image-to-video); a monthly US$ limit
(`reserveSpend`, `data/clients/<id>/ai-video.json`). `writeShotPrompts` turns scene lines into camera prompts. Every AI
shot is saved in the library (`source: "ai"`), so it is paid once and reused.

**🎬 Final cut** (`POST /api/plans/:id/items/:n/cut|recheck|final`, `src/finalcheck.js`): swap the shot of any scene
(`it.shotFix`, made again with the same look), cut seconds from the start/end without a re-render (`applyTrim`, kept
through remakes from `NAME.full.mp4`), correct a word everywhere (screen, voice, caption: `replaceAll`), own caption
(`ownCaption`). "Check again" = quality check + rules (repeated words, limits, call to action) + an AI editor review
with one-click corrections. "Save as final" approves and locks the video (`it.final`): no edits or automatic remakes until unlocked.

**40+ video types** in groups (`TOPICS`/`GROUPS` in `src/formats.js`) plus the owner's own types (`/api/topics`, saved in
`data/custom-topics.json`), plan notes, and per-day own words (`myText`).

## Ideas for you, and videos that match their headline
- **💡 Ideas for you** (Overview): the AI suggests ideas from your kinds of videos, Drive notes, own footage and learned results; tick, edit, approve. Approved ideas go one per day into Quick videos (`/api/clients/:id/suggest`, `/suggest/approve`).
- **Topic from the idea**: Quick videos guess the kind of video from the idea (AI, or word matching without a key) instead of a default (`src/topicguess.js`).
- **Pro playbooks** (`src/playbook.js`): per niche, the hook, structure, pacing, on-screen design, shots and ending used by top Shorts/TikTok/Reels creators, plus a matching design look. Every writer (reel, footage reel, motion, carousel, long video) gets it, with a rule to stay on the exact headline.
- **Headline check**: Final cut's check flags a script that doesn't talk about its headline.
- The online demo shows the sample video that fits the idea best and says when it is only the closest sample.

## Own look per niche, viral market scan, picture-first AI shots, self-improve
- **Own look per kind of video** (`topicStyle` in `src/playbook.js`, `makeTheme`/`topicTheme` in `src/motion.js`): every topic gets its own generated colours (golden-angle hues), background style, captions and transition, so no two kinds look alike. Built from editing *elements* studied in top Bangla creator reels, never their colours or layouts: two-colour headlines, series header with chapter progress line, keyword tapes, "? + ? + ?" open-loop cards (`locked`), count-up stat with glass bar chart (`stat`), sound wave (`wave`), word-by-word kinetic text (`kinetic`), 2×2 showcase grid (`grid`), karaoke pill captions. The AI writer picks the elements per scene. A look chosen in Brand look still wins.
- **🔥 Market scan** (`src/trends.js`, `POST /api/clients/:id/market`): YouTube's most-viewed shorts of the last 30 days per niche (views per day; uses `GOOGLE_API_KEY` or `YOUTUBE_API_KEY` with YouTube Data API v3 enabled) + a Claude web search of TikTok/Reels/Shorts trends → the formats getting the most views now and scored ideas that go to the top of Ideas for you. Without keys: a built-in list of proven viral formats.
- **🍌 Picture first** (`generateImage` in `src/genvideo.js`): every AI shot first gets a sharp still from Google's Nano Banana (via fal.ai or Replicate), which the video model (Kling, Veo, Seedance, Hailuo, Wan) then animates — the Higgsfield-style way to better shots. +$0.04 a shot, switch in Brand look.
- **🔁 Self-improve** (`src/selfreview.js`): after a video is made, Claude watches 6 frames with the script, scores hook, text, design, on-topic and pace, writes fixes; the video is rewritten and remade with them until it reaches the target score (default 2 extra rounds, 8/10). The best version is kept, never a worse one. Score and rounds show in Final cut. Not used on videos voiced with your own recording.

## Travel map reel from a Google Maps Timeline

- `src/travelmap.js` reads every Timeline export: the phone export (iPhone list or Android `semanticSegments`) and Google Takeout (`Records.json`, Semantic Location History).
- It works out km travelled, flights (marked, or any jump faster than a train), places, years and countries. Countries come offline from Natural Earth borders, with a ~30 km look-around for coastal cities.
- City names come offline from GeoNames (every town over 1,000 people, `all-the-cities`). An airport or suburb counts as the big city next to it; a city of 100k+ you are inside stays itself. Arriving somewhere shows a "📍 City · Country" card; the most visited cities are named on the map; the counter shows km and cities; the end cards list your top cities.
- The video: the route draws itself year by year while the camera follows it, flights as thin white arcs, then the totals and a question for comments.
- 🔒 By default the home area (where most time was spent) is blurred and the route near it is not drawn.
- `POST /api/clients/:id/travelmap` (raw JSON body, `?lang=en|bn&hideHome=1`) answers the stats at once and makes the video in the background. It lands in Quick videos as a final version that waits for your OK. The location file is not saved; `travelmap.json` keeps only the totals.

## The full harness

- **Laptop and phone dashboard**: side menu (Overview, Autopilot, Google Drive sources, Word reels, Footage, Brand, Accounts & alerts, System check); each day opens in a panel with the video, the script and a recorder.
- **Google Drive folder** as the brand's source: documents become facts and ideas, clips and photos become footage, checked every few minutes.
- **Your own voiceover** per day (record or upload) or a natural **English AI voice** (6 to choose from).
- **Automatic quality check** of every video, **Telegram** alerts with Approve/Skip buttons, **results** from the platforms that make the next plans better, **Keep going** (never runs out), automatic retries and restart recovery, **System check**.

See [HOW-TO-USE.md](HOW-TO-USE.md).

## Run

```bash
cd reelfactory && npm install
npm run demo                                        # 3 sample reels, no API key needed
export ANTHROPIC_API_KEY=...                        # for real AI
node src/cli.js --topic "Ausländerbehörde" --count 5
node src/cli.js --words "Termin,Miete,Krankenkasse" --brand "Deutsch Shikhi" --music bed.mp3
```

Needs Node 22+, ffmpeg and Playwright's Chromium. Tests: `npm test`.

## Next steps

- Voice: add German + Bangla text-to-speech so each reel speaks the word and example.
- Posting: Meta Graph API (Facebook Page + Instagram) and YouTube Shorts upload on a schedule.
- Music only from royalty-free libraries you are licensed to use.
