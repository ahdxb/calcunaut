// App controller: screens, input, the animation loop and saving results.
import { PALETTES, timeOfDay } from './render/palettes.js';
import { Scene } from './render/scene.js';
import { LEVELS, TYPES, levelIndex, countdownSeconds } from './exercises.js';
import { Game, MILESTONES } from './game.js';
import * as store from './storage.js';
import { randomTrivia } from './trivia.js';
import { initAudio, setMuted, setMusicOn, playMusic, sfx, engine } from './audio.js';
import { iconURL, avatarURL, guestURL } from './icons.js';
import { ROCKETS, rocketById, buildRocket } from './render/rockets.js';
import { SIGHTINGS, sightingById } from './sightings.js';
import { sightingIconURL } from './render/visitors.js';
import * as board from './leaderboard.js';
import * as feedback from './feedback.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const canvas = $('scene');
const scene = new Scene(canvas);
scene.onSight = logSighting;

let paletteKey = null;
let game = null;
let view = 'home';
let selectedPlayer = store.setting('lastPlayer') || 'guest';
let selectedLevel = store.setting('lastLevel') || 'laika';
if (selectedPlayer !== 'guest' && !store.getPlayer(selectedPlayer)) selectedPlayer = 'guest';

const LEVEL_DESC = {
  laika: 'Additions up to 10 and up to 20',
  gagarin: 'Additions up to 100 · Subtractions up to 20',
  armstrong: 'Multiplications up to 10 · Subtractions up to 100',
  musk: 'Additions up to 1000 · Multiplications up to 20',
  quill: 'Divisions up to 100 · GCD and LCM up to 100',
};

// ------------------------------------------------------------------ theme and stage

function wantedPalette() {
  const t = store.setting('theme');
  return t && t !== 'auto' ? t : timeOfDay();
}

function applyPalette(key) {
  if (key === paletteKey) return;
  paletteKey = key;
  const P = PALETTES[key];
  const p = P.panel;
  const vars = { bg: '--bg', fg: '--fg', muted: '--muted', acc: '--acc', btn: '--btn', btnFg: '--btn-fg', btnHi: '--btn-hi', btnSh: '--btn-sh', go: '--go', goFg: '--go-fg', goHi: '--go-hi', goSh: '--go-sh', frame: '--frame', frame2: '--frame2', ansBg: '--ans-bg', good: '--good', bad: '--bad' };
  for (const k in vars) document.documentElement.style.setProperty(vars[k], p[k]);
  document.querySelector('meta[name="theme-color"]').setAttribute('content', p.bg);
  if (scene.padBack) scene.setPalette(P);
  else scene.P = P;
}

function fitStage() {
  const r = stage.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const dpr = window.devicePixelRatio || 1;
  const devW = Math.round(r.width * dpr), devH = Math.round(r.height * dpr);
  const scale = Math.max(1, Math.round(Math.min(devW, devH * 0.72) / 240));
  const w = Math.ceil(devW / scale), h = Math.ceil(devH / scale);
  canvas.style.width = (w * scale) / dpr + 'px';
  canvas.style.height = (h * scale) / dpr + 'px';
  if (w !== scene.W || h !== scene.H || !scene.padBack) {
    scene.cv.width = scene.W = w;
    scene.cv.height = scene.H = h;
    scene.setPalette(PALETTES[paletteKey]);
  }
}

let resizeTimer = null;
new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { fitStage(); if (view === 'game') fitQuestion(); }, 120);
}).observe(stage);

// ------------------------------------------------------------------ views

function show(v) {
  view = v;
  for (const id of ['view-home', 'view-game', 'view-progress', 'view-board']) $(id).hidden = id !== 'view-' + v;
  $('trivia').hidden = v !== 'home';
}

function renderPlayers() {
  const wrap = $('players');
  const list = [{ id: 'guest', name: 'Guest', img: guestURL() }, ...store.players().map((p) => ({ id: p.id, name: p.name, img: avatarURL(p.color) }))];
  wrap.innerHTML = '';
  for (const p of list) {
    const b = document.createElement('button');
    b.className = 'player' + (p.id === selectedPlayer ? ' sel' : '');
    b.innerHTML = `<img alt="" src="${p.img}"><span></span>`;
    b.querySelector('span').textContent = p.name.toUpperCase();
    b.onclick = () => { selectedPlayer = p.id; store.setSetting('lastPlayer', p.id); sfx.key(); renderPlayers(); renderMissions(); };
    wrap.appendChild(b);
  }
  if (store.players().length < 8) {
    const add = document.createElement('button');
    add.className = 'player add';
    add.innerHTML = '+<span>NEW</span>';
    add.onclick = openNewPlayer;
    wrap.appendChild(add);
  }
  $('btn-progress').hidden = selectedPlayer === 'guest';
  $('btn-board').hidden = !board.enabled();
  $('btn-feedback').hidden = !feedback.enabled();
  showHomeRocket(chosenRocket());
}

