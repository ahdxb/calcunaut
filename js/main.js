// App controller: screens, input, the animation loop and saving results.
import { PALETTES, timeOfDay } from './render/palettes.js';
import { Scene } from './render/scene.js';
import { BUNKER } from './render/sprites.js';
import { LEVELS, TYPES, levelIndex, countdownSeconds } from './exercises.js';
import { Game, MILESTONES } from './game.js';
import * as store from './storage.js';
import { randomTrivia } from './trivia.js';
import { initAudio, setMuted, setMusicOn, setSoundtrack, playMusic, sfx, engine } from './audio.js';
import { iconURL, avatarURL, avatarPixels, guestURL, patchURL, rankURL, soundIconURL, LOOK_PARTS, normLook, glyphSVG } from './icons.js';
import { ROCKETS, PAINTS, rocketById, paintById, buildRocket, silhouette } from './render/rockets.js';
import { TRAILS, TrailFx, trailById, trailIconURL } from './render/trails.js';
import { SOUNDTRACKS, soundtrackById } from './soundtracks.js';
import { gamePixelSize, presentSprite, setArtSize, surfaceSize } from './render/display.js';
import * as hangar from './hangar.js';
import { SIGHTINGS, sightingById } from './sightings.js';
import { sightingIconURL } from './render/visitors.js';
import { CPS, STOP_LIST } from './stops.js';
import { stampURL } from './render/story.js';
import * as board from './leaderboard.js';
import * as feedback from './feedback.js';
import { VERSION } from './version.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const canvas = $('scene');
const scene = new Scene(canvas);
scene.onSight = logSighting;

let paletteKey = null;
let game = null;
let stopHangarShow = null; // stops the hangar's rocket preview
let view = 'home';
let selectedPlayer = store.setting('lastPlayer') || 'guest';
let selectedLevel = store.setting('lastLevel') || 'laika';
if (selectedPlayer !== 'guest' && !store.getPlayer(selectedPlayer)) selectedPlayer = 'guest';

