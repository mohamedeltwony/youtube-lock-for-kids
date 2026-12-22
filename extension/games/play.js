// Runs the day's game, counts its minutes, and ends it quietly. The page picks the game; he never has to choose.
import { Motion } from './kit.js';
import { dig } from './dig.js';
import { paint } from './paint.js';
import { wash } from './wash.js';

const GAMES = { toys: dig, book: paint, glass: wash };
const HOME = '../lock.html';
const TICK_MS = 5000;
const LAST_PART = 40; // seconds: the game is asked to come to its own end
const ALONE_MS = 120000; // nobody has touched it, so the page goes back and no minutes are lost
const GOODBYE_MS = 7000;

const query = new URLSearchParams(location.search); // For tests; the real page has no query.
const send = message => chrome.runtime.sendMessage(message);
const leave = () => location.replace(HOME);
const motion = new Motion();
const root = document.getElementById('game');

let games = null; let lost = 0;
async function ask(seconds) {
  // One lost message must not end a game; three in a row mean the extension is gone.
  try { const answer = await send({ type: 'played', seconds }); if (!answer?.limit) throw answer; lost = 0; return answer; } catch { lost += 1; return lost < 3 && games ? { ...games, left: games.left - seconds } : { open: false, left: 0, limit: 1 }; }
}

games = await ask(0);
if (!games.open || games.left <= 0) leave();
else {
  const { settings } = await send({ type: 'status' }).catch(() => ({}));
  const scene = sceneOfDay(Date.now(), settings?.wake);
  const day = Math.floor(Date.now() / 864e5 / 3);
  const game = (GAMES[query.get('game')] ?? GAMES[scene])(root, motion, query.has('day') ? Number(query.get('day')) : day);

  // The corner glass shows the time that is left to play.
  const name = scene === 'book' ? 'b_glass' : 'c_glass';
  const box = document.querySelector('.time');
  box.innerHTML = `<div style="aspect-ratio:${GLASS[name].w}/${GLASS[name].h}"><img src="../art/${name}.webp" alt=""><canvas></canvas><img src="../art/${name}_shine.webp" alt=""></div>`;
  let asked = Date.now();
  const sand = new Sand(box.querySelector('canvas'), GLASS[name]);
  sand.start(() => Math.min(1, 1 - (games.left - (document.hidden ? 0 : (Date.now() - asked) / 1000)) / games.limit));
  addEventListener('resize', () => sand.resize());

  let touched = Date.now(); let ending = false;
  addEventListener('pointerdown', () => { touched = Date.now(); }, true);

  async function goodbye() {
    if (ending) return;
    ending = true;
    const hard = new Promise(done => { setTimeout(done, Math.max(0, games.left) * 1000); });
    await Promise.race([game.finish(), hard]).catch(() => {});
    game.stop(); root.style.pointerEvents = 'none';
    const bye = document.querySelector('.bye');
    bye.innerHTML = `<img src="${game.sleeper}" alt=""><div><b>خلصنا لعب</b><span>العربية راحت تنام.</span></div>`;
    bye.classList.add(game.side); bye.hidden = false;
    document.documentElement.dataset.over = '1';
    setTimeout(() => { motion.stopped = true; leave(); }, GOODBYE_MS);
  }

  let last = Date.now(); let seen = !document.hidden;
  async function tick() {
    const now = Date.now(); const seconds = seen ? Math.min(TICK_MS / 1000 * 2, (now - last) / 1000) : 0;
    last = now; seen = !document.hidden;
    const answer = await ask(seconds);
    games = answer; asked = Date.now();
    if (!ending && now - touched > ALONE_MS) return leave();
    if (!answer.open) { if (ending) return; games.left = Math.min(games.left, 1); return goodbye(); }
    if (answer.left <= LAST_PART) goodbye();
  }
  setInterval(tick, TICK_MS);
  document.addEventListener('visibilitychange', tick);
  if (games.left <= LAST_PART) goodbye();
}
