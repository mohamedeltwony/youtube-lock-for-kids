#!/usr/bin/env node
// Screenshots one picture (toys, book or glass) in every state and window size, and checks what must always hold:
// nothing leaves the window, the title is never covered, and the sand is still falling after a minute.
// Run side by side: node tests/states.mjs <profile-dir> <shots-dir> <toys|book|glass> <screens|motion>
// Only one window is open at a time in each run, because Chrome slows down a window that is behind another.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Browser } from './cdp.mjs';

const EXTENSION = resolve(import.meta.dirname, '../extension');
const [profile, shots] = process.argv.slice(2, 4).map(p => resolve(p));
const scene = process.argv[4] ?? 'book';
const part = process.argv[5] ?? 'screens';
mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const day = [{ icon: 'lunch', at: .4 }, { icon: 'nap', at: .7 }];
const night = [{ icon: 'sleep', at: .16 }];
const STATES = {
  wait: { state: 'wait', progress: .5, stops: day },
  evening: { state: 'wait', progress: .08, stops: night, sleepAhead: true },
  morning: { state: 'wait', progress: .9, stops: night },
  night: { state: 'night', progress: .6, stops: night },
  session: { state: 'session', progress: 1, stops: day },
  finished: { state: 'finished', progress: .004, stops: day },
  none: { state: 'none', progress: 0, stops: [] },
};
const SIZES = [[1920, 1080], [1440, 900], [1366, 650], [1280, 720], [1100, 1000], [1024, 768], [768, 1024], [761, 900], [759, 900], [683, 650], [600, 600], [375, 812], [360, 780], [320, 640]];

const browser = new Browser();
browser.start(profile, ['--autoplay-policy=no-user-gesture-required']);
await sleep(1500);
const { id } = await browser.send('Extensions.loadUnpacked', { path: EXTENSION });
await sleep(1000);

let failed = 0;
const say = (ok, text) => { if (!ok) failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${scene}: ${text}`); };

async function page(status, [width, height], { seen = null, calm = false } = {}) {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', newWindow: true });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  await browser.send('Page.enable', {}, sessionId);
  await browser.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
  if (calm) await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
  // Six hours of waiting left at half way, so a minute of testing barely moves the sand level.
  const nextStart = Date.now() + 12 * 3600000 * (1 - status.progress);
  const data = { status: { ...status, nextStart }, hasPassword: true, settings: {}, parent: null, games: { open: status.state === 'wait', left: 900, limit: 1200 } };
  await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    chrome.runtime.sendMessage = async () => (${JSON.stringify(data)});
    ${seen === null ? 'localStorage.clear();' : `localStorage.setItem('last-seen', JSON.stringify({ end: ${nextStart}, sand: ${seen}, truck: ${seen} }));`}
  ` }, sessionId);
  await browser.send('Page.navigate', { url: `chrome-extension://${id}/lock.html?scene=${scene}` }, sessionId);
  await sleep(700);
  return {
    async evaluate(expression) { return (await browser.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value; },
    size: ([w, h]) => browser.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, sessionId),
    async shot(name) { const { data: png } = await browser.send('Page.captureScreenshot', { format: 'png' }, sessionId); writeFileSync(`${shots}/${name}.png`, Buffer.from(png, 'base64')); },
    close: () => browser.send('Target.closeTarget', { targetId }),
  };
}

