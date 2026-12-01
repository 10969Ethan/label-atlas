import {dressDetails,clearDetails} from './garment-details.js';
// LABEL ATLAS — parametric fit viewer.
// A mannequin sculpted from body measurements and garments built from a size chart
// (geometry in sdf-body.js, meshed in mesh-worker.js).
// All measurements are centimetres; flat garment widths ("平量") are doubled into circumferences.
// This is a visual approximation, not a cloth simulation.
import * as THREE from '../vendor/three-bundle.min.js';
import { OrbitControls } from '../vendor/three-bundle.min.js';

export { THREE };

export const DEFAULT_BODY = { height: 172, chest: 92, waist: 78, hip: 94, shoulder: 44, inseam: 75, arm: 58, neck: 37 };
export const BODY_PRESETS = {
  '男 172': { height: 172, chest: 92, waist: 78, hip: 94, shoulder: 44, inseam: 75, arm: 58, neck: 37 },
  '女 160': { height: 160, chest: 84, waist: 66, hip: 92, shoulder: 38, inseam: 70, arm: 52, neck: 32 },
  '男 180 壯': { height: 180, chest: 104, waist: 88, hip: 102, shoulder: 48, inseam: 79, arm: 61, neck: 41 },
  '女 168 瘦': { height: 168, chest: 80, waist: 62, hip: 88, shoulder: 38, inseam: 74, arm: 55, neck: 31 }
};

// Generic reference charts (flat measurements, cm). Brands differ — users can enter their own.
export const GARMENT_TYPES = {
  tee:    { label: 'T 恤', kind: 'top',    fields: ['shoulder', 'chest', 'length', 'sleeve', 'sleeveWidth'] },
  shirt:  { label: '襯衫／襯衫外套', kind: 'top', fields: ['shoulder', 'chest', 'length', 'sleeve', 'sleeveWidth', 'cuff'] },
  jacket: { label: '外套', kind: 'top',   fields: ['shoulder', 'chest', 'hem', 'length', 'sleeve', 'sleeveWidth', 'cuff'] },
  hoodie: { label: '帽 T／大學 T', kind: 'top', fields: ['shoulder', 'chest', 'length', 'sleeve', 'sleeveWidth', 'cuff'] },
  pants:  { label: '長褲', kind: 'bottom', fields: ['waist', 'waistStretch', 'hip', 'thigh', 'hemWidth', 'rise', 'inseam'] },
  shorts: { label: '短褲', kind: 'bottom', fields: ['waist', 'waistStretch', 'hip', 'thigh', 'hemWidth', 'rise', 'inseam'] }
};
export const FIELD_LABELS = {
  shoulder: '肩寬', chest: '胸寬（平量）', hem: '下襬寬（平量）', length: '衣長', sleeve: '袖長', sleeveWidth: '袖寬（平量）', cuff: '袖口（平量）',
  waist: '腰寬（平量）', waistStretch: '腰寬拉伸（選填）', hip: '臀寬（平量）', thigh: '大腿寬（平量）', hemWidth: '褲口寬（平量）', rise: '前檔', inseam: '內側褲長'
};
export const SIZE_TEMPLATES = {
  tee:    { S: { shoulder: 44, chest: 50, length: 68, sleeve: 20, sleeveWidth: 19 }, M: { shoulder: 46, chest: 53, length: 70, sleeve: 21, sleeveWidth: 20 }, L: { shoulder: 48, chest: 56, length: 72, sleeve: 22, sleeveWidth: 21 }, XL: { shoulder: 50, chest: 59, length: 74, sleeve: 23, sleeveWidth: 22 } },
  shirt:  { S: { shoulder: 45, chest: 52, length: 70, sleeve: 56, sleeveWidth: 21, cuff: 13 }, M: { shoulder: 47, chest: 55, length: 72, sleeve: 57, sleeveWidth: 22, cuff: 13.5 }, L: { shoulder: 49, chest: 58, length: 74, sleeve: 58, sleeveWidth: 23, cuff: 14 }, XL: { shoulder: 51, chest: 61, length: 76, sleeve: 59, sleeveWidth: 24, cuff: 14.5 } },
  jacket: { S: { shoulder: 42, chest: 51, hem: 50, length: 68, sleeve: 61, sleeveWidth: 20, cuff: 14 }, M: { shoulder: 44, chest: 54, hem: 53, length: 70, sleeve: 62, sleeveWidth: 21, cuff: 14.5 }, L: { shoulder: 46, chest: 57, hem: 56, length: 72, sleeve: 63, sleeveWidth: 22, cuff: 15 }, XL: { shoulder: 48, chest: 60, hem: 59, length: 74, sleeve: 64, sleeveWidth: 23, cuff: 15.5 } },
  hoodie: { S: { shoulder: 45, chest: 50, length: 66, sleeve: 58, sleeveWidth: 20, cuff: 9 }, M: { shoulder: 47, chest: 53, length: 68, sleeve: 59, sleeveWidth: 21, cuff: 9.5 }, L: { shoulder: 49, chest: 56, length: 70, sleeve: 60, sleeveWidth: 22, cuff: 10 }, XL: { shoulder: 51, chest: 59, length: 72, sleeve: 61, sleeveWidth: 23, cuff: 10.5 } },
  pants:  { S: { waist: 37, hip: 50, thigh: 31, hemWidth: 19, rise: 27, inseam: 74 }, M: { waist: 39, hip: 52, thigh: 32, hemWidth: 20, rise: 28, inseam: 76 }, L: { waist: 41, hip: 54, thigh: 33, hemWidth: 21, rise: 29, inseam: 77 }, XL: { waist: 43, hip: 56, thigh: 34, hemWidth: 22, rise: 30, inseam: 78 } },
  shorts: { S: { waist: 37, hip: 52, thigh: 32, hemWidth: 28, rise: 27, inseam: 17 }, M: { waist: 39, hip: 54, thigh: 33, hemWidth: 29, rise: 28, inseam: 18 }, L: { waist: 41, hip: 56, thigh: 34, hemWidth: 30, rise: 29, inseam: 19 }, XL: { waist: 43, hip: 58, thigh: 35, hemWidth: 31, rise: 30, inseam: 20 } }
};