const LEVEL_DESC = {
  laika: 'Plus and minus to 10',
  gagarin: 'Plus and minus to 20',
  tereshkova: 'Times tables · Numbers to 1000',
  armstrong: 'Division · Fractions · Decimals',
  musk: 'Powers · Negatives · Equations',
  quill: 'Big multiplications · Roots · Cubes',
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

let pixelSize = 1;
let displayRatio = 1;

// All UI sprite URLs contain native art. Loading a different icon also updates its layout dimensions.
$('app').addEventListener('load', ({ target }) => {
  if (target instanceof HTMLImageElement && target.naturalWidth) {
    presentSprite(target);
  }
}, true);
setArtSize($('h-canvas').parentElement, $('h-canvas').width, $('h-canvas').height);

function fitStage() {
  const viewport = $('app').getBoundingClientRect();
  const r = stage.getBoundingClientRect();
  if (!r.width || !r.height) return;
  displayRatio = window.devicePixelRatio || 1;
  const next = gamePixelSize(viewport.width, viewport.height, displayRatio);
  if (next !== pixelSize) {
    pixelSize = next;
    document.documentElement.style.setProperty('--game-pixel', pixelSize + 'px');
    document.documentElement.style.setProperty('--game-scale', pixelSize);
    if (view === 'progress') refreshChart();
  }
  const { width, height } = surfaceSize(r, pixelSize);
  if (width !== scene.W || height !== scene.H || !scene.padBack) {
    scene.cv.width = scene.W = width;
    scene.cv.height = scene.H = height;
    scene.setPalette(PALETTES[paletteKey]);
  }
  placeTrivia();
}

const layoutObserver = new ResizeObserver(() => {
  fitStage();
  if (view === 'game') fitQuestion();
});
layoutObserver.observe($('app'));
layoutObserver.observe(stage);

// ------------------------------------------------------------------ views

function show(v) {
  view = v;
  if (v !== 'game') $('app').classList.remove('time-skip');
  for (const id of ['view-home', 'view-game', 'view-progress', 'view-board', 'view-hangar']) $(id).hidden = id !== 'view-' + v;
  $('trivia').hidden = v !== 'home';
  if (v !== 'hangar' && stopHangarShow) { stopHangarShow(); stopHangarShow = null; }
  placeTrivia();
}

/**
 * The space fact sits at the bottom of the scene. Where that would cover the ground (and the hangar on it),
 * as on a phone, a smaller box goes up under the logo instead.
 */
function placeTrivia() {
  const el = $('trivia');
  el.classList.remove('sky');
  el.style.top = '';
  if (el.hidden || !scene.bunker) return;
  const r = canvas.getBoundingClientRect();
  if (!r.height) return;
  const k = r.height / scene.H; // CSS px per scene pixel
  if ((el.getBoundingClientRect().top - r.top) / k >= scene.bunker.y + BUNKER.h) return;
  el.classList.add('sky');
  el.style.top = Math.round(scene.logoBottom() * k + 6) + 'px';
}

function renderPlayers() {
  const wrap = $('players');
  const top = hangar.RANKS.length - 1;
  const list = [
    { id: 'guest', name: 'Guest', img: guestURL() },
    ...store.players().map((p) => ({ id: p.id, name: p.name, img: avatarURL(p.color, 1, p.look), rank: hangar.rankIndex(career(p.id)) })),
  ];
  wrap.innerHTML = '';
  for (const p of list) {
    const b = document.createElement('button');
    b.className = 'player' + (p.id === selectedPlayer ? ' sel' : '');
    b.innerHTML = `<img alt="" src="${p.img}"><span></span>`;
    b.querySelector('span').textContent = p.name.toUpperCase();
    if (p.rank) {
      const r = Object.assign(new Image(), { className: 'rank', src: rankURL(p.rank, top), alt: hangar.RANKS[p.rank].name });
      b.appendChild(r);
    }
    const editable = p.id !== 'guest' && p.id === selectedPlayer;
    if (editable) b.setAttribute('aria-label', `${p.name}: change helmet or name`);
    // First tap picks the player; tapping the picked player again opens their editor.
    b.onclick = () => {
      if (editable) { openPlayerEditor(p.id); return; }
      selectedPlayer = p.id; store.setSetting('lastPlayer', p.id); sfx.key(); applySoundtrack(); renderPlayers(); renderMissions();
    };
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
  hangarNew = hangarHasNew();
}

function renderMissions() {
  const wrap = $('missions');
  wrap.innerHTML = '';
  LEVELS.forEach((lv, i) => {
    const b = document.createElement('button');
    b.className = 'mission' + (lv.id === selectedLevel ? ' sel' : '');
    const best = selectedPlayer !== 'guest' ? store.bestScore(selectedPlayer, lv.id) : 0;
    b.innerHTML = `
      <span class="micon"><img alt="" src="${iconURL(lv.icon)}"></span>
      <div>
        <div class="name"><span></span><span class="badge d${i}">${lv.diff.toUpperCase()}</span></div>
        <div class="inc"></div>
      </div>
      <div class="best">${selectedPlayer !== 'guest' ? `BEST<b>${best || '—'}</b>` : ''}</div>`;
    b.querySelector('.name span').textContent = lv.name.toUpperCase();
    b.querySelector('.inc').textContent = LEVEL_DESC[lv.id];
    b.onclick = () => { selectedLevel = lv.id; store.setSetting('lastLevel', lv.id); sfx.key(); renderMissions(); };
    wrap.appendChild(b);
  });
}

function nextTrivia() {
  $('trivia-text').textContent = randomTrivia($('trivia-text').textContent);
  placeTrivia();
}

function renderSoundBtn() {
  const m = !!store.setting('muted');
  setSwitch($('btn-sound'), 'sound', 'Sound', !m);
  setMuted(m);
}

function renderMusicBtn() {
  const on = store.setting('music') !== false;
  setSwitch($('btn-music'), 'music', 'Music', on);
  setMusicOn(on);
}

const THEMES = ['auto', 'day', 'dusk', 'night'];
function renderSkyBtn() {
  const t = store.setting('theme') || 'auto';
  const b = $('btn-sky');
  b.innerHTML = glyphSVG(t);
  b.title = 'Sky: ' + t;
  b.setAttribute('aria-label', b.title);
}

// Footer switches: the icon shows the state, and a switch that is off stays pushed in.
function setSwitch(b, glyph, name, on) {
  b.innerHTML = glyphSVG(glyph, !on);
  b.classList.toggle('off', !on);
  b.setAttribute('aria-label', name);
  b.title = `${name}: ${on ? 'on' : 'off'}`;
  b.setAttribute('aria-pressed', on);
}

function goHome() {
  game = null;
  scene.hangarTarget = 0; // back from the hangar: its doors slide shut
  engine(0);
  $('overlay-over').hidden = true;
  setPauseOverlay(false);
  $('app').classList.remove('stopped');
  applyPalette(wantedPalette());
  show('home');
  applySoundtrack();
  playMusic('home');
  renderPlayers();
  renderMissions();
  nextTrivia();
  releaseWakeLock();
}

// ------------------------------------------------------------------ rockets

// Guests can unlock things too, but only for this visit.
let guestMax = -1;
let guestCareer = hangar.blankCareer();
const guestLook = { rocket: 'classic', paint: 'factory', trail: 'none', soundtrack: 'chip' };
let homeRocket = 'classic'; // the design on the pad (may be a locked preview)
let homeInfo = null;

/** Furthest milestone index this player has ever reached (-1 = never reached space). */
function maxMilestone(id = selectedPlayer) {
  const p = store.getPlayer(id);
  if (!p) return guestMax;
  return store.records(id).reduce((m, r) => Math.max(m, r.milestoneIdx ?? -1), p.maxMilestone ?? -1);
}

/** Career totals (right answers, best streak, farthest milestone per mission) that earn ranks, paints, trails and patches. */
function career(id = selectedPlayer) {
  const p = store.getPlayer(id);
  return p ? hangar.careerOf(p, store.records(id)) : guestCareer;
}

const isUnlocked = (r) => r.unlock == null || maxMilestone() >= r.unlock;

function placeName(idx) {
  const n = MILESTONES[idx].name;
  return n === 'Space Station' || n === 'Moon' ? 'the ' + n : n;
}

function reachedText(idx) {
  return idx === 0 ? 'You made it to space!' : `You reached ${placeName(idx)}!`;
}

/** The rocket design, paint job, trail and soundtrack this player flies with. Anything locked falls back to the default. */
function look() {
  const src = store.getPlayer(selectedPlayer) || guestLook;
  const c = career();
  const r = rocketById(src.rocket), paint = paintById(src.paint), trail = trailById(src.trail), sound = soundtrackById(src.soundtrack);
  return {
    rocket: isUnlocked(r) ? r.id : 'classic',
    paint: hangar.paintUnlocked(c, paint) ? paint.id : 'factory',
    trail: hangar.trailUnlocked(c, trail) ? trail.id : 'none',
    soundtrack: hangar.soundtrackUnlocked(c, sound) ? sound.id : 'chip',
  };
}

/** Play the music of the soundtrack this player picked. */
const applySoundtrack = () => setSoundtrack(look().soundtrack);

const chosenRocket = () => look().rocket;

/** Save part of the player's look, e.g. { paint: 'gold' }. */
function choose(patch) {
  const p = store.getPlayer(selectedPlayer);
  if (p) store.updatePlayer(p.id, patch);
  else Object.assign(guestLook, patch);
}

const chooseRocket = (id) => choose({ rocket: id });

function showHomeRocket(id) {
  homeRocket = id;
  const unlocked = ROCKETS.map(isUnlocked);
  const index = ROCKETS.findIndex((r) => r.id === id);
  const r = ROCKETS[index];
  homeInfo = { name: r.name, locked: !unlocked[index], hint: r.unlock == null ? '' : 'Reach ' + placeName(r.unlock), index, count: ROCKETS.length, unlocked };
  setPilot();
  scene.setRocket(id, !unlocked[index], look());
}

/** Show the selected player's helmet through the rocket's window in launch pad close-ups. */
function setPilot() {
  const p = store.getPlayer(selectedPlayer);
  scene.setPilot(p ? avatarPixels(p.color, p.look) : avatarPixels('#b8b8c8'));
}

function canvasPoint(e) {
  const r = canvas.getBoundingClientRect();
  return [((e.clientX - r.left) * scene.W) / r.width, ((e.clientY - r.top) * scene.H) / r.height];
}

// Tap the hangar on the home screen to open it: its doors slide apart, then the panel turns into the hangar.
// Tapping it again while it is open shuts the doors and goes back, the same as the BACK button.
canvas.addEventListener('pointerdown', (e) => {
  if (view === 'hangar' && scene.padBack && scene.hangarHit(...canvasPoint(e))) { sfx.key(); goHome(); return; }
  if (view !== 'home' || !scene.padBack || scene.hangarTarget || !scene.hangarHit(...canvasPoint(e))) return;
  scene.hangarTarget = 1;
  sfx.key();
  setTimeout(() => { if (view === 'home') openHangar(); }, 450);
});

// Tap the rocket on the home screen to cycle through the designs (locked ones show as a silhouette).
canvas.addEventListener('pointerdown', (e) => {
  if (view !== 'home' || !scene.padBack || !scene.rocketHit(...canvasPoint(e))) return;
  const i = ROCKETS.findIndex((r) => r.id === homeRocket);
  const next = ROCKETS[(i + 1) % ROCKETS.length];
  if (isUnlocked(next)) chooseRocket(next.id);
  showHomeRocket(next.id);
  if (isUnlocked(next)) {
    sfx.correct();
    scene.puff(scene.padCx - 12, scene.padTop - 4, 2);
    scene.puff(scene.padCx + 12, scene.padTop - 4, 2);
  } else {
    sfx.del();
  }
});
canvas.addEventListener('pointermove', (e) => {
  const p = canvasPoint(e);
  canvas.classList.toggle('tappable', !!scene.padBack && (view === 'home' ? scene.rocketHit(...p) || scene.hangarHit(...p) : view === 'hangar' && scene.hangarHit(...p)));
});

/**
 * A rocket firing its engines (with its paint and trail) over a turning sunburst, and/or a badge picture
 * (a data URL): in the corner when there is a rocket, else in the middle. Returns a function that stops it.
 */
function showcase(cv, { rocket, paint, trail, badge } = {}) {
  const c = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const img = rocket && buildRocket(rocket, PALETTES.day, paint);
  const fx = new TrailFx();
  fx.setStyle(trail || 'none');
  const pic = badge ? Object.assign(new Image(), { src: badge }) : null;
  const stars = Array.from({ length: 34 }, (_, i) => [(i * 37 + 5) % W, (i * 53 + 11) % H, i]);
  const t0 = performance.now();
  let last = t0, raf = 0;
  const draw = (t) => {
    const dt = Math.max(0, (t - last) / 1000);
    last = t;
    const a = (t - t0) / 5000;
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#120c34';
    c.fillRect(0, 0, W, H);
    c.save();
    c.translate(W / 2, img ? 45 : H * 0.45);
    for (let k = 0; k < 12; k++) {
      const a0 = a + (k * Math.PI) / 6;
      c.fillStyle = k % 2 ? '#1e1450' : '#2c1c6c';
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a0) * 140, Math.sin(a0) * 140);
      c.lineTo(Math.cos(a0 + Math.PI / 6) * 140, Math.sin(a0 + Math.PI / 6) * 140);
      c.fill();
    }
    c.restore();
    for (const [x, y, i] of stars) {
      if (((t / 260 + i) | 0) % 4 === 0) continue;
      c.fillStyle = i % 3 ? '#9a9ad0' : '#ffffff';
      c.fillRect(x, y, 1, 1);
    }
    const bob = Math.round(Math.sin((t - t0) / 350) * 2);
    if (img) {
      const rx = Math.round(W / 2 - 19), ry = 6 + bob;
      const len = (i) => (i === 2 ? 15 : 10);
      fx.step(c, dt, img.nozzles.map((n, i) => ({ i, x: rx + n.x, y: ry + n.y + Math.round(len(i) * 0.7) })));
      const mine = scene.fire; // burn like the showcased design, not the one on the pad
      scene.fire = img.fire;
      img.nozzles.forEach((n, i) => scene.drawFlame(rx + n.x, ry + n.y, n.w - (i === 2 ? 2 : 1), len(i), t, i, c));
      scene.fire = mine;
      c.drawImage(img.full.canvas, rx, ry);
    }
    if (pic && pic.complete && pic.naturalWidth) {
      if (img) c.drawImage(pic, W - pic.naturalWidth - 3, 3);
      else c.drawImage(pic, Math.round(W / 2 - pic.naturalWidth / 2), Math.round(H * 0.45 - pic.naturalHeight / 2) + bob);
    }
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(raf);
}

// Unlocking: reaching a milestone for the first time can earn a new rocket mid-flight. Ranks (with their
// paint jobs), trails and patches are worked out when the mission ends. Nothing stops the game: a new rocket
// gets a toast over the scene, and everything a mission earned is listed on the results card.
const earned = []; // { kind, item, ... } this mission earned, oldest first
const toastQueue = []; // unlocks waiting for their toast
let toastTimer = 0;

function handleMilestone(idx) {
  if (idx <= maxMilestone()) return;
  const p = store.getPlayer(selectedPlayer);
  if (p) store.updatePlayer(p.id, { maxMilestone: idx });
  else guestMax = idx;
  const rs = ROCKETS.filter((x) => x.unlock === idx); // usually one; the last milestone gives two
  if (!rs.length) return;
  const next = rs[rs.length - 1];
  chooseRocket(next.id); // the new rocket flies on the next mission
  for (const r of rs) {
    const u = { kind: 'rocket', item: r, idx, waits: r !== next };
    earned.push(u);
    toastQueue.push(u);
  }
  game.after(1.8, showToast); // let the milestone banner play first
}

/** Note what a finished mission earned, and put new paints and trails on the rocket straight away. */
function addHangarUnlocks(before, after) {
  for (const u of hangar.newUnlocks(before, after)) {
    if (u.kind === 'rank' && u.paint) choose({ paint: u.paint.id });
    if (u.kind === 'trail') choose({ trail: u.item.id });
    if (u.kind === 'sound') choose({ soundtrack: u.item.id });
    earned.push(u);
  }
  applySoundtrack();
}

/** [label, name, extra line, picture URL] for one unlock. */
function unlockInfo(u) {
  switch (u.kind) {
    case 'rank':
      return ['PROMOTED!', u.item.name, u.paint ? `+ ${u.paint.name} paint` : '', rankURL(u.index, hangar.RANKS.length - 1)];
    case 'trail':
      return ['NEW TRAIL!', u.item.name, `${u.item.streak} in a row`, trailIconURL(u.item.id)];
    case 'patch':
      return ['NEW PATCH!', u.item.name, u.level.short || u.level.name, patchURL(u.level.icon, u.tier)];
    case 'sound':
      return ['NEW MUSIC!', u.item.name, 'Playing now', soundIconURL(u.item.id)];
    default:
      return ['NEW ROCKET!', u.item.name, 'Flies next mission', rocketThumb(u.item.id, look().paint, false)];
  }
}

/** The toast's longer line, written for a kid who is still flying. */
function toastLine(u) {
  switch (u.kind) {
    case 'rank': return `${u.item.answers} right answers!` + (u.paint ? ` You earned the ${u.paint.name} paint job.` : '');
    case 'trail': return `${u.item.streak} right answers in a row!`;
    case 'patch': return `You flew the ${u.level.name} mission all the way to ${placeName(u.item.milestone)}!`;
    case 'sound': return `${u.item.patches} mission patches! The ${u.item.name} soundtrack is playing.`;
    default: return `${reachedText(u.idx)} ${u.waits ? 'It is waiting on the launch pad.' : 'It flies on your next mission.'}`;
  }
}

/** Slide the next waiting unlock in over the bottom of the scene for a few seconds. */
function showToast() {
  const el = $('toast');
  if (!toastQueue.length || !el.hidden) return;
  const u = toastQueue.shift();
  const [label, name, , pic] = unlockInfo(u);
  el.querySelector('img').src = pic;
  el.querySelector('.t').textContent = label;
  el.querySelector('.n').textContent = name.toUpperCase();
  el.querySelector('.x').textContent = toastLine(u);
  // On the home screen the space fact may sit at the bottom of the scene, so the toast goes just above it.
  const fact = $('trivia');
  el.style.bottom = fact.hidden || fact.classList.contains('sky') ? '' : fact.offsetHeight + 24 + 'px';
  el.classList.remove('out');
  el.hidden = false;
  sfx.unlock();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('out');
    toastTimer = setTimeout(() => { el.hidden = true; showToast(); }, 400);
  }, 4500);
}

