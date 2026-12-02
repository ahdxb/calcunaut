// Feedback for the people who make Calcunaut. It stays off until someone on this device turns
// it on. Messages are queued on the device and sent when online, and only the makers can read
// them (in the Supabase dashboard). Turning feedback off deletes this device's messages from
// the server. Schema: supabase/feedback.sql.
import { enabled, rpc, refused, randomKey } from './api.js';
import * as store from './storage.js';

export { enabled };

export const MAX_LENGTH = 500;
export const MOODS = ['love', 'ok', 'meh'];

/** Has someone on this device opted in to sending feedback? */
export const isOn = () => enabled() && store.setting('feedback') === true && Boolean(store.setting('feedbackKey'));

export function turnOn() {
  const key = randomKey();
  store.unforgetFeedback(key);
  store.setSetting('feedbackKey', key);
  store.setSetting('feedback', true);
}

/** Opt out: unsent messages are dropped and sent ones deleted (now, or on the next sync if offline). */
export function turnOff() {
  const key = store.setting('feedbackKey');
  store.setSetting('feedback', false);
  store.setSetting('feedbackKey', null);
  store.clearFeedback();
  if (key) store.forgetFeedbackLater(key);
  return sync();
}

const refusedIds = new Set();

/**
 * Queue a message and try to send it.
 * Resolves to 'sent', 'queued' (it goes out the next time the app is online) or 'refused'.
 */
export async function send(message, mood) {
  const text = String(message).trim().slice(0, MAX_LENGTH);
  if (!isOn() || !text) return 'refused';
  const id = crypto.randomUUID();
  store.queueFeedback({ id, message: text, mood: MOODS.includes(mood) ? mood : null });
  await sync();
  if (refusedIds.has(id)) return 'refused';
  return store.feedbackOut().some((m) => m.id === id) ? 'queued' : 'sent';
}

let running = null;
let again = false;
let retry = null;

/** Send pending deletions and queued messages. Never throws. */
export function sync() {
  if (!enabled()) return Promise.resolve();
  if (running) { again = true; return running; }
  clearTimeout(retry);
  running = loop();
  return running;
}

async function loop() {
  try {
    do { again = false; await doSync(); } while (again);
  } catch (e) {
    console.warn('Feedback sync stopped:', e.message);
    // Busy server or flaky network: try again soon. Offline: the 'online' event brings us back.
    if ((store.feedbackOut().length || store.feedbackToForget().length) && navigator.onLine) retry = setTimeout(sync, 30000);
  } finally {
    running = null;
  }
}

async function doSync() {
  for (const key of store.feedbackToForget()) {
    await rpc('forget_feedback', { p_key: key });
    store.unforgetFeedback(key);
  }
  for (let m; isOn() && (m = store.feedbackOut()[0]);) {
    try {
      await rpc('submit_feedback', { p_id: m.id, p_key: store.setting('feedbackKey'), p_mood: m.mood, p_message: m.message });
    } catch (e) {
      // Turned down for good (too long, bad data): drop it. Too many at once or no network: try later.
      if (!refused(e)) throw e;
      console.warn('Feedback refused:', e.message);
      refusedIds.add(m.id);
    }
    store.dropFeedback(m.id);
  }
}