const CM = 0.01;
const num = (v, d) => (Number.isFinite(+v) && +v > 0 ? +v : d);

// --- ellipse helpers -------------------------------------------------------
// Ramanujan: circumference of an ellipse with semi-axes a and b = r*a.
function ellipseK(r) { return Math.PI * (3 * (1 + r) - Math.sqrt((3 + r) * (1 + 3 * r))); }
function axesFromC(C, r) { const a = C / ellipseK(r); return { a, b: a * r }; }
function circOf(a, b) { return a * ellipseK(b / a); }

// --- body landmarks --------------------------------------------------------
export function normalizeBody(m = {}) {
  const b = { ...DEFAULT_BODY };
  for (const k in DEFAULT_BODY) b[k] = num(m[k], DEFAULT_BODY[k]);
  b.height = Math.min(Math.max(b.height, 120), 220);
  b.inseam = Math.min(Math.max(b.inseam, b.height * 0.38), b.height * 0.5);
  return b;
}

function landmarks(m) {
  const H = m.height;
  const crotch = m.inseam + 2;            // inseam is measured to the floor from the crotch
  return {
    H, crotch,
    hip: crotch + H * 0.06,
    waist: H * 0.615,
    lowChest: H * 0.68,
    chest: H * 0.73,
    armpit: H * 0.752,
    shoulder: H * 0.815,
    shoulderTop: H * 0.828,
    hps: H * 0.838,
    neck: H * 0.86,
    head: H * 0.935,
    knee: H * 0.27,
    ankle: H * 0.045
  };
}

// Torso cross-sections from crotch to neck: {y, a, b} in cm.
function torsoRings(m) {
  const L = landmarks(m);
  const hipAx = axesFromC(m.hip, 0.7);
  const chestAx = axesFromC(m.chest, 0.68);
  const rings = [
    { y: L.crotch - 1, ...scale(axesFromC(m.hip * 0.9, 0.6), 0.55) },
    { y: L.crotch + 1.5, ...axesFromC(m.hip * 0.93, 0.62) },
    { y: L.hip, ...hipAx },
    { y: (L.hip + L.waist) / 2, ...axesFromC((m.hip + m.waist) / 2, 0.7) },
    { y: L.waist, ...axesFromC(m.waist, 0.72) },
    { y: L.lowChest, ...axesFromC((m.waist + m.chest * 1.4) / 2.4, 0.7) },
    { y: L.chest, ...chestAx },
    { y: L.armpit, ...axesFromC(m.chest * 0.98, 0.64) },
    { y: L.shoulder, a: m.shoulder / 2 - 1.2, b: chestAx.b * 0.72 },
    { y: L.shoulderTop, a: m.shoulder / 2 - 4.5, b: chestAx.b * 0.55 },
    { y: L.hps, ...axesFromC(m.neck * 1.08, 0.86) },
    { y: L.neck, ...axesFromC(m.neck, 0.86) },
    { y: L.neck + 2.5, ...axesFromC(m.neck * 0.95, 0.86) }
  ];
  return rings;
}
function scale(o, s) { return { a: o.a * s, b: o.b * s }; }

function bodyAt(rings, y) {
  if (y <= rings[0].y) return rings[1];
  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i], r1 = rings[i + 1];
    if (y >= r0.y && y <= r1.y) {
      const t = (y - r0.y) / (r1.y - r0.y);
      return { a: r0.a + (r1.a - r0.a) * t, b: r0.b + (r1.b - r0.b) * t };
    }
  }
  return rings[rings.length - 1];
}