const CHECK = `(() => {
  const box = s => [...document.querySelectorAll(s)].map(e => [s, e.getBoundingClientRect()]).filter(([, r]) => r.width);
  const out = box('h1, .copy p, .adult, .go, .toybox, .rig, .truck, .glass, .stop, .groove img')
    .filter(([, r]) => r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1).length;
  const text = [...document.querySelectorAll('h1, .copy p')].map(e => { const r = document.createRange(); r.selectNodeContents(e); const { left, right } = r.getBoundingClientRect(), { top, bottom } = e.getBoundingClientRect(); return { left, right, top, bottom }; });
  const over = s => box(s).some(([, y]) => text.some(x => x.left < y.right - 2 && y.left < x.right - 2 && x.top < y.bottom - 2 && y.top < x.bottom - 2));
  const cross = (a, b) => box(a).some(([, x]) => box(b).some(([, y]) => x.left < y.right - 2 && y.left < x.right - 2 && x.top < y.bottom - 2 && y.top < x.bottom - 2));
  const lost = [cross('.toybox', '.glass') && 'toy box over the glass', cross('.toybox', '.truck') && 'toy box over the truck', over('.toybox') && 'toy box over the words', cross('.groove img:last-child', '.glass') && 'garage behind the glass', cross('.truck', '.glass') && 'truck behind the glass'];
  const [tree, truck] = [document.querySelector('.tree'), document.querySelector('.truck')];
  if (tree && Number(tree.style.opacity) === 1) {
    const w = tree.getBoundingClientRect(), t = truck.getBoundingClientRect(), kind = tree.src.match(/b_(plate|phone|square)/)[1];
    const [x0, y0, x1, y1] = { plate: [.652, .562, .8, .772], phone: [.552, .687, .795, .812], square: [.652, .648, .796, .812] }[kind];
    if (t.left < w.left + x1 * w.width - 6 && t.right > w.left + x0 * w.width + 6 && t.bottom > w.top + y0 * w.height && t.bottom < w.top + y1 * w.height) lost.push('truck behind the tree');
  }
  const art = document.querySelector('.world, .plate').getBoundingClientRect();
  if (art.left > 0 || art.top > 0 || art.right < innerWidth || art.bottom < innerHeight) lost.push('a gap beside the picture');
  return { out, lost: lost.filter(Boolean).join(), overflow: document.documentElement.scrollWidth > innerWidth, covered: ['.glass', '.adult', '.go'].filter(over).join(), font: document.fonts.check('800 40px "Baloo Bhaijaan 2"', 'وصلنا'), pictures: [...document.images].every(i => i.complete && i.naturalWidth) };
})()`;

if (part === 'screens') {
  let screens = 0;
  const problems = [];
  for (const [name, status] of Object.entries(STATES)) {
    const tab = await page(status, SIZES[0]);
    await tab.evaluate(`Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode().catch(() => {}))]).then(() => 1)`);
    for (const size of SIZES) {
      await tab.size(size);
      // Wait for the page itself to take the new size and draw it, however busy the computer is.
      await tab.evaluate(`new Promise(done => { const look = () => innerWidth === ${size[0]} && innerHeight === ${size[1]} ? requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 60))) : setTimeout(look, 20); look(); })`);
      const r = await tab.evaluate(CHECK);
      screens += 1;
      if (r.out || r.lost || r.overflow || r.covered || !r.font || !r.pictures) problems.push(`${name} ${size.join('x')} ${JSON.stringify(r)}`);
      await tab.shot(`${scene}-${name}-${size[0]}`);
    }
    await tab.close();
  }
  problems.sort().forEach(p => console.log('     ', p));
  if (scene === 'book') {
    // Drive the whole road, so no part of the wait loses the truck.
    for (let p = .02; p < 1; p += .04) {
      const tab = await page({ ...STATES.wait, progress: p }, [1440, 900]);
      const r = await tab.evaluate(CHECK);
      if (r.out || r.lost) problems.push(`road at ${p.toFixed(2)} ${JSON.stringify(r)}`);
      await tab.close();
    }
    problems.slice().sort().filter(x => x.startsWith('road')).forEach(x => console.log('     ', x));
  }
  say(!problems.length, `${screens} screens, ${problems.length} with a problem`);
} else {

  const where = `(document.querySelector('.rig')?.getBoundingClientRect().left ?? document.querySelector('.groove i')?.getBoundingClientRect().width ?? document.querySelector('.truck').style.left)`;
  const back = await page(STATES.wait, [1440, 900], { seen: .1 });
  const before = await back.evaluate(where);
  await sleep(5200);
  const after = await back.evaluate(where);
  say(before !== after, `coming back shows the journey since he left (${before} to ${after})`);
  await back.close();

  const calm = await page(STATES.wait, [1440, 900], { calm: true });
  say(await calm.evaluate(`!document.querySelector('video') && !document.getAnimations().some(a => a.playState === 'running')`), 'no motion under reduced motion');
  await calm.close();

  const long = await page(STATES.wait, [1440, 900]);
  await sleep(61500);
  const grab = `(() => { const c = document.querySelector('canvas').getContext('2d', { willReadFrequently: true }); const { width, height } = c.canvas; return [...c.getImageData(0, 0, width, height).data].reduce((s, v, i) => (s * 31 + v * (i % 97)) % 1000000007, 7); })()`;
  const first = await long.evaluate(grab);
  await sleep(400);
  const second = await long.evaluate(grab);
  say(first !== second, 'the sand is still falling after a minute');
  say(await long.evaluate(`(() => { const v = document.querySelector('video'); return !v || (!v.paused && v.currentTime > 0); })()`), 'the background is still alive after a minute');
}
await browser.stop();
process.exit(failed ? 1 : 0);