function renderMissions() {
  const wrap = $('missions');
  wrap.innerHTML = '';
  LEVELS.forEach((lv, i) => {
    const b = document.createElement('button');
    b.className = 'mission' + (lv.id === selectedLevel ? ' sel' : '');
    const best = selectedPlayer !== 'guest' ? store.bestScore(selectedPlayer, lv.id) : 0;
    b.innerHTML = `
      <img alt="" src="${iconURL(lv.icon)}">
      <div>
        <div class="name"><span></span><span class="badge d${i}">${lv.diff.toUpperCase()}</span></div>
        <div class="inc"></div>
      </div>
      <div class="best">${selectedPlayer !== 'guest' ? `BEST<b>${best || '—'}</b>` : ''}</div>`;
    b.querySelector('.name span').textContent = lv.name.toUpperCase();
    b.querySelector('.inc').textContent = LEVEL_DESC[lv.id] + (i > 0 ? ' + all easier' : '');
    b.onclick = () => { selectedLevel = lv.id; store.setSetting('lastLevel', lv.id); sfx.key(); renderMissions(); };
    wrap.appendChild(b);
  });
}

function nextTrivia() {
  $('trivia-text').textContent = randomTrivia($('trivia-text').textContent);
}

function renderSoundBtn() {
  const m = store.setting('muted');
  $('btn-sound').textContent = m ? 'SOUND: OFF' : 'SOUND: ON';
  setMuted(m);
}

function renderMusicBtn() {
  const on = store.setting('music') !== false;
  $('btn-music').textContent = on ? 'MUSIC: ON' : 'MUSIC: OFF';
  setMusicOn(on);
}

const THEMES = ['auto', 'day', 'dusk', 'night'];
function renderSkyBtn() {
  $('btn-sky').textContent = 'SKY: ' + (store.setting('theme') || 'auto').toUpperCase();
}

function goHome() {
  game = null;
  engine(0);
  $('overlay-over').hidden = true;
  $('overlay-pause').hidden = true;
  applyPalette(wantedPalette());
  show('home');
  playMusic('home');
  renderPlayers();
  renderMissions();
  nextTrivia();
  releaseWakeLock();
}

// ------------------------------------------------------------------ rockets

// Guests can unlock rockets too, but only for this visit.
let guestMax = -1;
let guestRocket = 'classic';
let homeRocket = 'classic'; // the design on the pad (may be a locked preview)
let homeInfo = null;

/** Furthest milestone index this player has ever reached (-1 = never reached space). */
function maxMilestone(id = selectedPlayer) {
  const p = store.getPlayer(id);
  if (!p) return guestMax;
  return store.records(id).reduce((m, r) => Math.max(m, r.milestoneIdx ?? -1), p.maxMilestone ?? -1);
}

const isUnlocked = (r) => r.unlock == null || maxMilestone() >= r.unlock;

function placeName(idx) {
  const n = MILESTONES[idx].name;
  return n === 'Space Station' || n === 'Moon' ? 'the ' + n : n;
}

function reachedText(idx) {
  return idx === 0 ? 'You made it to space!' : `You reached ${placeName(idx)}!`;
}

function chosenRocket() {
  const p = store.getPlayer(selectedPlayer);
  const r = rocketById(p ? p.rocket : guestRocket);
  return isUnlocked(r) ? r.id : 'classic';
}

function chooseRocket(id) {
  const p = store.getPlayer(selectedPlayer);
  if (p) store.updatePlayer(p.id, { rocket: id });
  else guestRocket = id;
}

function showHomeRocket(id) {
  homeRocket = id;
  const unlocked = ROCKETS.map(isUnlocked);
  const index = ROCKETS.findIndex((r) => r.id === id);
  const r = ROCKETS[index];
  homeInfo = { name: r.name, locked: !unlocked[index], hint: r.unlock == null ? '' : 'Reach ' + placeName(r.unlock), index, count: ROCKETS.length, unlocked };
  scene.setRocket(id, !unlocked[index]);
}

function canvasPoint(e) {
  const r = canvas.getBoundingClientRect();
  return [((e.clientX - r.left) * scene.W) / r.width, ((e.clientY - r.top) * scene.H) / r.height];
}

// Tap the rocket on the home screen to cycle through the designs (locked ones show as a silhouette).
canvas.addEventListener('pointerdown', (e) => {
  if (view !== 'home' || !scene.padBack || !scene.rocketHit(...canvasPoint(e))) return;
  const i = ROCKETS.findIndex((r) => r.id === homeRocket);
  const next = ROCKETS[(i + 1) % ROCKETS.length];
  showHomeRocket(next.id);
  if (isUnlocked(next)) {
    chooseRocket(next.id);
    sfx.correct();
    scene.puff(scene.padCx - 12, scene.padTop - 4, 2);
    scene.puff(scene.padCx + 12, scene.padTop - 4, 2);
  } else {
    sfx.del();
  }
});
canvas.addEventListener('pointermove', (e) => {
  canvas.classList.toggle('tappable', view === 'home' && !!scene.padBack && scene.rocketHit(...canvasPoint(e)));
});

// Unlocking: reaching a milestone for the first time can earn a new rocket.
const unlockQueue = []; // rockets waiting to be announced, oldest first
let unlockAnim = 0;

function handleMilestone(idx) {
  if (idx <= maxMilestone()) return;
  const p = store.getPlayer(selectedPlayer);
  if (p) store.updatePlayer(p.id, { maxMilestone: idx });
  else guestMax = idx;
  const r = ROCKETS.find((x) => x.unlock === idx);
  if (!r) return;
  chooseRocket(r.id); // the new rocket flies on the next mission
  unlockQueue.push({ rocket: r, idx });
  game.after(1.8, showUnlock); // let the milestone banner play first
}

