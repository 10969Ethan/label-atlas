// LABEL ATLAS — parametric fit viewer.
// A mannequin built from body measurements and a garment built from a size chart.
// All measurements are centimetres; flat garment widths ("平量") are doubled into circumferences.
// This is a visual approximation, not a cloth simulation.
import * as THREE from '../vendor/three-bundle.min.js';
import { OrbitControls } from '../vendor/three-bundle.min.js';

export { THREE };

export const DEFAULT_BODY = { height: 172, chest: 92, waist: 78, hip: 94, shoulder: 44, inseam: 78, arm: 58, neck: 37 };
export const BODY_PRESETS = {
  '男 172': { height: 172, chest: 92, waist: 78, hip: 94, shoulder: 44, inseam: 78, arm: 58, neck: 37 },
  '女 160': { height: 160, chest: 84, waist: 66, hip: 92, shoulder: 38, inseam: 72, arm: 52, neck: 32 },
  '男 180 壯': { height: 180, chest: 104, waist: 88, hip: 102, shoulder: 48, inseam: 82, arm: 61, neck: 41 },
  '女 168 瘦': { height: 168, chest: 80, waist: 62, hip: 88, shoulder: 38, inseam: 77, arm: 55, neck: 31 }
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
  shirt:  { S: { shoulder: 50, chest: 58, length: 70, sleeve: 56, sleeveWidth: 23, cuff: 13 }, M: { shoulder: 52, chest: 61, length: 72, sleeve: 57, sleeveWidth: 24, cuff: 13.5 }, L: { shoulder: 54, chest: 64, length: 74, sleeve: 58, sleeveWidth: 25, cuff: 14 }, XL: { shoulder: 56, chest: 67, length: 76, sleeve: 59, sleeveWidth: 26, cuff: 14.5 } },
  jacket: { S: { shoulder: 47, chest: 57, hem: 55, length: 68, sleeve: 61, sleeveWidth: 22, cuff: 14 }, M: { shoulder: 49, chest: 60, hem: 58, length: 70, sleeve: 62, sleeveWidth: 23, cuff: 14.5 }, L: { shoulder: 51, chest: 63, hem: 61, length: 72, sleeve: 63, sleeveWidth: 24, cuff: 15 }, XL: { shoulder: 53, chest: 66, hem: 64, length: 74, sleeve: 64, sleeveWidth: 25, cuff: 15.5 } },
  hoodie: { S: { shoulder: 50, chest: 56, length: 66, sleeve: 58, sleeveWidth: 22, cuff: 9 }, M: { shoulder: 52, chest: 59, length: 68, sleeve: 59, sleeveWidth: 23, cuff: 9.5 }, L: { shoulder: 54, chest: 62, length: 70, sleeve: 60, sleeveWidth: 24, cuff: 10 }, XL: { shoulder: 56, chest: 65, length: 72, sleeve: 61, sleeveWidth: 25, cuff: 10.5 } },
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
  b.inseam = Math.min(Math.max(b.inseam, b.height * 0.38), b.height * 0.52);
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
    chest: H * 0.725,
    armpit: H * 0.745,
    shoulder: H * 0.8,
    shoulderTop: H * 0.815,
    hps: H * 0.828,
    neck: H * 0.86,
    head: H * 0.935,
    knee: H * 0.285,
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

// Arm axis: shoulder joint → wrist, in an A-pose.
function armFrame(m, side) {
  const L = landmarks(m);
  const ang = THREE.MathUtils.degToRad(13);
  const start = new THREE.Vector3(side * (m.shoulder / 2 - 2.2), L.shoulder - 1, 0);
  const dir = new THREE.Vector3(side * Math.sin(ang), -Math.cos(ang), 0);
  const xDir = new THREE.Vector3(Math.cos(ang), side * Math.sin(ang), 0);
  return { start, dir, xDir, zDir: new THREE.Vector3(0, 0, 1), length: m.arm };
}
function armCirc(m, t) {
  const bicep = m.chest * 0.31;
  const pts = [[0, bicep * 1.18], [0.18, bicep], [0.45, bicep * 0.82], [0.62, bicep * 0.86], [1, bicep * 0.55]];
  for (let i = 0; i < pts.length - 1; i++) if (t <= pts[i + 1][0]) {
    const [t0, c0] = pts[i], [t1, c1] = pts[i + 1];
    return c0 + (c1 - c0) * (t - t0) / (t1 - t0);
  }
  return pts[pts.length - 1][1];
}

function legFrame(m, side) {
  const L = landmarks(m);
  const hipA = axesFromC(m.hip, 0.7).a;
  const top = new THREE.Vector3(side * hipA * 0.48, L.crotch + 4, 0);
  const bottom = new THREE.Vector3(side * hipA * 0.36, L.ankle, 0);
  const dir = bottom.clone().sub(top);
  const length = dir.length(); dir.normalize();
  const xDir = new THREE.Vector3(-dir.y, dir.x, 0).multiplyScalar(side < 0 ? -1 : 1);
  if (xDir.x < 0) xDir.negate();
  return { start: top, dir, xDir, zDir: new THREE.Vector3(0, 0, 1), length };
}
function legCirc(m, t, legLen) {
  const H = m.height, thigh = m.hip * 0.6;
  const kneeT = 1 - (landmarks(m).knee - landmarks(m).ankle) / legLen;
  const pts = [[0, thigh], [0.25, thigh * 0.86], [kneeT, H * 0.215], [kneeT + 0.15, H * 0.215], [1, H * 0.13]];
  for (let i = 0; i < pts.length - 1; i++) if (t <= pts[i + 1][0]) {
    const [t0, c0] = pts[i], [t1, c1] = pts[i + 1];
    return c0 + (c1 - c0) * (t - t0) / Math.max(t1 - t0, 1e-6);
  }
  return pts[pts.length - 1][1];
}

// --- tube geometry ---------------------------------------------------------
// rings: [{c: Vector3, a, b, xDir, zDir, ease?}] (cm). Smoothed with Catmull-Rom.
const cr = (p0, p1, p2, p3, t) => 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
function smoothRings(rings, sub) {
  if (rings.length < 3 || sub <= 1) return rings;
  const out = [];
  const get = i => rings[Math.max(0, Math.min(rings.length - 1, i))];
  for (let i = 0; i < rings.length - 1; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    for (let s = 0; s < sub; s++) {
      const t = s / sub;
      const c = new THREE.Vector3(
        cr(p0.c.x, p1.c.x, p2.c.x, p3.c.x, t), cr(p0.c.y, p1.c.y, p2.c.y, p3.c.y, t), cr(p0.c.z, p1.c.z, p2.c.z, p3.c.z, t));
      out.push({
        c,
        a: Math.max(0.2, cr(p0.a, p1.a, p2.a, p3.a, t)),
        b: Math.max(0.2, cr(p0.b, p1.b, p2.b, p3.b, t)),
        ease: p1.ease === undefined ? undefined : p1.ease + (p2.ease - p1.ease) * t,
        xDir: p1.xDir.clone().lerp(p2.xDir, t).normalize(),
        zDir: p1.zDir.clone().lerp(p2.zDir, t).normalize()
      });
    }
  }
  out.push(rings[rings.length - 1]);
  return out;
}

function tubeGeometry(rawRings, { seg = 40, sub = 4, capStart = false, capEnd = false, colorFn = null } = {}) {
  const rings = smoothRings(rawRings, sub);
  const pos = [], col = [], idx = [];
  const color = new THREE.Color();
  rings.forEach(r => {
    if (colorFn) colorFn(r.ease, color);
    for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * Math.PI * 2;
      const p = r.c.clone().addScaledVector(r.xDir, r.a * Math.cos(th)).addScaledVector(r.zDir, r.b * Math.sin(th));
      pos.push(p.x * CM, p.y * CM, p.z * CM);
      if (colorFn) col.push(color.r, color.g, color.b);
    }
  });
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const addCap = (ri) => {
    const r = rings[ri], base = pos.length / 3;
    pos.push(r.c.x * CM, r.c.y * CM, r.c.z * CM);
    if (colorFn) { colorFn(r.ease, color); col.push(color.r, color.g, color.b); }
    for (let j = 0; j < seg; j++) {
      const a = ri * (seg + 1) + j;
      ri === 0 ? idx.push(base, a + 1, a) : idx.push(base, a, a + 1);
    }
  };
  if (capStart) addCap(0);
  if (capEnd) addCap(rings.length - 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (colorFn) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const vRing = (y, a, b, ease) => ({ c: new THREE.Vector3(0, y, 0), a, b, xDir: X.clone(), zDir: Z.clone(), ease });

function limbRings(frame, circFn, t0, t1, n, easeFn = null, extra = 0) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = t0 + (t1 - t0) * (i / n);
    const c = frame.start.clone().addScaledVector(frame.dir, t * frame.length);
    const C = circFn(Math.min(t, 1)) + extra;
    const { a, b } = axesFromC(C, 0.9);
    out.push({ c, a, b, xDir: frame.xDir.clone(), zDir: frame.zDir.clone(), ease: easeFn ? easeFn(t) : undefined });
  }
  return out;
}

