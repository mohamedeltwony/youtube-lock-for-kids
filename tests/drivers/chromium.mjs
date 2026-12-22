// Drives a Chromium browser (Chrome, Brave, Edge) over the DevTools pipe.
import { writeFileSync } from 'node:fs';
import { Browser } from '../cdp.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
// Headless Chrome announces itself as HeadlessChrome, and YouTube Kids refuses that as an old browser.
const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36';

export async function launch({ profile, extension }) {
  const browser = new Browser();
  browser.start(profile, [`--user-agent=${USER_AGENT}`]);
  await sleep(1500);
  const { id } = await browser.send('Extensions.loadUnpacked', { path: extension });
  await sleep(1500);

  async function openTab(url = 'about:blank') {
    const { targetId } = await browser.send('Target.createTarget', { url });
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    await browser.send('Page.enable', {}, sessionId);
    await browser.send('Runtime.enable', {}, sessionId);
    return {
      go: target => browser.send('Page.navigate', { url: target }, sessionId),
      async url() {
        const { entries, currentIndex } = await browser.send('Page.getNavigationHistory', {}, sessionId);
        return entries[currentIndex].url;
      },
      front: () => browser.send('Target.activateTarget', { targetId }),
      async evaluate(expression) {
        const { result, exceptionDetails } = await browser.send('Runtime.evaluate',
          { expression, awaitPromise: true, returnByValue: true }, sessionId);
        if (exceptionDetails) throw new Error(JSON.stringify(exceptionDetails).slice(0, 400));
        return result.value;
      },
      async embedUrl() {
        const { frameTree } = await browser.send('Page.getFrameTree', {}, sessionId);
        const inProcess = frameTree.childFrames?.[0]?.frame?.url;
        if (inProcess) return inProcess;
        // A cross-site frame can run in its own process; its target keeps the requested address, so ask the frame.
        const { targetInfos } = await browser.send('Target.getTargets');
        const frame = targetInfos.find(t => t.type === 'iframe' && t.parentFrameId === frameTree.frame.id)
          ?? targetInfos.find(t => t.type === 'iframe');
        if (!frame) return undefined;
        const attached = await browser.send('Target.attachToTarget', { targetId: frame.targetId, flatten: true });
        const { result } = await browser.send('Runtime.evaluate', { expression: 'location.href', returnByValue: true }, attached.sessionId);
        return result.value;
      },
      async shot(file) {
        const { data } = await browser.send('Page.captureScreenshot', { format: 'png' }, sessionId);
        writeFileSync(file, Buffer.from(data, 'base64'));
      },
      close: () => browser.send('Target.closeTarget', { targetId }),
    };
  }

  return {
    name: 'Chromium',
    base: `chrome-extension://${id}/`,
    canRestart: true,
    openTab,
    openLockPage: () => openTab(`chrome-extension://${id}/lock.html`),
    stop: () => browser.stop(),
  };
}
