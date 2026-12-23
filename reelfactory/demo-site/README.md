# ReelDesk online demo (Netlify)

Live: https://reeldesk-demo-bd.netlify.app (log in with demo / demo1234)

A static copy of the real dashboard. `mock.js` answers the dashboard's API calls inside the browser
(data stays in the visitor's browser), and every batch shows the 3 sample reels in `samples/`, made by the real engine. Plans show one sample per kind and style (`ov_*.mp4` = headline + list style, `own_clip.mp4` = an uploaded screen recording edited by the engine).
The full version (new videos, AI scripts, voice, footage search) needs the server: see ../DEPLOY.md.

Rebuild the samples: `VOICE_PROVIDER=none node make-samples.mjs samples` (adjust the import paths),
then `cd samples && zip -j reels.zip *.mp4 *.txt calendar.csv`.
