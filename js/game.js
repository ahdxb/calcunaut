// Game rules and state. The scene draws it, the panel shows questions; this file decides what happens.
import { QuestionPicker, countdownSeconds, LEVELS, levelIndex } from './exercises.js';
import { sfx, engine, playMusic } from './audio.js';
import { TRACKS } from './music.js';

// Soundtrack for each phase; phases not listed keep whatever is playing.
const PHASE_MUSIC = { pad: 'countdown', liftoff: null, flight: 'flight', space: 'space', abort: null, crash: null, destroyed: null };

/** Space milestones. pts = space progress needed; km = real distance shown to the player. */
export const MILESTONES = [
  { pts: 0, name: 'Space', km: 100, planet: 'earth' },
  { pts: 3, name: 'Space Station', km: 400, planet: 'iss' },
  { pts: 8, name: 'Moon', km: 384400, planet: 'moon' },
  { pts: 15, name: 'Mars', km: 225e6, planet: 'mars' },
  { pts: 23, name: 'Jupiter', km: 630e6, planet: 'jupiter' },
  { pts: 32, name: 'Saturn', km: 1.2e9, planet: 'saturn' },
  { pts: 42, name: 'Uranus', km: 2.6e9, planet: 'uranus' },
  { pts: 53, name: 'Neptune', km: 4.3e9, planet: 'neptune' },
  { pts: 65, name: 'Pluto', km: 5e9, planet: 'pluto' },
  { pts: 78, name: 'Voyager 1', km: 25e9, planet: 'iss' },
  { pts: 95, name: 'Proxima Centauri', km: 4e13, planet: 'star' },
];

export const TUNING = {
  lightOrder: [2, 1, 3, 0, 4], // boosters light from the centre outward
  liftoffSecs: 4, // long enough for the launch pad camera to pull back from its close-up
  separationSecs: 2.6,
  towerSecs: 1.2, // a rocket with an escape tower jettisons it this long after reaching space
  endSecs: 3.2,
  flightStartKm: 20,
  flightTargetKm: 100,
  kmPerCorrect: 12,
  kmPerWrong: 7,
  fastBonus: 1.3, // multiplier when answering in under 60% of the expected time
  flightDecaySlack: 2.0, // altitude lost per second = kmPerCorrect / (slack * expected seconds); a mission can override it with flightSlack
  fieldPerCorrect: 0.22,
  fieldPerWrong: 0.15,
  fieldDecaySlack: 1.6,
  fieldDanger: 0.3,
  lowAltKm: 12,
};

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export function distanceKm(pts) {
  const M = MILESTONES;
  if (pts <= 0) return M[0].km;
  for (let i = 0; i < M.length - 1; i++) {
    const a = M[i], b = M[i + 1];
    if (pts < b.pts) {
      const f = (pts - a.pts) / (b.pts - a.pts);
      return Math.exp(Math.log(a.km) + f * (Math.log(b.km) - Math.log(a.km)));
    }
  }
  const last = M[M.length - 1];
  return last.km * Math.pow(1.25, pts - last.pts);
}