function clearToasts() {
  toastQueue.length = 0;
  clearTimeout(toastTimer);
  $('toast').hidden = true;
}

/** The "you earned" strip on the results card. */
function renderEarned() {
  const box = $('o-earned');
  box.hidden = !earned.length;
  if (!earned.length) return;
  const items = earned.map((u, i) => {
    const [label, name, extra, pic] = unlockInfo(u);
    const el = document.createElement('div');
    el.className = 'earned-item';
    el.style.animationDelay = `${0.3 + i * 0.25}s`;
    el.innerHTML = '<img alt=""><div><div class="k"></div><b></b><span></span></div>';
    el.querySelector('img').src = pic;
    el.querySelector('.k').textContent = label.replace('!', '');
    el.querySelector('b').textContent = name.toUpperCase();
    el.querySelector('span').textContent = extra.toUpperCase();
    return el;
  });
  $('o-earned-items').replaceChildren(...items);
  $('o-earned-guest').hidden = !!store.getPlayer(selectedPlayer);
  setTimeout(() => sfx.unlock(), 300);
}

// ------------------------------------------------------------------ new / edit player

let npColor = store.AVATAR_COLORS[0];
let npLook = normLook(null);
let npEditing = null; // id of the player being edited, null when making a new one
function openNewPlayer() {
  openPlayerModal(null);
}
function openPlayerEditor(id) {
  if (store.getPlayer(id)) openPlayerModal(id);
}
function openPlayerModal(id) {
  sfx.key();
  const p = id ? store.getPlayer(id) : null;
  npEditing = p ? p.id : null;
  $('np-title').textContent = p ? 'EDIT ASTRONAUT' : 'NEW ASTRONAUT';
  $('np-delete').hidden = !p;
  $('modal-player').hidden = false;
  $('np-name').value = p ? p.name : '';
  $('np-err').hidden = true;
  npColor = p ? p.color : store.AVATAR_COLORS[store.players().length % store.AVATAR_COLORS.length];
  npLook = normLook(p?.look);
  renderLook();
  if (!p) setTimeout(() => $('np-name').focus(), 50);
}

