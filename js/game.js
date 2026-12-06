// Game rules and state. The scene draws it, the panel shows questions; this file decides what happens.
import { QuestionPicker, countdownSeconds, expectedTime, LEVELS, levelIndex } from './exercises.js';
import { sfx, engine, playMusic } from './audio.js';
import { TRACKS } from './music.js';
import { STOPS, CPS, STOP_BONUS } from './stops.js';

// Soundtrack for each phase; phases not listed keep whatever is playing.
const PHASE_MUSIC = { pad: 'countdown', liftoff: null, flight: 'flight', space: 'space', story: 'home', abort: null, crash: null, destroyed: null };

/**
 * Space milestones. pts = space progress needed; km = real distance shown to the player; clock = how far into the
 * trip the mission clock stands there, going by how long real probes took. stop = a place where the rocket docks
 * and a story plays (STOPS in js/stops.js); flyby = a body the rocket flies over, close enough to fill the pane
 * (js/render/flyby.js). Keep the order: saved scores, patches and rocket unlocks use the index. The Asteroid Belt
 * came in at 4 later: saves from before it are moved up one (MILESTONE_SET in js/storage.js).
 */
export const MILESTONES = [
  { pts: 0, name: 'Space', km: 100, planet: 'earth', clock: 'DAY 1' },
  { pts: 8, name: 'Space Station', km: 400, planet: 'iss', clock: 'DAY 1', stop: 'iss' },
  { pts: 24, name: 'Moon', km: 384400, planet: 'moon', clock: 'DAY 3', flyby: 'moonBig' },
  { pts: 44, name: 'Mars', km: 225e6, planet: 'mars', clock: 'MONTH 7', flyby: 'marsBig' },
  { pts: 55, name: 'Asteroid Belt', km: 400e6, planet: 'belt', clock: 'YEAR 1', flyby: 'beltBig' },
  { pts: 66, name: 'Jupiter', km: 630e6, planet: 'jupiter', clock: 'YEAR 2', flyby: 'jupiterBig' },
  { pts: 90, name: 'Saturn', km: 1.2e9, planet: 'saturn', clock: 'YEAR 4' },
  { pts: 116, name: 'Uranus', km: 2.6e9, planet: 'uranus', clock: 'YEAR 9' },
  { pts: 144, name: 'Neptune', km: 4.3e9, planet: 'neptune', clock: 'YEAR 12' },
  { pts: 174, name: 'Pluto', km: 5e9, planet: 'pluto', clock: 'YEAR 15' },
  { pts: 206, name: 'Voyager 1', km: 25e9, planet: 'iss', clock: 'YEAR 49' },
  { pts: 240, name: 'Proxima Centauri', km: 4e13, planet: 'star', clock: 'YEAR 75 000' },
];