export class Game {
  /** ui must implement showQuestion(q), showMessage(text), feedback(ok, q, info), lock(bool), message(text) */
  constructor({ levelId, scene, ui, onEnd, onMilestone }) {
    this.levelId = levelId;
    this.scene = scene;
    this.ui = ui;
    this.onEnd = onEnd;
    this.onMilestone = onMilestone || (() => {});
    this.picker = new QuestionPicker(levelId);
    this.thrust = LEVELS[levelIndex(levelId)].thrust || 1;
    this.flightSlack = LEVELS[levelIndex(levelId)].flightSlack || TUNING.flightDecaySlack;
    this.musicStyle = LEVELS[levelIndex(levelId)].music;
    this.time = 0;
    this.phase = 'pad';
    this.phaseT = 0;
    this.timers = [];
    this.boosters = [false, false, false, false, false];
    this.litStack = [];
    this.sputter = [0, 0, 0, 0, 0];
    this.countdownMax = countdownSeconds(levelId);
    this.countdown = this.countdownMax;
    this.lastSec = Math.ceil(this.countdown);
    this.alt = 0;
    this.shownAlt = 0; // alt eased for drawing, so the camera glides instead of jumping
    this.maxAlt = 0;
    this.climb = 0;
    this.field = 1;
    this.fieldFlash = 0;
    this.points = 0;
    this.shownPoints = 0;
    this.milestone = -1;
    this.speedBoost = 0;
    this.towerAt = null; // game time when the escape tower was jettisoned
    this.meteors = [];
    this.passing = [];
    this.nextMeteor = 2;
    this.nextTargeted = 10;
    this.alarmT = 0;
    this.score = 0;
    this.correct = 0;
    this.wrong = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.perType = {};
    this.locked = false;
    this.paused = false;
    this.over = false;
    this.outcome = null;
    this.startedAt = Date.now();
  }

  start() {
    playMusic(this.musicFor('pad'));
    this.newQuestion();
  }

  /** The phase's track, or this mission's own version of it (e.g. 'flight-calm'). */
  musicFor(phase) {
    const name = PHASE_MUSIC[phase];
    const styled = `${name}-${this.musicStyle}`;
    return name && this.musicStyle && TRACKS[styled] ? styled : name;
  }

  after(secs, fn) {
    this.timers.push({ at: this.time + secs, fn });
  }

  setPhase(p) {
    this.phase = p;
    this.phaseT = 0;
    if (p in PHASE_MUSIC) playMusic(this.musicFor(p));
  }

  newQuestion() {
    this.q = this.picker.next();
    this.qStart = this.time;
    this.ui.showQuestion(this.q);
  }

  get answering() {
    return !this.over && !this.paused && !this.locked && (this.phase === 'pad' || this.phase === 'flight' || this.phase === 'space');
  }

  submit(value) {
    if (!this.answering || value === '' || value == null) return;
    const q = this.q;
    const ok = Number(value) === q.answer;
    const took = this.time - this.qStart;
    const st = (this.perType[q.type] ||= { c: 0, w: 0, time: 0 });
    st.time += took;
    if (ok) {
      st.c++;
      this.correct++;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      const fast = took < q.t * 0.6;
      const pts = Math.round((10 * q.t) / 4) * (fast ? 2 : 1);
      this.score += pts;
      sfx.correct();
      this.ui.feedback(true, q, { fast, pts });
      this.onCorrect(fast);
      if (!this.over && (this.phase === 'pad' || this.phase === 'flight' || this.phase === 'space')) this.newQuestion();
    } else {
      st.w++;
      this.wrong++;
      this.streak = 0;
      sfx.wrong();
      this.ui.feedback(false, q, { given: value });
      this.onWrong();
      this.locked = true;
      this.ui.lock(true);
      this.after(1.3, () => {
        this.locked = false;
        this.ui.lock(false);
        if (!this.over && (this.phase === 'pad' || this.phase === 'flight' || this.phase === 'space')) this.newQuestion();
      });
    }
  }

  onCorrect(fast) {
    const T = TUNING;
    const sc = this.scene;
    if (this.phase === 'pad') {
      const idx = T.lightOrder.find((i) => !this.boosters[i]);
      if (idx === undefined) return;
      this.boosters[idx] = true;
      this.litStack.push(idx);
      sfx.ignite(sc.fire.snd);
      sc.igniteFx(idx);
      if (this.litStack.length === 5) this.liftoff();
    } else if (this.phase === 'flight') {
      this.alt += T.kmPerCorrect * this.thrust * (fast ? T.fastBonus : 1);
      this.speedBoost = 1;
    } else if (this.phase === 'space') {
      this.field = Math.min(1, this.field + T.fieldPerCorrect);
      this.points += fast ? 1.5 : 1;
      this.speedBoost = 1;
      this.fieldFlash = Math.max(this.fieldFlash, 0.5);
    }
  }