// --- mannequin -------------------------------------------------------------
export function buildMannequin(m, material) {
  m = normalizeBody(m);
  const L = landmarks(m);
  const group = new THREE.Group();
  group.name = 'mannequin';
  const torso = torsoRings(m).map(r => vRing(r.y, r.a, r.b));
  group.add(new THREE.Mesh(tubeGeometry(torso, { capStart: true, capEnd: true }), material));
  // head
  const s = m.height / 172;
  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), material);
  head.scale.set(7.6 * s * CM, 11.2 * s * CM, 9.4 * s * CM);
  head.position.set(0, L.head * CM, 0.8 * CM);
  group.add(head);
  for (const side of [-1, 1]) {
    const af = armFrame(m, side);
    group.add(new THREE.Mesh(tubeGeometry(limbRings(af, t => armCirc(m, t), 0, 1, 8), { capStart: true, capEnd: false }), material));
    const hand = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), material);
    const hp = af.start.clone().addScaledVector(af.dir, af.length + 8 * s);
    hand.position.copy(hp.multiplyScalar(CM));
    hand.scale.set(4.4 * s * CM, 9 * s * CM, 2.4 * s * CM);
    hand.rotation.z = side * THREE.MathUtils.degToRad(13);
    group.add(hand);
    const lf = legFrame(m, side);
    group.add(new THREE.Mesh(tubeGeometry(limbRings(lf, t => legCirc(m, t, lf.length), 0, 1, 10), { capStart: true, capEnd: true }), material));
    const foot = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), material);
    const fp = lf.start.clone().addScaledVector(lf.dir, lf.length);
    foot.position.set(fp.x * CM, 3 * s * CM, (fp.z + 6 * s) * CM);
    foot.scale.set(4.6 * s * CM, 3.4 * s * CM, 12.5 * s * CM);
    group.add(foot);
  }
  return group;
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
const easeColors = EASE_SCALE.map(e => new THREE.Color(e.color));
function heatColor(ease, out) {
  if (ease === undefined) return out.set('#999');
  const stops = [-6, 3, 10, 20, 32];
  if (ease <= stops[0]) return out.copy(easeColors[0]);
  for (let i = 0; i < stops.length - 1; i++) if (ease <= stops[i + 1]) {
    const t = (ease - stops[i]) / (stops[i + 1] - stops[i]);
    return out.copy(easeColors[i]).lerp(easeColors[i + 1], t);
  }
  return out.copy(easeColors[4]);
}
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

