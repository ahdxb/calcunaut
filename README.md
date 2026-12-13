# Calcunaut

A pixel-art iPad web game for practising mental math: answer sums to launch a rocket, keep it flying, and protect it in space.

## Run locally

```bash
python3 -m http.server 8123
```

Then open http://localhost:8123. No build step: plain HTML, CSS and ES modules.

## Adding game artwork

One authored pixel occupies one logical game pixel. The shared display code in `js/render/display.js` converts that unit to a whole number of device pixels for the current viewport.

- **Bitmap assets.** Export game sprites as native-size PNGs under `assets/`. Record each file's intended width and height in `assets/pixel-art.json`. For example, a 24 × 16 sprite ships as a 24 × 16 PNG. Store large editable originals and reference screenshots in `design/`.
- **Scene artwork.** Draw the bitmap at integer coordinates with `ctx.drawImage(sprite, x, y)`. Crop or extend artwork for a different pane size. For a close-up that needs more detail, draw that detail at the destination resolution. Procedural art can use `Buf` in `js/render/pixel.js`.
- **Interface artwork.** Put a native-size `<img>` inside `#app`. The sprite presenter reserves its layout space and draws it on the shared grid. Size its button independently for comfortable tapping. For a dedicated canvas, use native backing dimensions and the existing presentation rule in `css/style.css`.
- **New screens.** Add a step that opens the screen in `tests/pixel-grid.html` and call `checkArt` while its artwork is visible. For a new scene renderer, exercise its actual draw path there as well.

Run the game checks locally for changes outside `design/`:

```sh
node --test tests/*.test.mjs
python3 tools/check-pixel-grid.py
```

The browser command uses a fresh Chrome profile at each density and a temporary loopback server. Set `CHROME_BIN` if Chrome or Chromium is installed in a custom location. Review the screen at native size for artistic detail, composition, and readability.

## Design explorations

Keep experiments, their assets and dedicated tools in `design/`. Open
[`/design/checks.html`](design/checks.html) on the local server to run the
optional preview scenarios. They run independently of the game.

The required **Pixel grid checks** job checks changed paths on every push and
pull request. Changes confined to `design/` skip the game suite. Mixed changes
and unknown comparisons run the full suite. GitHub Pages serves the previews
from `main` as before.

## Install on an iPad

Host the folder on any static host (GitHub Pages, Netlify, Vercel), open it in Safari, then Share → Add to Home Screen. Once opened, it works offline.

## World leaderboard (optional)

Each mission has a world top 25, stored in Supabase. Astronauts only appear once they tap PUT ME ON THE BOARD (guests never do), and TAKE ME OFF THE BOARD or removing the astronaut deletes their scores from it. Scores made offline go up the next time the app is online.

1. Create a Supabase project, open SQL Editor, paste `supabase/leaderboard.sql` and run it.
2. In Project Settings → API, copy the project URL and the publishable (or anon) key into `js/config.js`.
3. Bump the version (see Tuning).

With `js/config.js` left empty the WORLD BOARD button stays hidden. To switch off just the leaderboard (feedback keeps working), set `LEADERBOARD = false` there: no scores are sent, but astronauts taken off the board or deleted still have their scores removed. It is off for now. The server rejects impossible scores, but scores are worked out on the device, so a determined cheat could still post a fake one; delete it from the Table Editor.

## Feedback (optional)

The FEEDBACK button on the home screen lets players send a short message (and an optional LOVE IT / IT'S OK / NOT FUN) to you. It stays off until someone taps TURN ON on that iPad, after a note asking them to check with a grown-up and keep private details out. Only you can read the messages; nobody else who plays sees them. Messages written offline go out the next time the app is online, and TURN OFF FEEDBACK deletes that iPad's messages from the server.

1. With the leaderboard's Supabase project set up, open SQL Editor, paste `supabase/feedback.sql` and run it.
2. Read the messages in Table Editor → `feedback`.

Feedback uses the same `js/config.js` connection, so the button is hidden while it is empty. The server limits each iPad to one message every 10 seconds and 20 a day.

## Tuning

- Missions, question types and countdown slack: `js/exercises.js`
- Game balance (thrust, decay, force field, milestones): `TUNING` and `MILESTONES` in `js/game.js`
- Space facts: `js/trivia.js`
- The voyage through space: `MILESTONES` in `js/game.js` sets how far apart the places are (`pts`), the mission clock shown at each (`clock`), which ones are stops (`stop`) and which are flown over close up (`flyby`). `approachSecs`, `flybySecs` and the other timings are in `TUNING`. Saves, patches and rocket unlocks store a milestone's position in that list, so inserting one means moving saved numbers up (`MILESTONE_SET` in `js/storage.js`), the `unlock` numbers in `ROCKETS`, `PATCH_TIERS`, and the score ceiling in `supabase/leaderboard.sql`
- Stops (the station where the rocket docks, its story and its untimed problem for each mission, the hints, the logbook stamp, the time-skip card): `STOPS` in `js/stops.js`. The story pictures are painted in `js/render/story.js`; the big Moon, station, Mars, asteroid belt and Jupiter are drawn in `js/render/flyby.js` (the scene gets the next one ready during the leg before, a few rows each frame). `design/voyage.html` plays a stop from any point without flying there
- To reach the running game from the browser's console, add `?debug` to the address: `calcunaut.game` is the game in progress
- Rocket designs and the milestone that unlocks each one: `ROCKETS` in `js/render/rockets.js`
- How each rocket design fires its engines (flame colours and shape, what the flames throw off, how an engine lights on the pad, the liftoff smoke, the sounds): `FIRES` in `js/render/rockets.js`, with the effects in `drawFlame`, `spit` and `igniteFx` in `js/render/scene.js` and `sfx.ignite` / `sfx.liftoff` in `js/audio.js`. Compare them side by side in `design/fire-styles.html`
- Paint jobs and the rank that unlocks each one: `PAINTS` in `js/render/rockets.js`
- Soundtracks and the number of mission patches that unlocks each one: `SOUNDTRACKS` in `js/soundtracks.js`. The chiptune music is in `js/music.js`; each other genre has its own file in `js/soundtracks/` with one track for home, countdown, flight and space (the easy mission's calmer tracks only exist for chiptune). `js/soundtracks/helpers.js` has builders for writing bars. The step-sequencer options (chords, filters, distortion, sidechain pump, swing, extra drums) are listed at the top of `js/music.js`; the hangar icons are `SOUND_ICONS` in `js/icons.js`
- Launch pad camera (how close it starts, how fast it zooms in): `MAX_ZOOM` and `ZOOM_IN_SECS` in `js/render/scene.js`; it pulls back over `liftoffSecs` in `TUNING`. Each rocket design is redrawn up close from its own shapes in `js/render/rockets.js`, with its close-up detail (frost, seams, rivets, the pilot in the window, each design's own touches) at the end of its builder; the Classic has its own detailed close-up in `js/render/closeup.js`
- Little scenes on the home-screen ground (which ones, how soon the first comes, the gap between them): `KINDS`, `FIRST` and `GAP` in `js/render/ground.js`
- Exhaust trails and the answer streak that unlocks each one: `TRAILS` in `js/render/trails.js`
- Ranks (right answers needed) and mission patch tiers: `RANKS` and `PATCH_TIERS` in `js/hangar.js`
- Home-screen icons: `node tools/make-icons.mjs`
- After changing files, bump `VERSION` in `sw.js` so installed copies update, and bump `VERSION` in `js/version.js` to the same number: it is shown at the bottom of the home screen so players can tell which version they have.
