import assert from 'node:assert/strict';
import test from 'node:test';
import { STOPS } from '../js/stops.js';

test('Maya thanks the active player after a correct answer and keeps the guest fallback', async () => {
  globalThis.document = { addEventListener() {} };
  const { Game } = await import('../js/game.js');
  const game = Object.create(Game.prototype);
  game.story = { stop: STOPS.iss, state: 'solved', skipped: false, t0: 0 };
  game.playerName = 'Luna';
  assert.equal(game.storyNow().text, 'Perfect! Thank you, Luna.');
  game.playerName = undefined;
  assert.equal(game.storyNow().text, 'Perfect! Thank you, Calcunaut.');
  game.story.skipped = true;
  assert.equal(game.storyNow().text, STOPS.iss.skipped);
});