function showUnlock() {
  if (!unlockQueue.length || !$('overlay-unlock').hidden) return;
  const { rocket, idx } = unlockQueue.shift();
  if (game && !game.over) { game.paused = true; engine(0); }
  const guest = !store.getPlayer(selectedPlayer);
  $('u-name').textContent = rocket.name.toUpperCase();
  $('u-sub').textContent = `${reachedText(idx)} It's ready for your next mission.` + (guest ? ' Make a player on the home screen to keep it.' : '');
  $('overlay-unlock').hidden = false;
  sfx.unlock();
  animateUnlock(rocket.id);
}

function closeUnlock() {
  if ($('overlay-unlock').hidden) return;
  $('overlay-unlock').hidden = true;
  cancelAnimationFrame(unlockAnim);
  if (unlockQueue.length) { showUnlock(); return; }
  if (game && !game.over && $('overlay-pause').hidden) { game.paused = false; engine(0.4); }
  sfx.key();
}

function animateUnlock(id) {
  const cv = $('u-canvas'), c = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const img = buildRocket(id, PALETTES.day);
  const stars = Array.from({ length: 28 }, (_, i) => [(i * 37 + 5) % W, (i * 53 + 11) % H, i]);
  const t0 = performance.now();
  const draw = (t) => {
    const a = (t - t0) / 5000;
    c.fillStyle = '#120c34';
    c.fillRect(0, 0, W, H);
    c.save();
    c.translate(W / 2, H * 0.45);
    for (let k = 0; k < 12; k++) {
      const a0 = a + (k * Math.PI) / 6;
      c.fillStyle = k % 2 ? '#1e1450' : '#2c1c6c';
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a0) * 99, Math.sin(a0) * 99);
      c.lineTo(Math.cos(a0 + Math.PI / 6) * 99, Math.sin(a0 + Math.PI / 6) * 99);
      c.fill();
    }
    c.restore();
    for (const [x, y, i] of stars) {
      if (((t / 260 + i) | 0) % 4 === 0) continue;
      c.fillStyle = i % 3 ? '#9a9ad0' : '#ffffff';
      c.fillRect(x, y, 1, 1);
    }
    const rx = Math.round(W / 2 - 19), ry = 6 + Math.round(Math.sin((t - t0) / 350) * 2);
    img.nozzles.forEach((n, i) => scene.drawFlame(rx + n.x, ry + n.y, n.w - (i === 2 ? 2 : 1), i === 2 ? 15 : 10, t, i, c));
    c.drawImage(img.full.canvas, rx, ry);
    unlockAnim = requestAnimationFrame(draw);
  };
  cancelAnimationFrame(unlockAnim);
  unlockAnim = requestAnimationFrame(draw);
}

$('btn-unlock-ok').onclick = closeUnlock;

// ------------------------------------------------------------------ new player

