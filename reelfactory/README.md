# ReelFactory

Turns a list of German words (or a topic) into ready-to-post vertical reels for Bangladeshi learners: 1080×1920 MP4, about 14 seconds, plus a Bangla/English caption with hashtags.

The pipeline from the video, without the copyright problem: instead of cutting other people's anime or film clips, every frame is our own design, so the reels can be monetised.

```
words / topic → Claude writes each card (meaning, Bangla pronunciation, example, tip, caption)
              → Chromium renders 5 scenes (correct Bangla script)
              → ffmpeg: slow zoom + crossfades → MP4
              → out/<word>.mp4 + out/<word>.txt (caption) + out/<word>.json
```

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
