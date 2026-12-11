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
const N = v => M.n[v] || M.n[v.replace('_saucer', '')] || 72;   // počet snímků varianty (144 = krok 2,5°)
/* Hustá sekvence pro omezený úhel (jako More Nutrition): a_<varianta> má snímky od A0 po krocích ASTEP. */
const ARC = M.arc || null;                 // { a0: -60, step: 0.5 }
const hasArc = v => !!(ARC && M.n['a_' + v]);
const main = v => (hasArc(v) ? 'a_' + v : v);  // sada, která se načítá jako první
const DR = M.n.drain;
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
/* Snímky kolem aktuálního natočení se předem dekódují do ImageBitmap (hotová bitmapa pro GPU),
   takže při otáčení prohlížeč nic nedekóduje. Vzdálené bitmapy se uvolní, ať iPhone nedojde paměť. */
const AHEAD = 10, KEEP = 18, canBmp = typeof createImageBitmap === 'function';
function warm(v, i, n) {
  const set = imgs[v];
  if (!set || !canBmp) return;
  for (let d = -AHEAD; d <= AHEAD; d++) {
    const sl = set[(i + d + n) % n];
    if (sl && sl.ok && !sl.req) sl.req = createImageBitmap(sl.im).then(b => { sl.bmp = b; }, () => {});
  }
  for (let j = 0; j < n; j++) {
    const sl = set[j];
    if (sl && sl.bmp) {
      const dd = Math.min(Math.abs(j - i), n - Math.abs(j - i));
      if (dd > KEEP) { sl.bmp = null; sl.req = null; }   // uvolní GC (close() by rozbil právě kreslený snímek)
    }
  }
}
const pic = sl => sl.bmp || sl.im;
function frameOf(v, i, n) {
  const set = imgs[v];
  if (!set) return null;
  for (let d = 0; d <= n / 2; d++) {
    const a = set[(i + d) % n]; if (a && a.ok) return pic(a);
    const b = set[(i - d + n) % n]; if (b && b.ok) return pic(b);
  }
  return null;
}
// pořadí načítání: nejdřív každý šestý snímek, pak každý druhý, pak zbytek
const order = n => { const o = []; for (const s of [6, 2, 1]) for (let i = 0; i < n; i += s) if (!o.includes(i)) o.push(i); return o; };
const started = {};
async function loadAll(v, n = N(v), lim = 6) {
  if (started[v]) return started[v];
  return (started[v] = (async () => {
  const q = order(n);
  await Promise.all(Array.from({ length: lim }, async () => { while (q.length) await load(v, q.shift()); }));
  })());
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
/*
  Prolínání snímků (sousední natočení i náplně) se skládá v malém pomocném plátně
  sčítáním s vahami, které dávají dohromady 1. Kreslení přes sebe s průhledností
  by poloprůhledný stín v půlce přechodu ztmavilo a pak skokem zesvětlilo (blikání).
*/
let off = null, octx = null;
function drawCup(g, x, y, h, c, alpha) {
  const s = SCALE * (h / H_REF) / M.unit;  // vyrenderované px → css px
  if (!off) { off = document.createElement('canvas'); off.width = M.w; off.height = M.h; octx = off.getContext('2d'); }
  const deg = ((c.rot % 360) + 360) % 360;
  const sdeg = deg > 180 ? deg - 360 : deg;   // −180…180 pro omezený úhel
  const parts = [];                        // [obrázek, váha]
  const L = layers(c), sum = L.reduce((t, [, w]) => t + w, 0) || 1;
  for (const [v, wv0] of L) {
    const wv = wv0 / sum;
    if (v === 'coffee' && c.drain > 0.002) {
      const im = frameOf('drain', Math.round(c.drain * (DR - 1)), DR);
      if (im) parts.push([im, wv]);
      continue;
    }
    const base = v.replace('_saucer', '');
    const av = hasArc(v) ? 'a_' + v : hasArc(base) && !imgs[v] ? 'a_' + base : null;
    if (av && imgs[av]) {
      // omezený úhel, krok 0,5°: plynulé bez viditelných snímků
      const n = N(av), f = Math.min(n - 1, Math.max(0, (sdeg - ARC.a0) / ARC.step));
      const i0 = Math.min(n - 2, Math.floor(f)), fr0 = f - i0, fr = fr0 + (Math.round(fr0) - fr0) * settle;
      const A = imgs[av][i0], B = imgs[av][i0 + 1];
      if (A?.ok && B?.ok) parts.push([pic(A), wv * (1 - fr)], [pic(B), wv * fr]);
      else { const im = frameOf(av, Math.round(f), n); if (im) parts.push([im, wv]); }
      warm(av, i0, n);
      continue;
    }
    const FR = imgs[v] ? N(v) : N(base), set = imgs[v] ? v : base;
    const f = deg / (360 / FR), i0 = Math.floor(f) % FR, i1 = (i0 + 1) % FR, fr0 = f - Math.floor(f);
    const fr = fr0 + (Math.round(fr0) - fr0) * settle;   // v klidu jeden čistý snímek
    const A = imgs[set]?.[i0], B = imgs[set]?.[i1];
    if (A?.ok && B?.ok) parts.push([pic(A), wv * (1 - fr)], [pic(B), wv * fr]);
    else { const im = frameOf(set, Math.round(f) % FR, FR); if (im) parts.push([im, wv]); }
    warm(set, i0, FR);
  }
  if (!parts.length) return;
  if (parts.length === 1) { g.globalAlpha = alpha; drawImg(g, parts[0][0], x, y, s); g.globalAlpha = 1; return; }
  octx.globalCompositeOperation = 'copy';
  octx.globalAlpha = 1;
  octx.clearRect(0, 0, M.w, M.h);
  octx.globalCompositeOperation = 'lighter';
  const tot = parts.reduce((t, [, w]) => t + w, 0);
  for (const [im, w] of parts) if (w > 0.002) { octx.globalAlpha = w / tot; octx.drawImage(im, 0, 0, M.w, M.h); }
  g.globalAlpha = alpha;
  drawImg(g, off, x, y, s);
  g.globalAlpha = 1;
}

/* ---------- kávová zrna z Blenderu (24 natočení v jednom obrázku) ---------- */
const beanSheet = new Image();
beanSheet.decoding = 'async';
let beansOk = false;
let beanBmp = null;
beanSheet.onload = () => (beanSheet.decode ? beanSheet.decode().catch(() => {}) : Promise.resolve()).then(() => {
  beansOk = true;
  if (canBmp) createImageBitmap(beanSheet).then(b => (beanBmp = b), () => {});
});
const BEANS = [];
{
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 14; i++) {
    BEANS.push({ a: (i / 14) * Math.PI * 2 + rnd() * 0.3, r: 1.75 + rnd() * 1.2, y: -0.35 + rnd() * 1.9, s: 0.42 + rnd() * 0.2, rx: rnd() * 24, sp: 0.4 + rnd() * 0.8, ph: rnd() * 6, pose: [46, 10, 48, 58, 50, 12, 44, 62][i % 8], r0: rnd() * 6.28, dir: i % 2 ? 1 : -1 });
  }
}
function drawBeans(g, c, t, back) {
  if (!beansOk || c.beans < 0.01) return;
  const unit = SCALE * c.h / H_REF, narrow = mobile.matches ? 0.72 : 1;
  for (let i = 0; i < BEANS.length; i++) {
    const b = BEANS[i];
    const a = b.a + c.rot * Math.PI / 180 * 0.35 * b.sp;
    const z = Math.sin(a);
    if ((z < 0) !== back) continue;
    const k = 1 + z * 0.12;                                  // blíž = větší
    const x = c.x + Math.cos(a) * b.r * unit * narrow;
    const y = c.y - (b.y + Math.sin(t * 0.6 + b.ph) * 0.06) * unit + z * b.r * 0.6 * unit * 0.42;
    const size = b.s * unit * k * c.beans;
    // pevná póza z Blenderu, otáčí se jen v rovině obrazovky (žádné přepínání snímků, vždy plynulé)
    const pi = b.pose;
    const ang = b.r0 + (t * 0.5 * b.sp + c.rot * Math.PI / 180 * 0.8) * b.dir;
    g.globalAlpha = Math.min(1, c.beans * 1.4) * (back ? 0.9 : 1);
    g.translate(x, y); g.rotate(ang);
    g.drawImage(beanBmp || beanSheet, (pi % 12) * 160, Math.floor(pi / 12) * 160, 160, 160, -size / 2, -size / 2, size, size);
    g.rotate(-ang); g.translate(-x, -y);
  }
  g.globalAlpha = 1;
}

