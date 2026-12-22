// The digger. A tap fills one scoop; four scoops fill the truck, it drives away, and an empty one backs in.
// The arm (two-link reach, elbow up) and the rule that one tap can wait its turn are adapted from Dig Site in
// tiny-taps, MIT License, Copyright (c) 2026 Islamtahsinul. See NOTICES.txt.
import { calm, dot, group, makeStage, mix, picture, place, ripple, sound } from './kit.js';

export const HINGE = { x: 1023, y: 221 };
export const BOOM = 361;
export const STICK = 296;
const FULL = 4;
const PILE = 735;
const BED = { x: 468, y: 300 };
// Where the bucket's pin is and how far the bucket is turned (0 digs, 85 carries, below 0 tips out).
const POSE = {
  rest: [800, 350, 42], above: [800, 360, 4], dig: [785, 205, 4], full: [728, 236, 82], lift: [742, 500, 86],
  over: [520, 560, 84], tip: [500, 556, -34], hello: [770, 420, 22],
};

// Angles of both links that bring the bucket's pin to (x, y), with the elbow above. y grows upwards.
export function reach(x, y) {
  const [dx, dy] = [x - HINGE.x, y - HINGE.y];
  const d = Math.min(BOOM + STICK - .01, Math.max(BOOM - STICK + .01, Math.hypot(dx, dy)));
  const to = Math.atan2(dy, dx);
  const bend = Math.acos((BOOM ** 2 + d ** 2 - STICK ** 2) / (2 * BOOM * d));
  const elbow = a => ({ a, x: HINGE.x + BOOM * Math.cos(a), y: HINGE.y + BOOM * Math.sin(a) });
  const [p, q] = [elbow(to + bend), elbow(to - bend)];
  const e = p.y > q.y ? p : q;
  const tip = { x: HINGE.x + d * Math.cos(to), y: HINGE.y + d * Math.sin(to) };
  return { boom: e.a, stick: Math.atan2(tip.y - e.y, tip.x - e.x), elbow: e, tip };
}