let npColor = store.AVATAR_COLORS[0];
function openNewPlayer() {
  sfx.key();
  $('modal-player').hidden = false;
  $('np-name').value = '';
  $('np-err').hidden = true;
  npColor = store.AVATAR_COLORS[store.players().length % store.AVATAR_COLORS.length];
  renderColors();
  setTimeout(() => $('np-name').focus(), 50);
}
function renderColors() {
  const wrap = $('np-colors');
  wrap.innerHTML = '';
  for (const c of store.AVATAR_COLORS) {
    const b = document.createElement('button');
    b.className = c === npColor ? 'sel' : '';
    b.setAttribute('aria-label', 'Helmet colour');
    b.innerHTML = `<img alt="" src="${avatarURL(c)}">`;
    b.onclick = () => { npColor = c; renderColors(); };
    wrap.appendChild(b);
  }
}
$('np-name').addEventListener('input', () => { $('np-err').hidden = true; });
$('np-save').onclick = () => {
  const name = $('np-name').value.trim();
  if (!name) { $('np-err').hidden = false; return; }
  const p = store.addPlayer(name, npColor);
  selectedPlayer = p.id;
  store.setSetting('lastPlayer', p.id);
  $('modal-player').hidden = true;
  sfx.start();
  renderPlayers();
  renderMissions();
};
$('np-cancel').onclick = () => { $('modal-player').hidden = true; };
$('np-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('np-save').click(); });

// ------------------------------------------------------------------ game UI

const qEl = $('g-question');
const ansEl = $('g-answer');
const ansText = $('g-answer-text');
const fbEl = $('g-feedback');
const statusEl = $('g-status');
const keypad = $('keypad');
let input = '';
let fbTimer = null;
let lastStatus = '';

const pretty = (t) => t.replace(/−/g, '-');

function fitQuestion() {
  const box = qEl.parentElement;
  const max = Math.min(56, Math.floor(box.clientWidth / 7.5));
  qEl.style.fontSize = max + 'px';
  const avail = box.clientWidth - 12;
  const w = qEl.scrollWidth;
  if (w > avail) qEl.style.fontSize = Math.max(14, Math.floor((max * avail) / w)) + 'px';
}

function setInput(v) {
  input = v;
  ansText.textContent = v;
}

function setFeedback(text, cls, ms = 1200) {
  clearTimeout(fbTimer);
  fbEl.textContent = text;
  fbEl.className = 'feedback ' + (cls || '');
  if (ms) fbTimer = setTimeout(() => { fbEl.textContent = ''; }, ms);
}

const ui = {
  showQuestion(q) {
    setInput('');
    ansEl.classList.remove('ok', 'bad');
    qEl.textContent = pretty(q.text) + ' = ?';
    qEl.classList.remove('pop');
    void qEl.offsetWidth;
    qEl.classList.add('pop');
    fitQuestion();
  },
  showMessage(text) {
    setInput('');
    ansEl.classList.remove('ok', 'bad');
    qEl.textContent = text;
    fitQuestion();
  },
  feedback(ok, q, info) {
    if (ok) {
      setFeedback(info.fast ? `SUPER FAST! +${info.pts}` : `CORRECT! +${info.pts}`, 'ok', 1100);
    } else {
      ansEl.classList.add('bad');
      qEl.textContent = pretty(q.text) + ' = ' + q.answer;
      fitQuestion();
      setFeedback(`THE ANSWER IS ${q.answer}`, 'bad', 1300);
    }
  },
  lock(b) {
    keypad.classList.toggle('locked', b);
  },
  message(text) {
    setFeedback(text.toUpperCase(), 'ok', 2200);
  },
};

function fmtKm(km) {
  if (km < 1e6) return Math.round(km).toLocaleString('en-US') + ' KM';
  if (km < 1e9) return Math.round(km / 1e6) + ' MILLION KM';
  if (km < 1e12) return (km / 1e9).toFixed(1) + ' BILLION KM';
  return Math.round(km / 1e12) + ' TRILLION KM';
}

function updateStatus() {
  if (!game) return;
  const s = game.status();
  let html = '';
  switch (s.phase) {
    case 'pad':
      html = `<span class="hl">FIRE THE BOOSTERS!</span><span>BOOSTERS ${s.boostersLit}/5</span>`;
      break;
    case 'liftoff':
      html = '<span class="hl">LIFTOFF!</span>';
      break;
    case 'flight':
      html = s.lowAlt
        ? `<span class="warn">LOW ALTITUDE! ${s.altKm} KM</span><span>SPACE AT 100 KM</span>`
        : `<span>ALTITUDE <span class="hl">${s.altKm} KM</span></span><span>SPACE AT 100 KM</span>`;
      break;
    case 'separation':
      html = '<span class="hl">BOOSTERS AWAY!</span>';
      break;
    case 'space':
      html = `${s.lowField ? `<span class="warn">SHIELD ${Math.round(s.field * 100)}%!</span>` : `<span>SHIELD <span class="hl">${Math.round(s.field * 100)}%</span></span>`}<span>${fmtKm(s.distanceKm)}</span>`;
      break;
    case 'abort':
      html = '<span class="warn">LAUNCH ABORTED</span>';
      break;
    case 'crash':
      html = '<span class="warn">CRASH!</span>';
      break;
    case 'destroyed':
      html = '<span class="warn">METEOR HIT!</span>';
      break;
  }
  if (html !== lastStatus) {
    statusEl.innerHTML = html;
    lastStatus = html;
  }
  const sc = String(s.score);
  if ($('g-score').textContent !== sc) $('g-score').textContent = sc;
}

function press(k) {
  if (!game || !game.answering) return;
  if (k === 'del') {
    sfx.del();
    setInput(input.slice(0, -1));
  } else if (k === 'go') {
    if (!input) { setFeedback('TYPE YOUR ANSWER', 'bad', 900); return; }
    game.submit(input);
  } else if (input.length < 5) {
    sfx.key();
    setInput(input + k);
    ansEl.classList.remove('bad');
  }
}

keypad.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  e.preventDefault();
  b.classList.add('pressed');
  press(b.dataset.k);
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) keypad.addEventListener(ev, (e) => {
  const b = e.target.closest && e.target.closest('button');
  if (b) b.classList.remove('pressed');
});

document.addEventListener('keydown', (e) => {
  if (!$('modal-player').hidden || !$('modal-feedback').hidden) return;
  if (!$('overlay-unlock').hidden) {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); closeUnlock(); }
    return;
  }
  if (view !== 'game' || !game) return;
  if (/^[0-9]$/.test(e.key)) press(e.key);
  else if (e.key === 'Backspace') press('del');
  else if (e.key === 'Enter') press('go');
  else if (e.key === 'Escape') togglePause(true);
});

// ------------------------------------------------------------------ Spotter's log

const guestSeen = new Set();
let runSeen = []; // sightings during this mission, in order
let runNew = []; // the ones this player had never seen before

function logSighting(id) {
  if (!id) return;
  if (id === 'santa') sfx.sleighBells();
  else if (id === 'ufo') sfx.ufo();
  if (!game || game.over || view !== 'game') return; // only sightings made on a mission count
  if (!runSeen.includes(id)) runSeen.push(id);
  const p = store.getPlayer(selectedPlayer);
  const first = p ? store.addSighting(p.id, id) : !guestSeen.has(id) && !!guestSeen.add(id);
  if (!first) return;
  runNew.push(id);
  sfx.spotted();
  ui.message(`Spotted: ${sightingById(id).name}!`);
}

function spotterLog(p) {
  const seen = store.sightings(p.id);
  const wrap = document.createElement('div');
  wrap.innerHTML = `<h2 class="h">SPOTTER'S LOG ${SIGHTINGS.filter((s) => seen[s.id]).length}/${SIGHTINGS.length}</h2><div class="spots"></div>`;
  const grid = wrap.querySelector('.spots');
  for (const s of SIGHTINGS) {
    const got = !!seen[s.id];
    const el = document.createElement('div');
    el.className = 'spot' + (got ? '' : ' locked');
    el.innerHTML = `<img alt="" src="${sightingIconURL(s.id, !got)}"><div><b></b><span></span></div>`;
    el.querySelector('b').textContent = got ? s.name.toUpperCase() : '???';
    el.querySelector('span').textContent = got ? s.fact : s.hint;
    grid.appendChild(el);
  }
  return wrap;
}