/* ---------- pára: 24 předkreslených fází v jednom plátně, za běhu jen drawImage ---------- */
const STEAM_N = 48, SW = 96, SH = 192;
let steamSheet = null;
function makeSteam() {
  const cv = document.createElement('canvas');
  cv.width = SW * STEAM_N; cv.height = SH;
  const g = cv.getContext('2d');
  const OFF = 20000, H = SH * 0.92, W = SW * 0.3, x0 = SW / 2, y0 = SH - 4;
  g.lineCap = 'round'; g.strokeStyle = '#000';
  g.shadowColor = '#fff'; g.shadowBlur = 7; g.shadowOffsetX = OFF;
  for (let n = 0; n < STEAM_N; n++) {
    const t = (n / STEAM_N) * Math.PI * 2 / 1.1 * 1.0;     // jedna perioda hlavní vlny
    [[-0.32, 0, 1, 0.9], [0.22, 1.7, 0.85, 0.65], [0.02, 3.4, 0.7, 0.55]].forEach(([dx, seed, k, al]) => {
      g.globalAlpha = al;
      g.lineWidth = 7 * k;
      g.beginPath();
      for (let j = 0; j <= 24; j++) {
        const u = j / 24, yy = y0 - u * H * k;
        const xx = x0 + n * SW + dx * W + (Math.sin(u * 5.5 - t * 1.1 + seed * 6) * 0.42 * u + Math.sin(u * 11 - t * 2.2 + seed) * 0.12 * u) * W;
        j ? g.lineTo(xx - OFF, yy) : g.moveTo(xx - OFF, yy);
      }
      g.stroke();
    });
  }
  // nahoře a dole jemně vytratit
  g.globalAlpha = 1; g.shadowColor = 'transparent'; g.globalCompositeOperation = 'destination-in';
  const gr = g.createLinearGradient(0, 0, 0, SH);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.45, 'rgba(0,0,0,1)'); gr.addColorStop(0.85, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, cv.width, SH);
  steamSheet = cv;
  // tmavá verze pro světlé pozadí
  const dk = document.createElement('canvas');
  dk.width = cv.width; dk.height = SH;
  const d = dk.getContext('2d');
  d.drawImage(cv, 0, 0); d.globalCompositeOperation = 'source-in'; d.fillStyle = '#8f8a83'; d.fillRect(0, 0, dk.width, SH);
  steamSheet.dark = dk;
}
function drawSteam(g, x, y, h, alpha, dark, t) {
  if (alpha < 0.01) return;
  if (!steamSheet) makeSteam();
  const f = (t / (Math.PI * 2 / 1.1)) * STEAM_N, n = Math.floor(f) % STEAM_N, fr = f - Math.floor(f);
  const H = h * 0.62 * SCALE, W = H * SW / SH, src = dark ? steamSheet : steamSheet.dark, A = alpha * (dark ? 0.55 : 0.42);
  g.globalAlpha = A * (1 - fr);
  g.drawImage(src, n * SW, 0, SW, SH, x - W / 2, y - H, W, H);
  g.globalAlpha = A * fr;
  g.drawImage(src, ((n + 1) % STEAM_N) * SW, 0, SW, SH, x - W / 2, y - H, W, H);
  g.globalAlpha = 1;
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
    drawBeans(g, c, t, true);
    drawCup(g, c.x, c.y, c.h, c, 1);
    drawBeans(g, c, t, false);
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
    rot: +(d.rot || 0), beans: +(d.beans || 0), spin: +(d.spin || 0), fit: +(d.fit || 0.8), saucer: +(d.saucer || 0), steam: +(d.steam || 0),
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
  // mobil: nižší stage (5:4) u připnutých sekcí, šálek stejně velký
  const h = size(stageRect, p) * (!desktop && stages[k].closest('.pin') ? 1.25 : 1);
  const prog = clamp01((mid - secRect.top) / Math.max(1, secRect.height));
  // patička: šálek stojí (snímky dopíjení jsou při −30°)
  const rotT = p.drain ? p.rot : p.rot + (reduce.matches ? 0 : (prog - 0.5) * (ARC ? 36 : p.spin * 0.6) + (ARC ? 0 : scrollY * 0.04));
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
  return { x, y, h, rot: st.rot, beans: p.beans, saucer: p.saucer, steam: p.steam * (1 - drain), fill: st.fill, theme: p.theme, cups: st.cups, drain };
}

