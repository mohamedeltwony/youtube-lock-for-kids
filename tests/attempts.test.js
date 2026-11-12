import test from 'node:test';
import assert from 'node:assert/strict';
import { FREE_ATTEMPTS, MAX_DELAY, delayAfter } from '../extension/attempts.js';

test('the first wrong tries are free', () => {
  for (let count = 0; count < FREE_ATTEMPTS; count++) assert.equal(delayAfter(count), 0);
});

test('the wait doubles from 30 seconds', () => {
  assert.equal(delayAfter(FREE_ATTEMPTS), 30000);
  assert.equal(delayAfter(FREE_ATTEMPTS + 1), 60000);
  assert.equal(delayAfter(FREE_ATTEMPTS + 4), 480000);
});

test('the wait never passes 15 minutes, however many tries', () => {
  assert.equal(MAX_DELAY, 15 * 60000);
  assert.equal(delayAfter(FREE_ATTEMPTS + 5), MAX_DELAY);
  for (const count of [FREE_ATTEMPTS + 6, 50, 1000, 1e9]) {
    assert.equal(delayAfter(count), MAX_DELAY);
    assert.ok(Number.isFinite(delayAfter(count)));
  }
});