function startGame() {
  initAudio();
  applyPalette(wantedPalette());
  const p = store.getPlayer(selectedPlayer);
  $('g-player').innerHTML = `<img alt="" src="${p ? avatarURL(p.color, 2) : guestURL(2)}"><span></span>`;
  $('g-player').querySelector('span').textContent = (p ? p.name : 'Guest').toUpperCase();
  $('g-mission').textContent = LEVELS[levelIndex(selectedLevel)].name.toUpperCase();
  $('g-score').textContent = '0';
  lastStatus = '';
  setFeedback('', '', 0);
  show('game');
  $('overlay-over').hidden = true;
  $('overlay-pause').hidden = true;
  scene.particles = [];
  scene.banners = [];
  scene.setRocket(chosenRocket(), false);
  unlockQueue.length = 0;
  runSeen = [];
  runNew = [];
  game = new Game({ levelId: selectedLevel, scene, ui, onEnd: gameOver, onMilestone: handleMilestone });
  game.start();
  ui.lock(false);
  sfx.start();
  requestWakeLock();
}

function togglePause(on) {
  if (!game || game.over) return;
  game.paused = on;
  $('overlay-pause').hidden = !on;
  engine(on ? 0 : 0.4);
}

const OUTCOME = {
  abort: ['LAUNCH ABORTED', 'The countdown ran out before all 5 boosters were firing.'],
  crash: ['CRASHED!', 'The rocket ran out of thrust and fell back down.'],
  meteor: ['METEOR HIT!', 'A meteorite got through the weak force field.'],
  quit: ['MISSION ENDED', 'You stopped the mission.'],
};

function gameOver(rec) {
  const p = store.getPlayer(selectedPlayer);
  const prevBest = p ? store.bestScore(p.id, rec.level) : 0;
  if (p && (rec.correct + rec.wrong) > 0) { store.addRecord(p.id, rec); board.sync(); }
  releaseWakeLock();
  if (rec.outcome === 'quit') { goHome(); showUnlock(); return; }
  const [title, sub] = OUTCOME[rec.outcome] || OUTCOME.quit;
  $('o-title').textContent = title;
  let reached = sub;
  if (rec.milestoneIdx >= 1) reached = `You flew past ${rec.milestone === 'Space Station' ? 'the Space Station' : rec.milestone === 'Moon' ? 'the Moon' : rec.milestone}! ${sub}`;
  else if (rec.milestoneIdx === 0) reached = `You made it to space! ${sub}`;
  else if (rec.maxAlt > 0) reached = `You climbed to ${rec.maxAlt} km. ${sub}`;
  $('o-sub').textContent = reached;
  const tiles = [
    ['SCORE', rec.score],
    ['BEST', p ? Math.max(prevBest, rec.score) : '—'],
    ['REACHED', rec.milestoneIdx >= 0 ? rec.milestone : rec.maxAlt > 0 ? rec.maxAlt + ' KM' : 'PAD'],
    ['CORRECT', `${rec.correct}/${rec.correct + rec.wrong}`],
    ['BEST STREAK', rec.bestStreak],
    ['TIME', `${Math.floor(rec.duration / 60)}:${String(rec.duration % 60).padStart(2, '0')}`],
  ];
  $('o-stats').innerHTML = tiles.map(([k, v]) => `<div class="tile"><div class="k">${k}</div><div class="v"></div></div>`).join('');
  [...$('o-stats').querySelectorAll('.v')].forEach((el, i) => { el.textContent = String(tiles[i][1]).toUpperCase(); });
  $('o-record').hidden = !(p && rec.score > prevBest && prevBest > 0);
  // A sighting from this mission beats a random fact: new ones first, else the latest one
  const spot = sightingById(runNew[0] || runSeen[runSeen.length - 1]);
  $('o-trivia-label').textContent = !spot ? 'SPACE FACT' : runNew.length ? `NEW IN YOUR SPOTTER'S LOG: ${spot.name.toUpperCase()}` : `YOU SPOTTED: ${spot.name.toUpperCase()}`;
  $('o-trivia').textContent = spot ? spot.fact + (runNew.length > 1 ? ` (+${runNew.length - 1} more new in your log!)` : '') : randomTrivia();
  $('o-trivia-img').hidden = !spot;
  if (spot) $('o-trivia-img').src = sightingIconURL(spot.id);
  $('overlay-over').hidden = false;
  playMusic('home');
  showUnlock(); // a rocket unlocked just before the mission ended
}

$('btn-launch').onclick = () => { initAudio(); startGame(); };
$('btn-pause').onclick = () => togglePause(true);
$('btn-resume').onclick = () => togglePause(false);
$('btn-quit').onclick = () => { $('overlay-pause').hidden = true; if (game) { game.paused = false; game.quit(); } };
$('btn-again').onclick = () => startGame();
$('btn-home').onclick = () => goHome();
$('trivia-next').onclick = () => { sfx.key(); nextTrivia(); };
$('btn-sound').onclick = () => { initAudio(); store.setSetting('muted', !store.setting('muted')); renderSoundBtn(); sfx.key(); };
$('btn-music').onclick = () => { initAudio(); store.setSetting('music', store.setting('music') === false); renderMusicBtn(); sfx.key(); };

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game && !game.over) togglePause(true);
});

// ------------------------------------------------------------------ progress