export function dig(root, motion) {
  const stage = makeStage(root, { plate: 'dig', ground: .1, box: { x: -70, w: 1570, h: 790 } });
  const add = (el, z, parent = stage.el) => { el.style.zIndex = z; parent.append(el); return el; };

  const truck = add(group('shade'), 1); truck.style.setProperty('--w', '595px');
  const load = add(picture('heap', 300, 'transform-origin:50% 100%'), 1, truck);
  add(picture('../art/c_truck.webp', 595), 2, truck);
  const body = add(group('shade'), 3); body.style.setProperty('--w', '567px');
  body.append(picture('digger', 567)); place(body, 868, 0);
  // Drawn pointing right with the hinge at the left, so both links are mirrored to reach left with the light still on top.
  const link = (name, w, pin, z) => add(picture(name, w, `transform-origin:${pin[0]}px ${pin[1]}px;left:${-pin[0]}px;bottom:auto;top:${-pin[1]}px`), z);
  const boom = link('boom', 465, [64, 59], 6);
  const stick = link('stick', 365, [44, 39], 5);
  const bucket = add(group(), 4);
  const sand = add(picture('clump', 150, 'left:-128px;bottom:auto;top:44px;transform:rotate(-86deg)'), 1, bucket);
  add(picture('bucket', 201, 'left:-124px;bottom:auto;top:-24px'), 2, bucket);
  const pile = add(picture('heap', 390, `left:${PILE - 195}px;transform-origin:50% 100%`), 7);

  let pose = POSE.rest;
  const show = p => {
    pose = p;
    const { boom: a, stick: b, elbow, tip } = reach(p[0], p[1]);
    const deg = r => 180 - r * 180 / Math.PI;
    boom.style.transform = `translate(${HINGE.x}px, ${-HINGE.y}px) rotate(${deg(a)}deg) scaleX(-1)`;
    stick.style.transform = `translate(${elbow.x}px, ${-elbow.y}px) rotate(${deg(b)}deg) scaleX(-1)`;
    place(bucket, tip.x, tip.y, { turn: p[2] });
  };
  const move = (to, ms) => { const from = pose; return motion.tween(ms, u => show(from.map((v, i) => mix(v, to[i], u)))); };
  const setLoad = n => { place(load, BED.x - 156, BED.y - 66 + n * 12, { size: n ? .64 + n * .04 : .01 }); load.style.opacity = n ? 1 : 0; };
  const setPile = s => { pile.style.transform = `scale(${mix(.8, 1, s)}, ${s})`; };
  let away = 0;
  const drive = x => { away = x; place(truck, x, calm ? 0 : Math.abs(Math.sin(x / 46)) * 4); };
  const gone = () => stage.left - 720;

  let scoops = 0; let parked = true; let working = false; let digging = false; let waiting = false; let ending = null; let idle = 3;
  setLoad(0); setPile(1); sand.style.opacity = 0; show(POSE.rest); drive(0);

  async function pour() {
    sand.style.opacity = 0;
    const clump = add(picture('clump', 150), 0); const from = { x: pose[0] - 110, y: pose[1] - 130 };
    const grains = Array.from({ length: 9 }, (_, i) => ({ el: add(dot('grain'), 3), x: BED.x - 60 + i * 15, hop: 26 + (i * 37) % 40 }));
    sound.sand();
    await motion.tween(330, u => {
      place(clump, mix(from.x, BED.x - 75, u), mix(from.y, BED.y - 30, u));
      grains.forEach((g, i) => place(g.el, mix(from.x + 40 + i * 7, g.x, u), mix(from.y + 30, BED.y + 26, Math.max(0, u * 1.2 - i * .02))));
    }, t => t * t);
    clump.remove(); sound.thud();
    const [a, b] = [scoops, scoops + 1]; scoops = b; digging = false;
    await motion.tween(340, u => { setLoad(mix(a, b, u)); grains.forEach(g => { g.el.style.opacity = 1 - u; }); });
    grains.forEach(g => g.el.remove());
  }

  async function scoop() {
    digging = true;
    const size = 1 - scoops * .16;
    await move(POSE.above, 480);
    await move([POSE.dig[0], mix(120, POSE.dig[1], size), POSE.dig[2]], 460); sound.sand();
    sand.style.opacity = 1;
    await Promise.all([move(POSE.full, 520), motion.tween(520, u => setPile(size - .16 * u))]);
    await move(POSE.lift, 620);
    await move(POSE.over, 620);
    await Promise.all([move(POSE.tip, 480), motion.wait(250).then(pour)]);
  }

  async function goodbye() {
    await move(POSE.rest, 800);
    if (!ending) sound.done();
    const [from, end] = [away, gone()];
    await motion.tween(from < 0 ? 1500 : 4600, u => drive(mix(from, end, u)), t => t ** 1.5);
  }
  // The next truck only looks in from the edge. It backs in when he taps, so a new round is always his choice.
  async function peek() {
    scoops = 0; setLoad(0); stage.el.dataset.scoops = 0;
    const [from, to, was] = [gone(), gone() + 340, 1 - FULL * .16];
    await Promise.all([motion.tween(1700, u => drive(mix(from, to, u))), motion.tween(1800, u => setPile(mix(was, 1, u)))]);
    parked = false;
  }
  async function backIn() {
    const from = away; parked = true;
    await motion.tween(4200, u => drive(from * (1 - u)));
  }

  async function work() {
    working = true; stage.el.dataset.busy = '1';
    do {
      waiting = false;
      if (!parked) { await backIn(); continue; }
      await scoop();
      stage.el.dataset.scoops = scoops;
      if (scoops === FULL) {
        await goodbye();
        if (ending) { ending(); return; }
        await peek();
        waiting = false;
      } else if (!waiting) await move(POSE.rest, 700);
    } while (waiting);
    working = false; idle = parked ? 0 : 1; delete stage.el.dataset.busy;
  }
  const safe = p => p.catch(e => { if (!motion.stopped) throw e; });

  root.addEventListener('pointerdown', e => {
    sound.tap(); ripple(e);
    if (working) waiting = scoops + digging < FULL; else safe(work());
  });
  // When nobody taps for a while the arm waves once, as an invitation.
  const hint = setInterval(() => {
    idle += 1;
    if (!working && !calm && !document.hidden && idle % 9 === 4) { working = true; safe(move(POSE.hello, 700).then(() => move(POSE.rest, 800)).then(() => { working = false; if (waiting) return work(); })); }
  }, 1000);

  return {
    sleeper: '../art/c_truck_sleep.webp', side: 'left',
    // The day's last truck leaves with whatever it has, at the latest 20 seconds after the time is nearly up.
    finish: () => new Promise(done => {
      ending = done;
      const leave = () => { if (working) return void setTimeout(leave, 400); working = true; safe(goodbye().then(done)); };
      setTimeout(leave, scoops ? 20000 : 0);
    }),
    stop: () => clearInterval(hint),
  };
}
