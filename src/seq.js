// Kafe Střekov: šálek z Blenderu jako série snímků (jako More Nutrition).
// Žádné 3D v prohlížeči: web jen vybírá předem vyrenderované snímky a kreslí je do 2D plátna.
import Lenis from 'lenis';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const mobile = matchMedia('(max-width: 1023px)');
const root = document.documentElement;
const scene = document.getElementById('scene');
const sctx = scene.getContext('2d');

/* ---------- snímky ---------- */
// Každá varianta: 72 snímků po 5° otočení. „drain“: 16 hladin při otočení −30°.
import M from '../img/seq/manifest.json';   // { w, h, ax, ay, unit, frames, drain }
const FR = M.frames, DR = M.drain;
const BASE = new URL('../img/seq/', import.meta.url).href;
const imgs = {};
function load(v, i) {
  const set = imgs[v] || (imgs[v] = []);
  if (set[i] !== undefined) return set[i].p;
  const im = new Image();
  im.decoding = 'async';
  const slot = (set[i] = { im, ok: false });
  slot.p = new Promise(res => {
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => { slot.ok = true; res(); });
    im.onerror = () => res();
  });
  im.src = `${BASE}${v}/${String(i).padStart(3, '0')}.webp`;
  return slot.p;
}
// nejbližší už načtený snímek (při načítání po částech chybí mezisnímky)
function frameOf(v, i, n) {
  const set = imgs[v];
  if (!set) return null;
  for (let d = 0; d <= n / 2; d++) {
    const a = set[(i + d) % n]; if (a && a.ok) return a.im;
    const b = set[(i - d + n) % n]; if (b && b.ok) return b.im;
  }
  return null;
}
// pořadí načítání: nejdřív každý šestý snímek, pak každý druhý, pak zbytek
const order = n => { const o = []; for (const s of [6, 2, 1]) for (let i = 0; i < n; i += s) if (!o.includes(i)) o.push(i); return o; };
async function loadAll(v, n, lim = 6) {
  const q = order(n);
  await Promise.all(Array.from({ length: lim }, async () => { while (q.length) await load(v, q.shift()); }));
}

/* ---------- kreslení jednoho šálku ---------- */
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = t => t * t * (3 - 2 * t);
const H_REF = 1.53;                       // výška podšálek + šálek ve scéně (stejné jako dřív)
const FILLS = ['coffee', 'matcha', 'cream'];
const HAS_SAUCER = { coffee: 1, cream: 1 };

// vrstvy variant s váhami: náplň × podšálek
function layers(c) {
  const out = [];
  const w = c.fill.slice(), sum = w[0] + w[1] + w[2];
  const L = [...FILLS.map((f, i) => [f, w[i]]), ['empty', Math.max(0, 1 - sum)]];
  for (const [f, wf] of L) {
    if (wf < 0.004) continue;
    if (HAS_SAUCER[f] && c.saucer > 0.004) {
      if (c.saucer < 0.996) out.push([f, wf * (1 - c.saucer)]);
      out.push([f + '_saucer', wf * c.saucer]);
    } else out.push([f, wf]);
  }
  return out.sort((a, b) => b[1] - a[1]);
}
// postupné prolnutí: n-tá vrstva má krytí w_n / (w_1 + … + w_n)
function blend(g, list, alpha, draw) {
  let acc = 0;
  for (const [key, w] of list) { acc += w; const a = alpha * (w / acc); if (a > 0.004) { g.globalAlpha = a; draw(key); } }
}
function drawImg(g, im, x, y, s) {
  g.drawImage(im, x - M.ax * s, y - M.ay * s, M.w * s, M.h * s);
}
const SCALE = 0.78;                        // velikost vůči dřívějšímu 3D šálku
function drawCup(g, x, y, h, c, alpha) {
  const s = SCALE * (h / H_REF) / M.unit;  // vyrenderované px → css px
  // snímky se nepřelínají (dvojité ouško by vypadalo jako duch), jen se přepnou na nejbližší
  const i = Math.round(((c.rot % 360) + 360) % 360 / (360 / FR)) % FR;
  blend(g, layers(c), alpha, v => {
    if (v === 'coffee' && c.drain > 0.002) {
      // dopito: hladina klesá (snímky při −30°)
      const im = frameOf('drain', Math.round(c.drain * (DR - 1)), DR);
      if (im) drawImg(g, im, x, y, s);
      return;
    }
    const im = frameOf(v, i, FR) || frameOf(v.replace('_saucer', ''), i, FR);
    if (im) drawImg(g, im, x, y, s);
  });
  g.globalAlpha = 1;
}

