// World leaderboard: reads the top scores per mission and sends opted-in astronauts' best scores.
// Sending is idempotent: each sync compares local bests with what was last sent, so offline
// missions simply go up the next time the app is online. Schema: supabase/leaderboard.sql.
import { enabled as connected, call, rpc, refused, hex, randomKey } from './api.js';
import { LEADERBOARD } from './config.js';
import { LEVELS } from './exercises.js';
import * as store from './storage.js';

/** The board is shown and scores are sent only while it is switched on in js/config.js. */
export const enabled = () => LEADERBOARD && connected();

/** Top scores for a mission: [{ pid, name, color, score, updated_at }], best first. */
export function top(levelId, limit = 25) {
  const q = new URLSearchParams({
    select: 'pid,name,color,score,updated_at',
    level: 'eq.' + levelId,
    order: 'score.desc,updated_at.asc',
    limit: String(limit),
  });
  return call('/leaderboard?' + q);
}

async function sha256(text) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

/** Public ids of this device's astronauts on the board, to highlight their rows. */
export function myPids() {
  return new Set(store.players().filter((p) => p.board && p.boardPid).map((p) => p.boardPid));
}

/** Put a saved astronaut on the board and send their best scores. */
export async function join(playerId) {
  const p = store.getPlayer(playerId);
  if (!p) return;
  const key = p.boardKey || randomKey();
  store.unforget(key);
  store.updatePlayer(playerId, { board: true, boardKey: key, boardPid: await sha256(key), boardSent: {} });
  return sync();
}

/** Take an astronaut off the board (now, or on the next sync if offline). */
export function leave(playerId) {
  const p = store.getPlayer(playerId);
  if (!p) return;
  store.updatePlayer(playerId, { board: false, boardSent: {} });
  if (p.boardKey) store.forgetLater(p.boardKey);
  return sync();
}

let running = null;

/** Send pending removals and any new personal bests (only removals while the board is off). Never throws. */
export function sync() {
  if (!connected() || running) return running || Promise.resolve();
  running = doSync()
    .catch((e) => console.warn('Leaderboard sync stopped:', e.message))
    .finally(() => { running = null; });
  return running;
}

async function doSync() {
  for (const key of store.toForget()) {
    await rpc('forget_player', { p_key: key });
    store.unforget(key);
  }
  if (!enabled()) return;
  for (const p of store.players()) {
    if (!p.board || !p.boardKey) continue;
    for (const lv of LEVELS) {
      const best = store.records(p.id).filter((r) => r.level === lv.id).reduce((b, r) => (!b || r.score > b.score ? r : b), null);
      const sent = store.getPlayer(p.id)?.boardSent || {};
      if (!best || best.score <= 0 || best.score <= (sent[lv.id] ?? 0)) continue;
      try {
        await rpc('submit_score', {
          p_key: p.boardKey, p_level: lv.id, p_name: p.name, p_color: p.color,
          p_score: best.score, p_correct: best.correct, p_duration: Math.max(1, best.duration),
        });
      } catch (e) {
        // The server turned this score down (4xx): don't retry it forever. Anything else: try later.
        if (!refused(e)) throw e;
        console.warn(`Leaderboard refused ${p.name}'s ${lv.id} score:`, e.message);
      }
      const cur = store.getPlayer(p.id);
      if (cur?.board) store.updatePlayer(p.id, { boardSent: { ...(cur.boardSent || {}), [lv.id]: best.score } });
    }
  }
}
