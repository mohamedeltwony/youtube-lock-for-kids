// Drives Firefox over WebDriver BiDi. The extension is installed as a temporary add-on, which Firefox removes when it
// quits, so a restart cannot be tested this way.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const FIREFOX = process.env.FIREFOX ?? '/Applications/Firefox.app/Contents/MacOS/firefox';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// BiDi returns values in its own serialised form; this turns them back into plain JSON.
function plain(remote) {
  switch (remote.type) {
    case 'string': case 'number': case 'boolean': return remote.value;
    case 'null': case 'undefined': return null;
    case 'array': return remote.value.map(plain);
    case 'object': return Object.fromEntries(remote.value.map(([k, v]) => [typeof k === 'string' ? k : plain(k), plain(v)]));
    default: return remote.value ?? null;
  }
}

export async function launch({ profile, extension }) {
  mkdirSync(profile, { recursive: true });
  writeFileSync(`${profile}/user.js`, [
    'user_pref("browser.shell.checkDefaultBrowser", false);',
    'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
    'user_pref("browser.aboutwelcome.enabled", false);',
    'user_pref("media.volume_scale", "0.0");', // Tests open YouTube; nobody should have to hear it.
    'user_pref("media.autoplay.default", 5);',
  ].join('\n'));
  const proc = spawn(FIREFOX, ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port', '0',
    '--width', '1440', '--height', '900'], {
    stdio: ['ignore', 'ignore', 'pipe'],
    // Scripting an extension page counts as system access in Firefox; this throwaway test profile allows it.
    env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' },
  });
  const endpoint = await new Promise((resolve, reject) => {
    let log = '';
    proc.stderr.on('data', chunk => {
      log += chunk;
      const match = log.match(/WebDriver BiDi listening on (ws:\/\/\S+)/);
      if (match) resolve(match[1]);
    });
    setTimeout(() => reject(new Error(`Firefox did not start: ${log.slice(-300)}`)), 30000);
  });

  const socket = new WebSocket(`${endpoint}/session`);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0;
  const pending = new Map();
  socket.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    const wait = pending.get(msg.id);
    if (!wait) return;
    pending.delete(msg.id);
    msg.type === 'error' ? wait.reject(new Error(`${msg.error}: ${msg.message}`)) : wait.resolve(msg.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const msgId = ++id;
    pending.set(msgId, { resolve, reject });
    socket.send(JSON.stringify({ id: msgId, method, params }));
    setTimeout(() => { if (pending.delete(msgId)) reject(new Error(`timeout: ${method}`)); }, 30000);
  });

  await send('session.new', { capabilities: {} });
  await send('webExtension.install', { extensionData: { type: 'path', path: extension } });
  await sleep(2500);

  // Firefox gives the extension a random host, so read it from the first-run tab the extension opens.
  const { contexts } = await send('browsingContext.getTree', { maxDepth: 0 });
  const setup = contexts.find(c => c.url.startsWith('moz-extension://'));
  if (!setup) throw new Error(`no extension tab: ${contexts.map(c => c.url).join(', ')}`);
  // URL.origin is "null" for moz-extension addresses, so build it from the parts.
  const { protocol, host } = new URL(setup.url);
  const base = `${protocol}//${host}/`;

  function wrap(context) {
    return {
      go: target => send('browsingContext.navigate', { context, url: target, wait: 'none' }),
      async url() {
        const tree = await send('browsingContext.getTree', { root: context, maxDepth: 0 });
        return tree.contexts[0].url;
      },
      front: async () => {}, // Not allowed for extension pages here, and Firefox keeps the page's five-second check going.
      async evaluate(expression) {
        const out = await send('script.evaluate', {
          expression: `(async () => JSON.stringify(await (${expression})))()`,
          target: { context }, awaitPromise: true,
        });
        if (out.type === 'exception') throw new Error(JSON.stringify(out.exceptionDetails).slice(0, 400));
        const text = plain(out.result);
        return text === null || text === undefined ? null : JSON.parse(text);
      },
      async embedUrl() {
        const tree = await send('browsingContext.getTree', { root: context, maxDepth: 1 });
        const child = tree.contexts[0].children?.[0];
        if (!child) return null;
        // A blocked frame keeps its requested address but shows Firefox's error page.
        const out = await send('script.evaluate', { expression: 'document.documentURI', target: { context: child.context }, awaitPromise: false })
          .catch(error => ({ result: { type: 'string', value: `unreachable: ${error.message}` } }));
        return plain(out.result);
      },
      async setViewport(width, height) {
        await send('browsingContext.setViewport', { context, viewport: { width, height } });
      },
      async shot(file) {
        const { data } = await send('browsingContext.captureScreenshot', { context });
        writeFileSync(file, Buffer.from(data, 'base64'));
      },
      close: () => send('browsingContext.close', { context }),
    };
  }

  async function openTab(url = 'about:blank') {
    const { context } = await send('browsingContext.create', { type: 'tab' });
    const tab = wrap(context);
    if (url !== 'about:blank') await tab.go(url);
    return tab;
  }

  return {
    name: 'Firefox',
    base,
    canRestart: false,
    openTab,
    // Firefox will not navigate an ordinary tab to an extension page, so reuse the tab the extension opened itself.
    openLockPage: async () => wrap(setup.context),
    async stop() {
      await send('browser.close').catch(() => {});
      socket.close();
      await new Promise(r => { proc.once('exit', r); setTimeout(r, 4000); });
      proc.kill('SIGKILL');
    },
  };
}