  onWrong() {
    const T = TUNING;
    const sc = this.scene;
    if (this.phase === 'pad') {
      const idx = this.litStack.pop();
      if (idx === undefined) return;
      this.boosters[idx] = false;
      sfx.boosterOff();
      sc.puff(sc.padCx - 19 + sc.nozzles[idx].x, sc.padTop - 4, 3, true);
    } else if (this.phase === 'flight') {
      this.alt -= T.kmPerWrong;
      const i = [0, 1, 3, 4][Math.floor(Math.random() * 4)];
      this.sputter[i] = 1.4;
      sc.shake(1, 300, performance.now());
    } else if (this.phase === 'space') {
      this.field = Math.max(0, this.field - T.fieldPerWrong);
      sc.shake(1, 300, performance.now());
    }
  }

  liftoff() {
    this.setPhase('liftoff');
    this.locked = true;
    this.ui.lock(true);
    this.ui.showMessage('LIFTOFF!');
    this.score += 50;
    sfx.liftoff(this.scene.fire.snd);
    engine(1);
    this.scene.banner('LIFTOFF!', performance.now(), 'good', 2200);
    this.scene.shake(2, 2200, performance.now());
  }

  startFlight() {
    this.setPhase('flight');
    this.alt = TUNING.flightStartKm;
    this.shownAlt = this.alt;
    this.locked = false;
    this.ui.lock(false);
    this.newQuestion();
  }

  separation() {
    this.setPhase('separation');
    this.locked = true;
    this.ui.lock(true);
    // A rocket with no side boosters (Apollo 11) drops its whole first stage instead
    const stage = this.scene.sepStyle === 'drop', stay = this.scene.sepStyle === 'stay';
    this.ui.showMessage(stage ? 'STAGE ONE AWAY!' : stay ? 'SIDE ENGINES OFF!' : 'BOOSTERS AWAY!');
    this.alt = TUNING.flightTargetKm;
    this.maxAlt = this.alt;
    // Each design lets go of its boosters in its own way (SEP_STYLES in render/rockets.js), with a sound to match
    const sound = { pop: sfx.sepPop, spring: sfx.sepSpring, chute: sfx.sepChute, drones: sfx.sepDrones, stay: sfx.sepOff }[this.scene.sepStyle];
    (sound || sfx.separation)();
    engine(0.5);
    this.scene.banner(stage ? 'STAGE ONE\nAWAY!' : stay ? 'SIDE ENGINES\nOFF!' : 'BOOSTERS\nAWAY!', performance.now(), 'info', 2000);
  }

  startSpace() {
    this.setPhase('space');
    this.field = 1;
    this.locked = false;
    this.ui.lock(false);
    this.milestone = 0;
    this.score += 100;
    const sc = this.scene;
    this.passing = [{ key: 'earth', x: sc.W / 2, y: sc.H + sc.W * 0.75 * 0.5, vy: 5 }];
    sfx.milestone();
    sc.banner('SPACE!', performance.now(), 'good', 2000);
    if (sc.tower) this.after(TUNING.towerSecs, () => { this.towerAt = this.time; sfx.towerOff(); });
    this.newQuestion();
    this.onMilestone(0);
  }

  end(outcome) {
    if (this.phase === 'abort' || this.phase === 'crash' || this.phase === 'destroyed') return;
    this.outcome = outcome;
    this.locked = true;
    this.ui.lock(true);
    engine(0);
    const t = performance.now();
    this.ui.showMessage({ abort: 'ABORTED!', crash: 'MAYDAY!', meteor: 'HIT!' }[outcome] || '');
    if (outcome === 'abort') {
      this.setPhase('abort');
      sfx.abort();
      this.scene.banner('LAUNCH\nABORTED', t, 'bad', 3000);
    } else if (outcome === 'crash') {
      this.setPhase('crash');
      this.after(1.0, () => sfx.explosion());
      this.scene.banner('CRASH!', t + 900, 'bad', 2200);
    } else if (outcome === 'meteor') {
      this.setPhase('destroyed');
      sfx.explosion();
      this.scene.banner('BOOM!', t, 'bad', 2400);
    }
  }