function buildTop(m, g) {
  const L = landmarks(m);
  const rings = torsoRings(m);
  const hemY = Math.max(L.hps - g.length, 4);
  const Cchest = g.chest * 2, Chem = g.hem * 2;
  const minEase = 1.2;
  const shoulderOver = g.shoulder - m.shoulder;   // + means dropped shoulder
  // sample levels from hem up to the collar
  const ys = [];
  const step = 4;
  for (let y = hemY; y < L.armpit; y += step) ys.push(y);
  ys.push(L.armpit, L.shoulder, L.shoulderTop, L.hps);
  const out = [];
  ys.forEach(y => {
    const body = bodyAt(rings, Math.max(y, L.crotch + 1.5));
    const Cb = circOf(body.a, body.b);
    let Cg;
    if (y <= L.chest) {
      const t = (L.chest - y) / Math.max(L.chest - hemY, 1);
      Cg = Cchest + (Chem - Cchest) * Math.min(Math.max(t, 0), 1);
    } else Cg = Cchest;
    let a, b, ease;
    if (y >= L.shoulder) {
      // shoulder line: width comes from the garment's shoulder measurement
      const ga = y >= L.shoulderTop ? Math.max(body.a + 1.4, g.shoulder / 2 * 0.6) : Math.max(body.a + 0.6, g.shoulder / 2 - 1.6);
      a = y >= L.hps ? body.a * 1.25 : ga;
      b = Math.max(body.b + 1.2, axesFromC(Cchest, 0.62).b * (y >= L.shoulderTop ? 0.62 : 0.82));
      if (y >= L.hps) b = body.b * 1.25;
      ease = shoulderOver * 2;
    } else {
      ease = Cg - Cb;
      const C = Math.max(Cg, Cb + minEase * (ease < 0 ? 0.5 : 1));
      const r = Math.min(body.b / body.a, 0.74) * 0.92 + 0.06;
      ({ a, b } = axesFromC(C, r));
      a = Math.max(a, body.a + 0.5); b = Math.max(b, body.b + 0.5);
    }
    out.push({ y, a, b, ease, Cb, Cg });
  });
  // gentle hem flare / collar
  const torsoGeoRings = out.map(r => vRing(r.y, r.a, r.b, r.ease));
  // sleeves
  const sleeves = [];
  const drop = Math.max(0, shoulderOver / 2);           // cm the seam falls down the arm
  for (const side of [-1, 1]) {
    const af = armFrame(m, side);
    const t0 = Math.max(-0.01, (drop - 2) / af.length);
    const t1 = t0 + (g.sleeve - 1) / af.length;
    const Cbicep = g.sleeveWidth * 2, Ccuff = g.cuff * 2;
    const easeAt = t => {
      const u = (t - t0) / Math.max(t1 - t0, 1e-3);
      const Cg = Cbicep + (Ccuff - Cbicep) * Math.min(Math.max(u, 0), 1);
      return Cg - armCirc(m, Math.min(Math.max(t, 0), 1));
    };
    const n = Math.max(3, Math.round((t1 - t0) * 10));
    const sr = [];
    for (let i = 0; i <= n; i++) {
      const t = t0 + (t1 - t0) * (i / n);
      const u = i / n;
      const Ca = armCirc(m, Math.min(Math.max(t, 0), 1));
      let Cg = Cbicep + (Ccuff - Cbicep) * u;
      if (i === 0) Cg = Math.max(Cg, Cbicep * 1.1);
      const C = Math.max(Cg, Ca + 1);
      const { a, b } = axesFromC(C, 0.86);
      const c = af.start.clone().addScaledVector(af.dir, t * af.length);
      // a loose sleeve hangs from the top of the arm instead of floating around it
      const armA = axesFromC(Ca, 0.9).a;
      c.y -= Math.max(0, a - armA) * 0.85;
      sr.push({ c, a, b, xDir: af.xDir.clone(), zDir: af.zDir.clone(), ease: easeAt(t) });
    }
    sleeves.push(sr);
  }
  return { torso: torsoGeoRings, sleeves, samples: out, hemY };
}

