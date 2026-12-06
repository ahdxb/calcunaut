// Offline support: serve the app from cache, refresh it in the background.
// Keep the number in step with js/version.js, which players see on the home screen.
const VERSION = 'calcunaut-v107';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/main.js',
  'js/version.js',
  'js/game.js',
  'js/exercises.js',
  'js/storage.js',
  'js/config.js',
  'js/api.js',
  'js/leaderboard.js',
  'js/feedback.js',
  'js/trivia.js',
  'js/sightings.js',
  'js/stops.js',
  'js/audio.js',
  'js/music.js',
  'js/soundtracks.js',
  'js/soundtracks/helpers.js',
  'js/soundtracks/lofi.js',
  'js/soundtracks/synth.js',
  'js/soundtracks/rock.js',
  'js/soundtracks/orchestra.js',
  'js/icons.js',
  'js/hangar.js',
  'js/render/pixel.js',
  'js/render/display.js',
  'js/render/palettes.js',
  'js/render/sprites.js',
  'js/render/font.js',
  'js/render/scene.js',
  'js/render/rockets.js',
  'js/render/sentinel.js',
  'js/render/closeup.js',
  'js/render/padzoom.js',
  'js/render/trails.js',
  'js/render/visitors.js',
  'js/render/ground.js',
  'js/render/flyby.js',
  'js/render/story.js',
  'js/render/issHatch.js',
  'assets/iss/commander-maya.png',
  'assets/iss/commander-maya-happy.png',
  'assets/iss/station-hatch.png',
  'assets/iss/station-corridor.png',
  'assets/iss/maya-at-hatch.png',
  'assets/iss/cargo-bay.png',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's HTTP cache, so a new version never keeps an old file.
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !isFont) return;
  // The design pages are for looking at work in progress: they and everything they load always come fresh
  const fresh = /\/(design|tests)\//;
  if (fresh.test(url.pathname)) return;
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const client = e.clientId && (await self.clients.get(e.clientId));
      if (client && fresh.test(new URL(client.url).pathname)) return fetch(req, { cache: 'no-cache' });
      const hit = await cache.match(req, { ignoreSearch: !isFont });
      const refresh = fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
          return res;
        })
        .catch(() => hit);
      if (hit) {
        if (!isFont) e.waitUntil(refresh);
        return hit;
      }
      return refresh;
    }),
  );
});