const LOOK_NAMES = {
  classic: 'Classic helmet', dark: 'Dark space knight', knight: 'Knight helmet', diver: 'Brass diving helmet',
  frog: 'Frog', penguin: 'Penguin', panda: 'Panda', pig: 'Pig', chick: 'Chick', bear: 'Bear', cat: 'Cat ears', bunny: 'Bunny ears', plain: 'No stripes', stripe: 'One stripe', twin: 'Two stripes',
};

/** One pick button in the editor, showing the helmet it would give. */
function lookButton(color, look, selected, label, onPick) {
  const b = document.createElement('button');
  b.className = selected ? 'sel' : '';
  b.setAttribute('aria-label', label);
  b.setAttribute('aria-pressed', selected);
  b.innerHTML = `<img alt="" src="${avatarURL(color, 1, look)}">`;
  b.onclick = () => { sfx.key(); onPick(); renderLook(); };
  return b;
}

/** Redraw the editor: the big preview and every row of choices. */
function renderLook() {
  npLook = normLook(npLook);
  $('np-preview').src = avatarURL(npColor, 1, npLook);
  for (const row of document.querySelectorAll('#modal-player .look-part[data-part]')) {
    const part = row.dataset.part;
    row.hidden = part === 'face' && (npLook.helmet === 'dark' || npLook.helmet === 'knight'); // the knights have no open visor
    const wrap = row.querySelector('.colors');
    wrap.innerHTML = '';
    for (const opt of LOOK_PARTS[part]) {
      const look = { ...npLook, [part]: opt };
      wrap.appendChild(lookButton(npColor, look, npLook[part] === opt, opt === 'none' ? `No ${part}` : LOOK_NAMES[opt], () => { npLook = look; }));
    }
  }
  const wrap = $('np-colors');
  wrap.innerHTML = '';
  for (const c of store.AVATAR_COLORS) wrap.appendChild(lookButton(c, npLook, c === npColor, 'Helmet colour', () => { npColor = c; }));
}
$('np-name').addEventListener('input', () => { $('np-err').hidden = true; });
$('np-save').onclick = () => {
  const name = $('np-name').value.trim();
  if (!name) { $('np-err').hidden = false; return; }
  const cur = npEditing && store.getPlayer(npEditing);
  if (cur) {
    const changed = name.slice(0, 14) !== cur.name || npColor !== cur.color;
    // Resend this player's bests so the world board shows the new name and colour.
    store.updatePlayer(cur.id, { name: name.slice(0, 14), color: npColor, look: { ...npLook }, ...(changed && cur.board ? { boardSent: {} } : {}) });
    if (changed && cur.board) board.sync();
  } else {
    const p = store.addPlayer(name, npColor, { ...npLook });
    selectedPlayer = p.id;
    store.setSetting('lastPlayer', p.id);
    applySoundtrack();
  }
  $('modal-player').hidden = true;
  sfx.start();
  renderPlayers();
  renderMissions();
};
$('np-delete').onclick = () => {
  const p = npEditing && store.getPlayer(npEditing);
  if (p && deletePlayer(p)) $('modal-player').hidden = true;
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

/** Shows a question with its missing number on a yellow card: where the text has a '?', else after "=". */
function setQuestion(text, fill = '?') {
  const t = pretty(text);
  const [before, after] = t.includes('?') ? t.split('?') : [t + ' = ', ''];
  const gap = document.createElement('span');
  gap.className = 'gap';
  gap.textContent = fill;
  qEl.replaceChildren(before, gap, after);
}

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
    setQuestion(q.text);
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
      setQuestion(q.text, q.answer);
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
  story: showStory,
};