  finish(outcome = this.outcome) {
    if (this.over) return;
    this.over = true;
    engine(0);
    const reached = this.milestone >= 0 ? MILESTONES[this.milestone] : null;
    const total = this.correct + this.wrong;
    this.onEnd({
      date: Date.now(),
      level: this.levelId,
      score: this.score,
      correct: this.correct,
      wrong: this.wrong,
      accuracy: total ? this.correct / total : 0,
      outcome,
      milestoneIdx: this.milestone,
      milestone: reached ? reached.name : this.maxAlt > 0 ? `${Math.round(this.maxAlt)} km` : 'Launch pad',
      maxAlt: Math.round(this.maxAlt),
      distanceKm: this.phase === 'space' || this.milestone >= 0 ? Math.round(distanceKm(this.points)) : Math.round(this.maxAlt),
      duration: Math.round(this.time),
      bestStreak: this.bestStreak,
      perType: this.perType,
    });
  }

  quit() {
    this.outcome = 'quit';
    this.finish('quit');
  }

  // ---------------------------------------------------------------- per-frame

  update(dt) {
    if (this.paused || this.over) return;
    this.time += dt;
    this.phaseT += dt;
    const due = this.timers.filter((x) => x.at <= this.time);
    this.timers = this.timers.filter((x) => x.at > this.time);
    due.forEach((x) => x.fn());
    this.speedBoost = Math.max(0, this.speedBoost - dt * 0.6);
    this.fieldFlash = Math.max(0, this.fieldFlash - dt * 2.5);
    this.sputter = this.sputter.map((s) => Math.max(0, s - dt));
    const T = TUNING;

    switch (this.phase) {
      case 'pad': {
        this.countdown -= dt;
        const sec = Math.ceil(this.countdown);
        if (sec !== this.lastSec) {
          this.lastSec = sec;
          if (sec <= 3 && sec > 0) sfx.tickUrgent();
          else if (sec <= 10 && sec > 0) sfx.tick();
        }
        if (this.countdown <= 0) {
          this.countdown = 0;
          this.end('abort');
        }
        break;
      }
      case 'liftoff':
        if (this.phaseT > T.liftoffSecs) this.startFlight();
        break;
      case 'flight': {
        const before = this.alt;
        this.alt -= (T.kmPerCorrect / (this.flightSlack * this.q.t)) * dt;
        this.maxAlt = Math.max(this.maxAlt, this.alt);
        const rate = (this.alt - before) / Math.max(dt, 1e-3) + this.speedBoost * 6;
        this.climb += (clamp(rate / 8, -1, 1) - this.climb) * Math.min(1, dt * 2);
        engine(0.5 + 0.5 * this.speedBoost);
        if (this.alt < T.lowAltKm) {
          this.alarmT -= dt;
          if (this.alarmT <= 0) { sfx.alarm(); this.alarmT = 1.6; }
        }
        if (this.alt <= 0) { this.alt = 0; this.end('crash'); }
        else if (this.alt >= T.flightTargetKm) this.separation();
        break;
      }
      case 'separation':
        if (this.phaseT > T.separationSecs) this.startSpace();
        break;
      case 'space':
        this.updateSpace(dt);
        break;
      case 'abort':
      case 'crash':
      case 'destroyed':
        if (this.phaseT > T.endSecs) this.finish();
        break;
    }
    if (this.phase === 'flight' || this.phase === 'crash') this.shownAlt += (this.alt - this.shownAlt) * Math.min(1, dt * 4);
    // Planets that already went by keep drifting down
    for (const p of this.passing) p.y += p.vy * dt * (1 + this.speedBoost);
    this.passing = this.passing.filter((p) => p.y < this.scene.H + 260);
    if (this.phase === 'destroyed') this.moveMeteors(dt);
  }

