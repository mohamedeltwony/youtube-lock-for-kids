// Colouring. He picks a crayon and taps a part of the picture; any colour is right, and he can change his mind.
// Each picture is a pencil drawing from the same book as the waiting page, with a hidden map that says which part is where.
import { calm, ripple, sound } from './kit.js';

export const PAGES = ['truck', 'house', 'digger', 'tractor', 'fire', 'garage'];
const SIZE = { w: 1200, h: 900 };
const ENOUGH = 4; // parts, after which another page is offered; he never has to finish one
const REACH = 150; // a tap on a line, an eye or a tiny gap goes to the nearest part within this distance
const WAX = { red: '#E4604F', orange: '#F18A3C', yellow: '#F9CC4A', green: '#83B555', blue: '#6FA9D4', violet: '#9A70B5', brown: '#A8744B' };
const NAMES = ['أحمر', 'برتقالي', 'أصفر', 'أخضر', 'أزرق', 'بنفسجي', 'بني'];
const NEXT = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M42 12 20 32l22 20" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// The map keeps the part's number times ten in its red channel, so a small rounding error cannot change it.
export const partAt = (map, x, y, w = SIZE.w, h = SIZE.h) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : map[y * w + x]);
export function nearestPart(map, x, y, w = SIZE.w, h = SIZE.h, reach = REACH) {
  [x, y] = [Math.round(x), Math.round(y)];
  for (let r = 0; r <= reach; r += 3) {
    for (let a = 0; a < 6.28; a += r ? Math.min(.5, 6 / r) : 7) {
      const part = partAt(map, Math.round(x + r * Math.cos(a)), Math.round(y + r * Math.sin(a)), w, h);
      if (part) return part;
    }
  }
  return 0;
}

const blank = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
async function load(name) {
  const image = new Image();
  image.src = `art/page_${name}_parts.png`;
  await image.decode();
  const ctx = blank(SIZE.w, SIZE.h).getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const { data } = ctx.getImageData(0, 0, SIZE.w, SIZE.h);
  const map = new Uint8Array(SIZE.w * SIZE.h); const parts = [];
  for (let i = 0; i < map.length; i++) {
    const n = Math.round(data[i * 4] / 10); map[i] = n;
    if (!n) continue;
    const x = i % SIZE.w; const y = (i / SIZE.w) | 0;
    const p = parts[n] ??= { x0: x, y0: y, x1: x, y1: y, wax: null, turn: 0 };
    if (x < p.x0) p.x0 = x; if (x > p.x1) p.x1 = x; if (y > p.y1) p.y1 = y;
  }
  parts.forEach((p, n) => {
    const [w, h] = [p.x1 - p.x0 + 1, p.y1 - p.y0 + 1];
    const c = p.shape = blank(w, h); const s = c.getContext('2d'); const out = s.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (map[(y + p.y0) * SIZE.w + x + p.x0] === n) out.data[(y * w + x) * 4 + 3] = 255;
    s.putImageData(out, 0, 0);
  });
  return { map, parts };
}