/**
 * At a stop the card changes: no pace meter, and once the story has been read, one problem with no timer, with
 * hints and a way to skip. s = the game's story state (null once the stop is over); miss = a wrong answer just now.
 */
function showStory(s, miss) {
  const on = !!s, prob = s?.state === 'problem', solved = s?.state === 'solved';
  const cinematic = on && !prob;
  const entered = cinematic && !$('app').classList.contains('cinematic');
  $('app').classList.toggle('cinematic', cinematic);
  $('dialogue').hidden = !on;
  $('dialogue-pause').hidden = !cinematic;
  $('dialogue-next').hidden = !cinematic;
  $('dialogue-next').textContent = solved ? 'FLY ON ▸' : 'CONTINUE ▸';
  $('dialogue-reward').hidden = !solved;
  if (solved) {
    $('dialogue-reward').textContent = s.skipped ? 'Shield full · No logbook stamp' :
      `Shield full · +${s.bonus} points${s.newStamp ? ' · New logbook stamp!' : ''}`;
  }
  if (entered) $('dialogue-next').focus({ preventScroll: true });
  if (!on) $('dialogue-announce').textContent = '';
  $('g-time').hidden = on;
  $('g-calm').hidden = !prob;
  $('g-card').hidden = cinematic;
  keypad.hidden = cinematic;
  $('g-card').classList.toggle('story', on);
  $('s-label').hidden = $('s-problem').hidden = !prob;
  $('g-qline').hidden = fbEl.hidden = on;
  $('s-hint').hidden = $('s-row').hidden = !prob;
  ansEl.classList.remove('ok', 'bad');
  if (!on) { setInput(''); return; }
  keypad.classList.toggle('locked', !prob);
  const [label, note] = $('s-label').children;
  label.textContent = 'MISSION PROBLEM';
  note.textContent = 'NO TIMER';
  $('s-problem').textContent = s.problem.text;
  if (!prob || miss) setInput('');
  if (miss) {
    ansEl.classList.add('bad');
    setTimeout(() => ansEl.classList.remove('bad'), 320);
  }
  if (!prob) return;
  const h = $('s-hint');
  h.replaceChildren();
  const say = (lead, strong, tail = '') => { const b = document.createElement('b'); b.textContent = strong; h.append(lead, b, tail); };
  if (s.hints >= 3) say('', s.problem.solution, ' Type the answer to fly on.');
  else if (s.hints > 0) say('Hint: ', s.problem.hints[s.hints - 1]);
  else if (s.tries) h.textContent = 'Not quite. Try again, or ask for a hint.';
  $('btn-hint').hidden = s.hints >= 3;
  $('btn-hint').textContent = s.hints >= 2 ? 'SHOW ME' : s.hints ? 'ANOTHER HINT' : 'HINT';
}

function updateDialogue(s) {
  $('dialogue').classList.toggle('hatch-caption', s.picture === 'hatch');
  const speaker = $('dialogue-speaker');
  speaker.hidden = !s.who;
  if (s.who && speaker.textContent !== s.who) speaker.textContent = s.who;
  const announcement = s.who ? `${s.who}. ${s.text}` : s.text;
  const live = $('dialogue-announce');
  if (live.textContent !== announcement) live.textContent = announcement;
  const line = $('dialogue-line');
  const typed = s.text.slice(0, Math.floor(Math.max(0, s.age) * CPS));
  if (line.textContent !== typed) line.textContent = typed;
}

$('btn-hint').onclick = () => game && game.storyHint();
$('btn-skip').onclick = () => game && game.storySkip();
$('dialogue-next').onclick = () => game && game.storyTap();
$('dialogue-pause').onclick = () => togglePause(true);
// At a stop, a tap on the picture reads on
canvas.addEventListener('pointerdown', () => { if (view === 'game' && game) game.storyTap(); });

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
      html = `<span class="hl">${{ drop: 'STAGE ONE AWAY!', stay: 'SIDE ENGINES OFF!', shuttle: 'TANK & BOOSTERS AWAY!', swim: 'ARMS AWAY!', shatter: 'SHARDS AWAY!' }[scene.sepStyle] || 'BOOSTERS AWAY!'}</span>`;
      break;
    case 'space':
      html = `<span>${s.clock}</span><span class="dist">${fmtKm(s.distanceKm)}</span>`;
      break;
    case 'approach':
      html = `<span>${s.clock}</span><span class="hl">${(s.next || '').toUpperCase()} AHEAD!</span>`;
      break;
    case 'docked':
    case 'story':
      html = `<span>${s.clock}</span><span class="hl">DOCKED</span>`;
      break;
    case 'later':
      html = `<span>${s.clock}</span>`;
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
  updateTimeHud(s);
}

// ------------------------------------------------------------------ time stops

const HOURGLASS = ['#######', '.#####.', '..###..', '...#...', '..###..', '.#####.', '#######'];
$('btn-stop').innerHTML = `<svg viewBox="0 0 7 7" shape-rendering="crispEdges"><path d="${HOURGLASS.flatMap((r, y) => [...r].map((c, x) => (c === '#' ? `M${x} ${y}h1v1h-1z` : ''))).join('')}"/></svg>`;
const hudPips = [...$('g-pips').children];
let hudKey = '';

/** Button, charge pips and meter. While time is stopped the meter shows the freeze draining. */
function updateTimeHud(s) {
  const frozen = s.freeze > 0;
  $('app').classList.toggle('stopped', frozen);
  const meter = frozen ? s.freeze / s.freezeMax : s.pace;
  const key = [s.stops, s.canStop, frozen, Math.round(meter * 200)].join();
  if (key === hudKey) return;
  hudKey = key;
  hudPips.forEach((p, i) => p.classList.toggle('on', i < s.stops));
  const btn = $('btn-stop');
  btn.disabled = !s.canStop;
  btn.classList.toggle('ready', s.canStop);
  $('g-meter').style.width = Math.round(meter * 100) + '%';
  $('g-tlabel').textContent = frozen ? 'STOPPED' : s.stops >= s.stopMax ? 'FULL' : 'PACE';
}

function useStop() {
  $('btn-stop').blur(); // so a following Space key can't press the focused button a second time
  if (game && game.useStop()) { hudKey = ''; updateTimeHud(game.status()); }
}
$('btn-stop').onclick = useStop;