  updateSpace(dt) {
    const T = TUNING;
    this.field = Math.max(0, this.field - (T.fieldPerCorrect / (T.fieldDecaySlack * this.q.t)) * dt);
    this.shownPoints += (this.points - this.shownPoints) * Math.min(1, dt * 1.5);
    engine(0.3 + 0.3 * this.speedBoost);
    if (this.field < T.fieldDanger) {
      this.alarmT -= dt;
      if (this.alarmT <= 0) { sfx.alarm(); this.alarmT = 1.6; }
    }
    // Milestones
    const next = MILESTONES[this.milestone + 1];
    if (next && this.points >= next.pts) {
      this.milestone++;
      this.score += 100 * this.milestone;
      sfx.milestone();
      const name = next.name.toUpperCase();
      this.scene.banner(name.length > 9 ? name.replace(' ', '\n') + '!' : name + '!', performance.now(), 'good', 2200);
      this.ui.message(`${next.name} reached!`);
      const sc = this.scene;
      this.passing.push({ key: next.planet, x: this.planetX(this.milestone), y: sc.H * 0.36, vy: 16 });
      this.onMilestone(this.milestone);
    }
    // Meteors
    const sc = this.scene;
    this.nextMeteor -= dt;
    if (this.nextMeteor <= 0) {
      this.spawnMeteor(false);
      this.nextMeteor = 1.4 + Math.random() * 2.2;
    }
    this.nextTargeted -= dt;
    const targetedActive = this.meteors.some((m) => m.targeted && !m.resolved);
    if (this.nextTargeted <= 0 && !targetedActive) {
      this.spawnMeteor(true);
      this.nextTargeted = this.field < T.fieldDanger ? 2.5 : 8 + Math.random() * 6;
    } else if (this.field < T.fieldDanger && !targetedActive && this.nextTargeted > 3) {
      this.nextTargeted = 1.5;
    }
    this.moveMeteors(dt);
    const ship = sc.shipCenter;
    for (const m of this.meteors) {
      if (!m.targeted || m.resolved === 'deflected') continue;
      const d = Math.hypot((m.x - ship.x) / (ship.rx + 3), (m.y - ship.y) / (ship.ry + 3));
      if (!m.resolved && d < 1) {
        if (this.field >= T.fieldDanger) {
          m.resolved = 'deflected';
          const nx = (m.x - ship.x) / ship.rx, ny = (m.y - ship.y) / ship.ry;
          const nl = Math.hypot(nx, ny) || 1;
          const sp = Math.hypot(m.vx, m.vy) * 1.2;
          m.vx = (nx / nl) * sp + (Math.random() - 0.5) * 20;
          m.vy = (ny / nl) * sp;
          sc.sparks(m.x, m.y);
          this.fieldFlash = 1;
          this.field = Math.max(0, this.field - 0.04);
          sfx.deflect();
        } else {
          m.resolved = 'breach';
        }
      }
      if (m.resolved === 'breach' && d < 0.45) {
        this.meteors = this.meteors.filter((x) => x !== m);
        this.end('meteor');
        break;
      }
    }
  }

  planetX(i) {
    return i % 2 ? this.scene.W * 0.22 : this.scene.W * 0.78;
  }