export function paint(root, motion, day) {
  root.innerHTML = `<img class="plate" src="art/desk.webp" alt="">
    <div class="paper"><canvas width="${SIZE.w}" height="${SIZE.h}"></canvas><div class="wax"></div><img class="lines" alt=""></div>
    <div class="crayons">${Object.keys(WAX).map((name, i) => `<button class="crayon" type="button" data-wax="${name}" aria-label="${NAMES[i]}" aria-pressed="${i === 0}"><img src="art/crayon_${name}.webp" alt=""></button>`).join('')}</div>
    <button class="turn-page" type="button" aria-label="صورة تانية" hidden>${NEXT}</button>`;
  const [paper, canvas, lines, crayons, turn] = ['.paper', 'canvas', '.lines', '.crayons', '.turn-page'].map(s => root.querySelector(s));
  const ctx = canvas.getContext('2d');
  let wax = 'red'; let page = day; let idle = 0; let sheet = null;

  async function open() {
    const name = PAGES[page % PAGES.length];
    sheet = null; turn.hidden = true; idle = 0; delete paper.dataset.ready;
    const next = await load(name);
    lines.src = `art/page_${name}.webp`;
    await lines.decode().catch(() => {});
    ctx.clearRect(0, 0, SIZE.w, SIZE.h);
    sheet = next; Object.assign(paper.dataset, { ready: name, parts: next.parts.filter(Boolean).length, done: 0 });
  }

  async function colour(e) {
    if (!sheet) return;
    const r = canvas.getBoundingClientRect();
    const [x, y] = [(e.clientX - r.left) / r.width * SIZE.w, (e.clientY - r.top) / r.height * SIZE.h];
    const { map, parts } = sheet; const mine = sheet;
    const p = parts[nearestPart(map, x, y)];
    if (!p || p.wax === wax) return;
    p.wax = wax; const turnNo = ++p.turn; sound.scrub();
    const [w, h] = [p.shape.width, p.shape.height];
    const ink = blank(w, h); const c = ink.getContext('2d');
    c.drawImage(p.shape, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = WAX[wax]; c.fillRect(0, 0, w, h);
    // The colour grows out from his finger to the farthest corner of the part.
    const far = Math.hypot(Math.max(Math.abs(x - p.x0), Math.abs(p.x1 - x)), Math.max(Math.abs(y - p.y0), Math.abs(p.y1 - y))) + 4;
    const current = () => sheet === mine && p.turn === turnNo;
    if (!calm) {
      await motion.tween(260 + far * .7, u => {
        if (!current()) return;
        ctx.save(); ctx.beginPath(); ctx.arc(x, y, far * u, 0, 7); ctx.clip(); ctx.drawImage(ink, p.x0, p.y0); ctx.restore();
      });
    }
    if (!current()) return;
    ctx.drawImage(ink, p.x0, p.y0);
    const all = parts.filter(Boolean); const done = all.filter(q => q.wax).length;
    paper.dataset.done = done;
    if (done === all.length && !mine.cheered) { mine.cheered = true; sound.done(); }
    if (done >= Math.min(ENOUGH, all.length)) turn.hidden = false;
  }

  function fit() {
    const { innerWidth: w, innerHeight: h } = window;
    const pen = Math.min((w - 16) / 7, h * .14, 122);
    const tall = pen * (w < 700 ? 1.5 : 1.92);
    const top = w < 700 ? 84 : Math.max(20, h * .035);
    const size = Math.min(108, Math.max(76, w * .085));
    const room = w < 700 ? 24 : Math.max(2 * (size + 44), 200);
    const width = Math.min(w - room, (h - top - tall - 16) * SIZE.w / SIZE.h); const height = width * SIZE.h / SIZE.w;
    const y = top + Math.max(0, (h - top - tall - 16 - height) / 2);
    paper.style.cssText = `width:${width}px;height:${height}px;top:${y}px`;
    crayons.querySelectorAll('.crayon').forEach(el => { el.style.cssText = `width:${pen}px;height:${tall}px`; el.firstElementChild.style.width = `${pen * .76}px`; });
    Object.assign(turn.style, { width: `${size}px`, left: `${w < 700 ? 18 : Math.max(16, (w - width) / 2 - size - 28)}px`, top: `${w < 700 ? y + height + 24 : y + height / 2 - size / 2}px` });
  }

  const choose = pen => {
    wax = pen.dataset.wax; sound.tap();
    crayons.querySelectorAll('.crayon').forEach(c => c.setAttribute('aria-pressed', c === pen));
  };
  root.addEventListener('pointerdown', e => {
    idle = 0; crayons.classList.remove('nudge');
    const pen = e.target.closest('.crayon');
    if (pen) choose(pen);
    else if (e.target.closest('.paper')) { ripple(e); colour(e).catch(err => { if (!motion.stopped) throw err; }); }
  });
  crayons.addEventListener('click', e => { const pen = e.target.closest('.crayon'); if (pen && e.detail === 0) choose(pen); }); // The keyboard.
  turn.addEventListener('click', () => { page += 1; open(); });
  addEventListener('resize', fit);
  const hint = setInterval(() => { idle += 1; if (!document.hidden && idle % 14 === 7) { crayons.classList.remove('nudge'); void crayons.offsetWidth; crayons.classList.add('nudge'); } }, 1000);
  open(); fit();

  return {
    sleeper: '../art/b_truck_sleep.webp', side: 'middle',
    finish: () => motion.wait(25000), // His picture stays as it is; he gets a little time for the last parts.
    stop: () => clearInterval(hint),
  };
}