// --- garments --------------------------------------------------------------
// Circumference ease thresholds (cm) → colour.
export const EASE_SCALE = [
  { max: 0, label: '太緊', color: '#b8432f' },
  { max: 6, label: '貼身', color: '#d38b2c' },
  { max: 14, label: '合身', color: '#3f8a5a' },
  { max: 26, label: '寬鬆', color: '#2f7d86' },
  { max: Infinity, label: 'Oversize', color: '#3a55a6' }
];
export function easeVerdict(ease) { return EASE_SCALE.find(e => ease < e.max) || EASE_SCALE[EASE_SCALE.length - 1]; }

export function normalizeGarment(type, g = {}) {
  const tpl = SIZE_TEMPLATES[type]?.M || SIZE_TEMPLATES.tee.M;
  const out = { type, kind: GARMENT_TYPES[type]?.kind || 'top' };
  for (const k of GARMENT_TYPES[type]?.fields || []) { const v = num(g[k], tpl[k]); if (v !== undefined) out[k] = v; }
  if (out.kind === 'top') {
    out.hem = num(g.hem, out.chest);
    out.sleeveWidth = num(g.sleeveWidth, out.chest * 0.4);
    out.cuff = num(g.cuff, out.sleeve > 35 ? out.sleeveWidth * 0.62 : out.sleeveWidth * 0.92);
  }
  return out;
}

// --- fit report ------------------------------------------------------------
export function analyzeFit(mRaw, type, gRaw) {
  const m = normalizeBody(mRaw), g = normalizeGarment(type, gRaw), L = landmarks(m);
  const rows = [];
  const push = (key, label, ease, note) => rows.push({ key, label, ease: Math.round(ease * 10) / 10, verdict: easeVerdict(ease), note });
  if (g.kind === 'top') {
    push('chest', '胸圍鬆份', g.chest * 2 - m.chest, `衣服胸圍 ${g.chest * 2} cm／身體 ${m.chest} cm`);
    const sh = g.shoulder - m.shoulder;
    rows.push({ key: 'shoulder', label: '肩線', ease: sh, verdict: sh < -1.5 ? EASE_SCALE[0] : sh < 2 ? EASE_SCALE[2] : sh < 6 ? EASE_SCALE[3] : EASE_SCALE[4],
      note: sh < -1.5 ? '肩線在肩膀內側，會緊繃' : sh < 2 ? '肩線落在肩點' : `落肩約 ${Math.round(sh / 2)} cm` });
    const hemY = L.hps - g.length;
    const where = hemY > L.hip + 4 ? '腰臀之間（短版）' : hemY > L.crotch + 2 ? '臀圍附近' : hemY > L.crotch - 12 ? '蓋過臀部' : '大腿中段（長版）';
    rows.push({ key: 'length', label: '衣長', ease: 0, verdict: EASE_SCALE[2], note: `下襬落在${where}` });
    const armEnd = m.arm - Math.max(0, (g.shoulder - m.shoulder) / 2);
    const diff = g.sleeve - armEnd;
    rows.push({ key: 'sleeve', label: '袖長', ease: diff, verdict: g.sleeve < 35 ? EASE_SCALE[2] : diff < -4 ? EASE_SCALE[1] : diff < 3 ? EASE_SCALE[2] : EASE_SCALE[3],
      note: g.sleeve < 35 ? '短袖' : diff < -4 ? `露出手腕約 ${Math.round(-diff)} cm（九分袖）` : diff < 3 ? '袖口剛好到手腕' : `蓋過手腕約 ${Math.round(diff)} cm，會堆在袖口` });
  } else {
    const rings = torsoRings(m);
    const waistY = Math.min(L.crotch - 1.5 + g.rise * 0.86, L.waist + 1);
    const bw = bodyAt(rings, waistY);
    const bodyW = circOf(bw.a, bw.b), wEase = g.waist * 2 - bodyW;
    if (wEase < 0 && g.waistStretch && g.waistStretch * 2 >= bodyW + 1) {
      rows.push({ key: 'waist', label: '腰圍鬆份', ease: Math.round(wEase * 10) / 10, verdict: EASE_SCALE[1], note: `鬆緊褲頭：平放 ${g.waist * 2} cm、拉伸 ${g.waistStretch * 2} cm，穿得上，腰部會收緊` });
    } else push('waist', '腰圍鬆份', wEase, `褲頭 ${g.waist * 2} cm，落在${waistY > L.waist - 3 ? '自然腰' : '低腰'}位置${g.waistStretch ? '（有鬆緊）' : ''}`);
    push('hip', '臀圍鬆份', g.hip * 2 - m.hip, `褲子臀圍 ${g.hip * 2} cm／身體 ${m.hip} cm`);
    push('thigh', '大腿鬆份', g.thigh * 2 - m.hip * 0.6, '');
    const diff = g.inseam - m.inseam;
    rows.push({ key: 'inseam', label: '褲長', ease: diff, verdict: diff > 3 ? EASE_SCALE[3] : diff < -8 ? EASE_SCALE[1] : EASE_SCALE[2],
      note: g.inseam < 35 ? '短褲' : diff > 3 ? `多 ${Math.round(diff)} cm，褲口會堆在鞋面` : diff < -8 ? `九分褲，露出腳踝約 ${Math.round(-diff)} cm` : '褲長剛好' });
  }
  return rows;
}