  spawnMeteor(targeted) {
    const sc = this.scene, ship = sc.shipCenter;
    const s = targeted ? 1 + Math.floor(Math.random() * 2) : Math.floor(Math.random() * 3);
    const fromLeft = Math.random() < 0.5;
    const x = targeted ? Math.random() * sc.W : fromLeft ? -10 : sc.W + 10;
    const y = targeted ? -14 : Math.random() * sc.H * 0.4 - 10;
    let tx, ty, speed;
    if (targeted) {
      tx = ship.x; ty = ship.y;
      const dist = Math.hypot(tx - x, ty - y);
      speed = dist / (3.2 + Math.random() * 1.2);
    } else {
      tx = ship.x + (fromLeft ? 1 : -1) * (70 + Math.random() * 60) * (Math.random() < 0.5 ? 1 : -1);
      ty = sc.H + 20;
      speed = 40 + Math.random() * 40;
    }
    const d = Math.hypot(tx - x, ty - y) || 1;
    this.meteors.push({ x, y, vx: ((tx - x) / d) * speed, vy: ((ty - y) / d) * speed, s, targeted, resolved: null });
  }

  moveMeteors(dt) {
    const sc = this.scene;
    for (const m of this.meteors) { m.x += m.vx * dt; m.y += m.vy * dt; }
    this.meteors = this.meteors.filter((m) => m.x > -40 && m.x < sc.W + 40 && m.y > -40 && m.y < sc.H + 40);
  }

  /** What the scene should draw this frame. */
  view() {
    const sc = this.scene;
    const v = { phase: this.phase };
    if (this.phase === 'pad' || this.phase === 'abort') {
      v.padT = this.time; // the camera zooms in on the rocket as the mission starts
      v.boosters = this.boosters;
      v.countdown = this.countdown;
      v.countdownMax = this.countdownMax;
    } else if (this.phase === 'liftoff') {
      v.liftT = this.phaseT;
      v.liftDur = TUNING.liftoffSecs;
    } else if (this.phase === 'flight' || this.phase === 'crash') {
      // Right after liftoff the camera eases from the pad up to the real altitude
      const k = this.phase === 'flight' ? Math.min(1, this.phaseT / 3) : 1;
      const visAlt = this.shownAlt * k * k * (3 - 2 * k);
      v.alt = visAlt / TUNING.flightTargetKm;
      v.altKm = visAlt;
      v.climb = this.climb;
      v.speed = 0.4 + this.speedBoost * 0.6;
      v.boosters = this.sputter.map((s, i) => !(s > 0 && ((this.time * 12) | 0) % 2 === 0) || i === 2);
      v.crashT = this.phase === 'crash' ? this.phaseT : 0;
    } else {
      v.sepT = this.phase === 'separation' ? this.phaseT / TUNING.separationSecs : 1;
      v.towerT = this.towerAt === null ? -1 : this.time - this.towerAt;
      v.field = this.field;
      v.fieldFlash = this.fieldFlash;
      v.speed = 0.4 + this.speedBoost * 0.8;
      v.meteors = this.meteors;
      v.streak = this.streak;
      v.milestone = this.milestone;
      const planets = this.passing.map((p) => ({ key: p.key, x: p.x, y: p.y }));
      const next = MILESTONES[this.milestone + 1];
      if (this.phase === 'space' && next && this.milestone >= 0) {
        const prev = MILESTONES[this.milestone];
        const f = clamp((this.shownPoints - prev.pts) / (next.pts - prev.pts));
        if (f > 0.25) planets.push({ key: next.planet, x: this.planetX(this.milestone + 1), y: -40 + ((f - 0.25) / 0.75) * (sc.H * 0.36 + 40) });
      }
      v.planets = planets;
    }
    return v;
  }

  /** Numbers for the panel's status line. */
  status() {
    const next = MILESTONES[this.milestone + 1];
    return {
      phase: this.phase,
      boostersLit: this.litStack.length,
      countdown: this.countdown,
      altKm: Math.max(0, Math.round(this.alt)),
      lowAlt: this.phase === 'flight' && this.alt < TUNING.lowAltKm,
      field: this.field,
      lowField: this.phase === 'space' && this.field < TUNING.fieldDanger,
      distanceKm: distanceKm(this.shownPoints),
      next: next ? next.name : null,
      score: this.score,
      streak: this.streak,
    };
  }
}
