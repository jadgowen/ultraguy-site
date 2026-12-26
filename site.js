// What moves on the front page. Everything shows finished without this, and it all holds still for anyone who's asked for less motion.
const root = document.documentElement, $ = (q, e = document) => e.querySelector(q), $$ = (q, e = document) => [...e.querySelectorAll(q)];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const less = matchMedia('(prefers-reduced-motion: reduce)');
let moving = !less.matches;

// --- The bar takes the colour of the game you're in ---
const nav = $('nav'), links = $$('nav a[href^="#"]'), games = $$('main > section');
function bar() {
  const here = games.find((g) => { const b = g.getBoundingClientRect(); return b.top <= 60 && b.bottom > 60; });
  const c = here && getComputedStyle(here);
  nav.style.setProperty('--bar', c ? c.backgroundColor : '#2b1838');
  nav.style.setProperty('--bart', c ? c.color : '#fff');
  links.forEach((a) => (here && a.hash === '#' + here.id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
}

// --- The city: solid only where it's looked at. It looks about by itself until there's a pointer ---
const header = $('header'), city = $('.city'), solid = $('.solid');
const look = { x: 0.3, y: 0.5, r: 90, tx: 0.3, ty: 0.5, seen: -9e9 };
header.addEventListener('pointermove', (e) => {
  const b = header.getBoundingClientRect();
  look.tx = (e.clientX - b.left) / b.width; look.ty = (e.clientY - b.top) / b.height; look.seen = performance.now();
});
function drawCity(t, dt) {
  if (t - look.seen > 3500) { look.tx = 0.5 + 0.4 * Math.sin(t / 3100); look.ty = 0.48 + 0.2 * Math.sin(t / 2300 + 1); }
  const k = 1 - Math.exp(-dt * 5), w = city.clientWidth, h = city.clientHeight;
  look.x += (look.tx - look.x) * k; look.y += (look.ty - look.y) * k;
  look.r += (Math.max(230, Math.min(w * 0.27, 460)) - look.r) * (1 - Math.exp(-dt * 2.6));
  city.style.setProperty('--px', (look.x * 2 - 1).toFixed(3)); city.style.setProperty('--py', (look.y * 2 - 1).toFixed(3));
  city.style.setProperty('--s', (clamp(scrollY / h) * 2).toFixed(3));
  solid.style.setProperty('--x', `${(look.x * w).toFixed(1)}px`); solid.style.setProperty('--y', `${(look.y * h).toFixed(1)}px`);
  solid.style.setProperty('--r', `${look.r.toFixed(1)}px`);
}

// --- The trailer unfolds as it's scrolled to ---
const trailer = $('.trailer'), sheet = $('.sheet'), under = $('#underdrawn h2'), hand = $('.hand');
/** How far into the window it's come: 0 its top's at the bottom edge, 1 it's `full` of the way up. */
const arrived = (e, full) => clamp((innerHeight - e.top) / (innerHeight * full));
function scrolled() {
  bar();
  if (!moving) return;
  // (measured from the sections, which don't turn as the trailer does)
  const mid = (el) => { const s = el.closest('section').getBoundingClientRect(); return { top: s.top + (s.height - el.offsetHeight) / 2 }; };
  trailer.style.setProperty('--in', (1 - (1 - clamp(arrived(mid(trailer), 0.6))) ** 2).toFixed(3));
}

// --- Underdrawn: a pencil sketch till it's well in view, and a moment after; then it's inked, in its own time.
// (Gone right off the screen, it's a sketch again for the next look) ---
const INK = { wait: 0.9, takes: 3.2 };
let inking = 0;
function drawInk(dt) {
  const b = sheet.getBoundingClientRect(), mid = (b.top + b.bottom) / 2 / innerHeight;
  if (b.bottom < 0 || b.top > innerHeight) inking = 0;
  else if (inking > 0 || (mid > 0.1 && mid < 0.62)) inking += dt;
  const k = clamp((inking - INK.wait) / INK.takes), ink = k * k * (3 - 2 * k);
  sheet.style.setProperty('--in', ink.toFixed(3));
  under.style.setProperty('--cross', k > 0.85 ? 1 : 0);
}

// --- Double Sided: the hand's dealt, and each card turns over ---
const cards = $$('.card');
const turn = (c, over = !c.classList.contains('over')) => {
  c.classList.toggle('over', over);
  c.setAttribute('aria-label', `${$(over ? '.rear .name' : '.front .name', c).textContent}. Turn it over`);
};
cards.forEach((c) => c.addEventListener('click', () => turn(c)));
let dealt = false;
new IntersectionObserver(([e], o) => {
  if (!e.isIntersecting) return;
  o.disconnect(); dealt = true;
  hand.style.setProperty('--dealt', 1);
  if (moving) [1, 3].forEach((n, i) => setTimeout(() => { if (!cards[n].classList.contains('over')) turn(cards[n]); }, 1100 + i * 260));
}, { threshold: 0.35 }).observe($('.table'));

// --- The trailer: a still with a play button, then the browser's own controls ---
{
  const v = $('video', trailer), b = $('button', trailer);
  v.controls = false; b.hidden = false;
  b.addEventListener('click', () => { b.hidden = true; v.controls = true; v.focus(); v.play().catch(() => {}); });
}

// --- Ultraguy, running along the bottom of his own game. Click or tap to jump; he does the shooting ---
const run = (() => {
  const cv = $('.runner'), g = cv.getContext('2d'), Z = 4, H = 37;
  const him = new Image(), foes = new Image(); him.src = 'img/sprite-hero.png'; foes.src = 'img/sprite-foes.png';
  // (where they are on the sheet: x, y, w, h, twice; and how far off the ground)
  const KINDS = [[[0, 0, 16, 16], [17, 0, 16, 16], 0], [[34, 0, 16, 14], [51, 0, 16, 14], 0], [[102, 0, 16, 12], [119, 0, 16, 12], 5], [[208, 17, 16, 18], [225, 17, 16, 18], 0]];
  const FLOOR = H - 10;
  let W = 300, x = 0, y = 0, vy = 0, t = 0, next = 1.2, cool = 0, shooting = 0, on = false, list = [], shots = [], bits = [];
  const size = () => { W = Math.ceil(cv.clientWidth / Z); cv.width = W; cv.height = H; g.imageSmoothingEnabled = false; draw(); };
  const at = () => Math.round(Math.min(W * 0.22, 90));
  function step(dt) {
    t += dt; x += 62 * dt; cool -= dt; shooting -= dt; next -= dt;
    if (y > 0 || vy > 0) { vy -= 420 * dt; y = Math.max(0, y + vy * dt); if (!y) vy = 0; }
    if (next < 0) { next = 1.6 + Math.random() * 1.8; list.push({ k: KINDS[Math.floor(Math.random() * KINDS.length)], x: W + 8 }); }
    const near = list.find((f) => f.x < W * 0.72 && f.x > at() + 20);
    if (near && cool < 0) { cool = 0.55; shooting = 0.3; shots.push({ x: at() + 21, y: FLOOR - 13 - y }); }
    for (const f of list) f.x -= 84 * dt;
    for (const s of shots) {
      s.x += 230 * dt;
      const f = list.find((q) => s.x + 6 > q.x && s.x < q.x + 16 && s.y > FLOOR - q.k[2] - 19);
      if (f) { f.gone = s.gone = true; for (let i = 0; i < 9; i++) bits.push({ x: f.x + 8, y: FLOOR - 8 - f.k[2], vx: Math.random() * 110 - 45, vy: -Math.random() * 100, c: ['#ffd23f', '#f28c28', '#fff', '#ef5f43'][i % 4], life: 0.6 }); }
    }
    for (const b of bits) { b.x += b.vx * dt; b.y = Math.min(FLOOR - 1, b.y + b.vy * dt); b.vy += 320 * dt; b.life -= dt; }
    list = list.filter((f) => !f.gone && f.x > -20); shots = shots.filter((s) => !s.gone && s.x < W + 8); bits = bits.filter((b) => b.life > 0);
  }
  function draw() {
    g.clearRect(0, 0, W, H);
    // the ground: his first street's pale brick
    g.fillStyle = '#14233a'; g.fillRect(0, FLOOR, W, H);
    for (let r = 0; r < 2; r++) for (let i = -1; i < W / 12 + 1; i++) {
      g.fillStyle = (i + r + Math.floor(x / 12)) % 5 ? '#dcd8cc' : '#a9a79f';
      g.fillRect(Math.round(i * 12 - (x % 12) + (r ? 6 : 0)), FLOOR + 1 + r * 5, 11, 4);
    }
    for (const f of list) { const s = f.k[Math.floor(t * 6) % 2]; g.drawImage(foes, s[0], s[1], s[2], s[3], Math.round(f.x), FLOOR - s[3] - f.k[2], s[2], s[3]); }
    // (run1..run8 from 8 with a shooting one after each; jump 24, fall 26; stood still 0)
    const n = (!moving ? 0 : y ? (vy > 0 ? 24 : 26) : 8 + (Math.floor(t * 13) % 8) * 2) + (shooting > 0 ? 1 : 0);
    g.drawImage(him, n * 24, 0, 24, 24, at(), Math.round(FLOOR - 24 - y), 24, 24);
    for (const s of shots) g.drawImage(foes, 192, 206, 6, 4, Math.round(s.x), Math.round(s.y), 6, 4);
    for (const b of bits) { g.fillStyle = b.c; g.fillRect(Math.round(b.x), Math.round(b.y), 2, 2); }
  }
  cv.addEventListener('pointerdown', () => { if (!y && moving) { vy = 118; y = 0.01; } });
  new IntersectionObserver(([e]) => { on = e.isIntersecting; }).observe(cv);
  addEventListener('resize', size); him.onload = foes.onload = size; size();
  return { frame: (dt) => { if (on) { step(dt); draw(); } }, draw };
})();

// --- Taking Turns: a queue. Whoever's at the front goes when the number changes; click or tap, and it's the next one's turn ---
const queue = (() => {
  const cv = $('.queue'), g = cv.getContext('2d'), Z = 3, H = 53, FLOOR = H - 9, GAP = 33, WHO = 9;
  const art = new Image(); art.src = 'img/sprite-queue.png'; // (a row each, 40x42: four of walking, one of being pleased)
  const ROWS = { // (3x5, a row at a time)
    0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 7, 1, 7], 4: [5, 5, 7, 1, 1], 5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 1, 1, 1], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7] };
  let W = 400, t = 0, wait = 1.6, n = 503, flash = 0, on = false, line = [], away = [], going = [];
  const sign = () => Math.round(Math.min(W - 34, W * 0.8)), spot = (i) => sign() - 24 - i * GAP;
  function size() {
    W = Math.ceil(cv.clientWidth / Z); cv.width = W; cv.height = H; g.imageSmoothingEnabled = false;
    const long = Math.min(WHO - 1, Math.floor(sign() / GAP) + 1);
    going = []; away = [...Array(WHO).keys()]; line = away.splice(0, long).map((who, i) => ({ who, x: spot(i) }));
    draw();
  }
  function next() {
    if (Math.abs(line[0].x - spot(0)) > 2) return; // (they've to get there first)
    const p = line.shift(); p.glad = 0.5; going.push(p); n = n === 999 ? 1 : n + 1; flash = 0.5; wait = 2.4;
    if (away.length) line.push({ who: away.shift(), x: Math.min(-20, line.at(-1).x - GAP) });
  }
  function step(dt) {
    t += dt; wait -= dt; flash -= dt;
    if (wait < 0) next();
    line.forEach((p, i) => { const d = spot(i) - p.x; p.on = d > 0.5 && (!i || line[i - 1].x - p.x > GAP - 4); if (p.on) p.x = Math.min(spot(i), p.x + 44 * dt); });
    for (const p of going) { p.glad -= dt; p.on = p.glad < 0; if (p.on) p.x += 58 * dt; }
    for (const p of going.filter((q) => q.x > W + 24)) { going.splice(going.indexOf(p), 1); away.push(p.who); if (line.length < WHO - 1 && spot(line.length) > -GAP) line.push({ who: away.shift(), x: Math.min(-20, line.at(-1).x - GAP) }); }
  }
  function draw() {
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#1c4a48'; g.fillRect(0, FLOOR - 1, W, H);
    g.fillStyle = '#4e5f66'; g.fillRect(0, FLOOR + 1, W, H);
    for (let i = 0; i < W / 9; i++) { g.fillStyle = i % 3 ? '#5d7076' : '#41525a'; g.fillRect(i * 9 + (i % 2) * 3, FLOOR + 2 + (i * 5) % 6, 5, 1); }
    for (let i = 0; i < W / 4; i++) { g.fillStyle = i % 5 ? '#2a7a68' : '#6fe0b8'; const h = 1 + (i * 7) % 4; g.fillRect(i * 4 + (i * 3) % 3, FLOOR + 1 - h, 1, h); }
    // the sign: what number they've got to
    const s = sign();
    g.fillStyle = '#1a1428'; g.fillRect(s + 7, 18, 4, FLOOR - 17); g.fillRect(s - 4, 2, 27, 17);
    g.fillStyle = '#5a6a90'; g.fillRect(s - 3, 3, 25, 15); g.fillRect(s + 8, 19, 2, FLOOR - 19);
    g.fillStyle = flash > 0 ? '#5a2a10' : '#140c18'; g.fillRect(s - 1, 5, 21, 11);
    g.fillStyle = flash > 0 ? '#fff1a0' : '#ff9a3a';
    [...String(n).padStart(3, '0')].forEach((d, k) => ROWS[d].forEach((r, y) => { for (let x = 0; x < 3; x++) if (r & (4 >> x)) g.fillRect(s + 2 + k * 6 + x, 8 + y, 1, 1); }));
    for (const p of [...line].reverse().concat(going)) {
      const f = p.glad > 0 ? 4 : p.on && moving ? Math.floor(t * 8 + p.who) % 4 : 0;
      g.drawImage(art, f * 40, p.who * 42, 40, 42, Math.round(p.x) - 20, FLOOR - 38 - (p.glad > 0 ? Math.round(Math.sin(p.glad * 6.3) * 4) : 0), 40, 42);
    }
  }
  cv.addEventListener('pointerdown', () => { if (moving) next(); });
  new IntersectionObserver(([e]) => { on = e.isIntersecting; }).observe(cv);
  addEventListener('resize', () => { if (Math.ceil(cv.clientWidth / Z) !== W) size(); }); art.onload = size; size();
  return { frame: (dt) => { if (on) { step(dt); draw(); } }, draw };
})();

// --- All of it, a frame at a time ---
let last = 0, asked = 0;
function frame(now) {
  asked = 0;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (scrollY < header.offsetHeight) drawCity(now, dt);
  run.frame(dt);
  queue.frame(dt);
  drawInk(dt);
  if (moving) asked = requestAnimationFrame(frame);
}
const motion = $('#motion');
function setMoving(on) {
  moving = on;
  root.classList.toggle('live', on);
  motion.textContent = on ? 'Pause motion' : 'Play motion';
  if (on) { last = performance.now(); if (!asked) asked = requestAnimationFrame(frame); if (!dealt) hand.style.setProperty('--dealt', 0); } else {
    [trailer, sheet].forEach((e) => e.style.removeProperty('--in')); under.style.removeProperty('--cross'); hand.style.setProperty('--dealt', 1); run.draw(); queue.draw();
  }
  scrolled();
}
motion.hidden = false;
motion.addEventListener('click', () => setMoving(!moving));
less.addEventListener('change', () => setMoving(!less.matches));
addEventListener('scroll', scrolled, { passive: true });
addEventListener('resize', scrolled);
setMoving(moving);
