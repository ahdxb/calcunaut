// Chiptune sound effects and music synthesised with WebAudio (no audio files needed).

import { TRACKS } from './music.js';
import { trackDef, resolveTrack } from './soundtracks.js';

let ctx = null;
let master = null;
let muted = false;
let rumble = null;

/**
 * Start (or wake) the audio. Call it from a tap or key press: iPads only allow
 * sound to start inside one, and may leave it "suspended" or "interrupted"
 * (after a phone call, switching apps, locking the screen) until the next tap.
 */
export function initAudio() {
  // Play like a game, not a ringtone: keep sounding when the iPad's silent mode is on (iPadOS 17+).
  try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch { /* not supported */ }
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.35;
    master.connect(ctx.destination);
    try { initMusic(); } catch (e) { console.error('Music could not start', e); }
  }
  if (ctx.state !== 'running') {
    ctx.resume().catch(() => {});
    // Older iPads only unlock audio once something actually plays during the tap.
    const b = ctx.createBufferSource();
    b.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    b.connect(ctx.destination);
    b.start(0);
  }
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.35;
  refreshMusic();
}

function tone(freq, start, dur, { type = 'square', vol = 0.3, slide = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + start;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise(start, dur, { vol = 0.3, freq = 800, q = 0.7, sweepTo = null } = {}) {
  if (!ctx) return null;
  const t0 = ctx.currentTime + start;
  const len = Math.ceil(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, t0);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
  return { src, g };
}

export const sfx = {
  key() { tone(880, 0, 0.04, { vol: 0.12 }); },
  del() { tone(330, 0, 0.05, { vol: 0.12 }); },
  correct() { tone(660, 0, 0.08, { vol: 0.2 }); tone(990, 0.07, 0.12, { vol: 0.2 }); },
  wrong() { tone(160, 0, 0.25, { type: 'sawtooth', vol: 0.18, slide: -60 }); },
  tick() { tone(1200, 0, 0.05, { vol: 0.12 }); },
  tickUrgent() { tone(1500, 0, 0.08, { vol: 0.2 }); tone(1500, 0.12, 0.05, { vol: 0.12 }); },
  // An engine lighting on the pad, in each design's own voice (FIRES.snd in rockets.js)
  ignite(kind = 'classic') {
    if (kind === 'bubble') { // blub
      tone(300, 0, 0.12, { type: 'triangle', vol: 0.26, slide: 700 });
      tone(460, 0.09, 0.1, { type: 'triangle', vol: 0.2, slide: 600 });
      noise(0, 0.15, { vol: 0.1, freq: 3000 });
    } else if (kind === 'tin') { // put-put
      [0, 0.1].forEach((s, i) => { noise(s, 0.05, { vol: 0.3, freq: 1800 }); tone(i ? 190 : 140, s, 0.07, { vol: 0.14, slide: -60 }); });
    } else if (kind === 'odyssey') { // a rising hum as the engine charges
      tone(90, 0, 0.55, { type: 'sine', vol: 0.2, slide: 260 });
      tone(360, 0.15, 0.4, { type: 'triangle', vol: 0.1, slide: 200 });
      noise(0, 0.25, { vol: 0.15, freq: 2500, sweepTo: 900 });
    } else if (kind === 'kraken') { // a deep blorp, like something large breathing out
      tone(110, 0, 0.45, { type: 'sine', vol: 0.24, slide: 190 });
      tone(320, 0.1, 0.3, { type: 'triangle', vol: 0.12, slide: -160 });
      noise(0, 0.3, { vol: 0.16, freq: 900, sweepTo: 300 });
    } else if (kind === 'prism') { // a glassy chime rising as the crystal charges
      [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, i * 0.07, 0.3, { vol: 0.1 }));
      noise(0, 0.25, { vol: 0.08, freq: 5000, sweepTo: 8000 });
    } else if (kind === 'starship') { // a huge, slow rumble
      noise(0, 0.8, { vol: 0.55, freq: 380, sweepTo: 90 });
      tone(45, 0, 0.8, { type: 'sawtooth', vol: 0.2, slide: -8 });
      noise(0.2, 0.4, { vol: 0.2, freq: 1800, sweepTo: 200 });
    } else if (kind === 'shuttle') { // a crackling roar, as the boosters catch
      noise(0, 0.55, { vol: 0.5, freq: 700, sweepTo: 140 });
      tone(62, 0, 0.5, { type: 'sawtooth', vol: 0.16, slide: -12 });
      [0.08, 0.17, 0.26, 0.38].forEach((t) => noise(t, 0.06, { vol: 0.22, freq: 3200, sweepTo: 600 }));
    } else if (kind === 'heavy') { // a low roar
      noise(0, 0.6, { vol: 0.5, freq: 500, sweepTo: 120 });
      tone(70, 0, 0.5, { type: 'sawtooth', vol: 0.16, slide: -20 });
    } else if (kind === 'nova') { // charging up
      tone(240, 0, 0.35, { type: 'sine', vol: 0.18, slide: 1100 });
      noise(0.05, 0.25, { vol: 0.12, freq: 3000, sweepTo: 6000 });
    } else if (kind === 'checker') { // a rising atomic hum
      tone(110, 0, 0.55, { type: 'sine', vol: 0.2, slide: 320 });
      tone(480, 0.12, 0.35, { type: 'triangle', vol: 0.1, slide: 240 });
      noise(0, 0.3, { vol: 0.2, freq: 1200, sweepTo: 400 });
    } else if (kind === 'apollo') { // deep rumble and crackle
      noise(0, 0.5, { vol: 0.45, freq: 900, sweepTo: 150 });
      tone(55, 0, 0.5, { type: 'sawtooth', vol: 0.18, slide: -10 });
      noise(0.12, 0.2, { vol: 0.2, freq: 2500, sweepTo: 300 });
    } else {
      noise(0, 0.35, { vol: 0.35, freq: 2000, sweepTo: 300 });
      tone(220, 0, 0.2, { vol: 0.12, slide: 200 });
    }
  },
  boosterOff() { tone(400, 0, 0.3, { type: 'triangle', vol: 0.2, slide: -300 }); noise(0, 0.2, { vol: 0.15, freq: 600 }); },
  liftoff(kind = 'classic') {
    if (kind === 'starship') { noise(0, 3.4, { vol: 0.65, freq: 140, sweepTo: 700 }); tone(48, 0, 3, { type: 'sawtooth', vol: 0.12, slide: 40 }); }
    else if (kind === 'odyssey') { noise(0, 3, { vol: 0.3, freq: 600, sweepTo: 2600 }); tone(80, 0, 2.8, { type: 'sine', vol: 0.14, slide: 600 }); }
    else if (kind === 'kraken') { noise(0, 3, { vol: 0.35, freq: 300, sweepTo: 900 }); for (let i = 0; i < 8; i++) tone(110, i * 0.36, 0.26, { type: 'sine', vol: 0.14, slide: 120 }); }
    else if (kind === 'prism') { noise(0, 3, { vol: 0.2, freq: 2000, sweepTo: 6000 }); tone(300, 0, 2.8, { type: 'sine', vol: 0.1, slide: 1500 }); for (let i = 0; i < 9; i++) tone(1600 + (i % 4) * 330, 0.3 + i * 0.28, 0.1, { vol: 0.07, slide: -500 }); }
    else if (kind === 'shuttle') { noise(0, 3.3, { vol: 0.62, freq: 220, sweepTo: 1000 }); for (let i = 0; i < 14; i++) noise(i * 0.2, 0.05, { vol: 0.12, freq: 3000, sweepTo: 500 }); }
    else if (kind === 'heavy') noise(0, 3.2, { vol: 0.6, freq: 200, sweepTo: 900 });
    else if (kind === 'apollo') noise(0, 3.2, { vol: 0.6, freq: 160, sweepTo: 800 });
    else if (kind === 'checker') { noise(0, 3, { vol: 0.4, freq: 350, sweepTo: 1400 }); tone(90, 0, 2.8, { type: 'sine', vol: 0.14, slide: 500 }); }
    else if (kind === 'nova') { noise(0, 3, { vol: 0.25, freq: 1500, sweepTo: 4500 }); tone(200, 0, 2.6, { type: 'sine', vol: 0.12, slide: 1400 }); }
    else if (kind === 'bubble') { noise(0, 3, { vol: 0.3, freq: 500, sweepTo: 1500 }); [0.2, 0.5, 0.9, 1.3, 1.8].forEach((s, i) => tone(400 + i * 90, s, 0.1, { type: 'triangle', vol: 0.12, slide: 500 })); }
    else if (kind === 'tin') { noise(0, 3, { vol: 0.35, freq: 400, sweepTo: 1000 }); for (let i = 0; i < 12; i++) tone(150 + (i % 2) * 40, i * 0.22, 0.05, { vol: 0.12, slide: -40 }); }
    else noise(0, 3, { vol: 0.5, freq: 300, sweepTo: 1200 });
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4 + i * 0.12, 0.25, { vol: 0.16 }));
  },
  separation() { duck(0.3, 0.8); noise(0, 0.25, { vol: 0.4, freq: 3000, sweepTo: 200 }); tone(300, 0.05, 0.4, { type: 'triangle', vol: 0.2, slide: -200 }); },
  // Separation sounds for the other staging styles, timed to match the scene (2.6 s of separation)
  sepPop() {
    duck(0.3, 1.4);
    noise(0, 0.15, { vol: 0.25, freq: 2500, sweepTo: 400 });
    [0.83, 1.09].forEach((s) => { tone(420, s, 0.1, { type: 'triangle', vol: 0.28, slide: 1100 }); noise(s, 0.05, { vol: 0.25, freq: 6000 }); });
  },
  sepSpring() {
    duck(0.3, 1);
    noise(0, 0.08, { vol: 0.3, freq: 4000 });
    tone(160, 0, 0.22, { type: 'triangle', vol: 0.26, slide: 340 });
    tone(520, 0.18, 0.4, { type: 'triangle', vol: 0.2, slide: -360 });
  },
  sepChute() {
    duck(0.3, 1.4);
    noise(0, 0.25, { vol: 0.4, freq: 3000, sweepTo: 200 });
    noise(0.98, 0.35, { vol: 0.28, freq: 700, sweepTo: 150 });
  },
  sepOff() { // the side engines cut out: a short hiss and a falling note
    duck(0.3, 1);
    noise(0, 0.3, { vol: 0.3, freq: 2500, sweepTo: 300 });
    tone(420, 0, 0.45, { type: 'triangle', vol: 0.18, slide: -260 });
  },
  // Timed to the Sentinel's 3.6 s: the pods let go like any boosters, servos whirr as they ride up, the shell's latches let go
  // with a big clank and it falls away, the nose opens, the fists punch out with a clank each, and a fanfare as the robot
  // stands revealed
  sepUnfold() {
    duck(0.3, 3.4);
    noise(0, 0.25, { vol: 0.35, freq: 3000, sweepTo: 200 });
    tone(300, 0.05, 0.3, { type: 'triangle', vol: 0.16, slide: -200 });
    tone(110, 0.3, 0.7, { type: 'sawtooth', vol: 0.07, slide: 240 });
    tone(150, 1.3, 0.8, { type: 'sawtooth', vol: 0.07, slide: 320 });
    noise(0.98, 0.5, { vol: 0.32, freq: 2200, sweepTo: 300 }); // the shell tumbling off
    [0.98, 1.42, 2.06].forEach((s, i) => {
      noise(s, 0.08, { vol: 0.36, freq: 1200 + i * 500 });
      tone(95 + i * 25, s, 0.14, { type: 'square', vol: 0.18, slide: -35 });
    });
    [[220, 0], [277, 0.08], [330, 0.16], [440, 0.24], [554, 0.24]].forEach(([f, s]) => tone(f, 2.66 + s, f > 400 ? 0.7 : 0.3, { type: 'square', vol: 0.11 }));
    noise(2.66, 0.3, { vol: 0.2, freq: 5000, sweepTo: 900 });
  },
  sepDrones() {
    duck(0.3, 1.2);
    noise(0, 0.9, { vol: 0.28, freq: 400, sweepTo: 4000 });
    tone(300, 0, 0.8, { type: 'triangle', vol: 0.12, slide: 900 });
  },
  sepSwim() { // the arms let go with a push of water, then a swish and a second swish
    duck(0.3, 1.4);
    noise(0, 0.5, { vol: 0.3, freq: 600, sweepTo: 200 });
    tone(200, 0, 0.5, { type: 'sine', vol: 0.2, slide: 500 });
    tone(260, 0.25, 0.5, { type: 'sine', vol: 0.14, slide: 400 });
  },
  sepShatter() { // a buzz as the shards shake, then two bursts of glass (inner shards, then outer)
    duck(0.3, 1.3);
    tone(900, 0, 0.75, { type: 'square', vol: 0.05, slide: 250 });
    [0.78, 1.09].forEach((s) => {
      noise(s, 0.14, { vol: 0.25, freq: 7000, sweepTo: 2000 });
      for (let j = 0; j < 6; j++) tone(2000 + j * 300, s + j * 0.03, 0.14, { vol: 0.09, slide: -800 });
    });
  },
  towerOff() { noise(0, 0.5, { vol: 0.25, freq: 2500, sweepTo: 400 }); tone(600, 0, 0.3, { type: 'triangle', vol: 0.1, slide: 400 }); },
  milestone() { duck(0.3, 0.9); [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.1, 0.18, { vol: 0.18 })); },
  deflect() { tone(1800, 0, 0.15, { type: 'triangle', vol: 0.18, slide: -1200 }); noise(0, 0.12, { vol: 0.15, freq: 4000 }); },
  alarm() { tone(880, 0, 0.12, { vol: 0.14 }); tone(660, 0.14, 0.12, { vol: 0.14 }); },
  explosion() { duck(0.2, 1.5); noise(0, 1.4, { vol: 0.7, freq: 1200, sweepTo: 60 }); tone(90, 0, 0.6, { type: 'sawtooth', vol: 0.25, slide: -50 }); },
  abort() { tone(440, 0, 0.3, { vol: 0.16, slide: -200 }); tone(330, 0.3, 0.5, { vol: 0.16, slide: -200 }); },
  unlock() { duck(0.25, 1.6); [523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, i * 0.09, i === 7 ? 0.4 : 0.15, { vol: 0.18 })); },
  sleighBells() { [0, 0.09, 0.18, 0.36, 0.45, 0.54].forEach((s, i) => tone(i % 2 ? 2350 : 1980, s, 0.05, { type: 'triangle', vol: 0.07 })); },
  ufo() { [0, 0.16, 0.32, 0.48].forEach((s, i) => tone(i % 2 ? 900 : 640, s, 0.16, { type: 'triangle', vol: 0.1, slide: i % 2 ? -260 : 260 })); },
  spotted() { [1047, 1319].forEach((f, i) => tone(f, i * 0.07, 0.1, { type: 'triangle', vol: 0.14 })); },
  // Time stops: a charge is earned, time freezes (a falling hum), time restarts (a rising whoosh)
  stopReady() { [784, 1175, 1568].forEach((f, i) => tone(f, i * 0.07, 0.16, { type: 'triangle', vol: 0.16 })); },
  stopOn() {
    duck(0.25, 1.2);
    tone(900, 0, 0.5, { type: 'sine', vol: 0.22, slide: -760 });
    tone(450, 0.05, 0.6, { type: 'triangle', vol: 0.1, slide: -380 });
    noise(0, 0.35, { vol: 0.2, freq: 5000, sweepTo: 200 });
  },
  stopOff() {
    tone(140, 0, 0.35, { type: 'sine', vol: 0.2, slide: 700 });
    noise(0, 0.3, { vol: 0.18, freq: 300, sweepTo: 5000 });
  },
  start() { [392, 523, 659].forEach((f, i) => tone(f, i * 0.08, 0.12, { vol: 0.15 })); },
};