function press(k) {
  if (game && game.phase === 'story') return pressStory(k);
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

/** The keypad at a stop: it types the answer to the problem, with no timer running. */
function pressStory(k) {
  const s = game.story;
  if (!s || s.state !== 'problem' || game.paused) return;
  if (k === 'del') {
    sfx.del();
    setInput(input.slice(0, -1));
  } else if (k === 'go') {
    if (input) game.storySubmit(input);
  } else if (input.length < 5) {
    sfx.key();
    setInput(input + k);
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
  if (view !== 'game' || !game) return;
  if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('#dialogue-next, #dialogue-pause, #overlay-pause button')) return;
  if (/^[0-9]$/.test(e.key)) press(e.key);
  else if (e.key === 'Backspace') press('del');
  else if (e.key === 'Enter') { if (game.phase === 'story' && game.story?.state !== 'problem') game.storyTap(); else press('go'); }
  else if (e.key === 'Escape') togglePause(true);
  else if (e.key === ' ') { e.preventDefault(); if (game.phase === 'story') game.storyTap(); else useStop(); }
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

// ------------------------------------------------------------------ logbook

const guestStamps = new Set();

/** The stamps earned at stops, listed like the Spotter's log. */
function logbook(p) {
  const got = store.stamps(p.id);
  const wrap = document.createElement('div');
  wrap.innerHTML = `<h2 class="h">LOGBOOK STAMPS ${STOP_LIST.filter((s) => got[s.id]).length}/${STOP_LIST.length}</h2><div class="spots"></div>`;
  const grid = wrap.querySelector('.spots');
  for (const s of STOP_LIST) {
    const have = !!got[s.id];
    const el = document.createElement('div');
    el.className = 'spot' + (have ? '' : ' locked');
    el.innerHTML = `<img class="stamp" alt="" src="${stampURL(s.stamp, !have)}"><div><b></b><span></span></div>`;
    el.querySelector('b').textContent = have ? s.name.toUpperCase() : '???';
    el.querySelector('span').textContent = have ? s.fact : s.hint;
    grid.appendChild(el);
  }
  return wrap;
}

function startGame() {
  initAudio();
  applyPalette(wantedPalette());
  const p = store.getPlayer(selectedPlayer);
  $('g-player').innerHTML = `<img alt="" src="${p ? avatarURL(p.color, 1, p.look) : guestURL()}"><span></span>`;
  $('g-player').querySelector('span').textContent = (p ? p.name : 'Guest').toUpperCase();
  const glv = LEVELS[levelIndex(selectedLevel)];
  $('g-mission').textContent = (glv.short || glv.name).toUpperCase();
  $('g-score').textContent = '0';
  lastStatus = '';
  setFeedback('', '', 0);
  show('game');
  $('overlay-over').hidden = true;
  setPauseOverlay(false);
  $('app').classList.remove('stopped');
  hudKey = '';
  scene.particles = [];
  scene.banners = [];
  const lk = look();
  setPilot();
  scene.setRocket(lk.rocket, false, lk);
  scene.trail.clear();
  earned.length = 0;
  clearToasts();
  runSeen = [];
  runNew = [];
  showStory(null);
  game = new Game({
    levelId: selectedLevel, playerName: p?.name, scene, ui, onEnd: gameOver, onMilestone: handleMilestone,
    seenStops: p ? Object.keys(store.stamps(p.id)) : [...guestStamps],
    onStamp: (id) => { if (p) store.addStamp(p.id, id); else guestStamps.add(id); },
  });
  game.start();
  ui.lock(false);
  sfx.start();
  requestWakeLock();
}

// While paused the question is swapped for alien runes (and the keypad fades), so pausing never
// buys thinking time. The real question is kept aside and put back on resume.
const RUNE_COUNT = 24;
let runes = null; // SVG markup for each rune, built once

/** Angular Klingon-ish glyphs on the font's 8x8 grid: a spine with spiky arms, ticks and hooks. */
function makeRunes() {
  let seed = 7;
  const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >>> 12) % n; };
  const out = [];
  while (out.length < RUNE_COUNT) {
    const on = new Set();
    const put = (x, y) => { if (x >= 0 && x <= 6 && y >= 0 && y <= 6) on.add(y * 7 + x); };
    const sx = [2, 3, 3, 4][rnd(4)];
    const top = rnd(2), bot = 6 - rnd(2);
    for (let y = top; y <= bot; y++) put(sx, y);
    for (let i = 0, n = 2 + rnd(3); i < n; i++) {
      const y0 = top + rnd(bot - top + 1), dir = rnd(2) ? 1 : -1, kind = rnd(4); // 2 = flat tick, else a spike
      const room = dir > 0 ? 6 - sx : sx;
      const len = Math.min(room, 2 + rnd(2));
      for (let k = 1; k <= len; k++) put(sx + dir * k, kind === 2 ? y0 : kind === 3 ? y0 + k : y0 - k);
      if (rnd(2)) put(sx + dir * len, kind === 2 ? y0 + 1 : kind === 3 ? y0 + len + 1 : y0 - len - 1);
    }
    const d = [...on].map((c) => `M${c % 7} ${Math.floor(c / 7)}h1v1h-1z`).join('');
    out.push(`<span class="pixel-art rune"><svg viewBox="0 0 8 8" shape-rendering="crispEdges"><path d="${d}"/></svg></span>`);
  }
  return out;
}

const alien = (s) => {
  runes ||= makeRunes();
  return s.replace(/\S/g, () => runes[Math.floor(Math.random() * runes.length)]);
};

let hiddenQuestion = null;
let garbleTimer = null;

function garbleQuestion() {
  if (hiddenQuestion) return;
  hiddenQuestion = Array.from(qEl.childNodes);
  const shuffle = () => {
    const parts = hiddenQuestion.map((n) => {
      if (n.nodeType === Node.TEXT_NODE) return alien(n.nodeValue);
      return `<span class="${n.className}">${alien(n.textContent)}</span>`;
    });
    qEl.innerHTML = parts.join('');
  };
  qEl.classList.add('garbled');
  shuffle();
  garbleTimer = setInterval(shuffle, 200);
}

function restoreQuestion() {
  clearInterval(garbleTimer);
  if (!hiddenQuestion) return;
  qEl.replaceChildren(...hiddenQuestion);
  hiddenQuestion = null;
  qEl.classList.remove('garbled');
  fitQuestion();
}

function setPauseOverlay(on) {
  $('overlay-pause').hidden = !on;
  $('view-game').classList.toggle('paused', on);
  if (on) garbleQuestion();
  else restoreQuestion();
}