/* ---------- pára: měkké vlnící se pruhy ---------- */
function drawSteam(g, x, y, h, alpha, dark, t) {
  if (alpha < 0.01) return;
  const H = h * 0.62 * SCALE, W = h * 0.2 * SCALE, OFF = 20000;
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = '#000';
  g.shadowColor = dark ? `rgba(255,255,255,${0.55 * alpha})` : `rgba(143,138,131,${0.42 * alpha})`;
  g.shadowBlur = Math.max(4, h * 0.05);
  g.shadowOffsetX = OFF;
  [[-0.32, 0, 1], [0.22, 1.7, 0.85], [0.02, 3.4, 0.7]].forEach(([dx, seed, k]) => {
    g.lineWidth = Math.max(2, h * 0.035 * k);
    g.beginPath();
    for (let j = 0; j <= 24; j++) {
      const u = j / 24, yy = y - u * H * k;
      const xx = x + dx * W + (Math.sin(u * 5.5 - t * 1.1 + seed * 6) * 0.42 * u + Math.sin(u * 11 - t * 1.7 + seed) * 0.12 * u) * W;
      j ? g.lineTo(xx - OFF, yy) : g.moveTo(xx - OFF, yy);
    }
    g.stroke();
  });
  g.restore();
}

/* Rezervace: šálků je tolik, kolik osob. Rozestavení na stole (v šířkách podšálku). */
const LAYOUT = {
  1: [[0, 0]],
  2: [[-0.52, 0], [0.52, 0]],
  3: [[-0.56, -0.42], [0.56, -0.42], [0, 0.5]],
  4: [[-0.56, -0.48], [0.56, -0.48], [-0.56, 0.52], [0.56, 0.52]]
};
const GROUP = { 1: 1, 2: 0.62, 3: 0.56, 4: 0.5 };
const W_REF = 2.64, DEPTH = 0.42;          // hloubka stolu v pohledu kamery (sin 24°)
function drawCups(g, c, t) {
  const n = Math.max(1, Math.min(4, c.cups || 1));
  const lo = Math.floor(n), grow = n - lo, count = Math.ceil(n - 0.001);
  const steamA = c.steam * (1 - c.fill[2]);
  const rimUp = 0.4 * SCALE;                       // okraj šálku nad kotvou, v násobcích h
  if (count <= 1 && n < 1.01) {
    drawCup(g, c.x, c.y, c.h, c, 1);
    drawSteam(g, c.x, c.y - c.h * rimUp, c.h, steamA, c.theme === 'dark', t);
    return;
  }
  const gs = lerp(GROUP[Math.max(1, lo)] || 1, GROUP[Math.min(4, lo + 1)] || GROUP[4], grow);
  const lay = LAYOUT[Math.max(count, Math.round(n))] || LAYOUT[4];
  const unit = SCALE * c.h / H_REF;
  const cups = [];
  for (let i = 0; i < count; i++) {
    const [ox, oz] = lay[i] || [0, 0];
    const appear = i < lo ? 1 : grow;
    cups.push({ x: c.x + ox * W_REF * gs * unit, y: c.y + oz * W_REF * gs * unit * DEPTH, h: c.h * gs * appear, a: appear, oz });
  }
  cups.sort((a, b) => a.oz - b.oz);         // vzadu první
  for (const k of cups) {
    drawCup(g, k.x, k.y, k.h, c, Math.min(1, k.a * 1.5));
    drawSteam(g, k.x, k.y - k.h * rimUp, k.h, steamA * k.a, c.theme === 'dark', t);
  }
}

/* ---------- scéna a choreografie (stejná jako dřív) ---------- */
const stages = [...document.querySelectorAll('[data-stage]')];
const sections = stages.map(s => s.closest('section, footer, header') || s.parentElement);
function poseOf(el) {
  const d = el.dataset;
  return {
    rot: +(d.rot || 0), spin: +(d.spin || 0), fit: +(d.fit || 0.8), saucer: +(d.saucer || 0), steam: +(d.steam || 0),
    fill: d.fillNow || d.fill || 'coffee', theme: d.theme || 'light', byW: d.by === 'w', cups: +(d.cups || 1), drain: +(d.drain || 0)
  };
}
let vw = 0, vh = 0, dpr = 1, first = true, mid = 0;
const size = (r, p) => p.byW ? r.width * p.fit * H_REF / W_REF : r.height * p.fit;
const state = stages.map(() => ({ fill: null, rot: null, cups: null }));
let navH = 0;