/** Continuous engine rumble while flying. level 0..1 (0 stops it). */
export function engine(level) {
  if (!ctx) return;
  if (level <= 0) {
    if (rumble) {
      rumble.g.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      const r = rumble;
      setTimeout(() => { try { r.src.stop(); } catch { /* already stopped */ } }, 800);
      rumble = null;
    }
    return;
  }
  if (!rumble) {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = last * 6; }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(g).connect(master);
    src.start();
    rumble = { src, g };
  }
  rumble.g.gain.setTargetAtTime(0.25 * level, ctx.currentTime, 0.15);
}

// ------------------------------------------------------------------ music
//
// A tiny step sequencer: tracks (js/music.js) are loops of 16th-note steps,
// optionally split into sections that play in a (partly random) order.
// Notes are scheduled slightly ahead on the audio clock, so timing stays tight
// even when the page's frame rate stutters.

const MUSIC_VOL = 0.8;
const LOOKAHEAD = 0.15; // seconds of music scheduled in advance
let musicOn = true;
let musicBus = null; // on/off volume
let duckBus = null; // briefly lowered under big sound effects
let noiseBuf = null;
let waves = {};
let wanted = null; // track the game wants right now (a default track name; the soundtrack picks its version)
let soundtrack = 'chip'; // the soundtrack the player chose (js/soundtracks.js)
let current = null; // track actually playing
let timer = null;

