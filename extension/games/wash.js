// The truck wash. Tap (or rub) to scrub the mud into foam, then tap to rinse it off, and the clean car drives away.
// Every tap works on the nearest spot, so there is nothing to aim at. The steps are adapted from Car Wash in
// tiny-taps, MIT License, Copyright (c) 2026 Islamtahsinul. See NOTICES.txt.
import { calm, dot, group, makeStage, mix, picture, place, ripple, sound } from './kit.js';

// Spots are fractions of each picture, from its left and its bottom, kept clear of the eye and the smile.
const CARS = [
  { name: 'fire', w: 760, h: 531, spots: [[.23, .20], [.45, .32], [.60, .46], [.84, .60], [.86, .32], [.70, .20]] },
  { name: 'tractor', w: 690, h: 557, spots: [[.22, .50], [.38, .34], [.54, .42], [.84, .66], [.88, .36], [.68, .20]] },
  { name: '../art/c_truck.webp', w: 740, h: 493, spots: [[.23, .46], [.46, .36], [.62, .30], [.66, .66], [.84, .62], [.23, .20]] },
];
const BOX = { w: 1280, h: 700 };
const HOME = { sponge: [1040, -8], hose: [1030, 10] };
// The painted nozzle ends at its yellow collar; from there one ribbed hose is drawn, long enough to leave the picture.
const HOSE = 'M131 -48C136 2 178 34 244 66S430 210 760 460';
const PIPE = `<path d="${HOSE}" stroke="#28618F" stroke-width="26"/><path d="${HOSE}" stroke="#3E86BF" stroke-width="26" stroke-dasharray="7 2.6"/>
  <path d="${HOSE}" stroke="#A9D3F0" stroke-width="7" stroke-dasharray="7 2.6" opacity=".6" transform="translate(4 -6)"/>`;

export function nearest(spots, at) {
  return spots.reduce((best, s) => (!best || Math.hypot(s.x - at.x, s.y - at.y) < Math.hypot(best.x - at.x, best.y - at.y) ? s : best), null);
}

