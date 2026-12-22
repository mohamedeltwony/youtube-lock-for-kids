// A small hourglass in a corner of YouTube Kids. It grows slowly near the end, so the stop is not a surprise.
(() => {
  const POLL_MS = 5000;
  const SIZES = { calm: 92, soon: 136, last: 190 };

  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:2147483647;pointer-events:none;display:none';
  const root = host.attachShadow({ mode: 'closed' });
  const box = document.createElement('div');
  box.style.cssText = `width:${SIZES.calm}px;padding:10px 12px;border-radius:22px;background:#FFF6E3;box-shadow:0 5px 0 #E3C48F,0 12px 22px #17305c55`;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) box.style.transition = 'width 6s ease';
  root.append(box);
  document.documentElement.append(host);

  // The same painted glass he sees on the waiting page that day.
  let sand = null;
  let progress = 0;
  function build(name) {
    const url = file => chrome.runtime.getURL(`art/${file}.webp`);
    const glass = GLASS[name];
    const layer = 'position:absolute;inset:0;width:100%;height:100%';
    box.innerHTML = `<div style="position:relative;aspect-ratio:${glass.w}/${glass.h}"><img alt="" src="${url(name)}" style="${layer}"><canvas style="${layer}"></canvas><img alt="" src="${url(`${name}_shine`)}" style="${layer}"></div>`;
    sand = new Sand(box.querySelector('canvas'), glass);
    sand.start(() => progress);
    new ResizeObserver(() => sand.resize()).observe(box.querySelector('canvas'));
  }

  let timer;
  async function update() {
    let data;
    try {
      data = await chrome.runtime.sendMessage({ type: 'status' });
    } catch {
      clearInterval(timer); // The extension was reloaded; this copy of the script is no longer connected.
      return;
    }
    const { status } = data;
    if (status.state !== 'session') {
      host.style.display = 'none';
      return;
    }
    host.style.display = 'block';
    box.style.width = `${status.minutesLeft <= 1 ? SIZES.last : status.minutesLeft <= 5 ? SIZES.soon : SIZES.calm}px`;
    progress = status.sessionProgress;
    if (!sand) build(sceneOfDay(Date.now(), data.settings?.wake) === 'book' ? 'b_glass' : 'c_glass');
  }

  update();
  timer = setInterval(update, POLL_MS);
})();