export const TUNING = {
  lightOrder: [2, 1, 3, 0, 4], // boosters light from the centre outward
  liftoffSecs: 4, // long enough for the launch pad camera to pull back from its close-up
  separationSecs: 2.6,
  approachSecs: 20, // a stop's station slides down to the rocket: no meteors, the shield rests, sums go on for points
  dockedSecs: 1.9,
  laterSecs: 3.6, // the time-skip card after a stop
  flybySecs: 34, // flying over a big body: the same calm, and the timed sums go on
  storyLead: 0.35, // seconds before a story picture's words start typing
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
  // Time stops: answering well under the expected time fills a pace meter; a full meter earns a charge.
  stopMax: 3, // charges that can be held at once
  stopSecs: 5, // real seconds one charge freezes the countdown, altitude loss, shield loss and meteors
  paceBlitz: 0.25, // answer time / expected time at or below which an answer fills the meter the most
  paceSlow: 0.7, // ...and at or above which it fills nothing
  paceGain: 0.3, // meter filled by a perfect answer on an average question (full = 1)
  paceHard: [0.6, 1.5], // harder questions than the mission's average fill more, easier ones less
  paceSlowDrain: 0.06, // meter lost on an answer slower than 1.2 x the expected time
  paceWrong: 0.4, // meter lost on a wrong answer
  paceFloor: [1.5, 0.3], // expected time is never below 1.5 s + 0.3 s per digit typed: tiny sums can't be answered instantly
};

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** Phases in which timed sums are asked. */
const asks = (p) => p === 'pad' || p === 'flight' || p === 'space' || p === 'approach';
let storySeq = 0;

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
  /**
   * ui must implement showQuestion(q), showMessage(text), feedback(ok, q, info), lock(bool), message(text) and
   * story(s, miss): show a stop's story state s (null when it ends); miss = a wrong answer was just given.
   * seenStops = ids of the stops this player has a stamp for; onStamp(id) is called when one is earned.
   */
  constructor({ levelId, scene, ui, onEnd, onMilestone, seenStops, onStamp, playerName }) {
    this.levelId = levelId;
    this.playerName = playerName;
    this.scene = scene;
    this.ui = ui;
    this.onEnd = onEnd;
    this.onMilestone = onMilestone || (() => {});
    this.seenStops = new Set(seenStops || []);
    this.onStamp = onStamp || (() => {});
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
    this.clock = ''; // the mission clock shown in space (DAY 1, DAY 3, MONTH 7...)
    this.stop = null; // the stop being approached or visited
    this.story = null; // its story: { stop, scenes, idx, t0, state: 'story' | 'problem' | 'solved', problem, tries, hints, ... }
    this.stationAway = null; // how far the station has drifted off since leaving a stop, in pixels
    this.spaceAt = null;
    this.flyby = null; // { key, t } while flying over a big body
    this.speedBoost = 0;
    this.stops = 0; // time stops held
    this.pace = 0; // pace meter, 0..1
    this.freeze = 0; // seconds of time stop left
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
    return !this.over && !this.paused && !this.locked && asks(this.phase);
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
      this.earnPace(q, took);
      sfx.correct();
      this.ui.feedback(true, q, { fast, pts });
      this.onCorrect(fast);
      if (!this.over && asks(this.phase)) this.newQuestion();
    } else {
      st.w++;
      this.wrong++;
      this.streak = 0;
      this.pace = Math.max(0, this.pace - TUNING.paceWrong);
      sfx.wrong();
      this.ui.feedback(false, q, { given: value });
      this.onWrong();
      this.locked = true;
      this.ui.lock(true);
      this.after(1.3, () => {
        this.locked = false;
        this.ui.lock(false);
        if (!this.over && asks(this.phase)) this.newQuestion();
      });
    }
  }

  /** A correct answer fills the pace meter by how far under the expected time it came, weighted by how hard the question is. */
  earnPace(q, took) {
    const T = TUNING;
    if (this.freeze > 0 || this.stops >= T.stopMax) return;
    const expected = Math.max(q.t, T.paceFloor[0] + T.paceFloor[1] * String(q.answer).length);
    const ratio = took / expected;
    const speed = clamp((T.paceSlow - ratio) / (T.paceSlow - T.paceBlitz));
    const hard = clamp(q.t / expectedTime(this.levelId), T.paceHard[0], T.paceHard[1]);
    if (speed > 0) this.pace += speed * hard * T.paceGain;
    else if (ratio > 1.2) this.pace = Math.max(0, this.pace - T.paceSlowDrain);
    if (this.pace >= 1) {
      this.stops++;
      this.pace = this.stops >= T.stopMax ? 0 : this.pace - 1;
      sfx.stopReady();
      this.ui.message('Time stop ready!');
    }
  }

  /** Spends a charge: the countdown, altitude loss, shield loss and meteors freeze. Answer times keep running. */
  useStop() {
    if (this.stops <= 0 || this.freeze > 0 || !this.answering) return false;
    this.stops--;
    this.freeze = TUNING.stopSecs;
    sfx.stopOn();
    engine(0.08);
    this.scene.banner('TIME\nSTOP!', performance.now(), 'info', 1300);
    return true;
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
    } else if (this.phase === 'approach') {
      this.speedBoost = 1;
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
    } else if (this.phase === 'approach') {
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

  /** How long the separation lasts: a rocket that unfolds into another shape takes its own time over it. */
  get separationSecs() {
    return this.scene.unfold?.secs || TUNING.separationSecs;
  }

  separation() {
    this.setPhase('separation');
    this.locked = true;
    this.ui.lock(true);
    // A rocket with no side boosters (Apollo 11) drops its whole first stage instead
    const style = this.scene.sepStyle;
    const [say, banner] = {
      drop: ['STAGE ONE AWAY!', 'STAGE ONE\nAWAY!'],
      stay: ['SIDE ENGINES OFF!', 'SIDE ENGINES\nOFF!'],
      shuttle: ['TANK & BOOSTERS AWAY!', 'BOOSTERS &\nTANK AWAY!'],
      swim: ['ARMS AWAY!', 'ARMS\nAWAY!'],
      shatter: ['SHARDS AWAY!', 'SHARDS\nAWAY!'],
    }[style] || ['BOOSTERS AWAY!', 'BOOSTERS\nAWAY!'];
    this.ui.showMessage(say);
    this.alt = TUNING.flightTargetKm;
    this.maxAlt = this.alt;
    // Each design lets go of its boosters in its own way (SEP_STYLES in render/rockets.js), with a sound to match
    const sound = { pop: sfx.sepPop, spring: sfx.sepSpring, chute: sfx.sepChute, shuttle: sfx.sepChute, drones: sfx.sepDrones, stay: sfx.sepOff, swim: sfx.sepSwim, shatter: sfx.sepShatter, unfold: sfx.sepUnfold }[style];
    (sound || sfx.separation)();
    engine(0.5);
    this.scene.banner(banner, performance.now(), 'info', 2000);
  }

  startSpace() {
    this.spaceAt = this.time;
    this.setPhase('space');
    this.field = 1;
    this.locked = false;
    this.ui.lock(false);
    this.milestone = 0;
    this.score += 100;
    const sc = this.scene;
    this.clock = MILESTONES[0].clock;
    // The Earth sinks a little, then stays below the rocket until the first milestone is behind it
    this.passing = [{ key: 'earth', x: sc.W / 2, y: sc.H + sc.W * 0.75 * 0.5, vy: 5, hold: sc.H + sc.W * 0.75 * 0.62 }];
    sfx.milestone();
    sc.banner('SPACE!', performance.now(), 'good', 2000);
    if (sc.tower) this.after(TUNING.towerSecs, () => { this.towerAt = this.time; sfx.towerOff(); });
    this.newQuestion();
    this.onMilestone(0);
  }

  // ---------------------------------------------------------------- stops

  /** A stop is next: its station slides down to the rocket. No meteors, the shield rests, sums go on for points. */
  startApproach(stop) {
    this.stop = stop;
    this.setPhase('approach');
    this.meteors = this.meteors.filter((m) => !m.targeted || m.resolved);
    this.ui.message(`${MILESTONES[this.milestone + 1].name} ahead!`);
  }

  dock() {
    this.setPhase('docked');
    this.locked = true;
    this.ui.lock(true);
    this.ui.showMessage('DOCKED!');
    this.milestone++;
    this.score += 100 * this.milestone;
    this.clock = MILESTONES[this.milestone].clock;
    this.meteors = [];
    sfx.milestone();
    engine(0);
    this.scene.banner('DOCKED!', performance.now(), 'info', 1500);
  }

  startStory() {
    const stop = this.stop;
    this.setPhase('story');
    this.field = 1;
    const make = stop.problems[this.levelId] || Object.values(stop.problems)[0];
    this.story = { seq: ++storySeq, stop, scenes: stop.story(!this.seenStops.has(stop.id)), idx: 0, t0: this.time, state: 'story', problem: make(), tries: 0, hints: 0, solvedAt: 0, skipped: false, bonus: 0 };
    this.ui.story(this.story);
  }

  /** The picture and words showing now: a story picture, then the problem's, then the thanks. */
  storyNow() {
    const s = this.story, stop = s.stop;
    if (s.state === 'solved') return { picture: stop.thanksPicture || 'face', mood: s.skipped ? '' : 'joy', who: stop.who, text: s.skipped ? stop.skipped : stop.thanks(this.playerName), t0: s.t0 };
    const sc = s.scenes[s.idx];
    if (sc) return { picture: sc.picture, who: sc.who ? stop.who : null, text: sc.text, t0: s.t0 };
    return { picture: stop.problemPicture, art: s.problem.art, who: stop.who, text: s.problem.say, t0: s.t0 };
  }

  /** A tap on the picture: finish the words being typed, show the next picture, or fly on once it is over. */
  storyTap() {
    const s = this.story;
    if (this.phase !== 'story' || this.paused || !s) return;
    if (s.state === 'problem') return;
    const now = this.storyNow();
    if (this.time - now.t0 < now.text.length / CPS + TUNING.storyLead) { s.t0 = this.time - 60; return; }
    if (s.state === 'solved') { this.endStory(); return; }
    if (s.idx < s.scenes.length) { s.idx++; s.t0 = this.time; sfx.key(); }
  }

  /** An answer to the stop's problem. There is no timer and a miss costs nothing: it brings a hint. */
  storySubmit(value) {
    const s = this.story;
    if (this.phase !== 'story' || this.paused || !s || s.state !== 'problem' || value === '' || value == null) return;
    if (Number(value) === s.problem.answer) {
      s.bonus = STOP_BONUS[Math.min(STOP_BONUS.length - 1, s.tries + s.hints)];
      this.score += s.bonus;
      this.closeStory(false);
    } else {
      s.tries++;
      if (s.tries >= 2) s.hints = Math.min(3, s.hints + 1); // a second miss brings the next hint by itself
      sfx.wrong();
      this.ui.story(s, true);
    }
  }

  /** The next hint: a nudge, then the way in, then the worked answer. */
  storyHint() {
    const s = this.story;
    if (this.phase !== 'story' || !s || s.state !== 'problem' || s.hints >= 3) return;
    s.hints++;
    sfx.key();
    this.ui.story(s);
  }

  storySkip() {
    if (this.phase === 'story' && this.story && this.story.state !== 'solved') this.closeStory(true);
  }

  closeStory(skipped) {
    const s = this.story;
    s.state = 'solved';
    s.skipped = skipped;
    s.solvedAt = s.t0 = this.time;
    if (skipped) sfx.key();
    else {
      sfx.unlock();
      s.newStamp = !this.seenStops.has(s.stop.id);
      this.seenStops.add(s.stop.id);
      this.onStamp(s.stop.id);
    }
    this.ui.story(s);
  }

  endStory() {
    this.story = null;
    this.ui.story(null);
    this.ui.showMessage('');
    if (this.stop.later) {
      this.setPhase('later');
      this.clock = this.stop.later.clock || this.clock;
    } else this.resumeSpace();
  }

  /** Back to the timed flight after a stop, with a full shield. */
  resumeSpace() {
    const idx = this.milestone;
    this.stop = null;
    this.setPhase('space');
    this.field = 1;
    this.locked = false;
    this.ui.lock(false);
    this.nextMeteor = 3;
    this.nextTargeted = 12;
    this.stationAway = 0;
    for (const p of this.passing) p.hold = null;
    engine(0.4);
    this.newQuestion();
    this.onMilestone(idx);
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
    if (this.story) { this.story = null; this.ui.story(null); }
    this.freeze = 0;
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
    // A time stop only holds while questions are being asked; the world dt is 0 while it does
    if (this.freeze > 0 && !asks(this.phase)) this.freeze = 0;
    let sdt = dt;
    if (this.freeze > 0) {
      sdt = 0;
      this.freeze = Math.max(0, this.freeze - dt);
      if (this.freeze === 0) { sfx.stopOff(); engine(0.4); }
    }
    this.speedBoost = Math.max(0, this.speedBoost - dt * 0.6);
    this.fieldFlash = Math.max(0, this.fieldFlash - dt * 2.5);
    this.sputter = this.sputter.map((s) => Math.max(0, s - dt));
    const T = TUNING;

    switch (this.phase) {
      case 'pad': {
        this.countdown -= sdt;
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
        this.alt -= (T.kmPerCorrect / (this.flightSlack * this.q.t)) * sdt;
        this.maxAlt = Math.max(this.maxAlt, this.alt);
        const rate = sdt ? (this.alt - before) / Math.max(sdt, 1e-3) + this.speedBoost * 6 : 0;
        this.climb += (clamp(rate / 8, -1, 1) - this.climb) * Math.min(1, dt * 2);
        if (!sdt) engine(0.08);
        else engine(0.5 + 0.5 * this.speedBoost);
        if (this.alt < T.lowAltKm) {
          this.alarmT -= sdt;
          if (this.alarmT <= 0) { sfx.alarm(); this.alarmT = 1.6; }
        }
        if (this.alt <= 0) { this.alt = 0; this.end('crash'); }
        else if (this.alt >= T.flightTargetKm) this.separation();
        break;
      }
      case 'separation':
        if (this.phaseT > this.separationSecs) this.startSpace();
        break;
      case 'space':
        this.updateSpace(dt, sdt);
        break;
      case 'approach':
        this.shownPoints += (this.points - this.shownPoints) * Math.min(1, dt * 1.5);
        engine(sdt ? 0.3 + 0.3 * this.speedBoost : 0.08);
        this.moveMeteors(sdt);
        if (this.phaseT > T.approachSecs) this.dock();
        break;
      case 'docked':
        if (this.phaseT > T.dockedSecs) this.startStory();
        break;
      case 'story': {
        // once the problem's picture has had its say, the problem card opens
        const s = this.story;
        if (s.state === 'story' && s.idx >= s.scenes.length && this.time - s.t0 > s.problem.say.length / CPS + T.storyLead + 0.4) {
          s.state = 'problem';
          this.ui.story(s);
        }
        break;
      }
      case 'later':
        if (this.phaseT > T.laterSecs) this.resumeSpace();
        break;
      case 'abort':
      case 'crash':
      case 'destroyed':
        if (this.phaseT > T.endSecs) this.finish();
        break;
    }
    if (this.phase === 'flight' || this.phase === 'crash') this.shownAlt += (this.alt - this.shownAlt) * Math.min(1, dt * 4);
    // Planets that already went by keep drifting down
    for (const p of this.passing) if (p.hold == null || p.y < p.hold) p.y += p.vy * sdt * (1 + this.speedBoost);
    if (this.stationAway != null) {
      this.stationAway += 26 * sdt * (1 + this.speedBoost);
      if (this.stationAway > this.scene.H + 420) this.stationAway = null;
    }
    this.passing = this.passing.filter((p) => p.y < this.scene.H + 260);
    if (this.phase === 'destroyed') this.moveMeteors(dt);
  }

  updateSpace(dt, sdt) {
    const T = TUNING;
    // Flying over a big body is a calm stretch: the shield rests and no new meteors come
    const calm = !!this.flyby;
    if (calm) {
      this.flyby.t += sdt;
      if (this.flyby.t >= T.flybySecs) this.flyby = null;
    }
    if (!calm) this.field = Math.max(0, this.field - (T.fieldPerCorrect / (T.fieldDecaySlack * this.q.t)) * sdt);
    this.shownPoints += (this.points - this.shownPoints) * Math.min(1, dt * 1.5);
    engine(sdt ? 0.3 + 0.3 * this.speedBoost : 0.08);
    if (this.field < T.fieldDanger) {
      this.alarmT -= sdt;
      if (this.alarmT <= 0) { sfx.alarm(); this.alarmT = 1.6; }
    }
    // Milestones
    const next = MILESTONES[this.milestone + 1];
    // a fast pilot can earn the next place before the last flyby is over: it waits until the pane is clear
    if (next && this.points >= next.pts && !this.flyby) {
      if (STOPS[next.stop]) return this.startApproach(STOPS[next.stop]);
      this.milestone++;
      this.score += 100 * this.milestone;
      this.clock = next.clock || this.clock;
      sfx.milestone();
      const name = next.name.toUpperCase();
      this.scene.banner(name.length > 9 ? name.replace(' ', '\n') + '!' : name + '!', performance.now(), 'good', 2200);
      this.ui.message(`${next.name} reached!`);
      const sc = this.scene;
      for (const p of this.passing) p.hold = null;
      if (next.flyby) {
        this.flyby = { key: next.flyby, t: 0 };
        this.meteors = this.meteors.filter((m) => !m.targeted || m.resolved);
      } else this.passing.push({ key: next.planet, x: this.planetX(this.milestone), y: sc.H * 0.36, vy: 16 });
      this.onMilestone(this.milestone);
    }
    // Meteors
    const sc = this.scene;
    if (!calm) this.nextMeteor -= sdt;
    if (this.nextMeteor <= 0) {
      this.spawnMeteor(false);
      this.nextMeteor = 1.4 + Math.random() * 2.2;
    }
    if (!calm) this.nextTargeted -= sdt;
    const targetedActive = this.meteors.some((m) => m.targeted && !m.resolved);
    if (this.nextTargeted <= 0 && !targetedActive) {
      this.spawnMeteor(true);
      this.nextTargeted = this.field < T.fieldDanger ? 2.5 : 8 + Math.random() * 6;
    } else if (!calm && this.field < T.fieldDanger && !targetedActive && this.nextTargeted > 3) {
      this.nextTargeted = 1.5;
    }
    this.moveMeteors(sdt);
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
    if (this.phase === 'story') {
      const s = this.story, now = this.storyNow();
      v.story = {
        seq: s.seq, picture: now.picture, mood: now.mood, art: now.art, who: now.who, text: now.text,
        age: this.time - now.t0 - TUNING.storyLead,
        prompt: s.state === 'story' ? 'TAP >' : s.state === 'solved' ? 'FLY ON >' : '',
        stamp: s.state === 'solved' && !s.skipped ? { lines: s.stop.stamp, age: this.time - s.solvedAt } : null,
      };
      return v;
    }
    if (this.phase === 'later') {
      v.later = { el: this.phaseT, main: this.stop.later.main, sub: this.stop.later.sub, warm: MILESTONES[this.milestone + 1]?.flyby };
      return v;
    }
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
      v.speed = this.freeze > 0 ? 0.02 : 0.4 + this.speedBoost * 0.6;
      v.boosters = this.sputter.map((s, i) => !(s > 0 && ((this.time * 12) | 0) % 2 === 0) || i === 2);
      v.crashT = this.phase === 'crash' ? this.phaseT : 0;
    } else {
      v.spaceAge = this.spaceAt == null ? undefined : this.time - this.spaceAt;
      v.sepT = this.phase === 'separation' ? this.phaseT / this.separationSecs : 1 + (v.spaceAge ?? 0) / this.separationSecs;
      v.towerT = this.towerAt === null ? -1 : this.time - this.towerAt;
      v.field = this.field;
      v.fieldFlash = this.fieldFlash;
      v.speed = this.freeze > 0 ? 0.02 : 0.4 + this.speedBoost * 0.8;
      v.meteors = this.meteors;
      v.streak = this.streak;
      v.milestone = this.milestone;
      const planets = this.passing.map((p) => ({ key: p.key, x: p.x, y: p.y }));
      const next = MILESTONES[this.milestone + 1];
      // the station of a stop: sliding down to the rocket, docked, then left behind
      if (this.phase === 'approach') v.station = { k: 1 - Math.pow(1 - clamp(this.phaseT / TUNING.approachSecs), 2.2), away: 0 };
      else if (this.phase === 'docked') v.station = { k: 1, away: 0 };
      else if (this.stationAway != null) v.station = { k: 1, away: this.stationAway };
      if (this.flyby) v.flyby = { key: this.flyby.key, p: this.flyby.t / TUNING.flybySecs };
      if (this.phase === 'space' && next?.flyby) v.warm = next.flyby; // get the next big body ready on the way
      if (this.phase === 'space' && next && this.milestone >= 0 && !next.stop && !next.flyby) {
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
      clock: this.clock,
      flyby: !!this.flyby,
      score: this.score,
      streak: this.streak,
      stops: this.stops,
      pace: this.pace,
      freeze: this.freeze,
      freezeMax: TUNING.stopSecs,
      stopMax: TUNING.stopMax,
      canStop: this.stops > 0 && this.freeze <= 0 && this.answering,
    };
  }
}