function poseFor(k, secRect, stageRect, dt) {
  const p = poseOf(stages[k]);
  const desktop = !mobile.matches;
  const x = stageRect.left + stageRect.width / 2;
  const yT = stageRect.top + stageRect.height / 2;
  const h = size(stageRect, p);
  const prog = clamp01((mid - secRect.top) / Math.max(1, secRect.height));
  // patička: šálek stojí (snímky dopíjení jsou při −30°)
  const rotT = p.drain ? p.rot : p.rot + (reduce.matches ? 0 : p.spin * prog + scrollY * 0.06);
  const st = state[k];
  const kk = first || reduce.matches ? 1 : 1 - Math.exp(-dt * 14);
  st.rot = st.rot === null ? rotT : lerp(st.rot, rotT, kk);
  const pinned = k > 0 && k < stages.length - 1 && stages[k].closest('.pin');
  const y = desktop && pinned ? navH + (vh - navH) / 2 : yT;
  const fillT = FILLS.map(f => (p.fill === f ? 1 : 0));
  st.fill = st.fill ? st.fill.map((v, n) => lerp(v, fillT[n], first ? 1 : 1 - Math.exp(-dt * 6))) : fillT;
  st.cups = st.cups == null ? p.cups : lerp(st.cups, p.cups, first ? 1 : 1 - Math.exp(-dt * 7));
  const shown = clamp01((vh - secRect.top) / Math.max(1, Math.min(secRect.height, vh)));
  const drain = p.drain ? smooth(clamp01((shown - 0.35) / 0.6)) * p.drain : 0;
  return { x, y, h, rot: st.rot, saucer: p.saucer, steam: p.steam * (1 - drain), fill: st.fill, theme: p.theme, cups: st.cups, drain };
}

/*
  PC: jeden šálek, který popojíždí ze sekce do sekce. Když hranice dvou sekcí
  projíždí obrazovkou, šálek se zmenší, sjede na šev mezi barvami
  (tam je jen okraj sekcí, žádný text) a přesune se do sloupce další sekce.
*/
function drawTravel(dt, t) {
  const n = stages.length;
  let a = -1, tt = 0, seam = 0;
  for (let k = 0; k < n - 1; k++) {
    const r = sections[k + 1].getBoundingClientRect();
    const top = r.top + (sections[k + 1].classList.contains('slats') ? 20 : 0);
    if (top < vh * 0.85 && top > vh * 0.15) { a = k; seam = top; tt = smooth((vh * 0.85 - top) / (vh * 0.7)); break; }
  }
  if (a < 0) {
    a = 0;
    for (let k = 0; k < n; k++) if (sections[k].getBoundingClientRect().top <= vh * 0.5) a = k;
  }
  const b = Math.min(n - 1, a + 1);
  const A = poseFor(a, sections[a].getBoundingClientRect(), stages[a].getBoundingClientRect(), dt);
  const B = tt > 0 ? poseFor(b, sections[b].getBoundingClientRect(), stages[b].getBoundingClientRect(), dt) : A;
  const arc = Math.sin(Math.PI * tt);
  const c = {
    x: lerp(A.x, B.x, tt),
    y: lerp(lerp(A.y, B.y, tt), seam + 0.12 * lerp(A.h, B.h, tt), arc * 0.9),
    h: lerp(A.h, B.h, tt) * (1 - 0.48 * arc),
    rot: lerp(A.rot, B.rot, tt) + arc * 40,
    saucer: lerp(A.saucer, B.saucer, tt),
    steam: lerp(A.steam, B.steam, tt) * (1 - arc),
    fill: A.fill.map((v, i) => lerp(v, B.fill[i], tt)),
    theme: tt < 0.5 ? A.theme : B.theme,
    cups: tt < 0.5 ? A.cups : B.cups,
    drain: lerp(A.drain, B.drain, tt)
  };
  sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  sctx.clearRect(0, 0, vw, vh);
  drawCups(sctx, c, t);
}