// --- viewer ----------------------------------------------------------------
// Meshes are built from distance fields (sdf-body.js) in a worker, so the page stays responsive.
let mesher = null;
function getMesher() {
  if (mesher) return mesher;
  let seq = 0; const pending = new Map();
  let worker = null, fallback = null;
  const viaMain = (job) => (fallback ||= import('./mesh-jobs.js')).then(m => job.kind === 'body' ? m.bodyMesh(job) : m.garmentMesh(job));
  try {
    worker = new Worker(new URL('./mesh-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = e => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); e.data.error ? p.reject(Error(e.data.error)) : p.resolve(e.data.out); };
    worker.onerror = () => { worker = null; for (const [, p] of pending) viaMain(p.job).then(p.resolve, p.reject); pending.clear(); };
  } catch { worker = null; }
  mesher = job => worker ? new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject, job }); worker.postMessage({ id, job }); }) : viaMain(job);
  return mesher;
}
const geoCache = new Map();
function geometryFor(job) {
  const key = JSON.stringify(job);
  if (geoCache.has(key)) { const g = geoCache.get(key); geoCache.delete(key); geoCache.set(key, g); return g; }
  const p = getMesher()(job).then(out => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(out.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(out.normals, 3));
    if (out.colors) g.setAttribute('color', new THREE.BufferAttribute(out.colors, 3));
    g.setIndex(new THREE.BufferAttribute(out.indices, 1));
    g.computeBoundingSphere();
    if (out.tuck) g.userData.tuck = out.tuck;
    return g;
  });
  p.catch(() => geoCache.delete(key));
  geoCache.set(key, p);
  if (geoCache.size > 40) { const k = geoCache.keys().next().value; geoCache.get(k).then(g => g.dispose()).catch(() => {}); geoCache.delete(k); }
  return p;
}
// the visible body: MakeHuman's real human mesh fitted to the measurements (human.js)
const humanCache = new Map();
function humanFor(body, sex) {
  const key = JSON.stringify([body, sex]);
  if (humanCache.has(key)) return humanCache.get(key);
  const p = import('./human.js').then(async H => {
    const base = await H.loadHumanBase();
    const { positions, proxy } = H.fitHuman(base, body, sex);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setIndex(new THREE.BufferAttribute(base.index, 1));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return { geo: g, proxy };
  }).catch(e => { console.warn('human mesh', e); return null; });
  humanCache.set(key, p);
  if (humanCache.size > 8) { const k = humanCache.keys().next().value; humanCache.get(k).then(h => h?.geo.dispose()); humanCache.delete(k); }
  return p;
}
const garmentJob = (type, size) => { const g = normalizeGarment(type, size); return { kind: g.kind, g }; };