/*
  PC: jeden šálek, který popojíždí ze sekce do sekce. Když hranice dvou sekcí
  projíždí obrazovkou, šálek se zmenší, sjede na šev mezi barvami
  (tam je jen okraj sekcí, žádný text) a přesune se do sloupce další sekce.
*/
let lastBox = null;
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
    rot: lerp(A.rot, B.rot, tt) + arc * (ARC ? 12 : 40),
    saucer: lerp(A.saucer, B.saucer, tt),
    beans: lerp(A.beans, B.beans, tt),
    steam: lerp(A.steam, B.steam, tt) * (1 - arc),
    fill: A.fill.map((v, i) => lerp(v, B.fill[i], tt)),
    theme: tt < 0.5 ? A.theme : B.theme,
    cups: tt < 0.5 ? A.cups : B.cups,
    drain: lerp(A.drain, B.drain, tt)
  };
  // maže se jen oblast, kde šálek byl, ne celá obrazovka (méně pixelů na snímek)
  const box = [c.x - 1.9 * c.h, c.y - 1.2 * c.h, 3.8 * c.h, 2.2 * c.h];
  sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (lastBox) sctx.clearRect(...lastBox);
  sctx.clearRect(...box);
  lastBox = box;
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
  if (!mobile.matches) { scene.width = Math.round(vw * dpr); scene.height = Math.round(vh * dpr); lastBox = null; }
  else { scene.width = scene.height = 1; }
}

