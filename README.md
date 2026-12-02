# Calcunaut

A pixel-art iPad web game for practising mental math: answer sums to launch a rocket, keep it flying, and protect it in space.

## Run locally

```bash
python3 -m http.server 8123
```

Then open http://localhost:8123. No build step: plain HTML, CSS and ES modules.

## Install on an iPad

Host the folder on any static host (GitHub Pages, Netlify, Vercel), open it in Safari, then Share → Add to Home Screen. Once opened, it works offline.

## World leaderboard (optional)

Each mission has a world top 25, stored in Supabase. Astronauts only appear once they tap PUT ME ON THE BOARD (guests never do), and TAKE ME OFF THE BOARD or removing the astronaut deletes their scores from it. Scores made offline go up the next time the app is online.

1. Create a Supabase project, open SQL Editor, paste `supabase/leaderboard.sql` and run it.
2. In Project Settings → API, copy the project URL and the publishable (or anon) key into `js/config.js`.
3. Bump `VERSION` in `sw.js`.

With `js/config.js` left empty the WORLD BOARD button stays hidden. The server rejects impossible scores, but scores are worked out on the device, so a determined cheat could still post a fake one; delete it from the Table Editor.

## Tuning

- Missions, question types and countdown slack: `js/exercises.js`
- Game balance (thrust, decay, force field, milestones): `TUNING` and `MILESTONES` in `js/game.js`
- Space facts: `js/trivia.js`
- Rocket designs and the milestone that unlocks each one: `ROCKETS` in `js/render/rockets.js`
- Home-screen icons: `node tools/make-icons.mjs`
- After changing files, bump `VERSION` in `sw.js` so installed copies update.