function initMusic() {
  duckBus = ctx.createGain();
  musicBus = ctx.createGain();
  musicBus.gain.value = musicOn ? MUSIC_VOL : 0;
  duckBus.connect(musicBus).connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  waves = { pulse12: pulseWave(0.125), pulse25: pulseWave(0.25) };
  refreshMusic();
}

/** NES-style pulse wave with the given duty cycle. */
function pulseWave(duty) {
  const n = 32;
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  for (let k = 1; k < n; k++) {
    re[k] = Math.sin(2 * Math.PI * k * duty) / (k * Math.PI);
    im[k] = (1 - Math.cos(2 * Math.PI * k * duty)) / (k * Math.PI);
  }
  return ctx.createPeriodicWave(re, im);
}

/** Switch the soundtrack to a track from js/music.js, or null for silence. */
export function playMusic(name) {
  wanted = name && TRACKS[name] ? name : null;
  refreshMusic();
}

/** Switch to another soundtrack (an id from SOUNDTRACKS); the music changes over straight away. */
export function setSoundtrack(id) {
  if (id === soundtrack) return;
  soundtrack = id;
  refreshMusic();
}

export function setMusicOn(on) {
  musicOn = on;
  if (musicBus) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.05);
  refreshMusic();
}

/** Lower the music for a moment so a sound effect stands out. */
function duck(level, secs) {
  if (!duckBus) return;
  const g = duckBus.gain;
  const t = ctx.currentTime;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(level, t, 0.03);
  g.setTargetAtTime(1, t + secs, 0.4);
}

