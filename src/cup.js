// Kafe Střekov: 3D hrnek, který vyjede z loga a provází stránku scrollem.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Vector2,
  LatheGeometry, TorusGeometry, CircleGeometry, PlaneGeometry,
  MeshPhysicalMaterial, MeshStandardMaterial, MeshBasicMaterial, ShaderMaterial,
  CanvasTexture, PMREMGenerator, SphereGeometry, InstancedMesh, Object3D, DirectionalLight, Color,
  SRGBColorSpace, NeutralToneMapping, BufferGeometry, Vector3, BufferAttribute, DoubleSide, RepeatWrapping, MathUtils
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const mobile = matchMedia('(max-width: 1023px)');
const canvas = document.getElementById('scene');

/* ---------- renderer ---------- */
let renderer;
try {
  renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  document.documentElement.classList.add('no-webgl');
  throw e;
}
renderer.outputColorSpace = SRGBColorSpace;
renderer.toneMapping = NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.setClearColor(0x000000, 0);

const scene = new Scene();
const pmrem = new PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const key = new DirectionalLight(0xffe4c8, 1.25);   // teplé světlo jako lampy v kavárně
key.position.set(-3, 5, 4);
scene.add(key);

const FOV = 18;
const camera = new PerspectiveCamera(FOV, 1, 1, 100);
const DIST = 24;
camera.position.set(0, 0, DIST);

/* ---------- textures ---------- */
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Vyražené lístky na boku hrnku, jako na jejich porcelánu (bump mapa: bílá = vystouplé).
function leafBump(vStart, vEnd) {
  return canvasTex(2048, 512, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const y0 = h * (1 - vEnd), y1 = h * (1 - vStart), wallH = y1 - y0;
    const leaf = (cx, cy, len, wid, ang) => {
      g.save(); g.translate(cx, cy); g.rotate(ang);
      g.beginPath();
      g.moveTo(-len / 2, 0);
      g.quadraticCurveTo(0, -wid, len / 2, 0);
      g.quadraticCurveTo(0, wid, -len / 2, 0);
      g.closePath();
      g.fillStyle = '#fff'; g.fill();
      g.restore();
    };
    g.filter = 'blur(5px)';
    // Dvě skupinky lístků: vpředu (u = 0, přetéká přes okraj) a vzadu (u = 0.5). Ouško je na u = 0.25.
    for (const cx of [w * 0.88, w * 0.88 - w]) {
      leaf(cx + 60, y0 + wallH * 0.22, 80, 40, -0.7);
      leaf(cx - 40, y0 + wallH * 0.45, 150, 62, 0.45);
      leaf(cx + 20, y0 + wallH * 0.74, 250, 104, -0.2);
    }
    g.filter = 'none';
  }, false);
}

function latte(base, foam, ring) {
  return canvasTex(512, 512, (g, w) => {
    const c = w / 2;
    g.fillStyle = ring; g.fillRect(0, 0, w, w);
    g.filter = 'blur(6px)';
    g.beginPath(); g.arc(c, c, c * 0.93, 0, Math.PI * 2); g.fillStyle = base; g.fill();
    // srdce z mléčné pěny
    g.filter = 'blur(2.5px)';
    g.save(); g.translate(c, c * 1.02);
    g.fillStyle = foam;
    g.beginPath();
    g.moveTo(0, c * 0.46);
    g.bezierCurveTo(-c * 0.8, -c * 0.02, -c * 0.4, -c * 0.66, 0, -c * 0.22);
    g.bezierCurveTo(c * 0.4, -c * 0.66, c * 0.8, -c * 0.02, 0, c * 0.46);
    g.fill();
    g.restore();
    g.filter = 'blur(1px)';
    g.strokeStyle = base; g.globalAlpha = 0.55; g.lineWidth = 3;
    g.beginPath(); g.moveTo(c, c * 0.72); g.lineTo(c, c * 1.46); g.stroke();
    g.globalAlpha = 1; g.filter = 'none';
  });
}