function openProgress() {
  const p = store.getPlayer(selectedPlayer);
  if (!p) return;
  sfx.key();
  show('progress');
  $('p-player').innerHTML = `<img alt="" src="${avatarURL(p.color, 2)}"><span></span>`;
  $('p-player').querySelector('span').textContent = p.name.toUpperCase();
  const recs = store.records(p.id);
  const body = $('p-body');
  if (!recs.length) {
    body.innerHTML = '<div class="empty">No missions yet. Launch your first rocket to start tracking progress!</div>';
    body.appendChild(removeBtn(p));
    return;
  }
  const correct = recs.reduce((s, r) => s + r.correct, 0);
  const total = recs.reduce((s, r) => s + r.correct + r.wrong, 0);
  const secs = recs.reduce((s, r) => s + r.duration, 0);
  const best = recs.reduce((b, r) => (r.score > b.score ? r : b), recs[0]);
  const far = recs.reduce((b, r) => Math.max(b, r.milestoneIdx ?? -1), -1);
  const farText = far >= 0 ? MILESTONES[far].name : `${Math.max(...recs.map((r) => r.maxAlt || 0))} km`;
  const tiles = [
    ['MISSIONS FLOWN', recs.length],
    ['BEST SCORE', best.score],
    ['FARTHEST', farText],
    ['ACCURACY', total ? Math.round((100 * correct) / total) + '%' : '—'],
    ['RIGHT ANSWERS', correct],
    ['TIME PRACTISED', secs >= 3600 ? `${Math.floor(secs / 3600)}H ${Math.round((secs % 3600) / 60)}M` : `${Math.round(secs / 60)} MIN`],
  ];
  // Per mission
  const missions = LEVELS.map((lv) => {
    const rs = recs.filter((r) => r.level === lv.id);
    const b = rs.reduce((m, r) => Math.max(m, r.score), 0);
    const f = rs.reduce((m, r) => Math.max(m, r.milestoneIdx ?? -1), -1);
    return { lv, n: rs.length, best: b, far: f >= 0 ? MILESTONES[f].name : rs.length ? `${Math.max(...rs.map((r) => r.maxAlt || 0))} km` : '' };
  });
  // Per exercise type
  const per = {};
  for (const r of recs) for (const [t, s] of Object.entries(r.perType || {})) {
    const x = (per[t] ||= { c: 0, w: 0, time: 0 });
    x.c += s.c; x.w += s.w; x.time += s.time;
  }
  const typeOrder = LEVELS.flatMap((l) => l.types).filter((t) => per[t]);

  body.innerHTML = `
    <div class="tiles">${tiles.map(([k]) => `<div class="tile"><div class="k">${k}</div><div class="v"></div></div>`).join('')}</div>
    <h2 class="h">BEST BY MISSION</h2>
    <div class="bars">${missions.map((m) => `<div class="mbest"><img alt="" src="${iconURL(m.lv.icon)}"><span><span class="mn"></span><br><small style="color:var(--muted)">${m.n ? `${m.n} flight${m.n > 1 ? 's' : ''} · farthest: ${m.far}` : 'not flown yet'}</small></span><b>${m.best || '—'}</b></div>`).join('')}</div>
    <h2 class="h">ACCURACY BY EXERCISE</h2>
    <div class="bars">${typeOrder.map((t) => {
      const x = per[t];
      const n = x.c + x.w;
      const pct = n ? x.c / n : 0;
      const col = pct >= 0.85 ? 'var(--good)' : pct >= 0.6 ? '#ffd84a' : 'var(--bad)';
      return `<div class="bar"><span>${TYPES[t].label.replace(' up to ', ' ≤ ').replace('Greatest common divisor', 'GCD').replace('Least common multiple', 'LCM')}</span><div class="track"><div class="fill" style="width:calc(${Math.round(pct * 100)}% - 4px);background:${col}"></div></div><span class="val">${Math.round(pct * 100)}% · ${(x.time / n).toFixed(1)}s</span></div>`;
    }).join('')}</div>
    <h2 class="h">RECENT MISSIONS</h2>
    <canvas id="p-chart"></canvas>`;
  [...body.querySelectorAll('.tiles .v')].forEach((el, i) => { el.textContent = String(tiles[i][1]).toUpperCase(); });
  [...body.querySelectorAll('.mn')].forEach((el, i) => { el.textContent = missions[i].lv.name; });
  body.appendChild(spotterLog(p));
  body.appendChild(removeBtn(p));
  requestAnimationFrame(() => drawChart($('p-chart'), recs.slice(-20)));
}

function removeBtn(p) {
  const b = document.createElement('button');
  b.className = 'btn small danger';
  b.textContent = 'REMOVE ' + p.name.toUpperCase();
  b.onclick = () => {
    if (!confirm(`Remove ${p.name} and all their scores? This can't be undone.`)) return;
    if (p.board && p.boardKey) store.forgetLater(p.boardKey);
    store.removePlayer(p.id);
    board.sync();
    selectedPlayer = 'guest';
    goHome();
  };
  return b;
}

