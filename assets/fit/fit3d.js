import { analyzeBody, buildOutfit, bodyGeometry, heatColors, fabricMaterial } from './drape.js';
import { inpaintPatch, pullPush, close as closeMask, dilate as dilateMask } from './inpaint.js';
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
  knit:   { label: '針織衫／毛衣', kind: 'top', fields: ['shoulder', 'chest', 'length', 'sleeve', 'sleeveWidth', 'cuff'] },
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
  knit:   { S: { shoulder: 45, chest: 50, length: 64, sleeve: 58, sleeveWidth: 19, cuff: 9 }, M: { shoulder: 47, chest: 53, length: 66, sleeve: 59, sleeveWidth: 20, cuff: 9.5 }, L: { shoulder: 49, chest: 56, length: 68, sleeve: 60, sleeveWidth: 21, cuff: 10 }, XL: { shoulder: 51, chest: 59, length: 70, sleeve: 61, sleeveWidth: 22, cuff: 10.5 } },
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
// The body is MakeHuman's mesh fitted to the measurements (human.js); garments are draped around
// it in drape.js. Building takes a few tens of milliseconds, so it runs on the main thread.
const humanCache = new Map();
function humanFor(body, sex) {
  const key = JSON.stringify([body, sex]);
  if (humanCache.has(key)) { const h = humanCache.get(key); humanCache.delete(key); humanCache.set(key, h); return h; }
  const p = import('./human.js').then(async H => {
    const base = await H.loadHumanBase(sex);
    const fit = H.fitHuman(base, body, sex);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(fit.positions, 3));
    g.setIndex(new THREE.BufferAttribute(base.index, 1));
    return { geo: g, proxy: fit.proxy, fit: { cm: fit.cm, base, sk: fit.sk, proxy: fit.proxy } };
  }).catch(e => { console.warn('human mesh', e); return null; });
  humanCache.set(key, p);
  if (humanCache.size > 6) { const k = humanCache.keys().next().value; humanCache.get(k).then(h => h?.geo.dispose()); humanCache.delete(k); }
  return p;
}
// ease (cm of circumference) → heat colour, same stops as EASE_SCALE
const STOPS = [-6, 3, 10, 20, 32], STOP_COLORS = ['#b8432f', '#d38b2c', '#3f8a5a', '#2f7d86', '#3a55a6'].map(h => new THREE.Color(h));
function heatOf(e) {
  if (e <= STOPS[0]) return STOP_COLORS[0].toArray(); if (e >= STOPS[4]) return STOP_COLORS[4].toArray();
  let i = 0; while (e > STOPS[i + 1]) i++;
  return STOP_COLORS[i].clone().lerp(STOP_COLORS[i + 1], (e - STOPS[i]) / (STOPS[i + 1] - STOPS[i])).toArray();
}
// A garment photo becomes the cloth of the 3D garment.
// photoGarment() cuts the garment out of its background, works out where the body panel and each
// sleeve (or each trouser leg) sit in the photo, and returns:
//   tex      the cut-out, with the background filled in from the nearest garment pixels (no halo)
//   backTex  for the back: the same photo blurred (a chest logo does not reappear on the back);
//            repeating patterns (stripes, checks…) keep their sharp version
//   map      where things are in the photo, in pixels: body box, sleeve axes (shoulder→cuff, half width)
//   shape    proportions read from the photo (length / width, sleeve length / width…), used to give
//            the 3D garment the photo's cut when no official size chart was entered
export function photoGarment(img, kind = 'top', pattern = '') {
  const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height;
  if (!W0 || !H0) return null;
  const k = Math.min(1, 512 / Math.max(W0, H0)), c = document.createElement('canvas');
  c.width = Math.max(8, Math.round(W0 * k)); c.height = Math.max(8, Math.round(H0 * k));
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
  const W = c.width, H = c.height, id = x.getImageData(0, 0, W, H), d = id.data;
  // background = median border colour (white for parsed crops, a table or a wall for a flat-lay)
  const border = [];
  for (let i = 0; i < W; i += 2) border.push(i, (H - 1) * W + i);
  for (let j = 0; j < H; j += 2) border.push(j * W, j * W + W - 1);
  const med = ch => { const v = border.map(p => d[p * 4 + ch]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const bgc = [med(0), med(1), med(2)];
  // how much the background itself varies sets the threshold (a white crop: tight; a wooden table: looser)
  let vs = 0; for (const p of border) { const o = p * 4; vs += (d[o] - bgc[0]) ** 2 + (d[o + 1] - bgc[1]) ** 2 + (d[o + 2] - bgc[2]) ** 2; }
  const thr = Math.min(40, Math.max(14, 2.5 * Math.sqrt(vs / border.length) + 8));
  const isBg = p => { const o = p * 4; if (d[o + 3] < 128) return true; const dr = d[o] - bgc[0], dg = d[o + 1] - bgc[1], db = d[o + 2] - bgc[2]; return dr * dr + dg * dg + db * db < thr * thr; };
  // background = what is reachable from the border through background-coloured pixels, so a white
  // stripe or a light print inside the garment stays part of it
  let m = new Uint8Array(W * H).fill(1);
  { const st = []; for (const p of border) if (isBg(p) && m[p]) { m[p] = 0; st.push(p); }
    while (st.length) { const p = st.pop(), i = p % W; for (const q of [i > 0 ? p - 1 : -1, i < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < W * H && m[q] && isBg(q)) { m[q] = 0; st.push(q); } } }
  // close pin-holes (light prints on a light background) and drop specks: one dilate + one erode
  const morph = (src, on) => { const o = new Uint8Array(W * H); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const p = j * W + i, n = src[p - 1] + src[p + 1] + src[p - W] + src[p + W] + src[p]; o[p] = on ? (n > 0 ? 1 : 0) : (n === 5 ? 1 : 0); } return o; };
  m = morph(morph(m, true), false);
  let n = 0, sx = 0, x0 = W, x1 = -1, y0 = H, y1 = -1;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (m[j * W + i]) { n++; sx += i; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  if (n < W * H * 0.04) return null;
  let ar = 0, ag = 0, ab = 0, an = 0;
  for (let p = 0; p < W * H; p += 3) if (m[p]) { ar += d[p * 4]; ag += d[p * 4 + 1]; ab += d[p * 4 + 2]; an++; }
  ar /= an || 1; ag /= an || 1; ab /= an || 1;
  const cx = sx / n;
  // run of garment pixels on row j that contains (or is nearest to) column c
  const runAt = (j, c) => {
    c = Math.round(c); let a = c;
    if (!m[j * W + a]) { let q = 0; while (q < W && !m[j * W + Math.min(W - 1, c + q)] && !m[j * W + Math.max(0, c - q)]) q++; if (q >= W * 0.25) return null; a = m[j * W + Math.min(W - 1, c + q)] ? Math.min(W - 1, c + q) : Math.max(0, c - q); }
    let l = a, r = a; while (l > 0 && m[j * W + l - 1]) l--; while (r < W - 1 && m[j * W + r + 1]) r++;
    return [l, r];
  };
  const map = { W, H, kind }, shape = {};
  if (kind === 'top') {
    // body width: the narrowest runs through the centre in the middle of the garment (sleeves that
    // touch the body only ever make a run wider)
    const rows = [];
    for (let j = Math.round(y0 + (y1 - y0) * 0.3); j <= y0 + (y1 - y0) * 0.88; j++) { const r = runAt(j, cx); if (r) rows.push(r); }
    if (rows.length < 4) return null;
    const widths = rows.map(r => r[1] - r[0]).sort((a, b) => a - b);
    let Wt = widths[Math.floor(widths.length * 0.3)];
    const narrow = rows.filter(r => r[1] - r[0] <= Wt * 1.08);
    let tc = narrow.map(r => (r[0] + r[1]) / 2).sort((a, b) => a - b)[narrow.length >> 1];
    let tl = tc - Wt / 2, tr = tc + Wt / 2;
    // sleeves pressed against the body (a photo of someone wearing it): look for the seam as a
    // vertical colour edge that repeats down the rows, on both sides of the centre
    if (Wt > (x1 - x0) * 0.8) {
      const hist = new Float32Array(W); let nr = 0;
      for (let j = Math.round(y0 + (y1 - y0) * 0.35); j <= y0 + (y1 - y0) * 0.8; j += 2) {
        const r = runAt(j, cx); if (!r) continue; nr++;
        for (let i = r[0] + 3; i < r[1] - 3; i++) { const o = (j * W + i) * 4, q = o - 12, e = Math.abs(d[o] - d[q + 0]) + Math.abs(d[o + 1] - d[q + 1]) + Math.abs(d[o + 2] - d[q + 2]); if (e > 45) hist[i]++; }
      }
      const peak = (a, b) => { let bi = -1, bv = 0; for (let i = Math.round(a); i <= b; i++) { const v = hist[i - 1] + hist[i] + hist[i + 1]; if (v > bv) { bv = v; bi = i; } } return bv > nr * 0.5 ? bi : -1; };
      const span = x1 - x0, L0 = peak(x0 + span * 0.08, cx - span * 0.22), R0 = peak(cx + span * 0.22, x1 - span * 0.08);
      if (L0 > 0 && R0 > 0) { tl = L0; tr = R0; Wt = tr - tl; tc = (tl + tr) / 2; }
    }
    let yTop = y1, yHem = y0;
    for (let j = y0; j <= y1; j++) { let cnt = 0; for (let i = Math.round(tl); i <= tr; i++) cnt += m[j * W + i]; if (cnt > Wt * 0.45 && j < yTop) yTop = j; if (cnt > Wt * 0.45) yHem = j; }
    const L = yHem - yTop;
    map.body = { x0: tl, x1: tr, y0: yTop, y1: yHem };
    // a sleeve: from the middle of where it joins the body (the armhole) to the middle of its far end
    const side = sgn => {
      // a slanted body side is not a sleeve: only pixels clearly outside the body columns count
      const mg = Math.max(3, Wt * 0.04), edge = sgn < 0 ? tl - mg : tr + mg, pts = [];
      for (let j = Math.max(0, yTop - Math.round(L * 0.05)); j <= yHem; j++) for (let i = 0; i < W; i++) if (m[j * W + i] && (sgn < 0 ? i < edge : i > edge)) pts.push(i, j);
      const cnt = pts.length / 2;
      if (cnt < n * 0.012) return null;
      let ay = 0, ac = 0, ymin = 1e9, ymax = -1;
      for (let q = 0; q < pts.length; q += 2) if (Math.abs(pts[q] - edge) <= 6) { ay += pts[q + 1]; ac++; ymin = Math.min(ymin, pts[q + 1]); ymax = Math.max(ymax, pts[q + 1]); }
      let A;
      // the armhole's middle; a sleeve sewn flat against the body along its length starts near the top
      if (ac > 3) A = [edge, ymin + Math.min((ymax - ymin) / 2, L * 0.12)];
      else { let bd = 1e9; for (let q = 0; q < pts.length; q += 2) { const dd = Math.hypot(pts[q] - edge, pts[q + 1] - yTop); if (dd < bd) { bd = dd; A = [pts[q], pts[q + 1]]; } } }
      const dist = []; for (let q = 0; q < pts.length; q += 2) dist.push(Math.hypot(pts[q] - A[0], pts[q + 1] - A[1]));
      const ds = [...dist].sort((a, b) => a - b), far = ds[Math.floor(cnt * 0.92)];
      let bx = 0, by = 0, bc = 0; for (let q = 0, k = 0; q < pts.length; q += 2, k++) if (dist[k] >= far) { bx += pts[q]; by += pts[q + 1]; bc++; }
      const B = [bx / bc, by / bc];
      // a sleeve hanging straight down beside the body: its axis runs through the middle of the sleeve
      if (Math.abs(B[1] - A[1]) > 1.5 * Math.abs(B[0] - A[0])) {
        const j = Math.round(A[1]); let lo = 1e9, hi = -1;
        for (let i = 0; i < W; i++) if (m[j * W + i] && (sgn < 0 ? i < edge : i > edge)) { lo = Math.min(lo, i); hi = Math.max(hi, i); }
        if (hi >= 0) A = [(lo + hi) / 2, A[1]];
      }
      const dx = B[0] - A[0], dy = B[1] - A[1], len = Math.hypot(dx, dy) || 1;
      // half width: how far the sleeve reaches either side of its axis, around the middle of its length
      // reach on each side of the axis (the axis need not run down the exact middle), in the
      // direction (dy, -dx) used by the 3D mapping
      const pos = [], neg = [];
      for (let q = 0; q < pts.length; q += 2) { const u = ((pts[q] - A[0]) * dx + (pts[q + 1] - A[1]) * dy) / len; if (u > len * 0.2 && u < len * 0.8) { const v = ((pts[q] - A[0]) * dy - (pts[q + 1] - A[1]) * dx) / len; (v >= 0 ? pos : neg).push(Math.abs(v)); } }
      const p85 = a => a.length ? a.sort((x, y) => x - y)[Math.floor(a.length * 0.85)] * 0.92 : 0;
      const wp = Math.max(3, p85(pos)), wn = Math.max(3, p85(neg));
      return { a: A, b: B, wp, wn, w: (wp + wn) / 2, len };
    };
    const sl = [side(-1), side(1)];
    // a missing sleeve (hidden, or cropped) mirrors the other one across the body centre
    if (!sl[0] && sl[1]) sl[0] = { ...sl[1], wp: sl[1].wn, wn: sl[1].wp, a: [2 * tc - sl[1].a[0], sl[1].a[1]], b: [2 * tc - sl[1].b[0], sl[1].b[1]] };
    if (!sl[1] && sl[0]) sl[1] = { ...sl[0], wp: sl[0].wn, wn: sl[0].wp, a: [2 * tc - sl[0].a[0], sl[0].a[1]], b: [2 * tc - sl[0].b[0], sl[0].b[1]] };
    map.sleeves = sl;
    shape.length = L / Wt;
    if (sl[0]) { shape.sleeve = (sl[0].len + sl[1].len) / 2 / Wt; shape.sleeveWidth = (sl[0].w + sl[1].w) / Wt; }
  } else {
    // trousers / shorts / skirts: the whole garment is one panel; legs read from the lower rows
    map.body = { x0, x1, y0, y1 };
    const top = runAt(Math.round(y0 + (y1 - y0) * 0.03), cx);
    const Ww = top ? top[1] - top[0] : x1 - x0;
    shape.length = (y1 - y0) / Ww;
    // crotch: first row below the waist where the centre column is empty
    let crotch = 0; for (let j = Math.round(y0 + (y1 - y0) * 0.15); j < y1; j++) if (!m[j * W + Math.round(cx)]) { crotch = j; break; }
    if (crotch) {
      shape.rise = (crotch - y0) / Ww;
      const hem = [], jh = Math.round(y1 - (y1 - y0) * 0.04);
      for (const c0 of [cx - Ww * 0.25, cx + Ww * 0.25]) { const r = runAt(jh, c0); if (r) hem.push(r[1] - r[0]); }
      if (hem.length) shape.hem = hem.reduce((a, b) => a + b) / hem.length / Ww;
      const jt = Math.round(crotch + (y1 - crotch) * 0.08), th = [];
      for (const c0 of [cx - Ww * 0.25, cx + Ww * 0.25]) { const r = runAt(jt, c0); if (r) th.push(r[1] - r[0]); }
      if (th.length) shape.thigh = th.reduce((a, b) => a + b) / th.length / Ww;
    }
  }
  // texture. Three kinds of pixel:
  //   garment  copied as is
  //   hidden   inside the garment but not shown: a hand or an arm the clothes parser cut out of a
  //            photo of someone wearing it (pure white, or transparent, on a white cut-out), and the
  //            notches it leaves in the outline. Restored by patch inpainting, so stripes and texture
  //            carry on instead of a blank patch on the 3D garment.
  //   outside  the background, filled smoothly with the nearest garment colours (no halo, no flat grey)
  const out = new Uint8ClampedArray(W * H * 4);
  for (let p = 0; p < W * H * 4; p++) out[p] = d[p];
  // the outermost 2 px are a blend of garment and background: leave them to the fill
  const core = morph(morph(m, false), false);
  const hidden = new Uint8Array(W * H);
  const whiteGround = bgc[0] > 242 && bgc[1] > 242 && bgc[2] > 242;
  const gap = p => d[p * 4 + 3] < 128 || (whiteGround && d[p * 4] > 245 && d[p * 4 + 1] > 245 && d[p * 4 + 2] > 245);
  {
    // enclosed gaps (the flood fill from the border never reached them, so they sit inside m)
    const seen = new Uint8Array(W * H);
    // (skipped for a big graphic print: a pure-white print could look like a gap)
    if (pattern !== 'graphic') for (let p0 = 0; p0 < W * H; p0++) if (m[p0] && !seen[p0] && gap(p0)) {
      const comp = [p0]; seen[p0] = 1;
      for (let k = 0; k < comp.length; k++) { const q = comp[k], i = q % W; for (const t of [i > 0 ? q - 1 : -1, i < W - 1 ? q + 1 : -1, q - W, q + W]) if (t >= 0 && t < W * H && !seen[t] && m[t] && gap(t)) { seen[t] = 1; comp.push(t); } }
      // a speck is noise; a gap bigger than a quarter of the garment is probably a real white panel
      if (comp.length >= 12 && comp.length < n * 0.25) for (const q of comp) hidden[q] = 1;
    }
    // notches cut into the outline of a parsed cut-out (an arm across the body that reached its edge)
    if (whiteGround && thr < 26) {
      const r = Math.max(2, Math.round(Math.max(x1 - x0, y1 - y0) * 0.065)), c = closeMask(m, W, H, r);
      for (let p = 0; p < W * H; p++) if (c[p] && !m[p]) hidden[p] = 1;
    }
  }
  const hiddenWide = dilateMask(hidden, W, H, 3), known = new Uint8Array(W * H), fill = new Uint8Array(W * H);
  let nHidden = 0;
  for (let p = 0; p < W * H; p++) { known[p] = core[p] && !hiddenWide[p] ? 1 : 0; if (hiddenWide[p] && !known[p]) { fill[p] = 1; nHidden++; } }
  if (nHidden) inpaintPatch(out, W, H, fill, known);
  const solid = new Uint8Array(W * H); for (let p = 0; p < W * H; p++) solid[p] = known[p] || fill[p] ? 1 : 0;
  pullPush(out, W, H, solid);
  for (let p = 0; p < W * H; p++) out[p * 4 + 3] = 255;
  map.restored = nHidden / Math.max(1, n);
  const t = document.createElement('canvas'); t.width = W; t.height = H; t.getContext('2d').putImageData(new ImageData(out, W, H), 0, 0);
  const mkTex = cv => { const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping; tx.generateMipmaps = true; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.anisotropy = 4; return tx; };
  const tex = mkTex(t);
  let backTex = tex;
  if (!['stripe', 'check', 'floral', 'camo', 'dot'].includes(pattern)) {
    // the back: a chest print or logo is not on the back of the garment. Inside the body panel every
    // pixel far from its row's typical colour is replaced by it (a stripe right across survives,
    // a graphic does not); then the whole thing is softened a little
    const bd = new Uint8ClampedArray(out), B0 = map.body;
    if (B0) {
      const xa = Math.max(0, Math.round(B0.x0)), xb = Math.min(W - 1, Math.round(B0.x1)), ja = Math.max(0, Math.round(B0.y0)), jb = Math.min(H - 1, Math.round(B0.y1));
      const far = (o, c) => Math.abs(bd[o] - c[0]) + Math.abs(bd[o + 1] - c[1]) + Math.abs(bd[o + 2] - c[2]) > 60;
      const medOf = (pix) => [0, 1, 2].map(k => pix.map(o => bd[o + k]).sort((x, y) => x - y)[pix.length >> 1]);
      const all = []; for (let j = ja; j <= jb; j += 3) for (let i = xa; i <= xb; i += 3) all.push((j * W + i) * 4);
      const G = medOf(all);
      for (let j = ja; j <= jb; j++) {
        const row = []; for (let i = xa; i <= xb; i += 2) row.push((j * W + i) * 4);
        // a colour right across the panel (a stripe, a yoke) is the row's own colour; otherwise the
        // panel's main colour is, and whatever stands out from it is a print
        const md = medOf(row), frac = row.filter(o => !far(o, md)).length / row.length, base = frac > 0.85 ? md : G;
        for (let i = xa; i <= xb; i++) { const o = (j * W + i) * 4; if (far(o, base)) { bd[o] = base[0]; bd[o + 1] = base[1]; bd[o + 2] = base[2]; } }
      }
    }
    const raw = document.createElement('canvas'); raw.width = W; raw.height = H; raw.getContext('2d').putImageData(new ImageData(bd, W, H), 0, 0);
    const sm = document.createElement('canvas'); sm.width = Math.max(4, Math.round(W / 4)); sm.height = Math.max(4, Math.round(H / 4));
    const sx2 = sm.getContext('2d'); sx2.imageSmoothingQuality = 'high'; sx2.drawImage(raw, 0, 0, sm.width, sm.height);
    const bk = document.createElement('canvas'); bk.width = W; bk.height = H;
    const bx = bk.getContext('2d'); bx.imageSmoothingEnabled = true; bx.imageSmoothingQuality = 'high'; bx.drawImage(sm, 0, 0, W, H);
    backTex = mkTex(bk);
  }
  const avg = '#' + [ar, ag, ab].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  return { tex, backTex, map, shape, avg, dispose() { tex.dispose(); if (backTex !== tex) backTex.dispose(); } };
}
export const photoPanel = photoGarment;

// The photo's proportions applied to a size (flat measurements, cm) – only used when the size is a
// generic template: an official chart always wins. Each change is kept within a sensible range of the
// template so a strange camera angle cannot produce a strange garment.
export function photoShapedSize(type, size, photo) {
  const sh = photo?.shape; if (!sh || !size) return size;
  const out = { ...size }, lim = (v, base, lo, hi) => Math.round(Math.min(base * hi, Math.max(base * lo, v)) * 10) / 10;
  const kind = GARMENT_TYPES[type]?.kind;
  if (kind === 'top' && size.chest) {
    const C = size.chest;
    if (sh.length && size.length) out.length = lim(C * sh.length, size.length, 0.85, 1.18);
    if (sh.sleeve && size.sleeve) out.sleeve = lim(C * sh.sleeve, size.sleeve, 0.55, 1.2);
    if (sh.sleeveWidth && size.sleeveWidth) out.sleeveWidth = lim(C * sh.sleeveWidth, size.sleeveWidth, 0.8, 1.3);
  } else if (kind === 'bottom' && size.waist) {
    const Wa = size.waist;
    if (sh.length && size.inseam) out.inseam = lim(Wa * sh.length - (size.rise || 28), size.inseam, 0.75, 1.15);
    if (sh.hem && size.hemWidth) out.hemWidth = lim(Wa * sh.hem, size.hemWidth, 0.75, 1.5);
    if (sh.thigh && size.thigh) out.thigh = lim(Wa * sh.thigh, size.thigh, 0.85, 1.3);
  }
  return out;
}

export function createFitViewer(container, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: !!opts.preserve });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.maxDpr || 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  Object.assign(renderer.domElement.style, { display: 'block', width: '100%', height: '100%' });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(opts.fov || 30, 1, 0.05, 50);
  camera.position.set(0, 1.1, 4.6);
  // studio lighting: soft key, warm fill, cool rim to separate the silhouette
  scene.add(new THREE.HemisphereLight(0xfffaf2, 0x8f8576, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(2.0, 3.6, 3.4); scene.add(key);
  const fill = new THREE.DirectionalLight(0xffeedd, 0.6); fill.position.set(-2.6, 1.4, 2.2); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 1.3); rim.position.set(-2.2, 2.8, -3); scene.add(rim);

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

  const bodyMat = new THREE.MeshPhysicalMaterial({ color: opts.bodyColor || 0xe2d6c8, roughness: 0.55, metalness: 0, sheen: 0.25, sheenColor: 0xfff2e6, sheenRoughness: 0.7 });
  const hairMat = new THREE.MeshPhysicalMaterial({ color: opts.hairColor || 0x2e2824, roughness: 0.62, sheen: 0.6, sheenColor: 0x8a7a6a, sheenRoughness: 0.4 });
  const ghostMat = new THREE.MeshStandardMaterial({ color: 0x25332b, roughness: 0.9, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });
  const ghostOwnMat = new THREE.MeshStandardMaterial({ color: 0xb08a3e, roughness: 0.9, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
  let photoImg = null, photoOpts = {}, photoPanels = new Map(), textureKey = '', fabricColor = opts.fabric || '#e9c8c0';
  // layer photos (e.g. the trousers of the same outfit): src -> { img, panels: Map(kind -> photoGarment) }
  const layerPhotos = new Map();
  const layerPhoto = (src, kind, pattern) => {
    if (!src) return null;
    let e = layerPhotos.get(src);
    if (!e) {
      e = { img: null, panels: new Map() }; layerPhotos.set(src, e);
      const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { e.img = im; schedule(); }; im.src = src;
    }
    if (!e.img) return null;
    if (!e.panels.has(kind)) e.panels.set(kind, photoGarment(e.img, kind, pattern));
    return e.panels.get(kind);
  };

  let view2d = false, autoWanted = !!opts.autoRotate, tween = null;
  let body = normalizeBody(DEFAULT_BODY), sex = 'm', garment = null, layers = [], compare = null, mode = 'fabric', showBody = true, shoes = opts.shoes !== false, shoeColor = '#ece9e2';
  let current = null; // { meshes: [], outfit }
  let gen = 0, framedFor = '';

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.enablePan = false;
  controls.minDistance = 1.0; controls.maxDistance = 7;
  controls.autoRotate = !!opts.autoRotate; controls.autoRotateSpeed = 1.2;
  controls.enabled = opts.controls !== false;
  // on touch screens a vertical swipe over the model scrolls the page; a sideways drag still turns it
  if (opts.touchScroll !== false && matchMedia('(pointer: coarse)').matches) renderer.domElement.style.touchAction = 'pan-y';

  container.classList.add('fit-loading');
  const flatCache = new Map();
  const flat = m => { if (!view2d || !m.color) return m; if (!flatCache.has(m)) flatCache.set(m, new THREE.MeshBasicMaterial({ color: m.color, side: THREE.DoubleSide, transparent: m.transparent, opacity: m.opacity })); return flatCache.get(m); };
  function clear() {
    if (!current) return;
    for (const m of current.meshes) root.remove(m);
    current.outfit?.dispose(); current.bodyGeo?.dispose();
    flatCache.forEach(m => m.dispose()); flatCache.clear();
    current = null;
  }
  async function rebuild() {
    if (disposed) return;
    const my = ++gen;
    const human = await humanFor(body, sex);
    if (my !== gen) return;
    if (!human) { container.classList.remove('fit-loading'); return; }
    const ba = analyzeBody(human.fit, body, sex);
    const items = [];
    const gKind = garment && GARMENT_TYPES[garment.type]?.kind;
    let photo = null;
    if (garment && photoImg && mode !== 'heat') {
      if (!photoPanels.has(gKind)) photoPanels.set(gKind, photoGarment(photoImg, gKind, photoOpts.pattern));
      photo = photoPanels.get(gKind);
    }
    if (garment) {
      let size = normalizeGarment(garment.type, garment.size);
      if (photo && photoOpts.shape) size = photoShapedSize(garment.type, size, photo);
      items.push({ type: garment.type, size, color: photo?.avg || fabricColor, role: 'main', photo, open: garment.open, lapel: garment.lapel });
    }
    for (const l of layers) {
      const lk = GARMENT_TYPES[l.type]?.kind || 'bottom';
      const lp = mode !== 'heat' ? layerPhoto(l.photo, lk, l.pattern) : null;
      let size = l.type === 'skirt' ? { ...l.size } : normalizeGarment(l.type, l.size);
      if (lp && l.shape) size = photoShapedSize(l.type, size, lp);
      items.push({ type: l.type, size, color: lp?.avg || l.color || '#3c4650', role: 'layer', photo: lp, open: l.open, lapel: l.lapel, fabric: l.fabric, jeans: l.jeans });
    }
    let outfit;
    try {
      outfit = buildOutfit(ba, items, { shoes, shoeColor, heat: mode === 'heat' ? heatColors(heatOf) : null });
    } catch (e) { console.warn('drape', e); container.classList.remove('fit-loading'); return; }
    let ghost = null;
    if (compare) {
      const gi = [{ type: compare.type, size: normalizeGarment(compare.type, compare.size), role: 'ghost', material: compare.own ? ghostOwnMat : ghostMat }];
      for (const it of items) if (it.role === 'layer' && GARMENT_TYPES[it.type]?.kind !== GARMENT_TYPES[compare.type]?.kind) gi.unshift({ ...it, role: 'hidden' });
      try { ghost = buildOutfit(ba, gi.filter(x => x.role === 'ghost'), { shoes: false, hair: true }); } catch (e) { console.warn('ghost', e); }
    }
    if (my !== gen) { outfit.dispose(); ghost?.dispose(); return; }
    clear();
    const bodyGeo = bodyGeometry(ba, human.geo, outfit.shells, shoes);
    const meshes = [];
    const bm = new THREE.Mesh(bodyGeo, flat(bodyMat)); bm.visible = showBody; meshes.push(bm);
    const head = new THREE.Mesh(outfit.head.head, flat(bodyMat)); head.visible = showBody; meshes.push(head);
    if (outfit.head.hair) { const hm = new THREE.Mesh(outfit.head.hair, flat(hairMat)); hm.visible = showBody; meshes.push(hm); }
    outfit.group.traverse(o => { if (o.isMesh) o.material = flat(o.material); });
    meshes.push(outfit.group);
    if (ghost) { ghost.group.scale.setScalar(1.004); ghost.group.renderOrder = 2; if (view2d) ghost.group.position.z = 0.25; meshes.push(ghost.group); }
    for (const m of meshes) { m.position.y += outfit.lift; root.add(m); }
    current = { meshes, outfit: { dispose() { outfit.dispose(); ghost?.dispose(); } }, bodyGeo, body: bm, head };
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

  let raf = 0, visible = true, running = true, disposed = false;
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { rootMargin: '100px' });
  io.observe(container);
  function loop() {
    if (disposed) return; raf = requestAnimationFrame(loop); if (!visible || !running || document.hidden) return;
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
      controls.maxDistance = 7; controls.minDistance = 1.0; camera.fov = opts.fov || 30; controls.enableRotate = true; controls.autoRotate = autoWanted; framedFor = '';
    }
    camera.updateProjectionMatrix(); controls.update();
  }
  loop();
  rebuild();

  let queued = 0, pendingResolve = [];
  const schedule = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(() => rebuild().then(() => { const r = pendingResolve; pendingResolve = []; r.forEach(f => f()); })); };
  return {
    THREE, scene, camera, controls, renderer, root,
    setBody(m) { const n = normalizeBody(m); const s = m?.sex === 'f' ? 'f' : m?.sex === 'm' ? 'm' : sex; if (JSON.stringify([n, s]) === JSON.stringify([body, sex])) return; body = n; sex = s; schedule(); },
    setSex(s) { if (s !== sex) { sex = s === 'f' ? 'f' : 'm'; schedule(); } },
    setGarment(type, size, extra = {}) { garment = type ? { type, size, ...extra } : null; schedule(); },
    // other pieces worn at the same time (e.g. trousers under the shirt): [{type, size, color, open?}]
    setLayers(list) {
      layers = (list || []).filter(l => l && (GARMENT_TYPES[l.type] || l.type === 'skirt'));
      const keep = new Set(layers.map(l => l.photo).filter(Boolean));
      for (const [src, e] of layerPhotos) if (!keep.has(src)) { e.panels.forEach(p => p?.dispose()); layerPhotos.delete(src); }
      schedule();
    },
    setCompare(type, size, own = false) { compare = type && size ? { type, size, own } : null; schedule(); },
    setShoes(on, color) { shoes = !!on; if (color) shoeColor = color; schedule(); },
    setView2D(v) { view2d = !!v; frame2d(); schedule(); },
    rotateBy(rad) { if (view2d) return; controls.autoRotate = false; autoWanted = false; tween = { from: root.rotation.y, to: (tween ? tween.to : root.rotation.y) + rad, t0: performance.now(), dur: 650 }; },
    setMode(m) { mode = m; schedule(); },
    setFabricColor(hex) { if (hex === fabricColor) return; fabricColor = hex; schedule(); },
    // src: a garment photo (data URL); opts.pattern ('stripe'…) keeps the back sharp; opts.shape lets the
    // photo's proportions (length, sleeve length…) shape the 3D garment (use when no official chart was entered)
    setPhoto(src, o = {}) {
      const key = src ? src.length + ':' + src.slice(-48) + ':' + (o.pattern || '') + ':' + (o.shape ? 1 : 0) : '';
      if (textureKey === key) return; textureKey = key;
      photoPanels.forEach(p => p?.dispose()); photoPanels.clear(); photoImg = null; photoOpts = o;
      if (!src) { schedule(); return; }
      const img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = () => { if (textureKey !== key) return; photoImg = img; schedule(); };
      img.src = src;
    },
    // resolves after the next rebuild has finished (used by the look renderer)
    ready() { return new Promise(r => pendingResolve.push(r)); },
    showBody(v) { showBody = v; if (current) for (const m of current.meshes) if (m !== current.meshes[current.meshes.length - 1] || !m.isGroup) if (m.isMesh) m.visible = v; },
    setRotation(rad) { root.rotation.y = rad; },
    setAutoRotate(v) { autoWanted = v; controls.autoRotate = v && !view2d; },
    pause(v) { running = !v; },
    dispose() { textureKey = null; photoPanels.forEach(p => p?.dispose()); photoPanels.clear(); layerPhotos.forEach(e => e.panels.forEach(p => p?.dispose())); layerPhotos.clear(); clear(); gen++; disposed = true; gen++; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); }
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
  tee: { chest: [6, 12, 22] }, knit: { chest: [6, 14, 26] }, shirt: { chest: [8, 16, 28] }, jacket: { chest: [10, 18, 28] }, hoodie: { chest: [10, 18, 30] },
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