function refreshMusic() {
  if (!ctx || !duckBus) return;
  const name = musicOn && !muted && wanted ? resolveTrack(wanted, soundtrack) : null;
  if (current?.name === name) return;
  if (current) stopTrack(current);
  current = name ? startTrack(name) : null;
  if (current && !timer) timer = setInterval(pump, 25);
  if (!current && timer) { clearInterval(timer); timer = null; }
}

function startTrack(name) {
  const def = trackDef(name);
  const out = ctx.createGain();
  out.connect(duckBus);
  let echo = null;
  if (def.echo) {
    const delay = ctx.createDelay(2);
    const fb = ctx.createGain();
    const wet = ctx.createGain();
    delay.delayTime.value = def.echo.steps * stepSecs(def);
    fb.gain.value = def.echo.feedback;
    wet.gain.value = def.echo.mix;
    out.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(duckBus);
    echo = [delay, fb, wet];
  }
  // A track is either one loop of parts, or named sections played in the
  // order of its form (an entry that is a list picks one of them at random).
  const sections = {};
  for (const [key, parts] of Object.entries(def.sections || { main: def.parts })) {
    const parsed = parts.map(parsePart);
    sections[key] = { parts: parsed, length: Math.max(...parsed.map((x) => x.length)), fx: [] };
  }
  const tr = { name, def, out, echo, sections, form: def.form || ['main'], formIdx: -1, step: 0, next: ctx.currentTime + 0.05 };
  nextSection(tr);
  return tr;
}

