// What the games share: a stage in its own units, movement, and a few soft sounds.
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
export const PLATE = { w: 1900, h: 1069 };

export class Stopped extends Error {}

// Movement stops by itself in a hidden tab, because it only advances with the frames the browser draws.
export class Motion {
  constructor() { this.stopped = false; }
  check() { if (this.stopped) throw new Stopped(); }
  tween(ms, draw, ease = smooth) {
    return new Promise((done, fail) => {
      let spent = 0; let last = null;
      const step = now => {
        if (this.stopped) return fail(new Stopped());
        spent += last === null ? 0 : Math.min(60, now - last); last = now;
        const u = Math.min(1, spent / ms);
        draw(ease(u));
        if (u < 1) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
  }
  wait(ms) { return this.tween(ms, () => {}); }
}

export const place = (el, x, y, { turn = 0, flip = 1, size = 1 } = {}) => {
  el.style.transform = `translate(${x}px, ${-y}px) rotate(${turn}deg) scale(${size * flip}, ${size})`;
};
export function picture(name, w, css = '') {
  const el = new Image();
  el.src = name.includes('/') ? name : `art/${name}.webp`;
  el.alt = '';
  el.style.cssText = `width:${w}px;${css}`;
  return el;
}
export function group(cls = '') { const el = document.createElement('div'); el.className = `group ${cls}`; return el; }
export function dot(cls) { const el = document.createElement('i'); el.className = cls; return el; }

// Every tap is answered where it lands, even while the truck is on its way.
export function ripple(e) {
  const el = dot('ripple');
  el.style.left = `${e.clientX}px`; el.style.top = `${e.clientY}px`;
  document.body.append(el);
  setTimeout(() => el.remove(), 700);
}

// `ground` is how high the floor is in the painting (0 bottom, 1 top); `box` is what must always be in the window.
export function makeStage(root, { plate, ground, box }) {
  root.innerHTML = `<img class="plate" src="art/${plate}.webp" alt=""><div class="stage"></div>`;
  const el = root.querySelector('.stage');
  const stage = { el, left: 0, right: box.w, scale: 1 };
  stage.fit = () => {
    const { innerWidth: w, innerHeight: h } = window;
    const floor = Math.max(w / PLATE.w, h / PLATE.h) * PLATE.h * ground;
    const k = Math.min(w / box.w, (h - floor - 12) / box.h, 1.25);
    const x = (w - box.w * k) / 2 - (box.x ?? 0) * k;
    el.style.transform = `translate(${x}px, ${h - floor}px) scale(${k})`;
    Object.assign(stage, { scale: k, left: -x / k, right: (w - x) / k });
    stage.point = e => ({ x: (e.clientX - x) / k, y: (h - floor - e.clientY) / k });
  };
  stage.fit();
  addEventListener('resize', stage.fit);
  return stage;
}

// ---- Sounds: short, low and quiet. They answer what he did and never play by themselves.
let audio;
function out() {
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
  return audio;
}
function tone(freq, to, ms, gain, delay = 0, type = 'sine') {
  try {
    const a = out(); const t = a.currentTime + delay; const o = a.createOscillator(); const g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + ms / 1000);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + ms / 1000);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + ms / 1000 + .05);
  } catch { /* No sound is fine. */ }
}
function hiss(ms, gain, cut, type = 'lowpass') {
  try {
    const a = out(); const n = Math.round(a.sampleRate * ms / 1000); const b = a.createBuffer(1, n, a.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n);
    const s = a.createBufferSource(); const f = a.createBiquadFilter(); const g = a.createGain();
    s.buffer = b; f.type = type; f.frequency.value = cut; g.gain.value = gain; s.connect(f).connect(g).connect(a.destination); s.start();
  } catch { /* No sound is fine. */ }
}
export const sound = {
  sand: () => hiss(420, .10, 1400),
  thud: () => tone(120, 55, 220, .16),
  scrub: () => hiss(260, .05, 2600),
  water: () => hiss(620, .05, 3200, 'highpass'),
  tap: () => tone(330, 300, 120, .05),
  done: () => { tone(392, 392, 420, .06); tone(523, 523, 620, .06, .18); },
};
