#!/usr/bin/env node
// Is the ground still? Takes PNG frames of the running page over one whole background loop, for tests/still.py to compare.
// Run: node tests/still.mjs <profile-dir> <out-dir> <scene> <width> <height>
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Browser } from './cdp.mjs';

const [profile, out, scene, width, height] = process.argv.slice(2);
const sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync(out, { recursive: true });
const browser = new Browser();
browser.start(resolve(profile), ['--autoplay-policy=no-user-gesture-required']);
await sleep(1500);
const { id } = await browser.send('Extensions.loadUnpacked', { path: resolve(import.meta.dirname, '../extension') });
await sleep(1000);
const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
await browser.send('Page.enable', {}, sessionId);
await browser.send('Emulation.setDeviceMetricsOverride', { width: Number(width), height: Number(height), deviceScaleFactor: 1, mobile: false }, sessionId);
await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.clear(); const end = Date.now() + 1e8;
  chrome.runtime.sendMessage = async () => ({ status: { state: 'wait', progress: .97, stops: [], nextStart: end }, hasPassword: true, settings: {} });` }, sessionId);
await browser.send('Page.navigate', { url: `chrome-extension://${id}/lock.html?scene=${scene}` }, sessionId);
await sleep(2500);
for (let i = 0; i < 20; i += 1) {
  const { data } = await browser.send('Page.captureScreenshot', { format: 'png' }, sessionId);
  writeFileSync(`${out}/${String(i).padStart(2, '0')}.png`, Buffer.from(data, 'base64'));
  await sleep(330);
}
await browser.stop();
process.exit(0);