/* ---------- plynulý scroll (jen PC, jako na More Nutrition) ---------- */
let lenis = null;
function setLenis() {
  const want = !mobile.matches && !reduce.matches && !/[?&]nolenis/.test(location.search);
  if (want && !lenis) lenis = new Lenis({ autoRaf: false, anchors: { offset: -navH }, lerp: 0.1, wheelMultiplier: 1 });
  if (!want && lenis) { lenis.destroy(); lenis = null; }
}

let last = performance.now(), running = true;
let settle = 0, prevY = -1, moveT = 0;
const PERF = /[?&]perf/.test(location.search) ? (window.__pf = []) : null;   // měření: ?perf
function frame(now) {
  if (!running) return;
  lenis?.raf(now);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  mid = vh * 0.5;
  const t = reduce.matches ? 0 : now / 1000;
  if (scrollY !== prevY) { prevY = scrollY; moveT = now; settle *= Math.exp(-dt * 20); }
  else if (now - moveT > 160) settle += (1 - settle) * (1 - Math.exp(-dt * 10));
  if (settle > 0.995) settle = 1;
  const p0 = PERF ? performance.now() : 0;
  if (!mobile.matches) drawTravel(dt, t); else drawMobile(dt, t);
  if (PERF) PERF.push(performance.now() - p0, dt * 1000);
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
        loadAll(main(en.target.dataset.fillItem));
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
const C0 = main('coffee');
const keyFrames = order(N(C0)).slice(0, Math.ceil(N(C0) / 8));
Promise.all(keyFrames.map(i => load(C0, i))).then(ready);
beanSheet.src = BASE + 'bean.webp';
setTimeout(ready, 5000);
/* Ostatní náplně se stahují, až když se návštěvník blíží k jejich sekci
   (a hned po kávě v klidové chvíli ty, které jsou nejblíž). */
const needs = st => {
  const d = st.dataset, out = [];
  if (d.menu !== undefined) out.push('matcha', 'cream');
  const f = d.fill || 'coffee';
  out.push(+d.saucer && (f === 'coffee' || f === 'cream') ? f + '_saucer' : f);
  if (+d.drain) out.push('drain');
  return out;
};
const coffeeDone = Promise.all(keyFrames.map(i => load(C0, i))).then(() => loadAll(C0));
const near = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  near.unobserve(e.target);
  coffeeDone.then(() => needs(e.target).forEach(v => { const m = v === 'drain' ? v : main(v); loadAll(m, m === 'drain' ? DR : N(m), 3); }));
}), { rootMargin: '150% 0px 150% 0px' });
stages.forEach(st => near.observe(st));
