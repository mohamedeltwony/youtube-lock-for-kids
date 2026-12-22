#!/usr/bin/env node
// Plays one game in a hidden, silent Chrome: node tests/games.mjs <profile-dir> <shots-dir> <toys|book|glass> [WxH]
// Checks that every tap answers, a round comes to its end, the minutes are reported, and the game ends by itself.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Browser } from './cdp.mjs';

const [profile, shots] = process.argv.slice(2, 4).map(p => resolve(p));
const game = process.argv[4]; const [w, h] = (process.argv[5] ?? '1440x900').split('x').map(Number);
const sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync(shots, { recursive: true });
const browser = new Browser();
browser.start(profile, ['--autoplay-policy=no-user-gesture-required']);
await sleep(1500);
const { id } = await browser.send('Extensions.loadUnpacked', { path: resolve(import.meta.dirname, '../extension') });
await sleep(800);
const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', newWindow: true });
const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
const cdp = (m, p = {}) => browser.send(m, p, sessionId);
const js = async expression => (await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
let n = 0; let failed = 0;
const shot = async name => { const { data } = await cdp('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${shots}/${game}-${w}-${n++}-${name}.png`, Buffer.from(data, 'base64')); };
const say = (ok, text) => { if (!ok) failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${game} ${w}: ${text}`); };
const tap = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
const until = async (what, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await js(what)) return true; await sleep(150); } return false; };

await cdp('Page.enable'); await cdp('Runtime.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.errors = []; addEventListener('error', e => errors.push(e.message)); addEventListener('unhandledrejection', e => errors.push(String(e.reason?.stack ?? e.reason)));
  window.left = 600; window.reported = 0;
  chrome.runtime.sendMessage = async m => m.type === 'played' ? (window.reported += m.seconds, { open: true, limit: 1200, left: window.left }) : { settings: {}, status: { state: 'none', progress: 0, stops: [] }, hasPassword: true, games: { open: false, left: 0, limit: 1200 } };` });
await cdp('Page.navigate', { url: `chrome-extension://${id}/games/play.html?game=${game}&day=0` });
await sleep(1500); await shot('start');

if (game === 'toys') {
  await tap(w * .4, h * .5);
  for (const t of [900, 700, 800, 800, 500]) { await sleep(t); await shot('scoop'); }
  say(await until(`document.querySelector('.stage').dataset.scoops === '1'`, 6000), 'one tap is one scoop');
  await until(`!document.querySelector('.stage').dataset.busy`, 5000);
  for (let i = 0; i < 3; i++) { await tap(w * .6, h * .4); await sleep(400); await tap(w * .6, h * .4); await until(`document.querySelector('.stage').dataset.scoops >= '${i + 2}'`, 7000); }
  await shot('full');
  await sleep(2600); await shot('leaving');
  say(await until(`!document.querySelector('.stage').dataset.busy`, 14000), 'the next truck looks in'); await shot('peek');
  await sleep(1500); say(await js(`!document.querySelector('.stage').dataset.busy && document.querySelector('.stage').dataset.scoops === '0'`), 'and waits for a tap');
  await tap(w * .6, h * .4); await sleep(200);
  say(await until(`!document.querySelector('.stage').dataset.busy`, 9000), 'a tap brings it in'); await shot('again');
}
if (game === 'glass') {
  say(await until(`document.querySelector('.stage').dataset.phase === 'scrub'`, 9000), 'the car drives in'); await shot('dirty');
  let taps = 0;
  while (taps < 24 && await js(`document.querySelector('.stage').dataset.phase === 'scrub'`)) { await tap(w * (.3 + (taps % 5) * .1), h * .6); taps++; await sleep(taps === 3 ? 350 : 760); if (taps === 3 || taps === 9) await shot('scrub'); }
  say(await js(`document.querySelector('.stage').dataset.phase === 'rinse'`), `all the mud turns to foam (${taps} taps)`); await sleep(500); await shot('foam');
  for (taps = 0; taps < 14 && await js(`document.querySelector('.stage').dataset.phase === 'rinse'`); taps++) { await tap(w * (.7 - (taps % 5) * .1), h * .6); await sleep(taps === 1 ? 620 : 1050); if (taps === 1) await shot('water'); }
  say(await js(`document.querySelector('.stage').dataset.phase === 'shine'`), `all the foam is rinsed (${taps} taps)`); await sleep(600); await shot('clean');
  await sleep(3200); await shot('leaving');
  say(await until(`document.querySelector('.stage').dataset.phase === 'peek'`, 14000), 'the clean car drives away and the next looks in'); await sleep(300); await shot('peek');
  await sleep(1500); say(await js(`document.querySelector('.stage').dataset.phase === 'peek'`), 'and waits for a tap');
  await tap(w * .4, h * .5);
  say(await until(`document.querySelector('.stage').dataset.phase === 'scrub'`, 9000), 'a tap brings it in'); await shot('next');
}
if (game === 'book') {
  const paper = `document.querySelector('.paper')`;
  say(await until(`${paper}.dataset.ready`, 5000), 'the page opens');
  // The middle of the widest place of each part, in window pixels, with the part's width there.
  const spots = await js(`(async () => {
    const image = new Image(); image.src = 'art/page_' + ${paper}.dataset.ready + '_parts.png'; await image.decode();
    const c = new OffscreenCanvas(1200, 900).getContext('2d'); c.drawImage(image, 0, 0); const d = c.getImageData(0, 0, 1200, 900).data;
    const best = {}; const r = document.querySelector('.paper canvas').getBoundingClientRect();
    for (let y = 8; y < 900; y += 4) for (let x = 0, from = 0; x <= 1200; x++) {
      const n = d[(y * 1200 + from) * 4]; if (x < 1200 && d[(y * 1200 + x) * 4] === n) continue;
      if (n && (!best[n] || x - from > best[n].w)) best[n] = { w: x - from, x: (x + from) / 2, y }; from = x;
    }
    return Object.values(best).map(p => ({ x: r.left + p.x / 1200 * r.width, y: r.top + p.y / 900 * r.height, w: Math.round(p.w / 1200 * r.width) }));
  })()`);
  const waxes = [4, 0, 2, 5, 3, 2, 1, 6, 0, 1, 3, 5, 2, 4, 6];
  say(await js(`document.querySelector('.turn-page').hidden`), 'no arrow at the start');
  for (const [i, spot] of spots.entries()) {
    const pen = await js(`(() => { const b = document.querySelectorAll('.crayon')[${waxes[i % waxes.length]}].getBoundingClientRect(); return [b.left + b.width / 2, Math.min(innerHeight - 12, b.top + b.height / 2)]; })()`);
    await tap(...pen); await sleep(120); await tap(spot.x, spot.y); await sleep(i === 1 ? 260 : 900); if (i === 1 || i === 6) await shot('colour');
    if (i === 3) { await sleep(700); say(await js(`!document.querySelector('.turn-page').hidden`), 'after four parts another page is offered'); }
  }
  await sleep(900);
  say(await js(`${paper}.dataset.done === ${paper}.dataset.parts`), `all ${spots.length} parts take a colour (${await js(`${paper}.dataset.done`)}), narrowest ${Math.min(...spots.map(p => p.w))} px`); await shot('done');
  const first = await js(`${paper}.dataset.ready`);
  await js(`(() => { document.querySelector('.turn-page').click(); return 1; })()`);
  say(await until(`${paper}.dataset.ready && ${paper}.dataset.ready !== '${first}' && ${paper}.dataset.done === '0'`, 5000), 'the next picture is clean'); await sleep(300); await shot('next');
}
say(await js('window.reported') > 4, 'the minutes are reported');
say(await js(`document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.time, .back, .turn-page:not([hidden]), .paper')].every(e => { const r = e.getBoundingClientRect(); return r.left >= -2 && r.right <= innerWidth + 2 && r.top >= -2; })`), 'nothing leaves the window');
await js('window.left = 12');
say(await until(`document.documentElement.dataset.over === '1'`, 24000), 'the game ends by itself'); await sleep(1100); await shot('bye');
const errors = await js('window.errors'); say(!errors.length, `no errors ${errors.join(' | ').slice(0, 300)}`);
say(await until(`location.pathname === '/lock.html'`, 9000), 'and goes back to the waiting page');
await browser.send('Browser.close').catch(() => {});
process.exit(failed ? 1 : 0);
