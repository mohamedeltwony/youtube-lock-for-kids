import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

globalThis.matchMedia = () => ({ matches: false }); // The games ask for calm motion as they load.
const { reach, HINGE, BOOM, STICK } = await import('../extension/games/dig.js');
const { nearest } = await import('../extension/games/wash.js');
const { PAGES, nearestPart } = await import('../extension/games/paint.js');
const near = (a, b) => assert.ok(Math.abs(a - b) < .02, `${a} is not ${b}`);

test('the digger reaches the sand and the truck with its elbow up', () => {
  for (const [x, y] of [[785, 205], [742, 500], [520, 560], [500, 556], [800, 350]]) {
    const { boom, stick, elbow, tip } = reach(x, y);
    near(tip.x, x); near(tip.y, y);
    near(HINGE.x + BOOM * Math.cos(boom) + STICK * Math.cos(stick), x);
    near(HINGE.y + BOOM * Math.sin(boom) + STICK * Math.sin(stick), y);
    assert.ok(elbow.y > Math.min(y, HINGE.y));
  }
});

test('a place that is too far stops the arm at its full length', () => {
  const { tip } = reach(-2000, 100);
  assert.ok(Math.hypot(tip.x - HINGE.x, tip.y - HINGE.y) <= BOOM + STICK);
});

test('a tap anywhere finds the nearest spot', () => {
  const spots = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
  assert.equal(nearest(spots, { x: 70, y: 400 }), spots[1]);
  assert.equal(nearest([], { x: 0, y: 0 }), null);
});

test('every colouring page has its lines and its map', () => {
  assert.ok(PAGES.length >= 6);
  for (const name of PAGES) for (const end of ['.webp', '_parts.png']) assert.ok(existsSync(new URL(`../extension/games/art/page_${name}${end}`, import.meta.url)), name + end);
});

test('a tap that misses goes to the nearest part, and a tap far away to none', () => {
  const [w, h] = [40, 20]; const map = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) map[y * w + x] = x < 10 ? 1 : x >= 30 ? 2 : 0;
  assert.equal(nearestPart(map, 5, 5, w, h), 1);
  assert.equal(nearestPart(map, 14, 10, w, h), 1);
  assert.equal(nearestPart(map, 26, 10, w, h), 2);
  assert.equal(nearestPart(map, 20, 10, w, h, 5), 0);
});
