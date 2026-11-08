#!/usr/bin/env node
// Builds one package per browser family from extension/: dist/chromium and dist/firefox, each with a zip.
// Run: node scripts/build.mjs
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const SOURCE = resolve(ROOT, 'extension');
const DIST = resolve(ROOT, 'dist');
const FIREFOX_ID = 'youtube-lock-for-kids@mohamedeltwony.github.io';

const manifest = JSON.parse(readFileSync(resolve(SOURCE, 'manifest.json'), 'utf8'));

const targets = {
  // Chrome, Edge, Brave, Opera, Vivaldi and Arc all take the source manifest as it is.
  chromium: m => m,
  // Firefox runs the background as an event page, not a service worker, and needs a fixed add-on ID for signing.
  firefox: ({ minimum_chrome_version: _, ...m }) => ({
    ...m,
    background: { scripts: ['background.js'], type: 'module' },
    browser_specific_settings: {
      gecko: {
        id: FIREFOX_ID,
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] },
      },
    },
  }),
};

rmSync(DIST, { recursive: true, force: true });
for (const [name, transform] of Object.entries(targets)) {
  const out = resolve(DIST, name);
  mkdirSync(out, { recursive: true });
  cpSync(SOURCE, out, { recursive: true, filter: src => !/(_metadata|\.DS_Store)/.test(src) });
  writeFileSync(resolve(out, 'manifest.json'), `${JSON.stringify(transform(manifest), null, 2)}\n`);
  const zip = resolve(DIST, `youtube-lock-${name}-${manifest.version}.zip`);
  execFileSync('zip', ['-qr', zip, '.'], { cwd: out });
  console.log(`${name}: ${out}`);
  console.log(`${name}: ${zip}`);
}