function togglePause(on) {
  if (!game || game.over) return;
  game.paused = on;
  setPauseOverlay(on);
  if (!$('dialogue-pause').hidden) {
    $(on ? 'btn-resume' : $('dialogue-next').hidden ? 'dialogue-pause' : 'dialogue-next').focus({ preventScroll: true });
  }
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
  const before = career();
  const after = hangar.addMission(before, rec);
  if (p && (rec.correct + rec.wrong) > 0) {
    store.addRecord(p.id, rec);
    store.updatePlayer(p.id, after);
    board.sync();
  } else if (!p) {
    guestCareer = after;
  }
  addHangarUnlocks(before, after);
  releaseWakeLock();
  if (rec.outcome === 'quit') {
    // No results card: anything new gets a toast on the home screen instead.
    goHome();
    toastQueue.push(...earned.filter((u) => u.kind !== 'rocket'));
    showToast();
    return;
  }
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
  renderEarned();
  $('overlay-over').hidden = false;
  playMusic('home');
}

$('btn-launch').onclick = () => { initAudio(); startGame(); };
$('btn-pause').onclick = () => togglePause(true);
$('btn-resume').onclick = () => togglePause(false);
$('btn-quit').onclick = () => { setPauseOverlay(false); if (game) { game.paused = false; game.quit(); } };
$('btn-again').onclick = () => startGame();
$('btn-home').onclick = () => goHome();
$('trivia-next').onclick = () => { sfx.key(); nextTrivia(); };
$('btn-sound').onclick = () => { initAudio(); store.setSetting('muted', !store.setting('muted')); renderSoundBtn(); sfx.key(); };
$('btn-music').onclick = () => { initAudio(); store.setSetting('music', store.setting('music') === false); renderMusicBtn(); sfx.key(); };

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game && !game.over) togglePause(true);
});

// ------------------------------------------------------------------ hangar

function openHangar() {
  show('hangar');
  markHangarSeen();
  renderHangar();
}

// The hangar is pointed out ("HANGAR" and an arrow) while it holds something this player has earned but not yet looked at.
let hangarNew = false;
let guestHangarSeen = null;

/** Everything earned so far that the hangar shows: rockets, paints, trails, soundtracks, patches and the rank. */
function hangarKeys() {
  const c = career();
  return [
    ...ROCKETS.filter((r) => r.unlock != null && isUnlocked(r)).map((r) => 'rocket:' + r.id),
    ...PAINTS.filter((pt) => pt.rank != null && hangar.paintUnlocked(c, pt)).map((pt) => 'paint:' + pt.id),
    ...TRAILS.filter((t) => t.streak != null && hangar.trailUnlocked(c, t)).map((t) => 'trail:' + t.id),
    ...SOUNDTRACKS.filter((s) => s.patches != null && hangar.soundtrackUnlocked(c, s)).map((s) => 'sound:' + s.id),
    ...LEVELS.flatMap((lv) => Array.from({ length: hangar.patchTier(c, lv.id) + 1 }, (_, i) => `patch:${lv.id}:${i}`)),
    'rank:' + hangar.rankIndex(c),
  ];
}

function markHangarSeen() {
  hangarNew = false;
  const keys = hangarKeys(), p = store.getPlayer(selectedPlayer);
  if (p) store.updatePlayer(p.id, { hangarSeen: keys });
  else guestHangarSeen = keys;
}

/** Has this player earned something since they last opened the hangar? (Players who never have start with all seen.) */
function hangarHasNew() {
  const p = store.getPlayer(selectedPlayer);
  const seen = p ? p.hangarSeen : guestHangarSeen;
  if (!seen) { markHangarSeen(); return false; }
  const had = new Set(seen);
  return hangarKeys().some((k) => !had.has(k));
}

const thumbs = new Map();
function rocketThumb(id, paint, locked) {
  const k = `${id}/${paint}/${locked}`;
  if (!thumbs.has(k)) {
    const full = buildRocket(id, PALETTES.day, paint).full;
    thumbs.set(k, (locked ? silhouette(full) : full).canvas.toDataURL());
  }
  return thumbs.get(k);
}

/** One choice in a hangar row. Locked ones show what unlocks them and shake when tapped. */
function pickTile(img, label, { sel, locked, dim, onPick }) {
  const b = document.createElement('button');
  b.className = 'pick' + (sel ? ' sel' : '') + (locked ? ' locked' : '') + (dim ? ' dim' : '');
  b.innerHTML = '<img alt=""><span></span>';
  b.querySelector('img').src = img;
  b.querySelector('span').textContent = label.toUpperCase();
  b.onclick = () => {
    if (locked) {
      sfx.del();
      b.classList.remove('nope');
      void b.offsetWidth;
      b.classList.add('nope');
      return;
    }
    if (sel) return;
    sfx.correct();
    onPick();
    renderHangar();
  };
  return b;
}

function renderHangar() {
  const p = store.getPlayer(selectedPlayer);
  $('h-player').innerHTML = `<img alt="" src="${p ? avatarURL(p.color, 1, p.look) : guestURL()}"><span></span>`;
  $('h-player').querySelector('span').textContent = (p ? p.name : 'Guest').toUpperCase();
  const c = career(), lk = look();

  // Rank
  const { RANKS } = hangar;
  const ri = hangar.rankIndex(c), need = hangar.toNextRank(c);
  const rank = $('h-rank');
  rank.innerHTML = '<div class="k">RANK</div><img alt=""><b></b><span></span>';
  const insignia = rankURL(ri, RANKS.length - 1);
  if (insignia) rank.querySelector('img').src = insignia;
  else rank.querySelector('img').remove();
  rank.querySelector('b').textContent = RANKS[ri].name.toUpperCase();
  rank.querySelector('span').textContent = need
    ? `${need} more right answer${need > 1 ? 's' : ''} to become ${RANKS[ri + 1].name}.`
    : 'The highest rank there is!';

  // Rocket designs, paint jobs (shown on the chosen design) and trails
  $('h-rockets').replaceChildren(...ROCKETS.map((r) => {
    const locked = !isUnlocked(r);
    return pickTile(rocketThumb(r.id, lk.paint, locked), locked ? placeName(r.unlock) : r.name, { sel: r.id === lk.rocket, locked, onPick: () => choose({ rocket: r.id }) });
  }));
  $('h-paints').replaceChildren(...PAINTS.map((pt) => {
    const locked = !hangar.paintUnlocked(c, pt);
    return pickTile(rocketThumb(lk.rocket, pt.id, false), locked ? RANKS[pt.rank].name : pt.name, { sel: pt.id === lk.paint, locked, dim: true, onPick: () => choose({ paint: pt.id }) });
  }));
  $('h-trails').replaceChildren(...TRAILS.map((t) => {
    const locked = !hangar.trailUnlocked(c, t);
    return pickTile(trailIconURL(t.id), locked ? `${t.streak} in a row` : t.name, { sel: t.id === lk.trail, locked, dim: true, onPick: () => choose({ trail: t.id }) });
  }));
  // Picking a soundtrack switches the music at once, so it can be heard before leaving the hangar.
  $('h-sounds').replaceChildren(...SOUNDTRACKS.map((s) => {
    const locked = !hangar.soundtrackUnlocked(c, s);
    return pickTile(soundIconURL(s.id), locked ? `${s.patches} patches` : s.name, { sel: s.id === lk.soundtrack, locked, dim: true, onPick: () => { choose({ soundtrack: s.id }); applySoundtrack(); } });
  }));

  // Mission patches
  const tiers = hangar.PATCH_TIERS;
  $('h-patch-title').textContent = `MISSION PATCHES ${hangar.patchCount(c)}/${LEVELS.length * tiers.length}`;
  $('h-patches').replaceChildren(...LEVELS.map((lv) => {
    const tier = hangar.patchTier(c, lv.id);
    const row = document.createElement('div');
    row.className = 'prow';
    row.innerHTML = '<div class="pimgs"></div><div><b></b><span></span></div>';
    tiers.forEach((t, i) => {
      const img = Object.assign(new Image(), { src: patchURL(lv.icon, i, i > tier), alt: i > tier ? '' : `${t.name} patch` });
      row.querySelector('.pimgs').appendChild(img);
    });
    row.querySelector('b').textContent = lv.name.toUpperCase();
    row.querySelector('span').textContent = tier >= tiers.length - 1
      ? 'All three patches!'
      : `Next: ${hangar.patchHint(tier + 1)} for the ${tiers[tier + 1].name.toLowerCase()} patch.`;
    return row;
  }));

  applySoundtrack();
  showHomeRocket(lk.rocket);
  if (stopHangarShow) stopHangarShow();
  stopHangarShow = showcase($('h-canvas'), lk);
}