export function createFitViewer(container, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  Object.assign(renderer.domElement.style, { display: 'block', width: '100%', height: '100%' });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(opts.fov || 30, 1, 0.05, 50);
  camera.position.set(0, 1.1, 4.6);
  // studio lighting: soft key, warm fill from below, cool rim to separate the silhouette
  scene.add(new THREE.HemisphereLight(0xfffaf2, 0x8f8576, 1.35));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2.2, 3.6, 3.2); scene.add(key);
  const fill = new THREE.DirectionalLight(0xffeedd, 0.55); fill.position.set(-2.5, 1.2, 2.2); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 1.25); rim.position.set(-2.4, 2.8, -3); scene.add(rim);

  const sh = document.createElement('canvas'); sh.width = sh.height = 128;
  const sx = sh.getContext('2d'); const gr = sx.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(30,30,24,.42)'); gr.addColorStop(1, 'rgba(30,30,24,0)'); sx.fillStyle = gr; sx.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.62), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002; scene.add(shadow);
  if (opts.grid) {
    const grid = new THREE.GridHelper(6, 48, 0xc9c2b2, 0xdcd6c8);
    grid.material.transparent = true; grid.material.opacity = 0.55; grid.position.y = 0.001; scene.add(grid);
  }
  const root = new THREE.Group(); scene.add(root);

  const bodyMat = new THREE.MeshPhysicalMaterial({ color: opts.bodyColor || 0xd9c3ae, roughness: 0.64, metalness: 0, sheen: 0.3, sheenColor: 0xffe4d2, sheenRoughness: 0.7 });
  const fabricOpts = { roughness: 0.88, metalness: 0, sheen: 0.7, sheenRoughness: 0.55, sheenColor: 0xffffff, side: THREE.DoubleSide };
  const fabricMat = new THREE.MeshPhysicalMaterial({ color: opts.fabric || 0xe9c8c0, ...fabricOpts });
  let details=null, photoTexture=null, textureKey='', fabricColor='#e9c8c0';
  const uniforms={photo:{value:null}, enabled:{value:0}, span:{value:new THREE.Vector3(1,0,1)}};
  fabricMat.onBeforeCompile = shader => {
    shader.uniforms.lookPhoto=uniforms.photo;shader.uniforms.lookEnabled=uniforms.enabled;shader.uniforms.lookSpan=uniforms.span;
    shader.vertexShader='varying vec3 lookPos; varying float lookFacing;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlookPos=position;lookFacing=normal.z;');
    shader.fragmentShader='varying vec3 lookPos; varying float lookFacing;uniform sampler2D lookPhoto;uniform float lookEnabled;uniform vec3 lookSpan;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 lookUV=vec2(.5+lookPos.x/lookSpan.x,(lookPos.y-lookSpan.y)/lookSpan.z);
      if(lookEnabled>.5 && lookFacing>.2 && lookPos.z>0. && all(greaterThanEqual(lookUV,vec2(0))) && all(lessThanEqual(lookUV,vec2(1)))) diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(lookPhoto,lookUV).rgb,smoothstep(.2,.65,lookFacing));`);
  };
  const heatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const ghostMat = new THREE.MeshStandardMaterial({ color: 0x25332b, roughness: 0.9, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });
  const ghostOwnMat = new THREE.MeshStandardMaterial({ color: 0xb08a3e, roughness: 0.9, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
  const flatBody = new THREE.MeshBasicMaterial({ color: 0xe4dfd4 });
  const flatFabric = new THREE.MeshBasicMaterial({ color: 0xe9c8c0, side: THREE.DoubleSide });
  const flatGhost = new THREE.MeshBasicMaterial({ color: 0xc9a24f, transparent: true, opacity: 0.38, side: THREE.FrontSide, depthWrite: false });
  const layerMats = new Map();
  const layerMat = hex => { if (!layerMats.has(hex)) layerMats.set(hex, [new THREE.MeshPhysicalMaterial({ color: hex, ...fabricOpts }), new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide })]); return layerMats.get(hex)[view2d ? 1 : 0]; };

  let view2d = false, autoWanted = !!opts.autoRotate, tween = null;
  let body = normalizeBody(DEFAULT_BODY), sex = 'm', garment = null, layers = [], compare = null, mode = 'fabric', showBody = true;
  const meshes = { body: null, garment: null, layers: [], compare: null };
  let gen = 0, framedFor = '';

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.enablePan = false;
  controls.minDistance = 1.4; controls.maxDistance = 7;
  controls.autoRotate = !!opts.autoRotate; controls.autoRotateSpeed = 1.2;
  controls.enabled = opts.controls !== false;

  container.classList.add('fit-loading');
  function setMesh(slot, geo, mat) {
    const old = meshes[slot]; if (old) root.remove(old);
    meshes[slot] = geo ? new THREE.Mesh(geo, mat) : null;
    if (meshes[slot]) root.add(meshes[slot]);
  }
  async function rebuild() {
    const my = ++gen;
    const human = await humanFor(body, sex);
    if (my !== gen) return;
    const bjob = { kind: 'body', body, sex };
    const base = human ? { body, sex, proxy: human.proxy } : { body, sex };
    const all = [garment, ...layers].filter(Boolean);
    const bottom = all.map(x => garmentJob(x.type, x.size)).find(j => j.kind === 'bottom') || null;
    const job = x => { const j = garmentJob(x.type, x.size); return { ...base, garment: j, under: j.kind === 'top' ? bottom : null, heat: false }; };
    const tasks = [human ? Promise.resolve(human.geo) : geometryFor(bjob)];
    tasks.push(garment ? geometryFor({ ...job(garment), heat: mode === 'heat' }) : null);
    tasks.push(Promise.all(layers.map(l => geometryFor(job(l)))));
    tasks.push(compare ? geometryFor({ ...base, garment: garmentJob(compare.type, compare.size), under: null, heat: false }) : null);
    container.classList.add('fit-loading');
    let res;
    try { res = await Promise.all(tasks); } catch (e) { console.warn('fit mesh', e); container.classList.remove('fit-loading'); return; }
    if (my !== gen) return;
    const [bg, gg, lgs, cg] = res;
    // skin that pokes through a worn garment is tucked just under the fabric
    let bodyGeo = bg;
    const tucks = [gg, ...lgs].map(g => g?.userData.tuck).filter(Boolean);
    if (human && tucks.length) {
      bodyGeo = bg.clone();
      const pa = bodyGeo.attributes.position.array;
      for (const t of tucks) for (let k = 0; k < t.idx.length; k++) { const i = t.idx[k] * 3; pa[i] = t.pos[k * 3]; pa[i + 1] = t.pos[k * 3 + 1]; pa[i + 2] = t.pos[k * 3 + 2]; }
      bodyGeo.userData.temp = true;
    }
    const oldBody = meshes.body?.geometry;
    setMesh('body', bodyGeo, view2d ? flatBody : bodyMat); meshes.body.visible = showBody;
    if (oldBody?.userData.temp && oldBody !== bodyGeo) oldBody.dispose();
    setMesh('garment', gg, mode === 'heat' ? heatMat : view2d ? flatFabric : fabricMat);
    clearDetails(details); details=null;
    if(gg && mode!=='heat'){
      gg.computeBoundingBox();const box=gg.boundingBox;
      uniforms.span.value.set(box.max.x-box.min.x,box.min.y,box.max.y-box.min.y);
      details=dressDetails(meshes.garment,garment.type,body,fabricColor);root.add(details);
    }
    meshes.layers.forEach(m => root.remove(m));
    meshes.layers = lgs.map((g, i) => { const m = new THREE.Mesh(g, layerMat(layers[i].color || '#3c4650')); root.add(m); return m; });
    setMesh('compare', cg, view2d ? flatGhost : compare?.own ? ghostOwnMat : ghostMat);
    if (meshes.compare) { meshes.compare.scale.setScalar(1.006); meshes.compare.renderOrder = 2; if (view2d) meshes.compare.position.z = 0.25; }
    container.classList.remove('fit-loading');
    frame();
  }
  function frame() {
    const H = body.height * CM;
    const full = opts.framing === 'full' || layers.length > 0 || GARMENT_TYPES[garment?.type]?.kind === 'bottom';
    const kind = garment && GARMENT_TYPES[garment.type]?.kind;
    const want = [full, kind, H].join();
    controls.target.set(0, H * (full ? 0.5 : kind === 'bottom' ? 0.4 : 0.6), 0);
    if (view2d) { frame2d(); return; }
    if (framedFor !== want) {
      const dist = H * (full ? 2.65 : 2.0);
      const dir = camera.position.clone().sub(controls.target).setY(0);
      if (dir.lengthSq() < 1e-6 || !framedFor) dir.set(0, 0, 1);
      dir.normalize().multiplyScalar(dist);
      camera.position.set(dir.x, controls.target.y + H * 0.06, dir.z);
      framedFor = want;
    }
    controls.update();
  }

  function resize() {
    const w = container.clientWidth || 300, h = container.clientHeight || 400;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();

  let raf = 0, visible = true, running = true;
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { rootMargin: '100px' });
  io.observe(container);
  function loop() {
    raf = requestAnimationFrame(loop); if (!visible || !running) return;
    if (tween) {
      const t = Math.min(1, (performance.now() - tween.t0) / tween.dur), e = 1 - Math.pow(1 - t, 3);
      root.rotation.y = tween.from + (tween.to - tween.from) * e;
      if (t >= 1) tween = null;
    }
    controls.update(); renderer.render(scene, camera);
  }
  function frame2d() {
    const H = body.height * CM;
    if (view2d) {
      controls.maxDistance = 60; controls.minDistance = 1; camera.fov = 7; camera.position.set(0, H * 0.5, H * 9.6); controls.target.set(0, H * 0.5, 0);
      root.rotation.y = 0; tween = null; controls.enableRotate = false; controls.autoRotate = false;
    } else {
      controls.maxDistance = 7; controls.minDistance = 1.4; camera.fov = opts.fov || 30; controls.enableRotate = true; controls.autoRotate = autoWanted; framedFor = '';
    }
    camera.updateProjectionMatrix(); controls.update();
  }
  loop();
  rebuild();

  let queued = 0;
  const schedule = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(rebuild); };
  return {
    THREE, scene, camera, controls, renderer, root,
    setBody(m) { const n = normalizeBody(m); const s = m?.sex === 'f' ? 'f' : m?.sex === 'm' ? 'm' : sex; if (JSON.stringify([n, s]) === JSON.stringify([body, sex])) return; body = n; sex = s; schedule(); },
    setSex(s) { if (s !== sex) { sex = s === 'f' ? 'f' : 'm'; schedule(); } },
    setGarment(type, size) { garment = type ? { type, size } : null; schedule(); },
    // other pieces worn at the same time (e.g. trousers under the shirt): [{type, size, color}]
    setLayers(list) { layers = (list || []).filter(l => l && GARMENT_TYPES[l.type]); schedule(); },
    setCompare(type, size, own = false) { compare = type && size ? { type, size, own } : null; schedule(); },
    setView2D(v) { view2d = !!v; frame2d(); schedule(); },
    rotateBy(rad) { if (view2d) return; controls.autoRotate = false; autoWanted = false; tween = { from: root.rotation.y, to: (tween ? tween.to : root.rotation.y) + rad, t0: performance.now(), dur: 650 }; },
    setMode(m) { mode = m; schedule(); },
    setFabricColor(hex) { if(hex===fabricColor)return; fabricColor=hex; fabricMat.color.set(hex); flatFabric.color.set(hex); schedule(); },
    setPhoto(src) {
      if(textureKey===src)return;textureKey=src; photoTexture?.dispose();photoTexture=null;uniforms.enabled.value=0;uniforms.photo.value=null;
      if(src) new THREE.TextureLoader().load(src,t=>{
        if(textureKey!==src){t.dispose();return;}t.colorSpace=THREE.SRGBColorSpace;photoTexture=t;uniforms.photo.value=t;uniforms.enabled.value=1;
      });
    },
    showBody(v) { showBody = v; if (meshes.body) meshes.body.visible = v; },
    setRotation(rad) { root.rotation.y = rad; },
    setAutoRotate(v) { autoWanted = v; controls.autoRotate = v && !view2d; },
    pause(v) { running = !v; },
    dispose() { textureKey=null;photoTexture?.dispose();clearDetails(details);gen++; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); }
  };
}

// --- quick body estimate ---------------------------------------------------
// Rough girths from height + weight. Proportions are tuned so 172 cm / 65 kg (male)
// reproduces DEFAULT_BODY; girths scale with BMI. Users can overwrite any number.
export function estimateBody(height, weight, sex = 'm') {
  const H = Math.min(Math.max(+height || 170, 130), 210), W = Math.min(Math.max(+weight || 60, 30), 180);
  const f = (W / (H / 100) ** 2) / 22;
  const P = sex === 'f'
    ? { chest: .525, waist: .415, hip: .575, shoulder: .238, neck: .2, inseam: .438, arm: .326 }
    : { chest: .535, waist: .453, hip: .55, shoulder: .256, neck: .215, inseam: .44, arm: .337 };
  const r = v => Math.round(v * 2) / 2;
  return {
    height: H,
    chest: r(H * P.chest * f ** 0.55), waist: r(H * P.waist * f ** 1.0), hip: r(H * P.hip * f ** 0.6),
    shoulder: r(H * P.shoulder * f ** 0.2), neck: r(H * P.neck * f ** 0.5), inseam: r(H * P.inseam), arm: r(H * P.arm)
  };
}

// --- size recommendation ---------------------------------------------------
// pref: 'fitted' | 'regular' | 'relaxed'. Returns sizes ranked best first with a reason.
const PREF_INDEX = { fitted: 0, regular: 1, relaxed: 2 };
const TARGET = {
  tee: { chest: [6, 12, 22] }, shirt: { chest: [8, 16, 28] }, jacket: { chest: [10, 18, 28] }, hoodie: { chest: [10, 18, 30] },
  pants: { waist: [1, 3, 6], hip: [4, 9, 16] }, shorts: { waist: [1, 3, 6], hip: [5, 10, 18] }
};
export const PREF_LABELS = { fitted: '合身', regular: '標準', relaxed: '寬鬆' };
export function recommendSize(bodyRaw, type, sizes, pref = 'regular') {
  const m = normalizeBody(bodyRaw), i = PREF_INDEX[pref] ?? 1, tg = TARGET[type] || TARGET.tee;
  const L = landmarks(m), rings = torsoRings(m);
  // A cut that is roomy even in its smallest size is oversized by design:
  // judge it mostly by what still has to fit (shoulders, waist, length), not by extra room.
  const all = Object.values(sizes || {}).map(raw => normalizeGarment(type, raw));
  const kind = GARMENT_TYPES[type]?.kind || 'top';
  const minEase = Math.min(...all.map(g => kind === 'top' ? g.chest * 2 - m.chest : g.hip * 2 - m.hip));
  const oversized = minEase > (kind === 'top' ? tg.chest[2] : tg.hip[2]);
  const w = oversized ? 0.3 : 1;
  const res = Object.entries(sizes || {}).map(([size, raw]) => {
    const g = normalizeGarment(type, raw);
    let score = 0; const why = [];
    if (g.kind === 'top') {
      const e = g.chest * 2 - m.chest;
      score += Math.abs(e - tg.chest[i]) * w;
      if (e < 2) score += (2 - e) * 3;
      const sh = g.shoulder - m.shoulder;
      if (sh < -1.5) score += (-1.5 - sh) * 4;
      if (g.sleeve > 35) { const d = g.sleeve - (m.arm - Math.max(0, sh / 2)); if (d < -4) score += (-4 - d) * 0.8; if (d > 6) score += (d - 6) * 0.4; }
      why.push(`胸圍鬆份 ${e > 0 ? '+' : ''}${Math.round(e)} cm`);
    } else {
      const waistY = Math.min(L.crotch - 1.5 + g.rise * 0.86, L.waist + 1);
      const bw = bodyAt(rings, waistY), bodyW = circOf(bw.a, bw.b);
      let we = g.waist * 2 - bodyW;
      if (we < 0 && g.waistStretch && g.waistStretch * 2 >= bodyW + 1) we = 1.5; // elastic waist fits
      score += Math.abs(we - tg.waist[i]) * 1.4;
      if (we < 0) score += -we * 4;
      const he = g.hip * 2 - m.hip;
      score += Math.abs(he - tg.hip[i]) * 0.6 * w;
      if (he < 0) score += -he * 3;
      if (g.inseam > 35) { const d = g.inseam - m.inseam; score += Math.max(0, Math.abs(d) - 3) * (oversized ? 0.8 : 0.35); }
      why.push(`腰圍鬆份 ${we > 0 ? '+' : ''}${Math.round(we)} cm`, `臀圍 ${he > 0 ? '+' : ''}${Math.round(he)} cm`);
    }
    if (oversized) why.push('寬鬆版型設計');
    return { size, score, why, oversized };
  }).sort((a, b) => a.score - b.score);
  if (res.length) {
    const gap = res[1] ? res[1].score - res[0].score : 99;
    res[0].confidence = gap > 6 ? '高' : gap > 2 ? '中' : '介於兩個尺寸之間';
  }
  return res;
}

// --- size chart paste parser -------------------------------------------------
// Understands tables copied from shop pages, e.g.
//   S M L / 腰圍 68.0 71.5 75.0 / 臀圍 111.5 116.5 121.0 ...
// Circumference vs flat is decided from the numbers, since shops label both as 「圍」.
const FIELD_SYNONYMS = [
  ['waistStretch', /腰.*(拉伸|伸展|最大)|waist.*(stretch|max)/i],
  ['shoulder', /肩/i], ['sleeveWidth', /袖(寬|肥|圍)|bicep/i], ['cuff', /袖口|cuff/i], ['sleeve', /袖長|sleeve/i],
  ['chest', /胸|身寬|身幅|bust|chest|pit/i], ['hem', /下(襬|擺)寬?(?!.*褲)|衣襬|hem(?!.*leg)/i],
  ['waist', /腰|waist/i], ['hip', /臀|hip|seat/i], ['thigh', /腿|渡|thigh/i],
  ['hemWidth', /褲(口|腳|管)|下(襬|擺)寬|leg opening|hem/i], ['rise', /襠|股上|rise/i],
  ['inseam', /內長|股下|內側|inseam/i], ['outseam', /總長|褲長|outseam/i], ['length', /衣長|身長|後長|length/i]
];
const CIRC_OVER = { chest: 80, hem: 80, waist: 56, waistStretch: 60, hip: 72, thigh: 48, hemWidth: 40, sleeveWidth: 34, cuff: 26 };
const SIZE_TOKEN = /^(XXS|XS|S|M|L|XL|XXL|2XL|3XL|4XL|F|FREE|[0-9]{1,2}|[0-9]{1,2}(\.5)?)$/i;
export function parseSizeChart(text) {
  const lines = String(text).split(/\r?\n/).map(l => l.replace(/\(cm\)|cm|（cm）/gi, ' ').trim()).filter(Boolean);
  let sizes = null; const rows = {};
  // header: a line made only of size tokens
  for (const l of lines) {
    const toks = l.split(/[\s,|\t\/]+/).filter(Boolean);
    if (!sizes && toks.length >= 2 && toks.every(t => SIZE_TOKEN.test(t)) && toks.some(t => /[A-Z]/i.test(t))) { sizes = toks.map(t => t.toUpperCase()); continue; }
    const label = (l.match(/^[^0-9.]+/) || [''])[0].trim();
    const nums = (l.match(/[0-9]+(?:\.[0-9]+)?/g) || []).map(Number);
    if (!label || !nums.length) continue;
    const hit = FIELD_SYNONYMS.find(([, re]) => re.test(label));
    if (hit && !rows[hit[0]]) rows[hit[0]] = nums;
  }
  // a header copied as one size per line ("S", "M", "L")
  if (!sizes) { const solo = lines.filter(l => SIZE_TOKEN.test(l) && /[A-Z]/i.test(l)); if (solo.length >= 2) sizes = solo.map(t => t.toUpperCase()); }
  const n = Math.max(0, ...Object.values(rows).map(r => r.length));
  if (!n) return null;
  if (!sizes || sizes.length !== n) sizes = ['S', 'M', 'L', 'XL', 'XXL', '3XL'].slice(0, n);
  const isBottom = ['hip', 'thigh', 'rise', 'inseam', 'outseam', 'hemWidth'].filter(k => rows[k]).length >= 2;
  if (isBottom && rows.hem && !rows.hemWidth) { rows.hemWidth = rows.hem; delete rows.hem; }
  const type = isBottom ? ((rows.inseam && Math.max(...rows.inseam) < 40) ? 'shorts' : 'pants') : (rows.sleeve && Math.max(...rows.sleeve) < 35 ? 'tee' : 'shirt');
  const out = {};
  sizes.forEach((sz, j) => {
    const g = {};
    for (const [k, arr] of Object.entries(rows)) {
      let v = arr[j]; if (v === undefined) continue;
      if (CIRC_OVER[k] && v > CIRC_OVER[k]) v = v / 2;
      g[k] = Math.round(v * 10) / 10;
    }
    if (isBottom && !g.inseam && g.outseam && g.rise) g.inseam = Math.round((g.outseam - g.rise - 3) * 10) / 10;
    delete g.outseam;
    out[sz] = g;
  });
  return { type, sizes: out, fields: Object.keys(rows) };
}