function buildBottom(m, g) {
  const L = landmarks(m);
  const rings = torsoRings(m);
  const waistY = Math.min(L.crotch + g.rise * 0.88, L.waist + 4);
  const hipY = L.hip;
  const torso = [];
  const levels = [L.crotch + 1.5, (L.crotch + hipY) / 2, hipY, (hipY + waistY) / 2, waistY];
  levels.forEach(y => {
    const body = bodyAt(rings, y);
    const Cb = circOf(body.a, body.b);
    const t = Math.min(Math.max((y - hipY) / Math.max(waistY - hipY, 1), 0), 1);
    let Cg = y >= hipY ? g.hip * 2 + (g.waist * 2 - g.hip * 2) * t : g.hip * 2;
    const ease = Cg - Cb;
    const { a, b } = axesFromC(Math.max(Cg, Cb + 0.8), Math.min(body.b / body.a + 0.04, 0.78));
    torso.push(vRing(y, Math.max(a, body.a + 0.4), Math.max(b, body.b + 0.4), ease));
  });
  const legs = [];
  const garmentFloor = L.crotch - g.inseam;              // where the hem would fall
  for (const side of [-1, 1]) {
    const lf = legFrame(m, side);
    const tEnd = Math.min((lf.start.y - Math.max(garmentFloor, 1.5)) / (lf.start.y - lf.start.clone().addScaledVector(lf.dir, lf.length).y), 1.04);
    const n = Math.max(3, Math.round(tEnd * 12));
    const lr = [];
    const kneeT = 1 - (L.knee - L.ankle) / lf.length;
    for (let i = 0; i <= n; i++) {
      const t = tEnd * (i / n);
      const Cl = legCirc(m, Math.min(t, 1), lf.length);
      const Cthigh = g.thigh * 2, Chem = g.hemWidth * 2;
      const Ckne = Chem + (Cthigh - Chem) * 0.45;
      let Cg;
      if (t < 0.25) Cg = Cthigh;
      else if (t < kneeT) Cg = Cthigh + (Ckne - Cthigh) * (t - 0.25) / Math.max(kneeT - 0.25, 0.01);
      else Cg = Ckne + (Chem - Ckne) * Math.min((t - kneeT) / Math.max(tEnd - kneeT, 0.01), 1);
      if (tEnd < kneeT) Cg = Cthigh + (Chem - Cthigh) * (t / tEnd);
      const C = Math.max(Cg, Cl + 0.8);
      const { a, b } = axesFromC(C, 0.92);
      const c = lf.start.clone().addScaledVector(lf.dir, t * lf.length);
      // wide legs hang straight down instead of following the leg inward
      c.x += side * Math.max(0, C - Cl) * 0.04;
      lr.push({ c, a, b, xDir: X.clone(), zDir: Z.clone(), ease: Cg - Cl });
    }
    legs.push(lr);
  }
  return { torso, legs, waistY, garmentFloor };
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
    const waistY = Math.min(L.crotch + g.rise * 0.88, L.waist + 4);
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
export function createFitViewer(container, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(opts.fov || 30, 1, 0.05, 50);
  camera.position.set(0, 1.1, 4.6);
  scene.add(new THREE.HemisphereLight(0xfffaf0, 0x8a8170, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(2.5, 4, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 1.1); rim.position.set(-3, 2.5, -2.5); scene.add(rim);

  // soft floor shadow
  const sh = document.createElement('canvas'); sh.width = sh.height = 128;
  const sx = sh.getContext('2d'); const gr = sx.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(30,30,24,.38)'); gr.addColorStop(1, 'rgba(30,30,24,0)'); sx.fillStyle = gr; sx.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002; scene.add(shadow);

  if (opts.grid) {
    const grid = new THREE.GridHelper(6, 48, 0xc9c2b2, 0xdcd6c8);
    grid.material.transparent = true; grid.material.opacity = 0.55; grid.position.y = 0.001; scene.add(grid);
  }
  const root = new THREE.Group(); scene.add(root);
  const bodyMat = new THREE.MeshStandardMaterial({ color: opts.bodyColor || 0xe7e1d5, roughness: 0.72, metalness: 0 });
  const fabricMat = new THREE.MeshStandardMaterial({ color: opts.fabric || 0xe9c8c0, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  const heatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0x25332b, wireframe: true, transparent: true, opacity: 0.22 });
  const ghostOwnMat = new THREE.MeshBasicMaterial({ color: 0x9a7b3c, wireframe: true, transparent: true, opacity: 0.4 });
  const flatBody = new THREE.MeshBasicMaterial({ color: 0xe4dfd4 });
  const flatFabric = new THREE.MeshBasicMaterial({ color: 0xe9c8c0, side: THREE.DoubleSide });
  const flatGhost = new THREE.MeshBasicMaterial({ color: 0xc9a24f, transparent: true, opacity: 0.38, side: THREE.FrontSide, depthWrite: false });
  let view2d = false, autoWanted = !!opts.autoRotate, tween = null;

  let body = DEFAULT_BODY, garment = null, compare = null, mode = 'fabric', showBody = true;
  let manGroup = null, garGroup = null, cmpGroup = null;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.enablePan = false;
  controls.minDistance = 1.6; controls.maxDistance = 7;
  controls.autoRotate = !!opts.autoRotate; controls.autoRotateSpeed = 1.2;
  controls.enabled = opts.controls !== false;

  function clear(gp) { if (!gp) return; root.remove(gp); gp.traverse(o => o.geometry && o.geometry.dispose()); }

  function garmentGroup(type, gRaw, mat, colorize) {
    const g = normalizeGarment(type, gRaw);
    const gp = new THREE.Group();
    const cf = colorize ? heatColor : null;
    if (g.kind === 'top') {
      const t = buildTop(normalizeBody(body), g);
      gp.add(new THREE.Mesh(tubeGeometry(t.torso, { sub: 3, colorFn: cf }), mat));
      t.sleeves.forEach(s => gp.add(new THREE.Mesh(tubeGeometry(s, { sub: 3, colorFn: cf }), mat)));
    } else {
      const b = buildBottom(normalizeBody(body), g);
      gp.add(new THREE.Mesh(tubeGeometry(b.torso, { sub: 3, colorFn: cf }), mat));
      b.legs.forEach(l => gp.add(new THREE.Mesh(tubeGeometry(l, { sub: 3, colorFn: cf }), mat)));
    }
    return gp;
  }

  function rebuild() {
    clear(manGroup); clear(garGroup); clear(cmpGroup);
    manGroup = buildMannequin(body, view2d ? flatBody : bodyMat); manGroup.visible = showBody; root.add(manGroup);
    if (garment) { garGroup = garmentGroup(garment.type, garment.size, mode === 'heat' ? heatMat : view2d ? flatFabric : fabricMat, mode === 'heat'); root.add(garGroup); }
    if (compare) {
      cmpGroup = garmentGroup(compare.type, compare.size, view2d ? flatGhost : compare.own ? ghostOwnMat : ghostMat, false);
      cmpGroup.scale.setScalar(1.004); if (view2d) cmpGroup.position.z = 0.25; root.add(cmpGroup);
    }
    const H = normalizeBody(body).height * CM;
    const full = opts.framing === 'full';
    controls.target.set(0, H * (full ? 0.5 : garment?.type && GARMENT_TYPES[garment.type]?.kind === 'bottom' ? 0.46 : 0.56), 0);
    if (!opts.keepCamera) { camera.position.set(0, H * (full ? 0.55 : 0.6), H * (full ? 2.7 : 2.05)); opts.keepCamera = true; }
    if (view2d) frame2d();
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
    const H = normalizeBody(body).height * CM;
    if (view2d) {
      controls.maxDistance = 60; controls.minDistance = 1; camera.fov = 7; camera.position.set(0, H * 0.5, H * 9.6); controls.target.set(0, H * 0.5, 0);
      root.rotation.y = 0; tween = null; controls.enableRotate = false; controls.autoRotate = false;
    } else {
      controls.maxDistance = 7; controls.minDistance = 1.6; camera.fov = opts.fov || 30; camera.position.set(0, H * 0.6, H * 2.05); controls.enableRotate = true; controls.autoRotate = autoWanted;
    }
    camera.updateProjectionMatrix(); controls.update();
  }
  loop();

  rebuild();
  return {
    THREE, scene, camera, controls, renderer, root,
    setBody(m) { body = normalizeBody(m); rebuild(); },
    setGarment(type, size) { garment = type ? { type, size } : null; rebuild(); },
    setCompare(type, size, own = false) { compare = type && size ? { type, size, own } : null; rebuild(); },
    setView2D(v) { view2d = !!v; rebuild(); frame2d(); },
    rotateBy(rad) { if (view2d) return; controls.autoRotate = false; autoWanted = false; tween = { from: root.rotation.y, to: (tween ? tween.to : root.rotation.y) + rad, t0: performance.now(), dur: 650 }; },
    setMode(m) { mode = m; rebuild(); },
    setFabricColor(hex) { fabricMat.color.set(hex); flatFabric.color.set(hex); },
    showBody(v) { showBody = v; if (manGroup) manGroup.visible = v; },
    setRotation(rad) { root.rotation.y = rad; },
    setAutoRotate(v) { autoWanted = v; controls.autoRotate = v && !view2d; },
    pause(v) { running = !v; },
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); }
  };
}

// --- quick body estimate ---------------------------------------------------
// Rough girths from height + weight. Proportions are tuned so 172 cm / 65 kg (male)
// reproduces DEFAULT_BODY; girths scale with BMI. Users can overwrite any number.
export function estimateBody(height, weight, sex = 'm') {
  const H = Math.min(Math.max(+height || 170, 130), 210), W = Math.min(Math.max(+weight || 60, 30), 180);
  const f = (W / (H / 100) ** 2) / 22;
  const P = sex === 'f'
    ? { chest: .525, waist: .415, hip: .575, shoulder: .238, neck: .2, inseam: .452, arm: .326 }
    : { chest: .535, waist: .453, hip: .55, shoulder: .256, neck: .215, inseam: .455, arm: .337 };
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
      const waistY = Math.min(L.crotch + g.rise * 0.88, L.waist + 4);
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