function cinnamon() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#f7f3ec'; g.fillRect(0, 0, w, h);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1400; i++) {
      const y = h - Math.pow(rnd(), 0.5) * h * 0.7;
      g.fillStyle = `rgba(${96 + rnd() * 30},${54 + rnd() * 16},${30 + rnd() * 10},${0.4 + rnd() * 0.5})`;
      const r = 1 + rnd() * 1.6;
      g.beginPath(); g.arc(rnd() * w, y, r, 0, 6.283); g.fill();
    }
  });
}

function blob() {
  return canvasTex(256, 256, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(44,24,16,.6)');
    r.addColorStop(0.55, 'rgba(44,24,16,.2)');
    r.addColorStop(1, 'rgba(44,24,16,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  }, false);
}

/* ---------- geometry ---------- */
// Rozměry v metrech scény. Hrnek: dole užší, nahoře širší, jako jejich porcelán.
const R_BOT = 0.72, R_TOP = 1.05, H_CUP = 1.42, WALL = 0.055;
const SAUCER_TOP = 0.11;
const H_REF = SAUCER_TOP + H_CUP;          // výška od spodku podšálku po okraj
const W_REF = 2.64;                        // průměr podšálku
// stejný profil jako model z Blenderu (blender/cup.py), včetně jemného bříška
const outerR = y => R_BOT + (R_TOP - R_BOT) * (y / H_CUP) + 0.022 * Math.sin(Math.PI * y / H_CUP);

function outerProfile() {
  const pts = [];
  pts.push(new Vector2(0, 0));
  // dno + zaoblená hrana
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI / 2;
    pts.push(new Vector2(R_BOT - 0.09 + Math.sin(a) * 0.09 - 0.01, 0.09 - Math.cos(a) * 0.09));
  }
  const n = 36, wallStartIdx = pts.length;
  for (let i = 1; i <= n; i++) {
    const y = 0.09 + (H_CUP - 0.09) * (i / n);
    pts.push(new Vector2(outerR(y), y));
  }
  const wallEndIdx = pts.length - 1;
  // zaoblený okraj přes horu dovnitř
  for (let i = 1; i <= 6; i++) {
    const a = (i / 6) * Math.PI;
    pts.push(new Vector2(R_TOP - WALL / 2 + Math.cos(a) * WALL / 2, H_CUP + Math.sin(a) * WALL * 0.6));
  }
  return { pts, vStart: wallStartIdx / (pts.length - 1), vEnd: wallEndIdx / (pts.length - 1) };
}

function innerProfile() {
  const pts = [];
  pts.push(new Vector2(R_TOP - WALL, H_CUP));
  const n = 16;
  for (let i = 1; i <= n; i++) {
    const y = H_CUP - (H_CUP - 0.16) * (i / n);
    pts.push(new Vector2(outerR(y) - WALL, y));
  }
  pts.push(new Vector2(0, 0.14));
  return pts;
}

const porcelain = new MeshPhysicalMaterial({
  color: 0xf3f0ea, roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.4
});
const { pts: oPts, vStart, vEnd } = outerProfile();
const bump = leafBump(vStart, vEnd);
bump.wrapS = RepeatWrapping;
const porcelainLeaves = porcelain.clone();
porcelainLeaves.bumpMap = bump;
porcelainLeaves.bumpScale = 3;

const cup = new Group();
const outer = new Mesh(new LatheGeometry(oPts, 128), porcelainLeaves);
const inner = new Mesh(new LatheGeometry(innerProfile(), 96), porcelain);
inner.material = porcelain.clone();
inner.material.side = DoubleSide;
cup.add(outer, inner);

// Ouško: kulatý kroužek jako na jejich hrnku
const handleY = 0.86;
const handle = new Mesh(new TorusGeometry(0.27, 0.075, 24, 64), porcelain);
handle.position.set(outerR(handleY) + 0.23, handleY, 0);
cup.add(handle);

// Hladina: cappuccino a matcha (prolínají se)
const FILL_Y = H_CUP - 0.12;
const fillR = outerR(FILL_Y) - WALL - 0.004;
const coffeeMat = new MeshStandardMaterial({ map: latte('#5b3520', '#f3e9da', '#3b2213'), roughness: 0.38, transparent: true });
const matchaMat = new MeshStandardMaterial({ map: latte('#6f8f3e', '#f4f1e4', '#4f6a2b'), roughness: 0.42, transparent: true, opacity: 0 });
const coffee = new Mesh(new CircleGeometry(fillR, 64), coffeeMat);
const matcha = new Mesh(new CircleGeometry(fillR, 64), matchaMat);
coffee.rotation.x = matcha.rotation.x = -Math.PI / 2;
coffee.position.y = FILL_Y;
matcha.position.y = FILL_Y + 0.003;
cup.add(coffee, matcha);

// Šlehačka se skořicí (jako na jejich Instagramu)
function creamGeo() {
  const pts = [];
  const N = 40, R0 = fillR * 0.98, H = 0.95;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const tier = 1 - 0.12 * Math.pow(Math.sin(t * Math.PI * 3.5), 2);
    pts.push(new Vector2(Math.max(0.001, R0 * Math.pow(1 - t, 0.85) * tier), t * H));
  }
  const g = new LatheGeometry(pts, 96);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const th = Math.atan2(z, x);
    const k = 1 + 0.09 * Math.cos(8 * th + y * 7.5);
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}
const cream = new Mesh(creamGeo(), new MeshStandardMaterial({ map: cinnamon(), roughness: 0.85 }));
cream.position.y = FILL_Y - 0.02;
cream.scale.setScalar(0.001);
cup.add(cream);