function nextSection(tr) {
  tr.formIdx = (tr.formIdx + 1) % tr.form.length;
  const entry = tr.form[tr.formIdx];
  const key = Array.isArray(entry) ? entry[Math.floor(Math.random() * entry.length)] : entry;
  const next = tr.sections[key];
  if (next !== tr.section) {
    if (tr.section) retire(tr.section);
    // Filters and distortion are only built for the section that is playing
    for (const p of next.parts) if ((p.lp || p.drive || p.pump) && !p.bus) p.bus = makeBus(p, tr.out, next.fx);
  }
  tr.section = next;
  tr.step = 0;
}

/** Take down a finished section's filter and distortion nodes once its last notes have died away. */
function retire(sec) {
  const nodes = sec.fx;
  sec.fx = [];
  for (const p of sec.parts) p.bus = p.busLevel = null;
  setTimeout(() => nodes.forEach((n) => n.disconnect()), 4000);
}

function stopTrack(tr) {
  tr.out.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
  setTimeout(() => {
    tr.out.disconnect();
    tr.echo?.forEach((n) => n.disconnect());
    Object.values(tr.sections).forEach((sec) => sec.fx.forEach((n) => n.disconnect()));
  }, 3000);
}

function stepSecs(def) {
  return 60 / def.bpm / 4;
}