/*
  Mobil: každý šálek má vlastní plátno přímo ve své sekci, takže se posouvá
  nativně se stránkou (žádné zpoždění za prstem).
*/
const EXT = { t: 0.28, b: 0.06, x: 0.14 };
const cvs = new Map();
function stageCanvas(st) {
  let cv = cvs.get(st);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.className = 'stage-cv';
    cv.setAttribute('aria-hidden', 'true');
    st.prepend(cv);
    cv.ctx = cv.getContext('2d');
    cvs.set(st, cv);
  }
  return cv;
}
function drawMobile(dt, t) {
  mid = vh * 0.5;
  for (let k = 0; k < stages.length; k++) {
    const st = stages[k];
    const r = st.getBoundingClientRect();
    if (r.width < 1) continue;
    const ext = { t: r.height * EXT.t, b: r.height * EXT.b, x: r.width * EXT.x };
    if (r.bottom + ext.b < 0 || r.top - ext.t > vh) continue;
    const cw = r.width + 2 * ext.x, ch = r.height + ext.t + ext.b;
    const cv = stageCanvas(st);
    const pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    const c = poseFor(k, sections[k].getBoundingClientRect(), r, dt);
    c.x = ext.x + r.width / 2;
    c.y = ext.t + r.height / 2;
    const g = cv.ctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);
    drawCups(g, c, t);
  }
}

function resize() {
  vw = innerWidth; vh = scene.clientHeight || innerHeight;
  dpr = Math.min(devicePixelRatio || 1, 2);
  navH = document.querySelector('.top')?.offsetHeight || 0;
  if (!mobile.matches) { scene.width = Math.round(vw * dpr); scene.height = Math.round(vh * dpr); }
  else { scene.width = scene.height = 1; }
}

/* ---------- plynulý scroll (jen PC, jako na More Nutrition) ---------- */
let lenis = null;
function setLenis() {
  const want = !mobile.matches && !reduce.matches;
  if (want && !lenis) lenis = new Lenis({ autoRaf: false, anchors: { offset: -navH }, lerp: 0.12, wheelMultiplier: 1 });
  if (!want && lenis) { lenis.destroy(); lenis = null; }
}

let last = performance.now(), running = true;
function frame(now) {
  if (!running) return;
  lenis?.raf(now);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  mid = vh * 0.5;
  const t = reduce.matches ? 0 : now / 1000;
  if (!mobile.matches) drawTravel(dt, t); else drawMobile(dt, t);
  first = false;
  requestAnimationFrame(frame);
}

// Výběr náplně v nabídce podle položky uprostřed obrazovky
const menuStage = document.querySelector('[data-stage][data-menu]');
const menuItems = [...document.querySelectorAll('[data-fill-item]')];
if (menuStage && menuItems.length) {
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) {
        menuStage.dataset.fillNow = en.target.dataset.fillItem;
        menuItems.forEach(m => m.classList.toggle('is-on', m === en.target));
        loadAll(en.target.dataset.fillItem, FR);
      }
    });
  }, { rootMargin: '-45% 0px -45% 0px' });
  menuItems.forEach(m => io.observe(m));
}

addEventListener('resize', resize, { passive: true });
mobile.addEventListener('change', () => { resize(); setLenis(); });
reduce.addEventListener('change', setLenis);
document.addEventListener('visibilitychange', () => {
  running = !document.hidden;
  if (running) { last = performance.now(); requestAnimationFrame(frame); }
});
resize();
setLenis();
requestAnimationFrame(t => { last = t; frame(t); });

/* Načítání: nejdřív klíčové snímky kávy (úvod čeká jen na ně), pak zbytek kávy
   a ostatní varianty v pořadí, v jakém je návštěvník na stránce potká. */
const ready = () => { root.classList.add('cup-ready'); document.dispatchEvent(new Event('cupready')); };
const keyFrames = order(FR).slice(0, Math.ceil(FR / 6));
Promise.all(keyFrames.map(i => load('coffee', i))).then(ready);
setTimeout(ready, 5000);
(async () => {
  await Promise.all(keyFrames.map(i => load('coffee', i)));
  await loadAll('coffee', FR);
  const closed = stages.some(s => s.dataset.fill === 'empty');
  for (const v of [closed ? 'empty' : null, 'matcha', 'cream', 'coffee_saucer', 'cream_saucer', closed ? null : 'empty']) if (v) await loadAll(v, FR, 3);
  await loadAll('drain', DR, 3);
})();