// Podšálek
function saucerProfile() {
  return [
    new Vector2(0, 0.0), new Vector2(0.52, 0.0), new Vector2(0.56, 0.035),
    new Vector2(0.62, 0.04), new Vector2(1.18, 0.1), new Vector2(1.3, 0.15),
    new Vector2(1.32, 0.17), new Vector2(1.29, 0.175), new Vector2(1.16, 0.135),
    new Vector2(0.86, 0.105), new Vector2(0.76, SAUCER_TOP), new Vector2(0, SAUCER_TOP)
  ];
}
const saucer = new Mesh(new LatheGeometry(saucerProfile(), 128), porcelain.clone());
saucer.material.transparent = true;

const shadow = new Mesh(new PlaneGeometry(2.6, 2.6), new MeshBasicMaterial({ map: blob(), transparent: true, depthWrite: false }));
shadow.rotation.x = -Math.PI / 2;
shadow.position.y = 0.001;

// Pára: tři pruhy s vlnícím se shaderem, vždy čelem ke kameře
const steamMat = new ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uTime: { value: 0 }, uColor: { value: new Color(0xffffff) }, uAlpha: { value: 0.0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
    varying vec2 vUv; uniform float uTime; uniform vec3 uColor; uniform float uAlpha;
    float strip(float seed){
      float y=vUv.y;
      float x=.5+sin(y*5.5-uTime*1.1+seed*6.)*.16*y+sin(y*11.-uTime*1.7+seed)*.05*y;
      float w=.035+.05*y;
      return smoothstep(w,0.,abs(vUv.x-x));
    }
    void main(){
      float a=max(strip(.0)*.9, strip(1.7)*.6);
      a*=smoothstep(0.,.18,vUv.y)*smoothstep(1.,.45,vUv.y);
      gl_FragColor=vec4(uColor,a*uAlpha);
    }`
});
const steam = new Group();
[[-0.28, 0.1, 1.0], [0.18, 0.0, 1.25], [0.0, 0.2, 0.9]].forEach(([x, z, s], i) => {
  const m = new Mesh(new PlaneGeometry(0.7, 1.6 * s), steamMat.clone());
  m.material.uniforms = { uTime: { value: i * 3.1 }, uColor: steamMat.uniforms.uColor, uAlpha: steamMat.uniforms.uAlpha };
  m.position.set(x, 0.8 * s, z);
  m.userData.offset = i * 3.1;
  steam.add(m);
});


// Kávová zrna kolem hrnku (jako ingredience u More Nutrition)
function beanGeo() {
  const g = new SphereGeometry(1, 32, 24);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // rýha uprostřed ploché strany
    // plochá strana s hlubokou rýhou, zadní strana klenutá
    if (z > 0) z = z * 0.35 - 0.28 * Math.exp(-(x * x) / 0.006) * Math.sqrt(Math.max(0, 1 - y * y));
    else z *= 0.75;
    p.setXYZ(i, x * 0.74, y, z * 0.6);
  }
  g.computeVertexNormals();
  return g;
}
const BEANS = 16;
const beans = new InstancedMesh(beanGeo(), new MeshStandardMaterial({ color: 0x2a1509, roughness: 0.42 }), BEANS);
const beanData = [];
{
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < BEANS; i++) {
    const a = (i / BEANS) * Math.PI * 2 + rnd() * 0.3;
    beanData.push({
      a, r: 1.9 + rnd() * 1.3, y: -0.6 + rnd() * 2.2, s: 0.1 + rnd() * 0.05,
      rx: rnd() * 6, ry: rnd() * 6, sp: 0.4 + rnd() * 0.8
    });
  }
}
const dummy = new Object3D();
scene.add(beans);

/* Podrobný model z Blenderu (reliéfní lístky, ouško, podšálek, zapečené stínění).
   Do načtení se ukazuje jednodušší šálek výše, pak se jen vymění geometrie. */
// kvantované atributy (meshopt) převést na float, jinak by je transformace rozbila
function floatGeo(m) {
  const g = new BufferGeometry();
  for (const [name, a] of Object.entries(m.geometry.attributes)) {
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
    // zapečené stínění jen jemně, ať porcelán zůstane světlý
    if (name === 'color' && m.name !== 'Cream') for (let i = 0; i < out.length; i++) if ((i % a.itemSize) < 3) out[i] = 0.45 + 0.55 * out[i];
    g.setAttribute(name, new BufferAttribute(out, a.itemSize));
  }
  if (m.geometry.index) g.setIndex(m.geometry.index);
  g.applyMatrix4(m.matrixWorld);
  return g;
}
function loadModel(file, done) {
  import(new URL('../models/' + file, import.meta.url).href).then(({ default: b64 }) => {
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(bin.buffer, '', gltf => {
      gltf.scene.updateMatrixWorld(true);
      const meshes = {};
      gltf.scene.traverse(o => { if (o.isMesh) meshes[o.name] = meshes[o.parent?.name] = meshes[o.name] || o; });
      done(meshes);
    }, () => {});
  }).catch(() => {});
}
/* Podrobné modely z Blenderu (blender/*.py): porcelán se zapečeným stíněním,
   šlehačka ze zdobicí špičky se skořicí a kávové zrno. Do načtení se ukazují
   jednodušší tvary výše, pak se jen vymění geometrie. */
const glaze = { color: 0xf6f3ee, roughness: 0.3, metalness: 0, vertexColors: true };   // bez clearcoatu: o polovinu levnější na GPU
let cupDone;
const cupLoaded = new Promise(r => (cupDone = r));
loadModel('cup-model.js', m => {
  requestAnimationFrame(() => requestAnimationFrame(cupDone));
  if (!m.Cup || !m.Saucer) return;
  outer.geometry.dispose(); inner.geometry.dispose(); handle.geometry.dispose(); saucer.geometry.dispose();
  outer.geometry = floatGeo(m.Cup);
  outer.material = new MeshStandardMaterial(glaze);
  inner.visible = false;
  handle.visible = false;
  saucer.geometry = floatGeo(m.Saucer);
  saucer.material = new MeshStandardMaterial({ ...glaze, transparent: true });
});
loadModel('parts-model.js', m => {
  if (m.Cream) {
    cream.geometry.dispose(); cream.material.map?.dispose();
    cream.geometry = floatGeo(m.Cream);
    cream.material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, vertexColors: true });
  }
  if (m.Bean) { beans.geometry.dispose(); beans.geometry = floatGeo(m.Bean); }
});

/* rig: pivot uprostřed výšky, aby náklon působil přirozeně */
const rig = new Group();
const body = new Group();
body.position.y = -H_REF / 2;
cup.position.y = SAUCER_TOP;
body.add(shadow, saucer, cup);
rig.add(body);
scene.add(rig);
scene.add(steam);

/* ---------- stages & choreography ---------- */
const stages = [...document.querySelectorAll('[data-stage]')];
const sections = stages.map(s => s.closest('section, footer, header') || s.parentElement);
const D2R = Math.PI / 180;

function poseOf(el) {
  const d = el.dataset;
  return {
    rot: +(d.rot || 0), tilt: +(d.tilt || 12), spin: +(d.spin || 0),
    fit: +(d.fit || 0.8), beans: +(d.beans || 0), saucer: +(d.saucer || 0), steam: +(d.steam || 0),
    fill: d.fillNow || d.fill || 'coffee', theme: d.theme || 'light', byW: d.by === 'w',
    cups: +(d.cups || 1), drain: +(d.drain || 0)
  };
}
const fills = ['coffee', 'matcha', 'cream'];

let vw = 0, vh = 0, kPx = 0;
function resize() {
  // výška podle největšího viewportu: na mobilu se při schovávání adresního řádku nic nepřepočítává
  vw = innerWidth; vh = canvas.clientHeight || innerHeight;
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(dpr);
  if (mobile.matches) {
    // největší plátno: šířka stage (max. celá obrazovka) + přesahy
    renderer.setSize(Math.ceil(vw * (1 + 2 * EXT.x)), Math.ceil(Math.max(vw, vh * 0.5) * (1 + EXT.t + EXT.b)), false);
  } else renderer.setSize(vw, vh, false);
  camera.aspect = vw / vh;
  camera.updateProjectionMatrix();
  kPx = (2 * DIST * Math.tan((FOV / 2) * D2R)) / vh;

}

const size = (r, p) => p.byW ? r.width * p.fit * H_REF / W_REF : r.height * p.fit;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = v => Math.min(1, Math.max(0, v));

/*
  Každá sekce má vlastní šálek a ten je oříznutý hranami své sekce.
  Při scrollu tedy šálek nepřejíždí přes obsah: nový vyjede zpoza hrany
  předchozí barvy a starý za ní zajede. Na desktopu stojí šálek uprostřed
  svého sloupce, na mobilu je pevnou součástí sekce.
*/
const state = stages.map(() => ({ fill: null, rot: null }));
const smooth = t => t * t * (3 - 2 * t);
const glide = { x: null, y: null, h: null };
let mid = 0;

function poseFor(k, secRect, stageRect, dt) {
  const p = poseOf(stages[k]);
  const desktop = !mobile.matches;
  const x = stageRect.left + stageRect.width / 2;
  // šálek jede se svou (sticky) stage: vyjede zpoza hrany sekce, podrží se uprostřed a odjede se sekcí
  const yT = stageRect.top + stageRect.height / 2;
  const h = size(stageRect, p);
  const prog = clamp01((mid - secRect.top) / Math.max(1, secRect.height));
  const rotT = p.rot + (reduce.matches ? 0 : p.spin * prog + scrollY * 0.06);
  const st = state[k];
  const kk = first || reduce.matches ? 1 : 1 - Math.exp(-dt * 14);
  st.rot = st.rot === null ? rotT : lerp(st.rot, rotT, kk);
  // PC: šálek drží střed plochy pod hlavičkou (úvod a patička jedou s obsahem)
  const navH = document.querySelector('.top')?.offsetHeight || 0;
  const pinned = k > 0 && k < stages.length - 1 && stages[k].closest('.pin');
  const y = desktop && pinned ? navH + (vh - navH) / 2 : yT;
  const fillT = fills.map(f => (p.fill === f ? 1 : 0));
  st.fill = st.fill ? st.fill.map((v, n) => lerp(v, fillT[n], first ? 1 : 1 - Math.exp(-dt * 6))) : fillT;
  // počet šálků (rezervace) plynule: nový šálek vyroste, odebraný zmizí
  st.cups = st.cups == null ? p.cups : lerp(st.cups, p.cups, first ? 1 : 1 - Math.exp(-dt * 7));
  // dopito: jak se patička ukazuje, káva ubývá až na dno
  const shown = clamp01((vh - secRect.top) / Math.max(1, Math.min(secRect.height, vh)));
  const drain = p.drain ? smooth(clamp01((shown - 0.35) / 0.6)) * p.drain : 0;
  return { x, y, h, rot: st.rot, tilt: p.tilt, saucer: p.saucer, steam: p.steam * (1 - drain), beans: p.beans, fill: st.fill, theme: p.theme, cups: st.cups, drain };
}

function place(c) {
  const s = (c.h * kPx) / H_REF;
  rig.position.set((c.x - vw / 2) * kPx, -(c.y - vh / 2) * kPx, 0);
  rig.scale.setScalar(s);
  rig.rotation.set(c.tilt * D2R, c.rot * D2R, 0);

  saucer.visible = c.saucer > 0.01;
  saucer.material.opacity = c.saucer;
  cup.position.y = SAUCER_TOP * c.saucer;
  shadow.material.opacity = (0.35 + 0.35 * (1 - c.saucer)) * (c.theme === 'dark' ? 0.5 : 0.8);

  matchaMat.opacity = c.fill[1];
  // prázdný šálek (zavřeno): káva zmizí, je vidět dno
  coffeeMat.opacity = Math.min(1, c.fill[0] + c.fill[1] + c.fill[2]);
  coffee.visible = coffeeMat.opacity > 0.01;
  const dr = c.drain || 0;
  const ly = lerp(FILL_Y, 0.19, dr);
  const lr = ly >= 0.3 ? outerR(ly) - WALL - 0.006 : lerp(0.64, outerR(0.3) - WALL - 0.006, (ly - 0.19) / 0.11);
  coffee.position.y = ly; matcha.position.y = ly + 0.003;
  coffee.scale.setScalar(lr / fillR); matcha.scale.setScalar(lr / fillR);
  const cr = c.fill[2];
  cream.visible = cr > 0.02;
  cream.scale.setScalar(Math.max(cr, 0.001));

  steam.position.copy(rig.position);
  steam.position.y += (H_REF / 2 + 0.05) * s * Math.cos(c.tilt * D2R);
  steam.scale.setScalar(s);
  steamMat.uniforms.uAlpha.value = c.steam * (1 - cr) * (c.theme === 'dark' ? 0.55 : 0.4);
  steamMat.uniforms.uColor.value.set(c.theme === 'dark' ? 0xffffff : 0x8f8a83);
  steam.visible = steamMat.uniforms.uAlpha.value > 0.01;

  beans.visible = c.beans > 0.01;
  if (beans.visible) {
    const t = reduce.matches ? 0 : performance.now() / 1000;
    beanData.forEach((b, i) => {
      const a = b.a + c.rot * D2R * 0.35 * b.sp;
      dummy.position.set(Math.cos(a) * b.r, b.y + Math.sin(t * 0.6 + i) * 0.06, Math.sin(a) * b.r * 0.6);
      dummy.position.multiplyScalar(s).add(rig.position);
      dummy.rotation.set(b.rx + t * 0.2 * b.sp + c.rot * D2R * 0.5, b.ry + c.rot * D2R * 0.3, 0);
      dummy.scale.setScalar(b.s * s * c.beans);
      dummy.updateMatrix();
      beans.setMatrixAt(i, dummy.matrix);
    });
    beans.instanceMatrix.needsUpdate = true;
  }
}

/* Rezervace: šálků je tolik, kolik osob. Rozestavení na stole (v šířkách podšálku). */
const LAYOUT = {
  1: [[0, 0]],
  2: [[-0.52, 0], [0.52, 0]],
  3: [[-0.56, -0.42], [0.56, -0.42], [0, 0.5]],
  4: [[-0.56, -0.48], [0.56, -0.48], [-0.56, 0.52], [0.56, 0.52]]
};
const GROUP = { 1: 1, 2: 0.62, 3: 0.56, 4: 0.5 };
const tmp = new Vector3();
function drawCups(c) {
  const n = Math.max(1, Math.min(4, c.cups || 1));
  const full = Math.round(n);                  // cílové rozestavení
  const lo = Math.floor(n), grow = n - lo;     // rozpracovaný šálek při změně
  const count = Math.ceil(n - 0.001);
  if (count <= 1 && n < 1.01) { body.position.set(0, -H_REF / 2, 0); body.scale.setScalar(1); place(c); renderer.render(scene, camera); return; }
  const g = lerp(GROUP[Math.max(1, lo)] || 1, GROUP[Math.min(4, lo + 1)] || GROUP[4], grow);
  const lay = LAYOUT[Math.max(count, full)] || LAYOUT[4];
  place(c);
  const s = rig.scale.x, steamA = steamMat.uniforms.uAlpha.value;
  for (let i = 0; i < count; i++) {
    const [ox, oz] = lay[i] || [0, 0];
    const appear = i < lo ? 1 : grow;          // nový šálek vyroste z nuly
    body.position.set(ox * W_REF * g, -H_REF / 2 * g * appear, oz * W_REF * g);
    body.scale.setScalar(g * appear);
    beans.visible = false;
    // pára nad každým šálkem
    rig.updateMatrixWorld(true);
    steam.position.copy(rig.localToWorld(tmp.set(ox * W_REF * g, H_REF * g * appear / 2 + 0.05, oz * W_REF * g)));
    steam.scale.setScalar(s * g * appear);
    steamMat.uniforms.uAlpha.value = steamA * appear;
    renderer.render(scene, camera);
  }
  body.position.set(0, -H_REF / 2, 0); body.scale.setScalar(1);
}

let first = true, last = performance.now(), running = true;
renderer.autoClear = false;

/*
  PC: jeden šálek, který popojíždí ze sekce do sekce. Když hranice dvou sekcí
  projíždí prostředkem obrazovky, šálek se zmenší, sjede na šev mezi barvami
  (tam je jen okraj sekcí, žádný text) a přesune se do sloupce další sekce.
*/
function drawTravel(dt) {
  const n = stages.length;
  let a = -1, t = 0, seam = 0;
  for (let k = 0; k < n - 1; k++) {
    const r = sections[k + 1].getBoundingClientRect();
    const inset = sections[k + 1].classList.contains('slats') ? 20 : 0;
    const top = r.top + inset;
    if (top < vh * 0.85 && top > vh * 0.15) { a = k; seam = top; t = smooth((vh * 0.85 - top) / (vh * 0.7)); break; }
  }
  if (a < 0) {                                   // žádný přejezd: šálek sedí v aktivní sekci
    a = 0;
    for (let k = 0; k < n; k++) if (sections[k].getBoundingClientRect().top <= vh * 0.5) a = k;
  }
  const b = Math.min(n - 1, a + 1);
  const rectA = stages[a].getBoundingClientRect(), rectB = stages[b].getBoundingClientRect();
  const A = poseFor(a, sections[a].getBoundingClientRect(), rectA, dt);
  const B = t > 0 ? poseFor(b, sections[b].getBoundingClientRect(), rectB, dt) : A;
  const arc = Math.sin(Math.PI * t);             // 0 na začátku a konci, 1 uprostřed přejezdu
  const c = {
    x: lerp(A.x, B.x, t),
    y: lerp(lerp(A.y, B.y, t), seam + 0.12 * lerp(A.h, B.h, t), arc * 0.9),
    h: lerp(A.h, B.h, t) * (1 - 0.48 * arc),
    rot: lerp(A.rot, B.rot, t) + arc * 40,
    tilt: lerp(A.tilt, B.tilt, t) + arc * 14,
    saucer: lerp(A.saucer, B.saucer, t),
    steam: lerp(A.steam, B.steam, t) * (1 - arc),
    beans: lerp(A.beans, B.beans, t),
    fill: A.fill.map((v, i) => lerp(v, B.fill[i], t)),
    theme: t < 0.5 ? A.theme : B.theme,
    cups: t < 0.5 ? A.cups : B.cups,
    drain: lerp(A.drain, B.drain, t)
  };
  // jemné dojíždění, ať šálek působí, že opravdu jede
  const k = 1;   // přesně se scrollem, žádné dojíždění (působilo jako lag)
  glide.x = glide.x === null ? c.x : lerp(glide.x, c.x, k);
  glide.y = glide.y === null ? c.y : lerp(glide.y, c.y, k);
  glide.h = glide.h === null ? c.h : lerp(glide.h, c.h, k);
  c.x = glide.x; c.y = glide.y; c.h = glide.h;
  drawCups(c);
}

/*
  Mobil: každý šálek má vlastní 2D plátno přímo ve své sekci, takže se posouvá
  nativně se stránkou (žádné zpoždění za prstem jako u vrstvy přes celou obrazovku).
  Jeden WebGL renderer kreslí šálek do rohu svého bufferu a ten se zkopíruje do plátna.
*/
const EXT = { t: 0.28, b: 0.06, x: 0.14 };       // přesah plátna kolem stage (pára, zrna)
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
function drawMobile(dt) {
  const VW = vw, VH = vh, K = kPx, dpr = renderer.getPixelRatio();
  const bufH = renderer.domElement.height;
  for (let k = 0; k < stages.length; k++) {
    const st = stages[k];
    const r = st.getBoundingClientRect();
    if (r.width < 1) continue;                                   // stage je skrytá
    const ext = { t: r.height * EXT.t, b: r.height * EXT.b, x: r.width * EXT.x };
    const cw = Math.round(r.width + 2 * ext.x), ch = Math.round(r.height + ext.t + ext.b);
    if (r.bottom + ext.b < 0 || r.top - ext.t > VH) continue;     // mimo obrazovku
    const cv = stageCanvas(st);
    const pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    mid = VH * 0.5;
    const c = poseFor(k, sections[k].getBoundingClientRect(), r, dt);
    // souřadnice uvnitř plátna
    c.x = ext.x + r.width / 2;
    c.y = ext.t + r.height / 2;
    vw = cw; vh = ch; kPx = (2 * DIST * Math.tan((FOV / 2) * D2R)) / ch;
    camera.aspect = cw / ch; camera.updateProjectionMatrix();
    renderer.setViewport(0, 0, cw, ch);
    renderer.setScissor(0, 0, cw, ch);
    renderer.setScissorTest(true);
    renderer.clear();
    drawCups(c);
    cv.ctx.clearRect(0, 0, pw, ph);
    cv.ctx.drawImage(renderer.domElement, 0, bufH - ph, pw, ph, 0, 0, pw, ph);
    vw = VW; vh = VH; kPx = K;
  }
  camera.aspect = vw / vh; camera.updateProjectionMatrix();
}

function draw(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  mid = vh * 0.5;
  renderer.setScissorTest(false);
  renderer.clear();
  if (!reduce.matches) steam.children.forEach(m => { m.material.uniforms.uTime.value = now / 1000 + m.userData.offset; });
  steam.quaternion.copy(camera.quaternion);
  if (!mobile.matches) { drawTravel(dt); first = false; return; }
  drawMobile(dt);
  first = false;
}

function frame(now) {
  if (!running) return;
  draw(now);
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

      }
    });
  }, { rootMargin: '-45% 0px -45% 0px' });
  menuItems.forEach(m => io.observe(m));
}

addEventListener('resize', resize, { passive: true });
mobile.addEventListener('change', resize);

document.addEventListener('visibilitychange', () => {
  running = !document.hidden;
  if (running) { last = performance.now(); requestAnimationFrame(frame); }
});
resize();
renderer.compile(scene, camera);
requestAnimationFrame(t => { last = t; frame(t); });
// canvas se ukáže až s detailním modelem, aby šálek „neproblikl“ z jednoduššího tvaru
const ready = () => { document.documentElement.classList.add('cup-ready'); document.dispatchEvent(new Event('cupready')); };
cupLoaded.then(ready);
setTimeout(ready, 4000);