function pump() {
  const tr = current;
  if (!tr) return;
  const now = ctx.currentTime;
  // After a long stall (e.g. a throttled background tab) skip ahead instead of
  // playing every missed note at once.
  if (tr.next < now - 0.1) tr.next = now + 0.02;
  const dt = stepSecs(tr.def);
  while (tr.next < now + LOOKAHEAD) {
    // Swing: the off-beat 16ths come a little late
    const at = tr.next + (tr.step % 2 ? (tr.def.swing || 0) * dt : 0);
    for (const p of tr.section.parts) {
      if (p.pump && p.busLevel && tr.step % 4 === 0) pumpPart(p, at);
      const ev = p.events[tr.step % p.length];
      if (ev) playEvent(tr, p, ev, at, dt);
    }
    tr.next += dt;
    if (++tr.step >= tr.section.length) nextSection(tr);
  }
}

/** Sidechain pump: a part with `pump` (0 to 1) dips on every beat and swells back, the way a kick ducks a pad. */
function pumpPart(p, t) {
  const g = p.busLevel.gain;
  const v = p.vol ?? 0.1;
  g.setValueAtTime(v * (1 - p.pump), t);
  g.setTargetAtTime(v, t + 0.03, 0.1);
}

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function noteFreq(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`Bad note: ${name}`);
  const semis = NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
  return 440 * 2 ** ((semis - 69) / 12);
}

/**
 * Turns "E5 - - - . . G5 -" into step events. "." is a rest, "-" holds the
 * previous note, anything else is a note name (or a drum letter: k s g h o c t T x).
 * Notes joined with + ("C4+E4+G4") sound together as a chord.
 */
function parsePart(part) {
  const toks = part.seq.trim().split(/\s+/);
  const events = new Array(toks.length).fill(null);
  toks.forEach((t, i) => {
    if (t === '.' || t === '-') return;
    let len = 1;
    while (toks[i + len] === '-') len++;
    events[i] = part.drums ? { drum: t } : { freqs: t.split('+').map(noteFreq), len };
  });
  return { ...part, events, length: toks.length };
}

const curves = new Map();
/** Soft clipping for a guitar-ish crunch: the larger the drive, the harder it squashes. */
function driveCurve(k) {
  if (!curves.has(k)) {
    const c = new Float32Array(1024);
    for (let i = 0; i < c.length; i++) c[i] = Math.tanh((k * (i / 511.5 - 1))) / Math.tanh(k);
    curves.set(k, c);
  }
  return curves.get(k);
}

/**
 * A part with a filter (lp = cutoff in Hz) and/or distortion (drive) sends its notes through one shared
 * chain; its notes then play at full level and the chain sets the part's volume.
 */
function makeBus(part, out, fx) {
  const input = ctx.createGain();
  let node = input;
  if (part.drive) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = driveCurve(part.drive);
    node.connect(shaper);
    node = shaper;
    fx.push(shaper);
  }
  if (part.lp) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = part.lp;
    f.Q.value = part.q ?? 0.7;
    node.connect(f);
    node = f;
    fx.push(f);
  }
  const level = ctx.createGain();
  level.gain.value = part.vol ?? 0.1;
  node.connect(level).connect(out);
  fx.push(input, level);
  part.busLevel = level;
  return input;
}

