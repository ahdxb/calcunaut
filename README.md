# Calcunaut

A pixel-art iPad web game for practising mental math: answer sums to launch a rocket, keep it flying, and protect it in space.

## Run locally

```bash
python3 -m http.server 8123
```

Then open http://localhost:8123. No build step: plain HTML, CSS and ES modules.

## Install on an iPad

Host the folder on any static host (GitHub Pages, Netlify, Vercel), open it in Safari, then Share → Add to Home Screen. Once opened, it works offline.

## Tuning

- Missions, question types and countdown slack: `js/exercises.js`
- Game balance (thrust, decay, force field, milestones): `TUNING` and `MILESTONES` in `js/game.js`
- Space facts: `js/trivia.js`
- Rocket designs and the milestone that unlocks each one: `ROCKETS` in `js/render/rockets.js`
- Home-screen icons: `node tools/make-icons.mjs`
- After changing files, bump `VERSION` in `sw.js` so installed copies update.