function drawChart(cv, recs) {
  const r = cv.getBoundingClientRect();
  const scale = 3;
  const W = Math.floor(r.width / scale), H = Math.floor(r.height / scale);
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const styles = getComputedStyle(document.documentElement);
  const max = Math.max(...recs.map((x) => x.score), 10);
  const n = recs.length;
  const bw = Math.max(2, Math.floor((W - 8) / Math.max(n, 8)) - 2);
  const colors = ['#7fe0a0', '#ffe066', '#ffa84a', '#ff6a6a', '#c88aff'];
  c.fillStyle = styles.getPropertyValue('--frame2');
  for (let y = 4; y < H - 4; y += 10) c.fillRect(4, y, W - 8, 1);
  recs.forEach((x, i) => {
    const h = Math.max(1, Math.round(((H - 12) * x.score) / max));
    const bx = 5 + i * (bw + 2);
    c.fillStyle = colors[levelIndex(x.level)];
    c.fillRect(bx, H - 4 - h, bw, h);
    c.fillStyle = 'rgba(255,255,255,0.5)';
    c.fillRect(bx, H - 4 - h, bw, 1);
  });
}

$('btn-progress').onclick = openProgress;
$('btn-back').onclick = () => { sfx.key(); goHome(); };

// ------------------------------------------------------------------ world leaderboard

let boardLevel = null;
let boardReq = 0;

function openBoard() {
  sfx.key();
  boardLevel = selectedLevel;
  show('board');
  renderBoard();
  board.sync().then(() => { if (view === 'board') renderBoard(); }); // freshly sent bests show up
}

function boardMessage(text, retry) {
  const d = document.createElement('div');
  d.className = 'empty';
  d.textContent = text;
  if (retry) {
    const b = document.createElement('button');
    b.className = 'btn small';
    b.textContent = 'TRY AGAIN';
    b.onclick = () => { sfx.key(); renderBoard(); };
    d.append(document.createElement('br'), b);
  }
  $('b-list').replaceChildren(d);
}

