// Chiptune sound effects synthesised with WebAudio (no audio files needed).

let ctx = null;
let master = null;
let muted = false;
let rumble = null;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.35;
  master.connect(ctx.destination);
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.35;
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
  ignite() { noise(0, 0.35, { vol: 0.35, freq: 2000, sweepTo: 300 }); tone(220, 0, 0.2, { vol: 0.12, slide: 200 }); },
  boosterOff() { tone(400, 0, 0.3, { type: 'triangle', vol: 0.2, slide: -300 }); noise(0, 0.2, { vol: 0.15, freq: 600 }); },
  liftoff() {
    noise(0, 3, { vol: 0.5, freq: 300, sweepTo: 1200 });
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4 + i * 0.12, 0.25, { vol: 0.16 }));
  },
  separation() { noise(0, 0.25, { vol: 0.4, freq: 3000, sweepTo: 200 }); tone(300, 0.05, 0.4, { type: 'triangle', vol: 0.2, slide: -200 }); },
  milestone() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.1, 0.18, { vol: 0.18 })); },
  deflect() { tone(1800, 0, 0.15, { type: 'triangle', vol: 0.18, slide: -1200 }); noise(0, 0.12, { vol: 0.15, freq: 4000 }); },
  alarm() { tone(880, 0, 0.12, { vol: 0.14 }); tone(660, 0.14, 0.12, { vol: 0.14 }); },
  explosion() { noise(0, 1.4, { vol: 0.7, freq: 1200, sweepTo: 60 }); tone(90, 0, 0.6, { type: 'sawtooth', vol: 0.25, slide: -50 }); },
  abort() { tone(440, 0, 0.3, { vol: 0.16, slide: -200 }); tone(330, 0.3, 0.5, { vol: 0.16, slide: -200 }); },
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
