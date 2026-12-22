import test from 'node:test';
import assert from 'node:assert/strict';
import '../extension/sand.js';
import { SCENES, roadShare } from '../extension/scenes.js';
import { between, comingBack, parked } from '../extension/journey.js';

const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();

test('the three pictures take turns, one a day', () => {
  const week = [20, 21, 22, 23, 24, 25].map(d => sceneOfDay(at(d, 12)));
  assert.deepEqual([...new Set(week.slice(0, 3))].sort(), ['book', 'glass', 'toys']);
  assert.deepEqual(week.slice(0, 3), week.slice(3));
  week.forEach(name => assert.ok(SCENES[name]));
});

test('the picture changes when he wakes, never in the night', () => {
  assert.equal(sceneOfDay(at(22, 20)), sceneOfDay(at(23, 6, 59)));
  assert.notEqual(sceneOfDay(at(23, 6, 59)), sceneOfDay(at(23, 7)));
  assert.equal(sceneOfDay(at(23, 5, 30), '05:00'), sceneOfDay(at(23, 12), '05:00'));
});

const PLACES = { lunch: .36, nap: .52, sleep: .52 };

test('the truck reaches the table at lunch time and the house at nap time', () => {
  const stops = [{ icon: 'lunch', at: .4 }, { icon: 'nap', at: .7 }];
  assert.equal(roadShare(0, stops, PLACES), 0);
  assert.ok(Math.abs(roadShare(.4, stops, PLACES) - .36) < 1e-9);
  assert.ok(Math.abs(roadShare(.7, stops, PLACES) - .52) < 1e-9);
  assert.equal(roadShare(1, stops, PLACES), 1);
});

test('the truck never drives backwards, whatever the stops', () => {
  for (const stops of [[], [{ icon: 'sleep', at: .16 }], [{ icon: 'nap', at: .3 }, { icon: 'lunch', at: .6 }], [{ icon: 'lunch', at: .5 }, { icon: 'nap', at: .5 }]]) {
    let last = -1;
    for (let p = 0; p <= 1.0001; p += .01) { const d = roadShare(Math.min(p, 1), stops, PLACES); assert.ok(d >= last && d <= 1.0001, `${p} ${d}`); last = d; }
  }
});

test('the truck sleeps at its stop through the night and drives on in the morning', () => {
  const stops = [{ icon: 'sleep', at: .16 }];
  assert.equal(parked(.1, true, stops), .1);
  assert.equal(parked(.6, true, stops), .16);
  assert.equal(parked(.85, false, stops), .85);
  assert.equal(parked(.6, true, []), .6);
});

test('the corner hourglass, which has no truck to move, still gets its sand', async () => {
  await import('../extension/glass.js');
  const calls = [];
  const ctx = new Proxy({}, { get: (_, name) => (...args) => { calls.push(name); return name.startsWith?.('create') ? { addColorStop() {} } : undefined; }, set: () => true });
  const canvas = { getContext: () => ctx, getBoundingClientRect: () => ({ width: 128, height: 229 }) };
  globalThis.devicePixelRatio = 1;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  const sand = new Sand(canvas, GLASS.b_glass);
  sand.size();
  calls.length = 0;
  sand.show(.4, 0);
  assert.ok(calls.filter(name => name === 'clip').length === 2, 'sand above and below the neck');
});

const NIGHT = [{ icon: 'sleep', at: .16 }];
const places = (p, night) => ({ sand: p, truck: parked(p, night, NIGHT) });

test('coming back at night: the sand goes on from where he left it and the sleeping truck stays', () => {
  const from = comingBack(places(.22, true), places(.34, true));
  assert.deepEqual(from, { sand: .22, truck: .16 });
  assert.equal(between(from, places(.34, true), 1).truck, .16);
});

test('waking up: the sand never runs back, and the truck drives on from its stop', () => {
  const from = comingBack(places(.815, true), places(.82, false));
  assert.deepEqual(from, { sand: .815, truck: .16 });
  let last = from;
  for (let u = 0; u <= 1.0001; u += .05) { const now = between(from, places(.82, false), Math.min(u, 1)); assert.ok(now.sand >= last.sand && now.truck >= last.truck); last = now; }
  assert.ok(Math.abs(last.truck - .82) < 1e-9);
});

test('nothing replays when nothing passed, or when there is nothing to go on', () => {
  assert.equal(comingBack(null, places(.5, false)), null);
  assert.equal(comingBack(places(.5, false), places(.501, false)), null);
  assert.deepEqual(comingBack(places(.6, false), places(.5, false)), null);
});