export function wash(root, motion, day) {
  const stage = makeStage(root, { plate: 'wash', ground: .075, box: BOX });
  const add = (el, z, parent = stage.el) => { el.style.zIndex = z; parent.append(el); return el; };
  const sponge = add(picture('sponge', 190), 8);
  const hose = add(group(), 8); // Its pipe runs down and out of the picture, so it is never cut off in the air.
  hose.innerHTML = `<svg class="pipe" width="10" height="10" viewBox="0 0 10 10">${PIPE}</svg>`;
  hose.append(picture('hose', 210, 'clip-path:inset(0 0 15.5% 0)'));
  let tool = sponge; let at = HOME.sponge;
  const put = (x, y) => { at = [x, y]; place(tool, x, y); };
  const carry = async (x, y, ms) => { const [a, b] = at; await motion.tween(ms, u => put(mix(a, x, u), mix(b, y, u))); };
  const pick = name => {
    tool = name === 'hose' ? hose : sponge;
    sponge.style.opacity = +(tool === sponge); hose.style.opacity = +(tool === hose);
    put(...HOME[name]);
  };
  const goHome = () => carry(...HOME[tool === hose ? 'hose' : 'sponge'], 420);

  // come → scrub → rinse → shine → leave → peek (the next car looks in and waits for a tap) → come
  let round = day; let car; let carAt = 0; let x0; let spots; let phase; let busy = false; let next = null; let ending = null; let idle = 2;
  const enter = name => { phase = name; stage.el.dataset.phase = name; };
  const drive = (to, ms, ease) => {
    const from = carAt;
    return motion.tween(ms, u => { carAt = mix(from, to, u); place(car, carAt, calm ? 0 : Math.abs(Math.sin(carAt / 55)) * 3 * Math.min(1, Math.abs(to - carAt) / 160)); }, ease);
  };

  function bring() {
    car?.remove(); pick('sponge'); sponge.style.opacity = 0;
    const { name, w, h, spots: list } = CARS[round++ % CARS.length];
    x0 = (BOX.w - w) / 2 - 20;
    car = add(group('shade'), 4); car.style.setProperty('--w', `${w}px`);
    car.append(picture(name, w));
    spots = list.map(([fx, fy], i) => {
      const size = 146 + (i * 41) % 36;
      const css = `left:${fx * w - size / 2}px;bottom:${fy * h - size / 2}px;`;
      const mud = picture(`mud${i % 4 + 1}`, size, `${css}rotate:${(i * 67) % 360}deg`);
      const foam = picture(`foam${i % 3 + 1}`, size * 1.12, `${css}opacity:0`);
      car.append(foam, mud);
      return { x: x0 + fx * w, y: fy * h, mud, foam, rubs: 0 };
    });
    carAt = stage.right + 40; place(car, carAt, 0);
  }
  async function come() {
    enter('come');
    await drive(x0, 5000);
    await motion.tween(300, u => { sponge.style.opacity = u; });
    enter('scrub');
  }

  async function scrub(s) {
    await carry(s.x - 95, s.y - 60, 190); sound.scrub();
    s.rubs += 1; const [a, b] = [(s.rubs - 1) / 2, s.rubs / 2];
    await motion.tween(480, u => {
      put(s.x - 95 + Math.sin(u * 12.6) * 34, s.y - 74 + Math.cos(u * 12.6) * 14);
      const done = mix(a, b, u);
      s.mud.style.opacity = 1 - done ** 1.6; s.mud.style.scale = 1 - done * .3; s.foam.style.opacity = done; s.foam.style.scale = .5 + done * .5;
    });
    if (spots.every(q => q.rubs > 1)) { await goHome(); pick('hose'); enter('rinse'); }
  }

  async function rinse(s) {
    await carry(s.x + 190, Math.max(0, s.y - 240), 240); sound.water();
    // One soft stream from the nozzle to the foam, with drops that bounce off where it lands.
    const jet = add(group(), 7);
    const splash = Array.from({ length: 12 }, () => add(dot('drop'), 9));
    const from = [at[0] + 40, at[1] + 212];
    const arc = `M${from[0]} ${10 - from[1]}Q${mix(from[0], s.x, .55)} ${10 - Math.max(from[1], s.y) - 70} ${s.x} ${10 - s.y}`;
    jet.innerHTML = `<svg class="pipe water" width="10" height="10" viewBox="0 0 10 10">${[['#6DB9E6', 46, .55], ['#A9DBF6', 30, .8], ['#F4FCFF', 7, .9]].map(([c, w, o], i) => `<path d="${arc}" stroke="${c}" stroke-width="${w}" opacity="${o}"${i === 2 ? ' stroke-dasharray="110 22"' : ''}/>`).join('')}</svg>`;
    const glint = jet.querySelector('path:last-child');
    await motion.tween(820, u => {
      const seen = Math.min(1, u * 8, (1 - u) * 8);
      jet.style.opacity = seen; glint.style.strokeDashoffset = -u * 420;
      splash.forEach((d, i) => { const v = (u * 2 + (i * 5 % 12) / 12) % 1; place(d, s.x + (i - 5.5) * 17 * v, s.y + 26 + Math.sin(v * Math.PI) * (26 + (i * 37) % 50), { size: .55 + (i * 7 % 5) * .18 }); d.style.opacity = seen * (1 - v); });
      s.foam.style.opacity = 1 - u; s.foam.style.translate = `0 ${u * 46}px`;
    });
    [jet, ...splash].forEach(d => d.remove());
    s.clean = true;
    if (spots.every(q => q.clean)) await shine();
  }

  async function shine() {
    enter('shine');
    await goHome(); sound.done();
    const gleams = [[.2, .75], [.55, .9], [.82, .7]].map(([fx, fy]) => { const g = add(dot('gleam'), 6, car); g.style.left = `${fx * 700}px`; g.style.bottom = `${fy * 480}px`; return g; });
    await motion.tween(1700, u => gleams.forEach((g, i) => { const v = Math.max(0, Math.min(1, u * 1.6 - i * .28)); g.style.opacity = Math.sin(v * Math.PI); g.style.transform = `scale(${.6 + v * .5})`; }));
    await leave();
  }
  async function leave() {
    enter('leave');
    await goHome();
    await drive(stage.left - 860, 4400, t => t ** 1.5);
    if (ending) { enter('end'); ending(); return; }
    bring(); enter('come');
    await drive(stage.right - 230, 1700);
    next = null; enter('peek');
  }

  const left = () => spots.filter(s => (phase === 'scrub' ? s.rubs < 2 : !s.clean));
  const steps = { scrub: p => scrub(nearest(left(), p)), rinse: p => rinse(nearest(left(), p)), peek: come };
  async function act(point) {
    if (busy) { next = point; return; }
    if (!steps[phase]) return;
    busy = true; idle = 0;
    do {
      next = null;
      const now = phase;
      await steps[now](point);
      point = now === phase ? next : null; // A tap that was waiting does not carry over to the next step.
    } while (point);
    busy = false; idle = 0;
  }
  const safe = p => p.catch(e => { if (!motion.stopped) throw e; });

  root.addEventListener('pointerdown', e => { sound.tap(); ripple(e); safe(act(stage.point(e))); });
  root.addEventListener('pointermove', e => { if (e.buttons && !busy && phase !== 'peek') safe(act(stage.point(e))); });
  // When nobody taps for a while, the sponge, the hose or the waiting car moves a little, as an invitation.
  const hint = setInterval(() => {
    idle += 1;
    if (busy || calm || document.hidden || idle % 9 !== 4 || !steps[phase]) return;
    busy = true; const [a, b] = at; const c = carAt;
    const nod = phase === 'peek' ? drive(c - 60, 700).then(() => drive(c, 800)) : carry(a - 90, b + 90, 700).then(() => carry(a, b, 800));
    safe(nod.then(() => { busy = false; if (next) return act(next); }));
  }, 1000);
  bring(); busy = true; safe(come().then(() => { busy = false; }));

  return {
    sleeper: '../art/c_truck_sleep.webp', side: 'middle',
    // The car that is being washed gets 14 more seconds, then drives off to rest.
    finish: () => new Promise(done => {
      ending = done;
      const go = () => {
        if (phase === 'end' || phase === 'leave' || phase === 'shine') return;
        if (busy) return void setTimeout(go, 300);
        if (phase === 'peek') { busy = true; home(); return; }
        busy = true; safe(leave());
      };
      const home = () => { enter('end'); safe(drive(stage.right + 60, 1500).then(done)); }; // A car that only looks in goes back.
      setTimeout(go, phase === 'peek' ? 0 : 14000);
    }),
    stop: () => clearInterval(hint),
  };
}