async function renderBoard() {
  const lv = LEVELS[levelIndex(boardLevel)];
  // Mission tabs
  const tabs = $('b-tabs');
  tabs.innerHTML = '';
  LEVELS.forEach((l, i) => {
    const b = document.createElement('button');
    b.className = `d${i}` + (l.id === lv.id ? ' sel' : '');
    b.textContent = l.diff.toUpperCase();
    b.onclick = () => { if (l.id === boardLevel) return; sfx.key(); boardLevel = l.id; renderBoard(); };
    tabs.appendChild(b);
  });
  $('b-mission').innerHTML = `<img alt="" src="${iconURL(lv.icon)}"><span><b></b><br></span>`;
  $('b-mission').querySelector('b').textContent = lv.name.toUpperCase();
  $('b-mission').querySelector('span').append(LEVEL_DESC[lv.id]);
  renderBoardMe();

  // Scores
  const req = ++boardReq;
  boardMessage('Calling mission control…');
  let rows;
  try {
    rows = await board.top(lv.id);
  } catch (e) {
    if (req === boardReq) boardMessage(navigator.onLine ? "Mission control isn't answering right now." : 'No internet. Connect to see the world leaderboard.', true);
    return;
  }
  if (req !== boardReq) return;
  if (!rows.length) return boardMessage('No scores yet. Fly this mission and be the first!');
  const mine = board.myPids();
  const list = $('b-list');
  list.innerHTML = '';
  let rank = 0;
  rows.forEach((r, i) => {
    if (i === 0 || r.score < rows[i - 1].score) rank = i + 1; // equal scores share a place
    const d = document.createElement('div');
    d.className = 'brow' + (rank <= 3 ? ' r' + rank : '') + (mine.has(r.pid) ? ' mine' : '');
    d.innerHTML = `<span class="rk">${rank}</span><img alt=""><span class="nm"></span><b>${r.score | 0}</b>`;
    d.querySelector('img').src = avatarURL(/^#[0-9a-f]{6}$/i.test(r.color) ? r.color : '#a898b8');
    d.querySelector('.nm').textContent = String(r.name).toUpperCase();
    list.appendChild(d);
  });
}

function renderBoardMe() {
  const me = $('b-me');
  const p = store.getPlayer(selectedPlayer);
  me.innerHTML = '<span></span>';
  const say = (...parts) => me.firstChild.append(...parts);
  const strong = (t) => Object.assign(document.createElement('b'), { textContent: t });
  if (!p) {
    say('Playing as a guest. Make an astronaut on the home screen to join the world leaderboard.');
    return;
  }
  const btn = document.createElement('button');
  if (p.board) {
    say(strong(p.name.toUpperCase()), "'s best scores are on the world leaderboard.");
    btn.className = 'btn small danger';
    btn.textContent = 'TAKE ME OFF THE BOARD';
    btn.onclick = async () => {
      if (!confirm(`Take ${p.name} off the world leaderboard? Their scores stay on this iPad.`)) return;
      sfx.key();
      await board.leave(p.id);
      renderBoard();
    };
  } else {
    say(strong(p.name.toUpperCase()), ' is not on the world leaderboard.');
    btn.className = 'btn small btn-go';
    btn.textContent = 'PUT ME ON THE BOARD';
    btn.onclick = async () => {
      if (!confirm(`Show the name "${p.name}" and its best scores on the world leaderboard? Everyone who plays Calcunaut will see them.`)) return;
      sfx.key();
      btn.disabled = true;
      await board.join(p.id);
      renderBoard();
    };
  }
  me.appendChild(btn);
}

$('btn-board').onclick = openBoard;
$('btn-board-back').onclick = () => { sfx.key(); goHome(); };
window.addEventListener('online', () => { board.sync(); feedback.sync(); });

// ------------------------------------------------------------------ feedback

const MOOD_LABELS = { love: [':D', 'LOVE IT'], ok: [':|', "IT'S OK"], meh: [':(', 'NOT FUN'] };
let fbMood = null;

function fbPane(name, title = 'FEEDBACK') {
  for (const id of ['optin', 'write', 'done']) $('fb-' + id).hidden = id !== name;
  $('fb-title').textContent = title;
}

function openFeedback() {
  sfx.key();
  $('modal-feedback').hidden = false;
  if (feedback.isOn()) startFeedback();
  else fbPane('optin');
}

function closeFeedback() {
  $('modal-feedback').hidden = true;
  $('fb-text').blur();
}

function startFeedback() {
  fbPane('write');
  fbMood = null;
  $('fb-text').value = '';
  $('fb-err').textContent = '';
  $('fb-send').disabled = false;
  $('fb-send').textContent = 'SEND';
  renderMoods();
  renderFbCount();
}

function renderMoods() {
  const wrap = $('fb-moods');
  wrap.innerHTML = '';
  for (const m of feedback.MOODS) {
    const b = document.createElement('button');
    b.className = m === fbMood ? 'sel' : '';
    b.setAttribute('aria-pressed', String(m === fbMood));
    b.innerHTML = '<i></i><span></span>';
    b.querySelector('i').textContent = MOOD_LABELS[m][0];
    b.querySelector('span').textContent = MOOD_LABELS[m][1];
    b.onclick = () => { sfx.key(); fbMood = fbMood === m ? null : m; renderMoods(); };
    wrap.appendChild(b);
  }
}

function renderFbCount() {
  const n = $('fb-text').value.trim().length;
  $('fb-count').textContent = `${n} / ${feedback.MAX_LENGTH}`;
  $('fb-count').style.color = n > feedback.MAX_LENGTH ? 'var(--bad)' : '';
}

async function sendFeedback() {
  const text = $('fb-text').value.trim();
  if (!text) { $('fb-err').textContent = 'Write a message first.'; return; }
  if (text.length > feedback.MAX_LENGTH) { $('fb-err').textContent = 'That message is too long.'; return; }
  $('fb-err').textContent = '';
  $('fb-send').disabled = true;
  $('fb-send').textContent = 'SENDING…';
  // A slow network shouldn't keep the dialog open: the message is already saved and keeps trying.
  const slow = new Promise((resolve) => setTimeout(() => resolve('queued'), 8000));
  const result = await Promise.race([feedback.send(text, fbMood), slow]);
  if (result === 'refused') {
    $('fb-send').disabled = false;
    $('fb-send').textContent = 'SEND';
    $('fb-err').textContent = "Mission control couldn't take that message.";
    return;
  }
  sfx.start();
  $('fb-done-text').textContent = result === 'sent'
    ? 'Mission control got your message.'
    : 'Your message is saved. It will fly to mission control the next time this iPad is online.';
  fbPane('done', 'THANK YOU!');
}

$('btn-feedback').onclick = openFeedback;
$('fb-on').onclick = () => { feedback.turnOn(); sfx.start(); startFeedback(); setTimeout(() => $('fb-text').focus(), 50); };
$('fb-later').onclick = () => { sfx.key(); closeFeedback(); };
$('fb-cancel').onclick = () => { sfx.key(); closeFeedback(); };
$('fb-ok').onclick = () => { sfx.key(); closeFeedback(); };
$('fb-send').onclick = sendFeedback;
$('fb-text').addEventListener('input', () => { $('fb-err').textContent = ''; renderFbCount(); });
$('fb-off').onclick = () => {
  if (!confirm('Turn off feedback? Messages sent from this iPad will be deleted.')) return;
  sfx.key();
  feedback.turnOff();
  closeFeedback();
};

// ------------------------------------------------------------------ wake lock & SW

let wakeLock = null;
async function requestWakeLock() {
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { wakeLock = null; }
}
function releaseWakeLock() {
  try { wakeLock?.release(); } catch { /* ignore */ }
  wakeLock = null;
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ------------------------------------------------------------------ loop

let last = performance.now();
function frame(t) {
  const dt = Math.min(0.1, (t - last) / 1000);
  last = t;
  if (scene.padBack) {
    if (game && view === 'game') {
      game.update(dt);
      scene.render(t, game.view());
      updateStatus();
    } else {
      scene.render(t, { phase: 'home', boosters: [false, false, false, false, false], rocket: view === 'home' ? homeInfo : null });
    }
  }
  requestAnimationFrame(frame);
}

// Unlock audio on any tap or key (iPads require one, also to resume after the
// app was in the background). For touch, iPadOS only accepts the end of a tap
// as permission to play sound, not the moment the finger lands.
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
  window.addEventListener(ev, () => initAudio(), { capture: true, passive: true });
}

// Re-check the sky every minute while on the home screen
setInterval(() => { if (view === 'home') applyPalette(wantedPalette()); }, 60000);

// Sky override button lives in the home footer
const skyBtn = document.createElement('button');
skyBtn.id = 'btn-sky';
skyBtn.className = 'btn small';
$('btn-music').before(skyBtn);
skyBtn.onclick = () => {
  const cur = store.setting('theme') || 'auto';
  store.setSetting('theme', THEMES[(THEMES.indexOf(cur) + 1) % THEMES.length]);
  renderSkyBtn();
  applyPalette(wantedPalette());
  sfx.key();
};

applyPalette(wantedPalette());
fitStage();
renderSoundBtn();
renderMusicBtn();
renderSkyBtn();
goHome();
requestAnimationFrame(frame);
board.sync();
feedback.sync();

// Handy for debugging in the console
window.calcunaut = { scene, get game() { return game; }, countdownSeconds, handleMilestone, showHomeRocket };