function playEvent(tr, part, ev, t, dt) {
  const vol = part.vol ?? 0.1;
  if (ev.drum) { drum(tr.out, ev.drum, t, vol); return; }
  const dur = ev.len * dt * (part.gate ?? 0.9);
  const attack = part.attack ?? 0.006;
  const release = part.release ?? 0.025;
  const amp = part.bus ? 1 : vol;
  const g = ctx.createGain();
  const sustain = part.sustain ?? 0.7;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(amp, t + attack);
  g.gain.setTargetAtTime(amp * sustain, t + attack, part.decay ?? 0.08);
  g.gain.setTargetAtTime(0, t + dur, release);
  g.connect(part.bus || tr.out);
  const stopAt = t + dur + Math.max(0.2, release * 6);
  // Gentle vibrato on long notes
  let lfo = null;
  if (part.vibrato && dur > 0.35) {
    lfo = ctx.createOscillator();
    lfo.frequency.value = 5.5;
    lfo.start(t);
    lfo.stop(stopAt);
  }
  // unison: each note is doubled, one copy a little sharp and one a little flat, for a wider, string-like sound
  for (const freq of ev.freqs) {
    for (const cents of part.unison ? [-part.unison, part.unison] : [0]) {
      const o = ctx.createOscillator();
      if (waves[part.wave]) o.setPeriodicWave(waves[part.wave]);
      else o.type = part.wave || 'square';
      o.frequency.setValueAtTime(freq, t);
      if (cents) o.detune.value = cents;
      if (lfo) {
        const depth = ctx.createGain();
        depth.gain.setValueAtTime(0, t);
        depth.gain.linearRampToValueAtTime(freq * part.vibrato, t + 0.3);
        lfo.connect(depth).connect(o.frequency);
      }
      o.connect(g);
      o.start(t);
      o.stop(stopAt);
    }
  }
}

/** Pitched drums: a sine that falls from `from` to `to` Hz. */
const SWEEPS = {
  k: { from: 150, to: 45, sweep: 0.12, len: 0.18, vol: 1 },
  t: { from: 210, to: 110, sweep: 0.14, len: 0.28, vol: 0.9 }, // tom
  T: { from: 110, to: 55, sweep: 0.2, len: 0.5, vol: 1.1 }, // low tom / timpani
};

function drum(out, kind, t, vol) {
  const sw = SWEEPS[kind];
  if (sw) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(sw.from, t);
    o.frequency.exponentialRampToValueAtTime(sw.to, t + sw.sweep);
    g.gain.setValueAtTime(vol * sw.vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + sw.len);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + sw.len + 0.02);
    return;
  }
  const spec = {
    s: { type: 'bandpass', freq: 1800, len: 0.14, vol: 0.7 },
    h: { type: 'highpass', freq: 7000, len: 0.035, vol: 0.35 },
    o: { type: 'highpass', freq: 6000, len: 0.16, vol: 0.3 },
    c: { type: 'bandpass', freq: 1400, len: 0.16, vol: 0.8, clap: true },
    g: { type: 'bandpass', freq: 2000, len: 0.32, vol: 0.75, gated: true }, // 80s gated-reverb snare
    x: { type: 'highpass', freq: 5000, len: 0.8, vol: 0.4 }, // crash cymbal
  }[kind];
  if (!spec) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = spec.type;
  f.frequency.value = spec.freq;
  const g = ctx.createGain();
  const peak = vol * spec.vol;
  if (spec.clap) {
    // Three quick slaps and then the tail
    for (const d of [0, 0.012, 0.024]) {
      g.gain.setValueAtTime(peak, t + d);
      g.gain.exponentialRampToValueAtTime(peak * 0.25, t + d + 0.011);
    }
    g.gain.setValueAtTime(peak, t + 0.036);
  } else if (spec.gated) {
    // The reverb tail hangs on and is then cut off short
    g.gain.setValueAtTime(peak, t);
    g.gain.linearRampToValueAtTime(peak * 0.5, t + spec.len - 0.04);
  } else {
    g.gain.setValueAtTime(peak, t);
  }
  g.gain.exponentialRampToValueAtTime(0.001, t + spec.len);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * Math.min(0.5, 0.95 - spec.len), spec.len + 0.02);
  if (kind === 's' || kind === 'g') {
    // A little tonal body under the snare noise
    const body = kind === 'g' ? 0.14 : 0.1;
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    og.gain.setValueAtTime(vol * 0.5, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + body);
    o.connect(og).connect(out);
    o.start(t);
    o.stop(t + body + 0.02);
  }
}

// Silence everything while the app is in the background, pick up on return.
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend().catch(() => {});
  else ctx.resume().catch(() => {});
});