$('btn-hangar-back').onclick = () => { sfx.key(); goHome(); };

// ------------------------------------------------------------------ progress

function openProgress() {
  const p = store.getPlayer(selectedPlayer);
  if (!p) return;
  sfx.key();
  show('progress');
  $('p-player').innerHTML = `<img alt="" src="${avatarURL(p.color, 1, p.look)}"><span></span>`;
  $('p-player').querySelector('span').textContent = p.name.toUpperCase();
  const recs = store.records(p.id);
  const body = $('p-body');
  chartObserver.disconnect();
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
  const c = career(p.id);
  const tiles = [
    ['RANK', hangar.RANKS[hangar.rankIndex(c)].name],
    ['BEST STREAK', c.bestStreak],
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
  const typeOrder = Object.keys(TYPES).filter((t) => per[t]);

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
    <div class="chart-frame"><canvas id="p-chart"></canvas></div>`;
  [...body.querySelectorAll('.tiles .v')].forEach((el, i) => { el.textContent = String(tiles[i][1]).toUpperCase(); });
  [...body.querySelectorAll('.mn')].forEach((el, i) => { el.textContent = missions[i].lv.name; });
  body.appendChild(spotterLog(p));
  body.appendChild(logbook(p));
  body.appendChild(removeBtn(p));
  chartRecords = recs.slice(-20);
  chartObserver.observe($('p-chart').parentElement);
  refreshChart();
}

function removeBtn(p) {
  const b = document.createElement('button');
  b.className = 'btn small danger';
  b.textContent = 'REMOVE ' + p.name.toUpperCase();
  b.onclick = () => deletePlayer(p);
  return b;
}

/** Ask, then remove a player with all their scores and go home. Returns true if they were removed. */
function deletePlayer(p) {
  if (!confirm(`Remove ${p.name} and all their scores? This can't be undone.`)) return false;
  if (p.board && p.boardKey) store.forgetLater(p.boardKey);
  store.removePlayer(p.id);
  board.sync();
  selectedPlayer = 'guest';
  goHome();
  return true;
}

let chartRecords = [];
const chartObserver = new ResizeObserver(refreshChart);
function refreshChart() {
  const cv = $('p-chart');
  if (view !== 'progress' || !cv) return;
  const bounds = cv.parentElement.getBoundingClientRect();
  const { width: W, height: H } = surfaceSize(bounds, pixelSize);
  cv.width = W;
  cv.height = H;
  const recs = chartRecords;
  const c = cv.getContext('2d');
  const styles = getComputedStyle(document.documentElement);
  const max = Math.max(...recs.map((x) => x.score), 10);
  const n = recs.length;
  const bw = Math.max(2, Math.floor((W - 8) / Math.max(n, 8)) - 2);
  const colors = ['#7fe0a0', '#c8ec6a', '#ffe066', '#ffa84a', '#ff6a6a', '#c88aff']; // the .d0–.d5 badge colours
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

$('version').textContent = `VERSION ${VERSION}`;

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ------------------------------------------------------------------ loop

// Add ?debug to the address to reach the running game from the browser's console (window.calcunaut.game)
if (new URLSearchParams(location.search).has('debug')) window.calcunaut = { get game() { return game; }, scene };

let last = performance.now();
let fullStoryStage = false;
function frame(t) {
  // A monitor change can alter pixel density without sending a layout resize.
  if (displayRatio !== (window.devicePixelRatio || 1)) fitStage();
  const dt = Math.min(0.1, (t - last) / 1000);
  last = t;
  if (scene.padBack) {
    if (game && view === 'game') {
      game.update(dt);
      const state = game.view();
      const timeSkip = state.phase === 'later';
      $('app').classList.toggle('time-skip', timeSkip);
      const fullStage = timeSkip || $('app').classList.contains('cinematic');
      if ($('dialogue-pause').hidden === fullStage) $('dialogue-pause').hidden = !fullStage;
      if (fullStoryStage !== fullStage) {
        fullStoryStage = fullStage;
        fitStage();
        if (!fullStage) fitQuestion();
      }
      if (state.story) {
        updateDialogue(state.story);
        state.story.externalCaption = true;
      }
      scene.render(t, state);
      updateStatus();
    } else {
      if (fullStoryStage) { fullStoryStage = false; fitStage(); }
      scene.render(t, { phase: 'home', boosters: [false, false, false, false, false], rocket: view === 'home' ? homeInfo : null, hangarNew: view === 'home' && hangarNew });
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

$('btn-progress').innerHTML = glyphSVG('progress');
$('btn-sky').onclick = () => {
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
document.fonts?.ready.then(placeTrivia); // the fact's height depends on its font
requestAnimationFrame(frame);
board.sync();
feedback.sync();

// Handy for debugging in the console
window.calcunaut = { scene, get game() { return game; }, countdownSeconds, handleMilestone, showHomeRocket };
