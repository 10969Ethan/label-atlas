// LABEL ATLAS — garments draped on the real (MakeHuman) body.
//
// Every garment is a smooth surface built around an axis: the torso around a vertical line,
// sleeves and trouser legs around the bones of the arm / leg, shoes around the foot. For each
// ring along the axis the body's outline is measured (the convex hull of the skin there, so the
// cloth bridges hollows the way a tape measure does) and the cloth is placed outside it with the
// garment's own circumference from the size chart: tight garments follow the body, loose ones
// hang from the chest and shoulder blades and the surplus turns into soft vertical folds.
// Rings are sampled every 0.5 cm and 128 times around, so no voxel steps show. Hems, collars,
// plackets, buttons, cuffs, pockets, waistbands and shoes are separate small meshes placed on
// these surfaces. The head is a smooth mannequin head with sculpted hair (the MakeHuman face is
// hidden). All inputs are centimetres; meshes are output in metres.
import * as THREE from '../vendor/three-bundle.min.js';
import { meshSDF } from './sdf-body.js';

const { PI, sin, cos, sqrt, max, min, abs, atan2, hypot, exp } = Math;
const TAU = PI * 2, NA = 128, DS = 0.5, CM = 0.01;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const v3 = { add: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => hypot(a[0], a[1], a[2]),
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: a => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s] };
const COS = Float32Array.from({ length: NA }, (_, i) => cos(TAU * i / NA)), SIN = Float32Array.from({ length: NA }, (_, i) => sin(TAU * i / NA));
const FRONT = NA / 4; // column index pointing to the front (+z) on the vertical axis

// ------------------------------------------------------------------ body analysis
// fit: { cm (Float32Array, cm), base: {n, index, bones, w0}, sk (targetSkeleton), proxy }
export function analyzeBody(fit, m, sex) {
  if (fit._ba) return fit._ba;
  const X = fit.cm, { n, bones, w0, index } = fit.base, L = fit.sk.L;
  const groups = { torso: [], head: [], arm: [[], []], hand: [[], []], leg: [[], []], foot: [[], []] };
  for (let i = 0; i < n; i++) {
    const b = bones[i * 2];
    if (b === 0) groups.torso.push(i); else if (b === 1) groups.head.push(i);
    else if (b === 2 || b === 3) groups.arm[0].push(i); else if (b === 5 || b === 6) groups.arm[1].push(i);
    else if (b === 4) groups.hand[0].push(i); else if (b === 7) groups.hand[1].push(i);
    else if (b === 8 || b === 9) groups.leg[0].push(i); else if (b === 11 || b === 12) groups.leg[1].push(i);
    else if (b === 10) groups.foot[0].push(i); else if (b === 13) groups.foot[1].push(i);
  }
  const y = i => X[i * 3 + 1];
  let top = -1e9; for (let i = 0; i < n; i++) top = max(top, y(i));
  let crotch = 1e9; for (const i of groups.torso) if (abs(X[i * 3]) < 2.5 && w0[i] > 0.5) crotch = min(crotch, y(i));
  if (!(crotch < 1e8)) crotch = L.crotch;
  // torso centre line z(y)
  const y0 = 0, ny = Math.ceil(top) + 2, zlo = new Float32Array(ny).fill(1e9), zhi = new Float32Array(ny).fill(-1e9);
  const wid = new Float32Array(ny);
  for (const i of groups.torso) { const j = Math.round(y(i)); if (j < 0 || j >= ny) continue; const z = X[i * 3 + 2]; zlo[j] = min(zlo[j], z); zhi[j] = max(zhi[j], z); wid[j] = max(wid[j], abs(X[i * 3])); }
  const ZC = new Float32Array(ny);
  let last = 0; for (let j = 0; j < ny; j++) { if (zhi[j] > -1e8) last = (zlo[j] + zhi[j]) / 2; ZC[j] = last; }
  for (let j = ny - 1, lv = null; j >= 0; j--) { if (zhi[j] > -1e8) lv = 1; else if (lv === null) ZC[j] = ZC[min(ny - 1, j + 1)]; }
  // a calm centre line: its wiggles would show as horizontal ripples across every garment
  for (let p = 0; p < 90; p++) for (let j = 1; j < ny - 1; j++) ZC[j] = (ZC[j - 1] + 2 * ZC[j] + ZC[j + 1]) / 4;
  const zc = yy => { const f = clamp(yy - y0, 0, ny - 1.001), j = Math.floor(f); return ZC[j] + (ZC[j + 1] - ZC[j]) * (f - j); };
  // base of the neck: the first height above the shoulders where the torso is as narrow as the neck
  const neckR = m.neck / TAU;
  let hps = L.hps;
  for (let j = Math.round(L.shoulder - 4); j < ny; j++) if (wid[j] > 0 && wid[j] < neckR * 1.55) { hps = j; break; }
  const chin = hps + m.height * 0.045;
  const H = m.height;
  // body point sets with triangle centres added, so rings are densely sampled
  const cent = new Map();
  const tri = index;
  const dense = list => {
    const set = new Uint8Array(n); for (const i of list) set[i] = 1;
    const pts = []; for (const i of list) pts.push(X[i * 3], X[i * 3 + 1], X[i * 3 + 2]);
    for (let t = 0; t < tri.length; t += 3) { const a = tri[t], b = tri[t + 1], c = tri[t + 2]; if (set[a] && set[b] && set[c]) pts.push((X[a * 3] + X[b * 3] + X[c * 3]) / 3, (X[a * 3 + 1] + X[b * 3 + 1] + X[c * 3 + 1]) / 3, (X[a * 3 + 2] + X[b * 3 + 2] + X[c * 3 + 2]) / 3); }
    return pts;
  };
  const ba = { X, n, groups, top, crotch, zc, hps, chin, neckR, H, L, m, sex, dense, fit,
    armpit: fit.proxy?.arms ? min(...fit.proxy.arms.map(a => a.J[1])) - H * 0.045 : L.armpit,
    chest: fit.proxy?.L?.chest || L.chest, waist: fit.proxy?.L?.waist || L.waist, hip: fit.proxy?.L?.hip || L.hip };
  return (fit._ba = ba);
}

// ------------------------------------------------------------------ axes
function verticalAxis(ba) {
  return {
    kind: 'v',
    at(s) { return { c: [0, s, ba.zc(s)], T: [0, 1, 0], E1: [1, 0, 0], E2: [0, 0, 1] }; },
    project(p) { return { s: p[1], a: p[0], b: p[2] - ba.zc(p[1]) }; }
  };
}
// a smooth path through control points (cm), resampled every DS along its length, with
// parallel-transported frames. ref: preferred direction of E2 (e.g. front).
function pathAxis(ctrl, ref = [0, 0, 1]) {
  const cr = (p0, p1, p2, p3, t) => p1.map((_, k) => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t));
  const raw = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[min(ctrl.length - 1, i + 2)];
    const steps = max(4, Math.ceil(v3.len(v3.sub(p2, p1)) / 0.25));
    for (let k = 0; k < steps; k++) raw.push(cr(p0, p1, p2, p3, k / steps));
  }
  raw.push(ctrl[ctrl.length - 1]);
  const acc = [0]; for (let i = 1; i < raw.length; i++) acc.push(acc[i - 1] + v3.len(v3.sub(raw[i], raw[i - 1])));
  const total = acc[acc.length - 1], ns = Math.floor(total / DS) + 1;
  const P = [], T = [], E1 = [], E2 = [];
  let j = 0;
  for (let k = 0; k < ns; k++) {
    const s = k * DS; while (j < raw.length - 2 && acc[j + 1] < s) j++;
    const t = (s - acc[j]) / max(acc[j + 1] - acc[j], 1e-6);
    P.push(v3.add(raw[j], v3.sub(raw[j + 1], raw[j]), t));
  }
  for (let k = 0; k < ns; k++) T.push(v3.norm(v3.sub(P[min(ns - 1, k + 1)], P[max(0, k - 1)])));
  let e2 = v3.norm(v3.add(ref, T[0], -v3.dot(ref, T[0])));
  for (let k = 0; k < ns; k++) {
    if (k) e2 = v3.norm(v3.add(e2, T[k], -v3.dot(e2, T[k])));
    E2.push(e2); E1.push(v3.norm(v3.cross(T[k], e2)));
  }
  const at = s => {
    const f = clamp(s / DS, 0, ns - 1.001), i = Math.floor(f), t = f - i;
    if (s < 0) return { c: v3.add(P[0], T[0], s), T: T[0], E1: E1[0], E2: E2[0] };
    if (s > (ns - 1) * DS) return { c: v3.add(P[ns - 1], T[ns - 1], s - (ns - 1) * DS), T: T[ns - 1], E1: E1[ns - 1], E2: E2[ns - 1] };
    const l = (A, B) => v3.add(A, v3.sub(B, A), t);
    return { c: l(P[i], P[i + 1]), T: v3.norm(l(T[i], T[i + 1])), E1: v3.norm(l(E1[i], E1[i + 1])), E2: v3.norm(l(E2[i], E2[i + 1])) };
  };
  return {
    kind: 'p', P, T, E1, E2, length: (ns - 1) * DS, at,
    project(p) {
      let bi = 0, bd = 1e18;
      for (let k = 0; k < ns; k += 2) { const dx = p[0] - P[k][0], dy = p[1] - P[k][1], dz = p[2] - P[k][2], d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bi = k; } }
      for (let k = max(0, bi - 2); k <= min(ns - 1, bi + 2); k++) { const dx = p[0] - P[k][0], dy = p[1] - P[k][1], dz = p[2] - P[k][2], d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bi = k; } }
      const r = v3.sub(p, P[bi]), along = v3.dot(r, T[bi]);
      // beyond the ends, extend straight
      return { s: bi * DS + along, a: v3.dot(r, E1[bi]), b: v3.dot(r, E2[bi]) };
    }
  };
}

// ------------------------------------------------------------------ outline tables
// For rows s0 + j*DS (j < ns), the radius of the body's convex outline in NA directions.
function hullTable(axis, pts, s0, ns, band = 1.0, filter = null) {
  const rows = Array.from({ length: ns }, () => []);
  for (let i = 0; i < pts.length; i += 3) {
    const p = [pts[i], pts[i + 1], pts[i + 2]];
    if (filter && !filter(p)) continue;
    const q = axis.project(p);
    const j0 = Math.ceil((q.s - band - s0) / DS), j1 = Math.floor((q.s + band - s0) / DS);
    for (let j = max(0, j0); j <= min(ns - 1, j1); j++) rows[j].push(q.a, q.b);
  }
  const R = new Float32Array(ns * NA), ok = new Uint8Array(ns);
  for (let j = 0; j < ns; j++) {
    const r = rows[j]; if (r.length < 8) continue;
    const H = hull2(r); if (H.length < 3) continue;
    ok[j] = 1;
    for (let i = 0; i < NA; i++) R[j * NA + i] = rayHull(H, COS[i], SIN[i]);
  }
  // rows with no skin take the nearest measured row
  const firstOk = ok.indexOf(1);
  if (firstOk < 0) { R.fill(4); return R; }
  for (let j = 0; j < ns; j++) if (!ok[j]) {
    let k = j; let d = 1; while (true) { if (j - d >= 0 && ok[j - d]) { k = j - d; break; } if (j + d < ns && ok[j + d]) { k = j + d; break; } d++; }
    R.copyWithin(j * NA, k * NA, k * NA + NA);
  }
  return R;
}
function hull2(f) { // monotone chain on a flat [x0,y0,x1,y1,...]
  const P = []; for (let i = 0; i < f.length; i += 2) P.push([f[i], f[i + 1]]);
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  up.pop(); lo.pop(); return lo.concat(up);
}
function rayHull(H, dx, dy) {
  let best = -1;
  for (let k = 0; k < H.length; k++) {
    const a = H[k], b = H[(k + 1) % H.length], ex = b[0] - a[0], ey = b[1] - a[1];
    const den = dx * ey - dy * ex; if (abs(den) < 1e-9) continue;
    const t = (a[0] * ey - a[1] * ex) / den, u = (a[0] * dy - a[1] * dx) / den;
    if (u >= -1e-6 && u <= 1 + 1e-6 && t > best) best = t;
  }
  if (best > 0) return best;
  let s = 0; for (const p of H) s = max(s, p[0] * dx + p[1] * dy); return max(s, 0.5);
}
const rowC = (G, j) => { let c = 0; for (let i = 0; i < NA; i++) { const k = (i + 1) % NA, a = G[j * NA + i], b = G[j * NA + k]; c += hypot(a * COS[i] - b * COS[k], a * SIN[i] - b * SIN[k]); } return c; };
const rowCof = r => { let c = 0; for (let i = 0; i < NA; i++) { const k = (i + 1) % NA; c += hypot(r[i] * COS[i] - r[k] * COS[k], r[i] * SIN[i] - r[k] * SIN[k]); } return c; };
// cloth bridges steps along the axis: no outline may drop faster than \`slope\` cm per cm
// (going down everywhere; going up only below row jUp, so the shoulders keep their slope)
function drapeProfile(R, ns, slope, jUp = ns) {
  const d = slope * DS;
  for (let i = 0; i < NA; i++) {
    for (let j = 1; j < min(ns, jUp); j++) R[j * NA + i] = max(R[j * NA + i], R[(j - 1) * NA + i] - d);
    for (let j = ns - 2; j >= 0; j--) R[j * NA + i] = max(R[j * NA + i], R[(j + 1) * NA + i] - d * 1.6);
  }
}
// Cloth hanging over the body does not dip into hollows: along each column, between rows j0 and j1,
// the radius is lifted to its concave envelope (a taut line from bulge to bulge). This is what keeps
// trousers straight past the back of the knee and the calf, and a shirt straight past the waist.
function hangEnvelope(G, ns, j0, j1) {
  j0 = clamp(Math.round(j0), 0, ns - 1); j1 = clamp(Math.round(j1), 0, ns - 1); if (j1 - j0 < 3) return;
  const hull = new Int32Array(j1 - j0 + 1);
  for (let i = 0; i < NA; i++) {
    let h = 0;
    for (let j = j0; j <= j1; j++) {
      const v = G[j * NA + i];
      while (h >= 2) { const a = hull[h - 2], b = hull[h - 1], va = G[a * NA + i], vb = G[b * NA + i]; if ((vb - va) * (j - a) <= (v - va) * (b - a)) h--; else break; }
      hull[h++] = j;
    }
    for (let k = 0; k < h - 1; k++) { const a = hull[k], b = hull[k + 1], va = G[a * NA + i], vb = G[b * NA + i]; for (let j = a + 1; j < b; j++) G[j * NA + i] = max(G[j * NA + i], va + (vb - va) * (j - a) / (b - a)); }
  }
}
function smoothTable(G, ns, rowsPasses, colPasses) {
  const t = new Float32Array(G.length);
  for (let p = 0; p < rowsPasses; p++) { t.set(G); for (let j = 1; j < ns - 1; j++) for (let i = 0; i < NA; i++) G[j * NA + i] = (t[(j - 1) * NA + i] + 2 * t[j * NA + i] + t[(j + 1) * NA + i]) / 4; }
  for (let p = 0; p < colPasses; p++) { t.set(G); for (let j = 0; j < ns; j++) for (let i = 0; i < NA; i++) G[j * NA + i] = (t[j * NA + (i + NA - 1) % NA] + 2 * t[j * NA + i] + t[j * NA + (i + 1) % NA]) / 4; }
}
function sample(G, s0, ns, s, fi) { // bilinear (row: s, column: fractional index)
  const f = clamp((s - s0) / DS, 0, ns - 1.0001), j = Math.floor(f), t = f - j;
  const i0 = ((Math.floor(fi) % NA) + NA) % NA, i1 = (i0 + 1) % NA, u = fi - Math.floor(fi);
  const a = G[j * NA + i0] + (G[j * NA + i1] - G[j * NA + i0]) * u, b = G[(j + 1) * NA + i0] + (G[(j + 1) * NA + i1] - G[(j + 1) * NA + i0]) * u;
  return a + (b - a) * t;
}

// A shell: axis + garment radius table G (+ minimum radius table) over rows s0..s0+(ns-1)*DS.
function makeShell(axis, s0, ns, G, Gmin, fold = null) {
  const sh = {
    axis, s0, ns, G, Gmin, fold,
    r(s, fi) { let g = sample(G, s0, ns, s, fi); if (fold) { const f = fold(s, fi * TAU / NA); if (f) g = max(g + f, sample(Gmin, s0, ns, s, fi)); } return g; },
    pos(s, fi, off = 0) {
      const f = axis.at(s), ph = fi * TAU / NA, c = cos(ph), sn = sin(ph), r = sh.r(s, fi) + off;
      return [f.c[0] + (f.E1[0] * c + f.E2[0] * sn) * r, f.c[1] + (f.E1[1] * c + f.E2[1] * sn) * r, f.c[2] + (f.E1[2] * c + f.E2[2] * sn) * r];
    },
    normal(s, fi) {
      const a = sh.pos(s - 0.3, fi), b = sh.pos(s + 0.3, fi), c = sh.pos(s, fi - 0.25), d = sh.pos(s, fi + 0.25);
      return v3.norm(v3.cross(v3.sub(b, a), v3.sub(d, c)));
    },
    // tuck: pull points of the skin inside this shell (returns a new radius in the axis frame or null)
    under(p, margin = 0.3) {
      const q = axis.project(p); if (q.s < s0 || q.s > s0 + (ns - 1) * DS) return null;
      const rr = hypot(q.a, q.b); if (rr < 1e-6) return null;
      const fi = ((atan2(q.b, q.a) / TAU) % 1 + 1) % 1 * NA;
      return { q, rr, g: sample(G, s0, ns, q.s, fi) - margin };
    }
  };
  return sh;
}

// ------------------------------------------------------------------ meshing
// cols(i) -> [sLo, sHi] or null. Builds a grid surface with UVs in centimetres.
function shellMesh(sh, cols, { rowStep = 0.5, lipLo = 0.45, lipHi = 0, color = null } = {}) {
  const spans = []; let maxSpan = 0;
  for (let i = 0; i < NA; i++) { const c = cols(i); spans.push(c); if (c) maxSpan = max(maxSpan, c[1] - c[0]); }
  const K = max(2, Math.ceil(maxSpan / rowStep));
  const pos = [], uv = [], idx = [], col = [], ids = new Int32Array(NA * (K + 3)).fill(-1);
  const meanR = (() => { let s = 0, n = 0; for (let j = 0; j < sh.ns; j += 4) for (let i = 0; i < NA; i += 8) { s += sh.G[j * NA + i]; n++; } return s / n; })();
  const circ = TAU * meanR;
  const put = (p, u, v, c) => { pos.push(p[0] * CM, p[1] * CM, p[2] * CM); uv.push(u, v); if (color) col.push(...c); return pos.length / 3 - 1; };
  for (let i = 0; i < NA; i++) {
    const sp = spans[i]; if (!sp) continue;
    const u = i / NA * circ;
    for (let k = 0; k <= K; k++) {
      const s = sp[0] + (sp[1] - sp[0]) * k / K;
      ids[i * (K + 3) + k + 1] = put(sh.pos(s, i), u, s, color ? color(s, i) : null);
    }
    if (lipLo) { const f = sh.axis.at(sp[0]); const p = v3.add(sh.pos(sp[0] + lipLo * 0.6, i, -lipLo), f.T, 0); ids[i * (K + 3)] = put(p, u, sp[0] - lipLo, color ? color(sp[0], i) : null); }
    if (lipHi) { const p = sh.pos(sp[1] - lipHi * 0.6, i, -lipHi); ids[i * (K + 3) + K + 2] = put(p, u, sp[1] + lipHi, color ? color(sp[1], i) : null); }
  }
  for (let i = 0; i < NA; i++) {
    const j = (i + 1) % NA; if (!spans[i] || !spans[j]) continue;
    for (let k = 0; k < K + 2; k++) {
      const a = ids[i * (K + 3) + k], b = ids[i * (K + 3) + k + 1], c = ids[j * (K + 3) + k], d = ids[j * (K + 3) + k + 1];
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      idx.push(a, b, c, c, b, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// a ribbon through points on a surface: pts (cm), normals; w = half width (cm), off = lift (cm)
function ribbon(pts, nrm, w, off = 0.05) {
  const pos = [], uv = [], idx = [];
  let acc = 0;
  for (let k = 0; k < pts.length; k++) {
    const t = v3.norm(v3.sub(pts[min(pts.length - 1, k + 1)], pts[max(0, k - 1)])), side = v3.norm(v3.cross(t, nrm[k]));
    const c = v3.add(pts[k], nrm[k], off);
    if (k) acc += v3.len(v3.sub(pts[k], pts[k - 1]));
    for (const sg of [-1, 1]) { const p = v3.add(c, side, sg * w); pos.push(p[0] * CM, p[1] * CM, p[2] * CM); uv.push(sg * w, acc); }
    if (k) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
// a grid patch given rows of points (cm): rows[k][i]
function gridPatch(rows, closed = false) {
  const pos = [], uv = [], idx = [], W = rows[0].length;
  rows.forEach((r, k) => r.forEach((p, i) => { pos.push(p[0] * CM, p[1] * CM, p[2] * CM); uv.push(i * 1.0, k * 1.0); }));
  for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < W - (closed ? 0 : 1); i++) {
    const i2 = (i + 1) % W, a = k * W + i, b = (k + 1) * W + i, c = k * W + i2, d = (k + 1) * W + i2;
    idx.push(a, b, c, c, b, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function tube(pts, r, seg = 8) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0] * CM, p[1] * CM, p[2] * CM)));
  return new THREE.TubeGeometry(curve, max(8, pts.length * 3), r * CM, seg, false);
}
// stitch line: dashed look from a thin ribbon (the texture is a dash)
function stitchOn(sh, list, w = 0.07, off = 0.12) { // list of [s, fi]
  const pts = list.map(([s, fi]) => sh.pos(s, fi)), nr = list.map(([s, fi]) => sh.normal(s, fi));
  return ribbon(pts, nr, w, off);
}
const fiOfPhi = ph => (((ph / TAU) % 1) + 1) % 1 * NA;

// ------------------------------------------------------------------ materials
const texCache = new Map();
function heightToNormal(h, W, Hh, strength) {
  const c = document.createElement('canvas'); c.width = W; c.height = Hh; const x = c.getContext('2d'), img = x.createImageData(W, Hh);
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const hx = h[j * W + (i + 1) % W] - h[j * W + (i + W - 1) % W], hy = h[((j + 1) % Hh) * W + i] - h[((j + Hh - 1) % Hh) * W + i];
    const nx = -hx * strength, ny = -hy * strength, nz = 1, l = hypot(nx, ny, nz), o = (j * W + i) * 4;
    img.data[o] = (nx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[o + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
// procedural fabric normal maps: weave (shirting / poplin), jersey, rib knit, cable-ish knit, twill (denim / chino)
function fabricNormal(kind) {
  if (texCache.has(kind)) return texCache.get(kind);
  const W = 64, Hh = 64, h = new Float32Array(W * Hh);
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const u = i / W, v = j / Hh; let z = 0;
    if (kind === 'weave') { const a = sin(u * TAU * 8), b = sin(v * TAU * 8); z = (((i >> 2) + (j >> 2)) % 2 ? a : b) * 0.5; }
    else if (kind === 'jersey') { z = abs(sin(u * TAU * 8)) * 0.6 + sin(v * TAU * 16) * 0.15; }
    else if (kind === 'rib') { z = sin(u * TAU * 4) * 0.9 + abs(sin(v * TAU * 8)) * 0.15; }
    else if (kind === 'knit') { const ch = abs(((u * 8) % 1) - 0.5) * 2; z = sin((v * 8 + ch * 0.8) * TAU) * 0.35 + abs(sin(u * TAU * 8)) * 0.55; }
    else if (kind === 'twill') { z = sin((u * 6 + v * 6) * TAU) * 0.7 + sin(u * TAU * 12) * 0.1; }
    else z = 0;
    h[j * W + i] = z;
  }
  const t = heightToNormal(h, W, Hh, kind === 'rib' || kind === 'knit' ? 2.2 : 1.6);
  texCache.set(kind, t); return t;
}
// tile size (cm) for each normal map
const TILE = { weave: 0.9, jersey: 0.7, rib: 1.2, knit: 2.0, twill: 1.1 };
// how strongly each texture shows: fine weaves only hint (a strong fine pattern becomes moire bands at a distance)
const NSCALE = { weave: 0.18, jersey: 0.25, twill: 0.3, rib: 0.55, knit: 0.55 };
const FABRIC_OF = { tee: 'jersey', shirt: 'weave', jacket: 'twill', hoodie: 'jersey', knit: 'knit', pants: 'twill', shorts: 'twill', skirt: 'weave' };
export function fabricMaterial(color, kind, { photo = null, transparent = false, opacity = 1, vertexColors = false } = {}) {
  const nm = kind ? fabricNormal(kind) : null;
  const knitLike = kind === 'knit' || kind === 'rib' || kind === 'jersey';
  const mat = new THREE.MeshPhysicalMaterial({ color, roughness: knitLike ? 0.92 : 0.8, metalness: 0, sheen: knitLike ? 0.35 : 0.12, sheenRoughness: 0.7, sheenColor: 0xffffff,
    side: THREE.DoubleSide, normalMap: nm ? nm.clone() : null, normalScale: new THREE.Vector2(NSCALE[kind] ?? 0.4, NSCALE[kind] ?? 0.4), transparent, opacity, depthWrite: !transparent, vertexColors });
  if (mat.normalMap) { mat.normalMap.needsUpdate = true; mat.normalMap.repeat.set(1 / TILE[kind], 1 / TILE[kind]); }
  if (photo) projectPhoto(mat, photo);
  return mat;
}
// The garment photo as the cloth. Every printed mesh carries, per vertex, where it sits in the photo:
//   aPuv   photo position for the outside facing the camera (front)
//   aPub   photo position for the back (the blurred back texture; the body panel is mirrored)
//   aFace  -1 (back) … 1 (front), so front and back blend softly at the side seams
// The positions are filled in by mapPhoto() once the garment's shells are built.
function projectPhoto(mat, photo) {
  const uni = { uPhoto: { value: photo.tex }, uPhotoBack: { value: photo.backTex || photo.tex } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aPuv;\nattribute vec2 aPub;\nattribute float aFace;\nvarying vec2 vPuv;\nvarying vec2 vPub;\nvarying float vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPuv = aPuv; vPub = aPub; vFace = aFace;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uPhoto;\nuniform sampler2D uPhotoBack;\nvarying vec2 vPuv;\nvarying vec2 vPub;\nvarying float vFace;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 f = texture2D(uPhoto, vPuv).rgb, b = texture2D(uPhotoBack, vPub).rgb;
        diffuseColor.rgb = mix(b, f, smoothstep(-0.28, 0.28, vFace));
      }`);
  };
  mat.customProgramCacheKey = () => 'la-photo-cloth';
}
// geos: [{ g, part: 'panel' | 'sleeve', sh?, side? }]; photo.map from photoGarment() (pixel units)
function mapPhoto(photo, geos) {
  const M = photo?.map; if (!M || !geos.length) return;
  const { W, H } = M, P = M.body;
  const box = new THREE.Box3(), t = new THREE.Box3();
  for (const e of geos) if (e.part === 'panel') { e.g.computeBoundingBox(); t.copy(e.g.boundingBox); box.union(t); }
  const bx0 = box.min.x, bx1 = box.max.x, by0 = box.min.y, by1 = box.max.y;
  const tex = (px, py) => [clamp(px / W, 0.001, 0.999), clamp(1 - py / H, 0.001, 0.999)];
  for (const e of geos) {
    const g = e.g, pos = g.attributes.position, nrm = g.attributes.normal, uvA = g.attributes.uv, n = pos.count;
    const A = new Float32Array(n * 2), B = new Float32Array(n * 2), F = new Float32Array(n);
    if (e.part === 'panel') {
      // facing: the direction from this piece's own centre line (torso, or each trouser leg)
      e.g.computeBoundingBox(); const gb = e.g.boundingBox, gcx = (gb.min.x + gb.max.x) / 2, gcz = (gb.min.z + gb.max.z) / 2;
      for (let i = 0; i < n; i++) {
        const fx = (pos.getX(i) - bx0) / max(bx1 - bx0, 1e-6), fy = (by1 - pos.getY(i)) / max(by1 - by0, 1e-6);
        const px = P.x0 + fx * (P.x1 - P.x0), py = P.y0 + fy * (P.y1 - P.y0);
        const f = tex(px, py), b = tex(P.x0 + P.x1 - px, py);
        A[i * 2] = f[0]; A[i * 2 + 1] = f[1]; B[i * 2] = b[0]; B[i * 2 + 1] = b[1];
        // which way the cloth faces: the horizontal part of the normal (the side seams sit at ±x)
        const rx = pos.getX(i) - gcx, rz = pos.getZ(i) - gcz, h = Math.hypot(rx, rz) || 1;
        F[i] = rz / h;
      }
    } else {
      // a sleeve: along its length (shoulder seam → cuff) and across it (inner edge → outer edge)
      const S = M.sleeves?.[e.side], sh = e.sh;
      const s0 = 2.5, s1 = max(sh.sEnd || s0 + 1, s0 + 1);
      for (let i = 0; i < n; i++) {
        const s = clamp(uvA.getY(i), s0, s1), tt = (s - s0) / (s1 - s0), f = sh.axis.at(s);
        const r = [pos.getX(i) / CM - f.c[0], pos.getY(i) / CM - f.c[1], pos.getZ(i) / CM - f.c[2]];
        const T = f.T, rr = v3.add(r, T, -v3.dot(r, T)), L = v3.len(rr) || 1;
        // e1: across the sleeve as seen from the front (in the picture plane), towards +x for a hanging arm
        const e1 = v3.norm([-T[1], T[0], 0]);
        const across = clamp(v3.dot(rr, e1) / L, -1, 1);
        F[i] = clamp(rr[2] / L, -1, 1);
        let px, py;
        if (S) {
          const D = [S.b[0] - S.a[0], S.b[1] - S.a[1]], dl = Math.hypot(D[0], D[1]) || 1, nn = [D[1] / dl, -D[0] / dl];
          const wv = across >= 0 ? (S.wp ?? S.w) : (S.wn ?? S.w);
          px = S.a[0] + D[0] * tt + nn[0] * wv * across; py = S.a[1] + D[1] * tt + nn[1] * wv * across;
        } else {
          // no sleeve in the photo: take the cloth just inside the body edge
          const ex = e.side === 0 ? P.x0 + (P.x1 - P.x0) * 0.08 : P.x1 - (P.x1 - P.x0) * 0.08;
          px = ex + (P.x1 - P.x0) * 0.05 * across; py = P.y0 + (P.y1 - P.y0) * (0.12 + 0.7 * tt);
        }
        const fr = tex(px, py); A[i * 2] = fr[0]; A[i * 2 + 1] = fr[1]; B[i * 2] = fr[0]; B[i * 2 + 1] = fr[1];
      }
    }
    g.setAttribute('aPuv', new THREE.BufferAttribute(A, 2));
    g.setAttribute('aPub', new THREE.BufferAttribute(B, 2));
    g.setAttribute('aFace', new THREE.BufferAttribute(F, 1));
  }
}

// ------------------------------------------------------------------ the mannequin head and hair
function headParts(ba) {
  const H = ba.H, top = ba.top, hh = H * 0.13, s = hh / 23;
  // centre of the skull from the MakeHuman head points (x = 0)
  let zs = 0, k = 0; for (const i of ba.groups.head) { const y = ba.X[i * 3 + 1]; if (y > top - 10 * s) { zs += ba.X[i * 3 + 2]; k++; } }
  const zc = k ? zs / k : ba.zc(ba.hps);
  return { hh, s, top, zc, chinY: top - hh };
}
function ell(c, r) { return (x, y, z) => { const dx = (x - c[0]) / r[0], dy = (y - c[1]) / r[1], dz = (z - c[2]) / r[2]; const k = sqrt(dx * dx + dy * dy + dz * dz); return (k - 1) * min(r[0], r[1], r[2]); }; }
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
function headSDF(ba) {
  const { hh, top, zc } = headParts(ba), nr = ba.neckR;
  const cran = ell([0, top - 0.42 * hh, zc - 0.03 * hh], [0.33 * hh, 0.43 * hh, 0.43 * hh]);
  const face = ell([0, top - 0.66 * hh, zc + 0.08 * hh], [0.27 * hh, 0.32 * hh, 0.33 * hh]);
  const jaw = ell([0, top - 0.86 * hh, zc + 0.16 * hh], [0.19 * hh, 0.13 * hh, 0.2 * hh]);
  const nose = ell([0, top - 0.58 * hh, zc + 0.39 * hh], [0.045 * hh, 0.11 * hh, 0.07 * hh]);
  const brow = ell([0, top - 0.44 * hh, zc + 0.3 * hh], [0.24 * hh, 0.06 * hh, 0.12 * hh]);
  const neckTop = [0, top - 0.8 * hh, zc - 0.06 * hh], neckBot = [0, ba.hps - 2.5, ba.zc(ba.hps) - 0.6];
  const neck = (x, y, z) => { // capsule
    const ab = v3.sub(neckBot, neckTop), ap = [x - neckTop[0], y - neckTop[1], z - neckTop[2]], t = clamp(v3.dot(ap, ab) / v3.dot(ab, ab), 0, 1);
    return hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t) - nr * (1.02 + 0.06 * t);
  };
  const d = (x, y, z) => {
    let v = smin(cran(x, y, z), face(x, y, z), 0.14 * hh);
    v = smin(v, jaw(x, y, z), 0.1 * hh); v = smin(v, brow(x, y, z), 0.05 * hh); v = smin(v, nose(x, y, z), 0.04 * hh);
    return smin(v, neck(x, y, z), 0.12 * hh);
  };
  const lo = [-0.4 * hh, ba.hps - 3, zc - 0.5 * hh], hi = [0.4 * hh, top + 1, zc + 0.55 * hh];
  return { d, lo, hi, cran, hh, top, zc };
}
function hairSDF(ba, style) {
  const { hh, top, zc } = headParts(ba);
  const c = [0, top - 0.42 * hh, zc - 0.03 * hh], r = [0.33 * hh, 0.43 * hh, 0.43 * hh];
  const female = style === 'f';
  // thickness: fuller on top, close at the sides
  const shellOf = (x, y, z) => {
    const fr = max(0, (z - zc) / (0.45 * hh));
    // a little texture: soft clumps, combed back from the front
    const tuft = (0.28 * sin(x * 1.9 + z * 0.7) * sin(y * 1.4 + x * 0.5) + 0.18 * sin(z * 2.6 - y * 0.8)) * smooth(top - 0.4 * hh, top - 0.15 * hh, y);
    const t = 0.5 + 1.5 * smooth(top - 0.38 * hh, top - 0.05 * hh, y) + 0.9 * fr * smooth(top - 0.32 * hh, top - 0.12 * hh, y) + (female ? 0.7 : 0) + tuft;
    return ell(c, [r[0] + t, r[1] + t * 0.75, r[2] + t])(x, y, z);
  };
  // hairline: forehead in front, above the ears at the sides, the nape at the back
  const line = (x, y, z) => {
    const th = atan2(z - zc, x), f = max(0, sin(th)) ** 2, b = max(0, -sin(th)) ** 1.5;
    const yl = female ? (top - 0.5 * hh) + (top - 0.27 * hh - (top - 0.5 * hh)) * f + (top - 0.95 * hh - (top - 0.5 * hh)) * b
      : (top - 0.47 * hh) + (top - 0.25 * hh - (top - 0.47 * hh)) * f + (top - 0.74 * hh - (top - 0.47 * hh)) * b;
    return yl - y; // < 0 above the hairline
  };
  let d = (x, y, z) => smax(shellOf(x, y, z), line(x, y, z), 0.8);
  if (female) { // a jaw-length bob that hangs straight at the sides and back, and a low bun
    const bobE = ell([0, top - 0.55 * hh, zc - 0.06 * hh], [r[0] + 2.1, 0.62 * hh, r[2] + 1.8]);
    const bob = (x, y, z) => {
      let v = smax(bobE(x, y, z), (top - 0.97 * hh) - y, 1.6);
      // open the face: everything in front of the cheeks below the fringe
      const fz = (z - zc) - 0.08 * hh, fy = (top - 0.26 * hh) - y;
      return smax(v, min(fz, fy, 0.24 * hh - abs(x)), 1.0);
    };
    const prev = d; d = (x, y, z) => smin(prev(x, y, z), bob(x, y, z), 1.2);
  }
  const lo = [-0.5 * hh, top - 1.05 * hh, zc - 0.6 * hh], hi = [0.5 * hh, top + 2.5, zc + 0.6 * hh];
  return { d, lo, hi };
}
function sdfGeometry(P, step) {
  const out = meshSDF(P, step, { pad: 1.2 });
  const g = new THREE.BufferGeometry();
  // light Taubin smoothing of the surface-nets vertices
  const pos = out.positions, n = pos.length / 3, idx = out.indices, nb = Array.from({ length: n }, () => []);
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; nb[a].push(b, c); nb[b].push(a, c); nb[c].push(a, b); }
  const tmp = new Float32Array(pos.length);
  for (const lam of [0.5, -0.53, 0.5, -0.53, 0.5, -0.53]) {
    for (let i = 0; i < n; i++) { const L = nb[i]; if (!L.length) { tmp.set(pos.subarray(i * 3, i * 3 + 3), i * 3); continue; } let x = 0, y = 0, z = 0; for (const j of L) { x += pos[j * 3]; y += pos[j * 3 + 1]; z += pos[j * 3 + 2]; } const k = L.length; tmp[i * 3] = pos[i * 3] + lam * (x / k - pos[i * 3]); tmp[i * 3 + 1] = pos[i * 3 + 1] + lam * (y / k - pos[i * 3 + 1]); tmp[i * 3 + 2] = pos[i * 3 + 2] + lam * (z / k - pos[i * 3 + 2]); }
    pos.set(tmp);
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
  return g;
}
export function headGeometries(ba, hair = true) {
  if (ba._head) return ba._head;
  const head = sdfGeometry(headSDF(ba), 0.32);
  const hg = hair ? sdfGeometry(hairSDF(ba, ba.sex), 0.32) : null;
  return (ba._head = { head, hair: hg, cutY: headParts(ba).top - 0.86 * headParts(ba).hh });
}

// ------------------------------------------------------------------ garments
const GAP = 0.45;
export const LAYER_ORDER = { pants: 0, shorts: 0, skirt: 0, tee: 1, shirt: 2, knit: 3, hoodie: 3, jacket: 4 };

// Tops: tee, shirt, knit, hoodie, jacket. under: previously built shells {torso, sleeves[2], pelvis}
function buildTop(ba, g, type, under, opt) {
  const { X, groups, L, m } = ba, H = m.height;
  const hps = ba.hps, armpit = ba.armpit, chestY = ba.chest, shY = hps - H * 0.03;
  const hem0 = max(hps - g.length, H * 0.2);
  const dropSh = max(0, (g.shoulder - m.shoulder) / 2);
  const open = type === 'jacket' && opt.open !== false;
  const axis = verticalAxis(ba);
  const s0 = hem0 - 6, ns = Math.ceil((hps + 4 - s0) / DS) + 1;
  // the skin under the garment: torso, the tops of the arms (deltoids), thighs if the hem is that low
  // only the top of each deltoid (above the shoulder joint) belongs to the torso outline; the rest of
  // the arm is the sleeve's job, otherwise the hull bridges from the chest to the arm like a shelf
  const Jy = min(...ba.fit.sk.arms.map(a => a.J[1]));
  const deltoid = i => X[i * 3 + 1] > Jy - 4 + 2.5 * smooth(0, 6, abs(X[i * 3]) - (m.shoulder / 2 - 3)) || (X[i * 3 + 1] > armpit + 1 && abs(X[i * 3]) < m.shoulder / 2 - 2.5);
  const pts = ba.dense([...groups.torso.filter(i => X[i * 3 + 1] < hps + 4), ...groups.arm[0].filter(deltoid), ...groups.arm[1].filter(deltoid),
    ...(hem0 < ba.crotch + 6 ? [...groups.leg[0], ...groups.leg[1]].filter(i => X[i * 3 + 1] > hem0 - 8) : [])]);
  // whatever is worn underneath counts as body: sample its surfaces into the outline
  const underPts = [];
  const sampleShell = (sh, sLo, sHi, cols = null) => { for (let s = max(sLo, sh.s0); s <= min(sHi, sh.s0 + (sh.ns - 1) * DS); s += 0.5) for (let i = 0; i < NA; i += 2) { if (cols && !cols(i, s)) continue; const p = sh.pos(s, i, 0.35); underPts.push(p[0], p[1], p[2]); } };
  if (under.torso) sampleShell(under.torso, s0, hps + 4, under.torsoCols);
  if (under.pelvis) sampleShell(under.pelvis, s0, hps, under.pelvisCols);
  if (under.legs) for (const l of under.legs) sampleShell(l, 0, 60, (i, s) => l.pos(s, i)[1] > s0 - 2);
  const R = hullTable(axis, underPts.length ? pts.concat(underPts) : pts, s0, ns, 1.0);
  drapeProfile(R, ns, 0.2, Math.round((chestY - 6 - s0) / DS));
  smoothTable(R, ns, 8, 1);
  const G = new Float32Array(R.length), Gmin = new Float32Array(R.length);
  const chestC = g.chest * 2, hemC = (g.hem || g.chest) * 2;
  const rib = type === 'knit' || type === 'hoodie';
  let prev = null, jChest = Math.round((chestY - s0) / DS);
  const fitRow = j => { const r = new Float32Array(NA); for (let i = 0; i < NA; i++) r[i] = R[j * NA + i] + GAP; return r; };
  const Cbody = j => rowCof(fitRow(j));
  const chestEase = chestC - Cbody(clamp(jChest, 0, ns - 1));
  for (let j = ns - 1; j >= 0; j--) {
    const y = s0 + j * DS, fit = fitRow(j), Cf = rowCof(fit);
    let row;
    if (y >= chestY) {
      // between chest and shoulder the ease shrinks to the drop of the shoulder seam
      const t = smooth(chestY, shY, y), ease = lerp(max(chestEase, 0), dropSh * 2.2, t) * (1 - smooth(shY, hps - 1, y)) + smooth(shY, hps - 1, y) * 0.6;
      const k = max(1, (Cf + ease) / Cf); row = fit.map(v => v * k);

      // where the sleeve joins, the bodice keeps close to the body so it tucks under the sleeve cap
      // (all the way up to the shoulder: a bodice that widens again above the sleeve shows as a tab)
      const join = smooth(armpit - 4, armpit + 1, y);
      if (join > 0) for (let i = 0; i < NA; i++) { const sd = smooth(0.6, 0.92, abs(COS[i])) * join; row[i] = fit[i] + (row[i] - fit[i]) * (1 - 0.9 * sd); }
    } else {
      const t = clamp((chestY - y) / max(chestY - hem0, 1), 0, 1);
      const Ct = lerp(chestC, hemC, t);
      const cand = fit.map((v, i) => max(v, prev ? prev[i] : v)), Cc = rowCof(cand);
      if (Ct <= Cf) row = fit;
      else if (Ct <= Cc) { const a = (Ct - Cf) / max(Cc - Cf, 1e-6); row = fit.map((v, i) => v + (cand[i] - v) * a); }
      else { const k = Ct / Cc; row = cand.map(v => v * k); }
    }
    prev = row;
    for (let i = 0; i < NA; i++) { G[j * NA + i] = row[i]; Gmin[j * NA + i] = R[j * NA + i] + GAP * 0.6; }
  }
  // knit and sweatshirt hems hug the hips (rib band)
  if (rib) for (let j = 0; j < ns; j++) { const y = s0 + j * DS, t = 1 - smooth(hem0 + 4.5, hem0 + 9, y); if (t > 0) for (let i = 0; i < NA; i++) G[j * NA + i] = lerp(G[j * NA + i], R[j * NA + i] + GAP + 0.5, t * 0.75); }
  // layered: stay outside whatever is underneath
  for (const sh of [under.torso, under.pelvis]) if (sh) for (let j = 0; j < ns; j++) {
    const y = s0 + j * DS; if (y < sh.s0 || y > sh.s0 + (sh.ns - 1) * DS) continue;
    for (let i = 0; i < NA; i++) { const v = sh.r(y, i) + (sh === under.pelvis ? 0.55 : 0.5); if (G[j * NA + i] < v) G[j * NA + i] = v; if (Gmin[j * NA + i] < v) Gmin[j * NA + i] = v; }
  }
  smoothTable(G, ns, 14, 3);
  for (let k = 0; k < G.length; k++) G[k] = max(G[k], Gmin[k]);
  // from the chest down the cloth hangs straight over the waist (rib hems keep hugging the hips)
  hangEnvelope(G, ns, rib ? (hem0 + 9 - s0) / DS : 0, (chestY - s0) / DS);
  smoothTable(G, ns, 4, 1);
  // round the shoulder: on top of the shoulder the cloth runs almost level, so a few rows of the
  // table cover a lot of cloth and the corner would stay sharp; smooth those rows much more
  { const jA = clamp(Math.round((armpit - 2 - s0) / DS), 1, ns - 2), t = new Float32Array(G.length);
    for (let p = 0; p < 40; p++) { t.set(G); for (let j = jA; j < ns - 1; j++) for (let i = 0; i < NA; i++) G[j * NA + i] = (t[(j - 1) * NA + i] + 2 * t[j * NA + i] + t[(j + 1) * NA + i]) / 4; }
    for (let j = jA; j < ns; j++) for (let i = 0; i < NA; i++) G[j * NA + i] = max(G[j * NA + i], Gmin[j * NA + i]); }
  // soft vertical folds where the cloth is loose below the chest
  const loose = j => { const c = rowC(G, j), b = Cbody(j); return clamp((c - b) / b, 0, 0.5); };
  const LO = Float32Array.from({ length: ns }, (_, j) => loose(j));
  for (let p = 0; p < 20; p++) for (let j = 1; j < ns - 1; j++) LO[j] = (LO[j - 1] + 2 * LO[j] + LO[j + 1]) / 4;
  const seed = (g.chest * 7 + g.length * 3) % 1;
  const fold = (s, ph) => {
    if (s >= chestY) return 0;
    const j = clamp(Math.round((s - s0) / DS), 0, ns - 1), a = min(0.6, max(0, LO[j] - 0.07) * 2.2) * smooth(chestY - 4, chestY - 18, s) * (rib ? smooth(hem0 + 6, hem0 + 12, s) : 1);
    return a * (0.5 * sin(ph * 13 + 1.3 + seed * 5) + 0.3 * sin(ph * 19 + 0.4) + 0.2 * sin(ph * 8 + 2.2 + (chestY - s) * 0.08)) * (0.6 + 0.4 * abs(SIN[Math.round(fiOfPhi(ph)) % NA]));
  };
  const torso = makeShell(axis, s0, ns, G, Gmin, fold);
  // hem line: a shirt tail curves up at the sides
  const tail = type === 'shirt' ? 4.5 : 0;
  const hemAt = i => hem0 + tail * (COS[i] ** 2);
  // neckline
  const front = { tee: 7.5, knit: 7.5, hoodie: 6.5, shirt: 5.5, jacket: 5.5 }[type] || 7, back = { tee: 2, knit: 2, hoodie: 2.5, shirt: 1.4, jacket: 1.4 }[type] || 2;
  const topAt = i => hps - 0.2 - (SIN[i] > 0 ? front * SIN[i] ** 2 : back * SIN[i] ** 2);
  const openHalf = open ? (opt.openWidth || 0.075) * NA : 0; // columns either side of the front left open
  const isOpen = i => open && abs(i - FRONT) <= openHalf;
  // tailored (blazer / coat): a V opening down to the break point, with lapels folded back over it
  const lapel = type === 'jacket' && !!opt.lapel;
  const vW = lapel ? 0.085 * NA : 0, breakY = lapel ? chestY - (open ? 4 : 11) : 0;
  const dFront = i => abs(((i - FRONT + NA / 2) % NA + NA) % NA - NA / 2);
  const hiAt = i => { const d = dFront(i); return lapel && d > openHalf && d < openHalf + vW ? lerp(breakY, topAt(i), (d - openHalf) / vW) : topAt(i); };
  const cols = i => (isOpen(i) ? null : [hemAt(i), hiAt(i)]);

  // ---- sleeves
  const sleeves = ba.fit.sk.arms.map((a, k) => {
    const side = a.side, gi = side > 0 ? 0 : 1;
    const hand = v3.add(a.W, a.dF, 18);
    const start = v3.add(a.J, a.dU, -3.5);
    const ax = pathAxis([start, a.J, v3.add(a.J, a.dU, a.up * 0.5), a.E, v3.add(a.E, a.dF, a.lo * 0.5), a.W, hand], [0, 0, 1]);
    const sEnd = clamp(g.sleeve + dropSh - 2.5 + 3.5, 8, ax.length - 2);
    const sn = Math.ceil((sEnd + 1) / DS) + 1;
    let apts = ba.dense(groups.arm[gi]);
    if (under.sleeves?.[k]) { const us = under.sleeves[k], extra = []; for (let s = 0; s <= us.sEnd; s += 1) for (let i = 0; i < NA; i += 2) { const p = us.pos(s, i, 0.35); extra.push(p[0], p[1], p[2]); } apts = apts.concat(extra); }
    const Rs = hullTable(ax, apts, 0, sn, 1.0);
    smoothTable(Rs, sn, 4, 1);
    const Gs = new Float32Array(Rs.length), Gm = new Float32Array(Rs.length);
    const bic = g.sleeveWidth * 2, cuff = (g.cuff || g.sleeveWidth * 0.62) * 2, longS = g.sleeve > 35;
    const cuffLen = type === 'shirt' || type === 'jacket' ? 6 : rib ? 6.5 : 0;
    for (let j = 0; j < sn; j++) {
      const s = j * DS, f = ax.at(s);
      const fit = new Float32Array(NA); for (let i = 0; i < NA; i++) fit[i] = Rs[j * NA + i] + GAP;
      const Cf = rowCof(fit);
      const t = clamp((s - 3.5 - dropSh) / max(g.sleeve - 3, 1), 0, 1);
      let Ct = longS ? lerp(bic, cuff, smooth(0.15, 1, t)) : bic * (1 - 0.06 * t);
      const seamS = 3.5 + dropSh + 3; // below the shoulder seam the sleeve gets its own width
      Ct = lerp(Cf + 1, max(Ct, bic * 1.02), smooth(seamS - 7, seamS + 2, s));
      const isCuff = cuffLen && s > sEnd - cuffLen;
      if (isCuff && rib) Ct = Cf + 1.5;
      const extra = max(0, Ct - Cf);
      // loose sleeves hang: the extra cloth goes mostly underneath the arm
      let wsum = 0; const w = new Float32Array(NA);
      // cloth sleeves lie flat-ish: the extra goes under the arm and to the front and back, less to the sides
      for (let i = 0; i < NA; i++) { const d = [f.E1[0] * COS[i] + f.E2[0] * SIN[i], f.E1[1] * COS[i] + f.E2[1] * SIN[i], f.E1[2] * COS[i] + f.E2[2] * SIN[i]]; w[i] = 0.2 + 0.5 * (1 - d[1]) / 2 + 0.5 * abs(d[2]); wsum += w[i]; }
      const e0 = extra / (TAU * wsum / NA);
      for (let i = 0; i < NA; i++) { Gs[j * NA + i] = fit[i] + e0 * w[i]; Gm[j * NA + i] = Rs[j * NA + i] + GAP * 0.6; }
    }
    smoothTable(Gs, sn, 6, 2);
    if (cuffLen && !rib) { // a crisp shirt cuff: a round band
      for (let j = 0; j < sn; j++) { const s = j * DS; if (s < sEnd - cuffLen - 0.5) continue; let rr = 0; for (let i = 0; i < NA; i++) rr = max(rr, Rs[j * NA + i] + GAP); const rc = max(cuff / TAU + 0.2, rr); for (let i = 0; i < NA; i++) Gs[j * NA + i] = rc; }
    }
    if (under.sleeves?.[k]) { const us = under.sleeves[k]; for (let j = 0; j < sn; j++) { const s = j * DS; if (s > us.s0 + (us.ns - 1) * DS) continue; for (let i = 0; i < NA; i++) { const v = us.r(s, i) + 0.45; if (Gs[j * NA + i] < v) Gs[j * NA + i] = v; } } }
    // over the shoulder the sleeve does not trace the deltoid: no wider than the upper arm a little
    // further down (the skin is tucked inside), so the shoulder line runs on without a knob
    { const jr = min(sn - 1, Math.round((11 + dropSh) / DS));
      for (let j = 0; j < jr; j++) for (let i = 0; i < NA; i++) { const q = j * NA + i, cap = Gs[jr * NA + i] + 0.5; Gs[q] = min(Gs[q], cap); Gm[q] = min(Gm[q], cap); } }
    for (let q = 0; q < Gs.length; q++) Gs[q] = max(Gs[q], Gm[q]);
    // the sleeve hangs straight from the upper arm to the cuff, not into the elbow
    hangEnvelope(Gs, sn, (3.5 + dropSh + 4) / DS, (sEnd - (cuffLen || 1) - 0.5) / DS);
    // the top of the sleeve starts tucked under the bodice and comes out below the shoulder seam
    const f0 = ax.at(2.5), capS = i => { const up = f0.E1[1] * COS[i] + f0.E2[1] * SIN[i]; return 2.5 + 3.5 * smooth(-0.2, 0.8, up); };
    for (let j = 0; j < sn; j++) { const sj = j * DS; for (let i = 0; i < NA; i++) { const tuckIn = 1 - smooth(capS(i) - 1, capS(i) + 3.5, sj); if (tuckIn <= 0) continue; const f = ax.at(sj), up = f.E1[1] * COS[i] + f.E2[1] * SIN[i], q = j * NA + i; Gs[q] = max(Gm[q], Gs[q] - tuckIn * 2.6 * smooth(-0.3, 0.6, up)); Gs[q] = lerp(Gs[q], Gm[q], tuckIn * tuckIn); } }
    // folds: bunching at the cuff of a long sleeve, a few at the elbow
    const armLen = a.up + a.lo + 3.5, over = max(0, sEnd - armLen);
    const sfold = (s, ph) => {
      let f = 0;
      if (longS) { const z = smooth(sEnd - cuffLen - 10, sEnd - cuffLen - 2, s) * (1 - smooth(sEnd - cuffLen - 1, sEnd - cuffLen, s)); f += z * min(1.1, 0.25 + over * 0.12) * (0.5 + 0.5 * sin(s * 2.1 + ph * 2)) * (0.6 + 0.4 * cos(ph * 3 + s)); }
      const el = a.up + 3.5; f += 0.35 * exp(-(((s - el) / 3) ** 2)) * max(0, sin(ph * 2 + 0.5)) * (0.5 + 0.5 * sin(s * 3));
      return f;
    };
    const sh = makeShell(ax, 0, sn, Gs, Gm, sfold);
    sh.sEnd = sEnd; sh.cuffLen = cuffLen; sh.side = side;
    // where the sleeve begins, per column: underneath at the armhole, but the top of the sleeve
    // starts lower down, under the bodice that covers the shoulder, so its edge never shows
    sh.capS = capS;
    return sh;
  });
  return { torso, sleeves, cols, hemAt, topAt, hiAt, isOpen, openHalf, hem0, type, g, rib, dropSh, lapel, vW, breakY, open };
}

function buildBottom(ba, g, type, under, { shoes = true } = {}) {
  const { X, groups, m } = ba, crotch = ba.crotch;
  const waistTop = min(crotch - 1.5 + g.rise * 0.92, ba.waist + 2);
  const axis = verticalAxis(ba);
  const s0 = crotch - 6, ns = Math.ceil((waistTop + 1 - s0) / DS) + 1;
  const pts = ba.dense([...groups.torso, ...groups.leg[0], ...groups.leg[1]].filter(i => X[i * 3 + 1] > s0 - 2 && X[i * 3 + 1] < waistTop + 3));
  const R = hullTable(axis, pts, s0, ns, 1.0); smoothTable(R, ns, 3, 1);
  const G = new Float32Array(R.length), Gmin = new Float32Array(R.length);
  const hipY = ba.hip, waistC = g.waist * 2, hipC = g.hip * 2;
  // the seat: an even ease all round (not a scaled copy of the body), and below the hips the cloth
  // falls from the seat instead of following the crease under the buttocks
  let prev = null;
  for (let j = ns - 1; j >= 0; j--) {
    const y = s0 + j * DS, fit = new Float32Array(NA); for (let i = 0; i < NA; i++) fit[i] = R[j * NA + i] + GAP;
    const Cf = rowCof(fit);
    const Ct = y >= hipY ? lerp(hipC, waistC, smooth(hipY, waistTop, y)) : hipC;
    const e = max(0, (Ct - Cf) / TAU);
    const row = fit.map(v => v + e);
    if (prev && y < hipY) for (let i = 0; i < NA; i++) row[i] = max(row[i], prev[i] - 0.12 * DS);
    prev = row;
    for (let i = 0; i < NA; i++) { G[j * NA + i] = row[i]; Gmin[j * NA + i] = R[j * NA + i] + GAP * 0.6; }
  }
  smoothTable(G, ns, 8, 2);
  const pelvis = makeShell(axis, s0, ns, G, Gmin);
  // bottom edge of the seat: low at the front and back centre (the crotch seam), higher at the sides
  const pcols = i => [crotch + 5 - 6.5 * SIN[i] ** 2, waistTop];
  // legs: each a straight, gently tapered tube that hangs from the seat and thigh — trousers do not
  // follow the knee. The hem sits on the shoe: a little higher at the front than at the back.
  const hemBase = crotch - g.inseam, shortLeg = g.inseam < 45;
  const hemFront = shortLeg ? hemBase : max(hemBase, shoes ? 6.5 : 1.5), hemBack = shortLeg ? hemBase : max(hemBase - 1.2, shoes ? 3 : 1);
  const extra = shortLeg ? 0 : max(0, hemFront - hemBase); // cloth longer than the leg: a soft break
  const legs = ba.fit.sk.legs.map((l, k) => {
    const gi = l.side > 0 ? 0 : 1;
    // centre of the thigh just below the crotch, and of the ankle
    let sx = 0, sz = 0, n = 0, zlo = 1e9, zhi = -1e9, xlo = 1e9, xhi = -1e9;
    for (const i of groups.leg[gi]) { const y = X[i * 3 + 1]; if (y > crotch - 4 && y < crotch - 1) { const x = X[i * 3], z = X[i * 3 + 2]; xlo = min(xlo, x); xhi = max(xhi, x); zlo = min(zlo, z); zhi = max(zhi, z); n++; } }
    const top = n ? [(xlo + xhi) / 2, crotch - 2.5, (zlo + zhi) / 2] : [l.Jh[0], crotch - 2.5, l.Jh[2]];
    const yb = min(hemFront, hemBack) - 1;
    const bot = shortLeg ? v3.add(top, v3.norm(v3.sub(l.K, top)), crotch - 2.5 - yb) : [l.A[0] * 0.85 + top[0] * 0.15, yb, l.A[2] + 1.2];
    const dir = v3.norm(v3.sub(bot, top)), start = v3.add(top, dir, -9);
    const ax = pathAxis([start, top, bot], [0, 0, 1]);
    const sAtY = y => clamp((start[1] - y) / max(start[1] - bot[1], 1) * ax.length, 0, ax.length);
    const sCrotch = sAtY(crotch), hemS = i => sAtY(lerp(hemBack, hemFront, (1 + SIN[i]) / 2)), sHem = sAtY(yb + 1);
    const sn = Math.ceil((ax.length + 0.5) / DS) + 1;
    // outline: this leg, plus the seat above it (so the back of the leg drops straight from the seat)
    let lpts = ba.dense(groups.leg[gi]).filter((_, q, a) => true);
    const seat = [];
    for (let y = crotch - 3; y <= crotch + 9; y += 0.5) for (let i = 0; i < NA; i += 2) { const p = pelvis.pos(y, i, 0); if (p[0] * l.side > 1.5) seat.push(p[0], p[1], p[2]); }
    lpts = lpts.concat(seat);
    const Rl = hullTable(ax, lpts, 0, sn, 1.0, p => p[1] > yb + 1);
    drapeProfile(Rl, sn, 0.16);
    smoothTable(Rl, sn, 6, 1);
    const Gl = new Float32Array(Rl.length), Gm = new Float32Array(Rl.length);
    const thighC = g.thigh * 2, hemC = g.hemWidth * 2, kneeC = lerp(thighC, hemC, 0.55);
    for (let j = 0; j < sn; j++) {
      const s = j * DS, t = clamp((s - sCrotch) / max(sHem - sCrotch, 1), 0, 1);
      const C = s < sCrotch ? thighC : t < 0.45 ? lerp(thighC, kneeC, t / 0.45) : lerp(kneeC, hemC, (t - 0.45) / 0.55);
      const r = C / TAU;
      for (let i = 0; i < NA; i++) {
        const ell = 1 + 0.05 * (COS[i] ** 2 - SIN[i] ** 2); // a little wider than deep, as trousers hang
        Gl[j * NA + i] = max(r * ell, Rl[j * NA + i] + GAP); Gm[j * NA + i] = Rl[j * NA + i] + GAP * 0.6;
      }
    }
    smoothTable(Gl, sn, 10, 3);
    for (let q = 0; q < Gl.length; q++) Gl[q] = max(Gl[q], Gm[q]);
    // from the seat to the hem the leg hangs in straight lines: no bump over the calf, no dip behind the knee
    hangEnvelope(Gl, sn, sCrotch / DS - 4, sHem / DS);
    smoothTable(Gl, sn, 3, 1);
    for (let q = 0; q < Gl.length; q++) Gl[q] = max(Gl[q], Gm[q]);
    const lfold = (s, ph) => {
      if (!extra) return 0;
      const hs = hemS(Math.round(fiOfPhi(ph)) % NA);
      return smooth(hs - 10, hs - 2, s) * min(0.7, extra * 0.12) * (0.5 + 0.5 * sin(s * 1.6 + ph)) * (0.6 + 0.4 * max(0, sin(ph)));
    };
    const sh = makeShell(ax, 0, sn, Gl, Gm, lfold); sh.sHem = sHem; sh.hemS = hemS; sh.side = l.side; sh.sCrotch = sCrotch;
    return sh;
  });
  return { pelvis, pcols, legs, waistTop, type, g };
}

// skirt: from the waist, over the seat, hanging free below it (A-line by hem width)
function buildSkirt(ba, g) {
  const { X, groups } = ba, crotch = ba.crotch;
  const waistTop = ba.waist + 1, hem = max(waistTop - (g.length || 62), 8);
  const axis = verticalAxis(ba);
  const s0 = hem - 2, ns = Math.ceil((waistTop + 1 - s0) / DS) + 1;
  const pts = ba.dense([...groups.torso, ...groups.leg[0], ...groups.leg[1]].filter(i => X[i * 3 + 1] > s0 - 2 && X[i * 3 + 1] < waistTop + 3));
  const R = hullTable(axis, pts, s0, ns, 1.0); smoothTable(R, ns, 3, 1);
  const G = new Float32Array(R.length), Gmin = new Float32Array(R.length);
  const waistC = (g.waist || 36) * 2, hipC = (g.hip || 50) * 2, hemC = (g.hemWidth || 62) * 2;
  let prev = null;
  for (let j = ns - 1; j >= 0; j--) {
    const y = s0 + j * DS, fit = new Float32Array(NA); for (let i = 0; i < NA; i++) fit[i] = R[j * NA + i] + GAP;
    const Cf = rowCof(fit);
    const Ct = y >= ba.hip ? lerp(hipC, waistC, smooth(ba.hip, waistTop, y)) : lerp(hipC, hemC, clamp((ba.hip - y) / max(ba.hip - hem, 1), 0, 1));
    const cand = fit.map((v, i) => max(v, prev ? prev[i] : v)), Cc = rowCof(cand);
    let row; if (Ct <= Cf) row = fit; else if (Ct <= Cc) { const a = (Ct - Cf) / max(Cc - Cf, 1e-6); row = fit.map((v, i) => v + (cand[i] - v) * a); } else { const k = Ct / Cc; row = cand.map(v => v * k); }
    prev = row; for (let i = 0; i < NA; i++) { G[j * NA + i] = row[i]; Gmin[j * NA + i] = R[j * NA + i] + GAP * 0.6; }
  }
  smoothTable(G, ns, 10, 2); for (let k = 0; k < G.length; k++) G[k] = max(G[k], Gmin[k]);
  const fold = (s, ph) => s < ba.hip - 4 ? smooth(ba.hip - 4, ba.hip - 16, s) * 0.9 * (0.6 * sin(ph * 10 + 0.7) + 0.4 * sin(ph * 15 + 2)) : 0;
  return { pelvis: makeShell(axis, s0, ns, G, Gmin, fold), pcols: () => [hem, waistTop], legs: [], waistTop, type: 'skirt', g, hem };
}

// ------------------------------------------------------------------ details
function topDetails(ba, T, add, mats) {
  const { torso, type, cols, topAt, hemAt } = T, sh = torso;
  const front = FRONT;
  // hem lip is part of the shell; stitch above the hem
  const hemSt = []; for (let i = 0; i <= NA; i++) { const ii = i % NA; if (T.isOpen(ii)) { if (hemSt.length > 1) add(stitchOn(sh, hemSt.splice(0)), mats.stitch); else hemSt.length = 0; continue; } hemSt.push([hemAt(ii) + (T.rib ? 6 : 1.6), ii]); }
  if (hemSt.length > 1) add(stitchOn(sh, hemSt), mats.stitch);
  if (T.rib) { // rib hem band
    const band = shellMesh(sh, i => (T.isOpen(i) ? null : [hemAt(i), hemAt(i) + 6]), { lipLo: 0.5 });
    add(band, mats.rib);
  }
  // neckline: rib band (tee, knit, hoodie) or collar (shirt, jacket)
  const neckCols = []; for (let i = 0; i < NA; i++) if (!T.isOpen(i)) neckCols.push(i);
  if (type === 'tee' || type === 'knit' || type === 'hoodie') {
    const w = type === 'tee' ? 1.8 : 2.4;
    const band = shellMesh(makeShell(sh.axis, sh.s0, sh.ns, sh.G.map(v => v + 0.18), sh.Gmin), i => [topAt(i) - w, topAt(i)], { lipLo: 0, lipHi: 0.4 });
    add(band, type === 'tee' ? mats.body : mats.rib);
    add(stitchOn(sh, Array.from({ length: NA + 1 }, (_, i) => [topAt(i % NA) - w - 0.3, i % NA])), mats.stitch);
  }
  if (type === 'shirt' || type === 'jacket') collar(ba, T, add, mats);
  if (type === 'hoodie') hood(ba, T, add, mats);
  // front placket with buttons (shirt) / zip edge (jacket)
  if (type === 'shirt') {
    const w = 1.7 / (sh.r(ba.chest, front)) * NA / TAU; // half width in columns
    const yTop = topAt(front), yBot = hemAt(front) + 0.4;
    const rows = []; const nr = 3;
    for (let k = 0; k <= nr; k++) { const fi = front - w + 2 * w * k / nr; const row = []; for (let s = yBot; s <= yTop - 0.2; s += 1) row.push(sh.pos(s, fi, 0.16)); rows.push(row); }
    add(gridPatch(rows[0].map((_, q) => rows.map(r => r[q]))), mats.body);
    for (const sg of [-1, 1]) add(stitchOn(sh, Array.from({ length: Math.floor(yTop - yBot) }, (_, q) => [yBot + q, front + sg * w * 0.8]), 0.06, 0.24), mats.stitch);
    const nb = Math.max(5, Math.round((yTop - yBot) / 9.5));
    for (let q = 0; q < nb; q++) { const s = yTop - 2.2 - q * (yTop - yBot - 6) / (nb - 1); button(sh.pos(s, front, 0.3), sh.normal(s, front), 0.55, add, mats.button); }
    // chest pocket on the wearer's left
    const pc = front - 0.075 * NA, ph = 0.036 * NA, py = ba.chest + 2;
    pocket(sh, pc, ph, py - 12, py, add, mats);
    // yoke seam across the back
    add(stitchOn(sh, Array.from({ length: Math.round(NA / 2) + 1 }, (_, q) => [hpsYoke(ba), NA / 2 + q])), mats.stitch);
  }
  if (type === 'jacket' && T.lapel) lapels(T, add, mats);
  if (type === 'jacket' && !T.open) { // a closed (buttoned) jacket: buttons below the break, chest welt, flap pockets
    for (let q = 0; q < 2; q++) { const s = T.breakY - 1.5 - q * 10; button(sh.pos(s, front, 0.3), sh.normal(s, front), 0.85, add, mats.button); }
    add(stitchOn(sh, Array.from({ length: Math.floor(T.breakY - hemAt(front)) }, (_, q) => [hemAt(front) + 0.3 + q, front - 0.012 * NA]), 0.06, 0.15), mats.stitch);
    for (const sg of [-1, 1]) pocketFlap(sh, front + sg * 0.17 * NA, 0.05 * NA, T.hem0 + 11, add, mats);
    pocketFlap(sh, front - 0.11 * NA, 0.035 * NA, ba.chest + 1, add, mats);
  }
  if (type === 'jacket' && T.open) { // front edges, welt pockets
    for (const sg of [-1, 1]) {
      const fi = front + sg * (T.openHalf + 1);
      const y0 = hemAt(Math.round(fi)) + 0.2, y1 = (T.lapel ? T.breakY + 1 : topAt(Math.round(fi))) - 0.5;
      add(stitchOn(sh, Array.from({ length: Math.floor(y1 - y0) }, (_, q) => [y0 + q, fi - sg * 1.6]), 0.06, 0.12), mats.stitch);
      // edge band (facing) gives the open front a thickness
      const rows = [0, 1, 2].map(k => Array.from({ length: Math.floor(y1 - y0) + 1 }, (_, q) => sh.pos(y0 + q, fi + sg * 0.5, -k * 0.35)));
      add(gridPatch(rows), mats.body);
      if (sg > 0) for (let q = 0; q < 5; q++) { const s = y1 - 5 - q * (y1 - y0 - 12) / 4; button(sh.pos(s, fi - 1.2, 0.25), sh.normal(s, fi - 1.2), 0.75, add, mats.button); }
    }
    for (const sg of [-1, 1]) pocketFlap(sh, front + sg * (T.openHalf + 0.075 * NA), 0.045 * NA, T.hem0 + 11, add, mats);
  }
  if (type === 'hoodie') pocket(sh, front, 0.13 * NA, T.hem0 + 7, T.hem0 + 23, add, mats, true);
  // shoulder seams
  for (const sg of [-1, 1]) {
    const i0 = sg > 0 ? 0 : NA / 2;
    const seam = []; for (let s = ba.armpit + 4; s <= hpsYoke(ba) + 6; s += 0.8) seam.push([s, i0 + (sg > 0 ? 0 : 0)]);
    void seam;
  }
  // sleeves: cuff seams and hem stitching
  for (const sl of T.sleeves) {
    const end = sl.sEnd;
    if (sl.cuffLen && !T.rib) {
      add(stitchOn(sl, Array.from({ length: NA + 1 }, (_, i) => [end - sl.cuffLen, i % NA]), 0.07, 0.1), mats.stitch);
      add(stitchOn(sl, Array.from({ length: NA + 1 }, (_, i) => [end - 0.8, i % NA]), 0.05, 0.08), mats.stitch);
      const fi = sl.side > 0 ? NA * 0.5 : 0; // outer side
      button(sl.pos(end - sl.cuffLen / 2, fi + NA * 0.12), sl.normal(end - sl.cuffLen / 2, fi + NA * 0.12), 0.45, add, mats.button);
    } else if (T.rib) add(shellMesh(makeShell(sl.axis, sl.s0, sl.ns, sl.G.map(v => v + 0.05), sl.Gmin), () => [end - 6.5, end], { lipLo: 0, lipHi: 0.45 }), mats.rib);
    else add(stitchOn(sl, Array.from({ length: NA + 1 }, (_, i) => [end - 1.6, i % NA]), 0.07, 0.1), mats.stitch);
  }
}
const hpsYoke = ba => ba.hps - ba.H * 0.055;
function button(p, n, r, add, mat) {
  const g = new THREE.CylinderGeometry(r * CM, r * CM, 0.22 * CM, 14);
  g.rotateX(PI / 2);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(n[0], n[1], n[2]));
  g.applyQuaternion(q); g.translate(p[0] * CM, p[1] * CM, p[2] * CM);
  add(g, mat);
}
function pocket(sh, fc, fw, y0, y1, add, mats, kangaroo = false) {
  const rows = [];
  for (let s = y0; s <= y1; s += 0.5) { const row = []; const taper = kangaroo ? 1 - 0.35 * smooth(y0, y1, s) : 1; for (let k = 0; k <= 8; k++) row.push(sh.pos(s, fc - fw * taper + 2 * fw * taper * k / 8, 0.22)); rows.push(row); }
  add(gridPatch(rows), mats.body);
  const edge = []; const taperAt = s => (kangaroo ? 1 - 0.35 * smooth(y0, y1, s) : 1);
  for (let s = y1; s >= y0; s -= 0.5) edge.push([s, fc - fw * taperAt(s) + 0.4]);
  for (let k = 0; k <= 8; k++) edge.push([y0 + 0.4, fc - fw + 2 * fw * k / 8]);
  for (let s = y0; s <= y1; s += 0.5) edge.push([s, fc + fw * taperAt(s) - 0.4]);
  add(stitchOn(sh, edge, 0.05, 0.3), mats.stitch);
  if (!kangaroo) add(stitchOn(sh, Array.from({ length: 9 }, (_, k) => [y1 - 1.2, fc - fw + 2 * fw * k / 8]), 0.05, 0.3), mats.stitch);
}
function pocketFlap(sh, fc, fw, y, add, mats) {
  const rows = [];
  for (let s = y; s <= y + 4; s += 0.5) { const row = []; for (let k = 0; k <= 8; k++) row.push(sh.pos(s, fc - fw + 2 * fw * k / 8, 0.32)); rows.push(row); }
  add(gridPatch(rows), mats.body);
  add(stitchOn(sh, Array.from({ length: 9 }, (_, k) => [y + 0.5, fc - fw + 2 * fw * k / 8]), 0.05, 0.4), mats.stitch);
}
function collar(ba, T, add, mats) {
  const sh = T.torso, axisC = i => { const s = T.topAt(i); return sh.axis.at(s).c; };
  const gap = T.type === 'jacket' ? T.openHalf + (T.lapel ? T.vW - 0.5 : 1) : 0.018 * NA;
  const ids = []; for (let i = 0; i < NA; i++) { const d = abs(((i - FRONT + NA / 2) % NA + NA) % NA - NA / 2); if (d > gap) ids.push([i, d]); }
  // order around from one side of the front to the other, through the back
  ids.sort((a, b) => ((a[0] - FRONT + NA) % NA) - ((b[0] - FRONT + NA) % NA));
  const standH = T.type === 'jacket' ? (T.lapel ? 2.0 : 2.4) : 2.7;
  const stand = [[], [], []], fall = [[], [], [], []];
  for (const [i] of ids) {
    const d = abs(((i - FRONT + NA / 2) % NA + NA) % NA - NA / 2) / NA * TAU; // angle from the front
    const fr = clamp(1 - d / 1.1, 0, 1) ** 2;
    const s = T.topAt(i), B = sh.pos(s, i, 0.05), c = axisC(i), O = v3.norm([B[0] - c[0], 0, B[2] - c[2]]);
    const S = v3.add(v3.add(B, [0, standH * (1 - 0.25 * fr), 0]), O, -0.7);
    stand[0].push(B); stand[1].push(v3.add(v3.lerp ? B : v3.add(B, v3.sub(S, B), 0.5), O, 0.05)); stand[2].push(S);
    const F = v3.add(v3.add(S, [0, 0.3, 0]), O, 0.45);
    const drop = (T.type === 'jacket' ? (T.lapel ? 3.0 : 1.6) : 2.2) + (T.type === 'jacket' ? (T.lapel ? 2.0 : 4.5) : 5.2) * fr;
    // the collar falls a fixed distance along the cloth (not in height: on the sloping shoulder
    // that would throw it far out like a cape)
    let sq = s, acc = 0, pp = sh.pos(s, i); while (acc < drop && sq > s - 25) { sq -= 0.08; const q = sh.pos(sq, i); acc += v3.len(v3.sub(q, pp)); pp = q; }
    const Q = sh.pos(sq, i + (i < FRONT || i > FRONT + NA / 2 ? -1 : 1) * fr * 0.02 * NA, 0.3);
    const Mi = v3.add(v3.add(F, v3.sub(Q, F), 0.5), O, 0.35 + 0.3 * fr);
    fall[0].push(F); fall[1].push(v3.add(v3.add(F, v3.sub(Mi, F), 0.5), O, 0.2)); fall[2].push(Mi); fall[3].push(Q);
  }
  add(gridPatch(stand), mats.body); add(gridPatch(fall), mats.body);
  // collar edge stitch
  const ep = fall[3].map((p, k) => v3.add(p, v3.norm(v3.sub(fall[2][k], p)), 0.6)), en = fall[3].map((p, k) => v3.norm(v3.cross(v3.sub(fall[3][min(k + 1, fall[3].length - 1)], fall[3][max(0, k - 1)]), v3.sub(fall[2][k], p))));
  add(ribbon(ep, en.map(v => v3.scale(v, -1)), 0.05, 0.05), mats.stitch);
}
// lapels: folded-back facings lying on the fronts, widest at the collar, narrowing to the break
function lapels(T, add, mats) {
  const sh = T.torso, w0 = 0.075 * NA;
  for (const sg of [-1, 1]) {
    const top = T.topAt(Math.round(FRONT + sg * (T.openHalf + T.vW))) - 0.3, rows = [], edge = [];
    for (let s = T.breakY; s <= top; s += 0.5) {
      const t = (s - T.breakY) / max(top - T.breakY, 1), fe = FRONT + sg * (T.openHalf + T.vW * t + 0.2), w = w0 * smooth(0, 0.75, t) + 0.15;
      const row = []; for (let k = 0; k <= 6; k++) row.push(sh.pos(s, fe + sg * w * k / 6, 0.28 + 0.12 * (k / 6)));
      rows.push(row); edge.push([s, fe + sg * w * 0.93]);
    }
    if (sg < 0) rows.forEach(r => r.reverse());
    add(gridPatch(rows), mats.body);
    add(stitchOn(sh, edge, 0.05, 0.45), mats.stitch);
    // the gorge: where the lapel meets the collar, a small notch
    const n = rows[rows.length - 1]; add(tube([n[1], n[4]], 0.12, 4), mats.dark);
  }
}
function hood(ba, T, add, mats) {
  const sh = T.torso, rows = [[], [], [], [], []];
  for (let i = FRONT + 0.24 * NA; i <= FRONT + 0.76 * NA; i += 1) {
    const ii = Math.round(i) % NA, s = T.topAt(ii), B = sh.pos(s, ii, 0.1), c = sh.axis.at(s).c, O = v3.norm([B[0] - c[0], 0, B[2] - c[2]]);
    const back = max(0, -SIN[ii]), e = sqrt(back);
    const H1 = v3.add(v3.add(B, [0, 1 + 5 * e, 0]), O, 0.5 + 1.0 * e);
    const H2 = v3.add(v3.add(H1, [0, 0.5 * e, 0]), O, 1.0 + 2.0 * e);
    const H4 = sh.pos(s - (3 + 19 * back ** 1.5), ii, 1.4);
    const H3 = v3.add(v3.add(H2, v3.sub(H4, H2), 0.5), O, 0.6 + 1.8 * e);
    rows[0].push(B); rows[1].push(H1); rows[2].push(H2); rows[3].push(H3); rows[4].push(H4);
  }
  add(gridPatch(rows), mats.body);
  // drawstrings
  for (const sg of [-1, 1]) { const fi = FRONT + sg * 0.05 * NA, s = T.topAt(Math.round(fi)); add(tube([sh.pos(s, fi, 0.5), sh.pos(s - 8, fi + sg * 0.3, 0.6), sh.pos(s - 18, fi, 0.6)], 0.28), mats.cord); }
}
function bottomDetails(ba, B, add, mats) {
  const sh = B.pelvis, wt = B.waistTop;
  // waistband
  add(shellMesh(makeShell(sh.axis, sh.s0, sh.ns, sh.G.map(v => v + 0.2), sh.Gmin), () => [wt - 3.8, wt], { lipLo: 0.2, lipHi: 0.4 }), mats.body);
  add(stitchOn(sh, Array.from({ length: NA + 1 }, (_, i) => [wt - 3.9, i % NA]), 0.06, 0.32), mats.stitch);
  add(stitchOn(sh, Array.from({ length: NA + 1 }, (_, i) => [wt - 0.6, i % NA]), 0.05, 0.32), mats.stitch);
  if (B.type === 'skirt') { add(stitchOn(sh, Array.from({ length: NA + 1 }, (_, i) => [B.hem + 2, i % NA]), 0.06, 0.15), mats.stitch); return; }
  if (B.type === 'pants' || B.type === 'shorts') {
    for (const fi of [FRONT - 0.13 * NA, FRONT + 0.13 * NA, 0, NA / 2, FRONT + NA / 2 - 0.08 * NA, FRONT + NA / 2 + 0.08 * NA, FRONT + NA / 2]) {
      const rows = [0, 1, 2].map(k => Array.from({ length: 6 }, (_, q) => sh.pos(wt - 4.4 + q * 0.9, fi - 0.35 + 0.35 * k, 0.48)));
      add(gridPatch(rows), mats.body);
    }
    button(sh.pos(wt - 1.9, FRONT, 0.45), sh.normal(wt - 1.9, FRONT), 0.75, add, mats.metal);
    // fly: a J-shaped stitch
    const fly = []; for (let s = wt - 4.2; s >= wt - 17; s -= 0.6) fly.push([s, FRONT - 0.035 * NA]);
    for (let k = 1; k <= 6; k++) fly.push([wt - 17 - sin(k / 6 * PI / 2) * 2, FRONT - 0.035 * NA + (k / 6) * 0.035 * NA]);
    add(stitchOn(sh, fly), mats.stitch);
    // front pocket openings
    for (const sg of [-1, 1]) { const p = []; for (let k = 0; k <= 10; k++) { const t = k / 10; p.push([wt - 4 - 13 * t ** 1.4, FRONT + sg * (0.09 + 0.12 * t) * NA]); } add(stitchOn(sh, p, 0.09, 0.15), mats.dark); }
    // back pockets
    for (const sg of [-1, 1]) pocket(sh, FRONT + NA / 2 + sg * 0.085 * NA, 0.045 * NA, wt - 20, wt - 7, add, mats);
  }
  for (const l of B.legs) {
    add(stitchOn(l, Array.from({ length: NA + 1 }, (_, i) => [l.hemS(i % NA) - 2, i % NA]), 0.06, 0.12), mats.stitch);
    // outer side seam
    let best = 0, bv = -1e9; const f = l.axis.at(l.sHem * 0.5);
    for (let i = 0; i < NA; i++) { const d = f.E1[0] * COS[i] + f.E2[0] * SIN[i]; if (d * l.side > bv) { bv = d * l.side; best = i; } }
    const seam = []; for (let s = l.sCrotch - 4; s < l.sHem - 0.5; s += 1) seam.push([s, best]);
    add(stitchOn(l, seam, 0.05, 0.1), mats.dark);
  }
}

// ------------------------------------------------------------------ shoes
function buildShoes(ba, color, add, mats) {
  const { X, groups, fit } = ba;
  const sole = 1.6;
  for (const [k, l] of fit.sk.legs.entries()) {
    const idx = [...groups.foot[k], ...groups.leg[k].filter(i => X[i * 3 + 1] < 11)];
    if (!idx.length) continue;
    let zmin = 1e9, zmax = -1e9, xs = 0; for (const i of idx) { zmin = min(zmin, X[i * 3 + 2]); zmax = max(zmax, X[i * 3 + 2]); xs += X[i * 3]; }
    const cx = xs / idx.length;
    let toeX = cx; { let best = -1e9; for (const i of idx) if (X[i * 3 + 2] > best) { best = X[i * 3 + 2]; toeX = X[i * 3]; } }
    const heel = [l.A[0], 4.2, zmin - 0.6], toe = [toeX * 0.6 + cx * 0.4, 2.6, zmax + 0.9];
    const ax = pathAxis([v3.add(heel, [0, 0, -0.5]), heel, v3.add(heel, v3.sub(toe, heel), 0.5), toe], [0, 1, 0]);
    const len = ax.length, ns = Math.ceil(len / DS) + 1;
    const pts = ba.dense(idx).filter((_, q) => true);
    const R = hullTable(ax, pts, 0, ns, 1.2, p => p[1] < 10.5);
    smoothTable(R, ns, 3, 2);
    const G = new Float32Array(R.length), Gm = new Float32Array(R.length);
    for (let j = 0; j < ns; j++) { const s = j * DS, toeT = smooth(len - 9, len, s); for (let i = 0; i < NA; i++) { G[j * NA + i] = R[j * NA + i] + 0.65 + 0.5 * toeT; Gm[j * NA + i] = G[j * NA + i]; } }
    smoothTable(G, ns, 4, 3);
    const sh = makeShell(ax, 0, ns, G, Gm);
    // opening over the ankle: columns pointing up start further forward
    const f0 = ax.at(len * 0.3);
    const up = i => f0.E1[1] * COS[i] + f0.E2[1] * SIN[i];
    const geo = shellMesh(sh, i => [up(i) > 0.15 ? len * (0.2 + 0.32 * smooth(0.15, 0.8, up(i))) : 0.6, len - 0.4], { lipLo: 0.5 });
    // keep the upper above the sole
    const pa = geo.attributes.position; for (let q = 0; q < pa.count; q++) if (pa.getY(q) < (sole - 0.2) * CM) pa.setY(q, (sole - 0.2) * CM);
    geo.computeVertexNormals();
    add(geo, mats.shoe);
    // toe cap closure
    const cap = []; for (let i = 0; i < NA; i += 4) cap.push(sh.pos(len - 0.4, i));
    const cc = v3.scale(cap.reduce((a, b) => v3.add(a, b), [0, 0, 0]), 1 / cap.length);
    add(gridPatch([cap.map(p => [p[0], max(p[1], sole - 0.2), p[2]]), cap.map(() => v3.add(cc, ax.T[ax.T.length - 1], 0.6))], true), mats.shoe);
    // sole: an extruded rounded outline of the foot
    const outline = []; for (let a = 0; a < 48; a++) { const ph = a / 48 * TAU; let best = 0; for (let j = 0; j < ns; j += 1) { const p = sh.pos(j * DS, fiOfPhi(0)); void p; } outline.push(ph); }
    const ring = []; // horizontal hull of the shoe footprint
    const foot2 = []; for (let j = 0; j < ns; j += 2) for (let i = 0; i < NA; i += 4) { const p = sh.pos(j * DS, i); foot2.push(p[0], p[2]); }
    const Hh = hull2(foot2);
    for (const p of Hh) ring.push(p);
    const rr = resampleLoop(ring, 64).map(p => p); const cz = rr.reduce((a, p) => [a[0] + p[0] / rr.length, a[1] + p[1] / rr.length], [0, 0]);
    const layers = [[-0.0, 0.0], [0.15, 0.2], [sole * 0.5, 0.35], [sole - 0.15, 0.3], [sole, 0.1]];
    const rows = layers.map(([y, o]) => rr.map(p => { const d = v3.norm([p[0] - cz[0], 0, p[1] - cz[1]]); return [p[0] + d[0] * o, y, p[1] + d[2] * o]; }));
    add(gridPatch(rows, true), mats.sole);
    add(gridPatch([rows[0], rr.map(() => [cz[0], 0, cz[1]])], true), mats.sole);
    // laces
    for (let q = 0; q < 4; q++) { const s = len * (0.52 + q * 0.07), fiu = (() => { let b = 0, bv = -9; for (let i = 0; i < NA; i++) { const u = up(i); if (u > bv) { bv = u; b = i; } } return b; })(); add(stitchOn(sh, [[s, fiu - 0.05 * NA], [s + 0.6, fiu], [s, fiu + 0.05 * NA]], 0.18, 0.2), mats.lace); }
  }
  return sole;
}
function resampleLoop(pts, n) {
  const P = [...pts, pts[0]], acc = [0]; for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const T = acc[acc.length - 1], out = []; let j = 0;
  for (let k = 0; k < n; k++) { const s = k / n * T; while (acc[j + 1] < s) j++; const t = (s - acc[j]) / max(acc[j + 1] - acc[j], 1e-9); out.push([P[j][0] + (P[j + 1][0] - P[j][0]) * t, P[j][1] + (P[j + 1][1] - P[j][1]) * t]); }
  return out;
}

// ------------------------------------------------------------------ outfit
const dark = (hex, k) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return c; };
export function stitchColor(hex, type) {
  if (type === 'jeans') return new THREE.Color('#c79b4b');
  const c = new THREE.Color(hex), hsl = {}; c.getHSL(hsl);
  return hsl.l > 0.55 ? dark(hex, 0.78) : new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.18);
}
// items: [{ type, size (normalized garment), color, role: 'main'|'layer'|'ghost', fabric?, open?, photo? }]
// returns { group, tuckBody(positions), lift (m) }
export function buildOutfit(ba, items, { shoes = true, shoeColor = '#ece9e2', heat = null, hair = true } = {}) {
  const group = new THREE.Group();
  const ordered = [...items].sort((a, b) => (LAYER_ORDER[a.type] ?? 1) - (LAYER_ORDER[b.type] ?? 1));
  const built = { torso: null, sleeves: null, pelvis: null };
  const shells = [];
  const disposables = [];
  const mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); group.add(m); disposables.push(geo); return m; };
  for (const it of ordered) {
    const ghost = it.role === 'ghost';
    const kind = it.fabric || FABRIC_OF[it.type];
    const body = ghost ? it.material : heat && it.role === 'main' ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }) : fabricMaterial(it.color, kind, { photo: it.photo || null });
    const mats = {
      body, rib: ghost ? body : fabricMaterial(it.color, 'rib'), stitch: new THREE.MeshStandardMaterial({ color: stitchColor(it.color, it.fabric === 'twill' && it.jeans ? 'jeans' : it.type), roughness: 0.8, side: THREE.DoubleSide }),
      dark: new THREE.MeshStandardMaterial({ color: dark(it.color, 0.55), roughness: 0.9, side: THREE.DoubleSide }),
      button: new THREE.MeshStandardMaterial({ color: new THREE.Color(it.color).getHSL({}).l > 0.5 ? 0x7b736a : 0xe8e2d6, roughness: 0.35 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xa8957a, roughness: 0.3, metalness: 0.8 }), cord: fabricMaterial('#f2efe8', 'rib')
    };
    const add = (g, m) => { if (!ghost || m === body) mk(g, m); else g.dispose(); };
    // with a photo, every panel of the garment carries it (front, back, sleeves); collars, pockets and
    // other small details take the photo's average colour
    const photoOn = it.photo && !ghost && !heat;
    const plain = photoOn ? fabricMaterial(it.color, kind) : body;
    if (photoOn) mats.body = plain;
    const printed = [];
    const addP = (g, part = 'panel', extra = {}) => { printed.push({ g, part, ...extra }); add(g, body); };
    if (it.type === 'pants' || it.type === 'shorts' || it.type === 'skirt') {
      const B = it.type === 'skirt' ? buildSkirt(ba, it.size) : buildBottom(ba, it.size, it.type, built, { shoes });
      const colorFn = heat && it.role === 'main' ? heat.bottom(ba, B) : null;
      addP(shellMesh(B.pelvis, B.pcols, { lipLo: B.type === 'skirt' ? 0.45 : 0, color: colorFn ? (s, i) => colorFn(B.pelvis, s, i) : null }));
      for (const l of B.legs) addP(shellMesh(l, i => [0, l.hemS(i)], { lipLo: 0, lipHi: 0.5, color: colorFn ? (s, i) => colorFn(l, s, i) : null }));
      if (photoOn) mapPhoto(it.photo, printed);
      if (!ghost && !heat) bottomDetails(ba, B, add, mats);
      if (!ghost) { built.pelvis = B.pelvis; built.pelvisCols = (i, s) => { const c = B.pcols(i); return s >= c[0] && s <= c[1]; }; built.legs = B.legs; shells.push({ sh: B.pelvis, idx: 'pelvis' }, ...B.legs.map((l, k) => ({ sh: l, idx: 'leg' + k }))); }
    } else {
      const T = buildTop(ba, it.size, it.type, built, { open: it.open, lapel: it.lapel });
      const colorFn = heat && it.role === 'main' ? heat.top(ba, T) : null;
      addP(shellMesh(T.torso, T.cols, { lipLo: 0.45, color: colorFn ? (s, i) => colorFn(T.torso, s, i) : null }));
      for (const sl of T.sleeves) {
        const g = shellMesh(sl, i => [sl.capS(i), sl.sEnd], { lipLo: 0, lipHi: 0.45, color: colorFn ? (s, i) => colorFn(sl, s, i) : null });
        // which photo sleeve: the one on the same side as seen from the front (x < 0 is the viewer's left)
        if (photoOn) addP(g, 'sleeve', { sh: sl, side: sl.axis.at(sl.sEnd * 0.5).c[0] < 0 ? 0 : 1 }); else add(g, plain);
      }
      if (photoOn) mapPhoto(it.photo, printed);
      if (!ghost && !heat) topDetails(ba, T, add, mats);
      if (!ghost) { built.torso = T.torso; built.torsoCols = (i, s) => { const c = T.cols(i); return c && s >= c[0] && s <= c[1]; }; built.sleeves = T.sleeves; shells.push({ sh: T.torso, idx: 'top', T }, ...T.sleeves.map((s, k) => ({ sh: s, idx: 'arm' + k }))); }
    }
  }
  let lift = 0;
  if (shoes) {
    const mats = { shoe: fabricMaterial(shoeColor, 'weave'), sole: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.7 }), lace: new THREE.MeshStandardMaterial({ color: new THREE.Color(shoeColor).getHSL({}).l > 0.6 ? 0xffffff : 0xdedad2, roughness: 0.8, side: THREE.DoubleSide }) };
    lift = buildShoes(ba, shoeColor, mk, mats) * CM;
  }
  // head and hair
  const hd = headGeometries(ba, hair);
  return { group, shells, lift, head: hd, dispose() { for (const g of disposables) g.dispose(); } };
}

// Pull the skin inside every garment (and hide the MakeHuman face): returns { geo } for the body.
export function bodyGeometry(ba, baseGeo, shells, shoes) {
  const X = ba.X, n = ba.n, pos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) pos[i] = X[i];
  const G = ba.groups;
  const Jy = min(...ba.fit.sk.arms.map(a => a.J[1]));
  const inTop = i => X[i * 3 + 1] > Jy - 1 || (X[i * 3 + 1] > ba.armpit + 1 && abs(X[i * 3]) < ba.m.shoulder / 2 - 2.5);
  const sets = { top: [...G.torso, ...G.arm[0].filter(inTop), ...G.arm[1].filter(inTop), ...G.leg[0], ...G.leg[1]], pelvis: [...G.torso, ...G.leg[0], ...G.leg[1]], arm0: G.arm[0], arm1: G.arm[1], leg0: [...G.leg[0], ...G.foot[0]], leg1: [...G.leg[1], ...G.foot[1]] };
  for (const { sh, idx, T } of shells) {
    for (const i of sets[idx] || []) {
      const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      const u = sh.under(p, 0.35); if (!u || u.rr <= u.g) continue;
      if (T) { const fi = ((atan2(u.q.b, u.q.a) / TAU) % 1 + 1) % 1 * NA, c = T.cols(Math.round(fi) % NA); if (!c || u.q.s < c[0] - 0.5 || u.q.s > c[1] + 0.5) continue; }
      const k = max(u.g, 0.5) / u.rr, f = sh.axis.at(u.q.s);
      const a = u.q.a * k, b = u.q.b * k;
      pos[i * 3] = f.c[0] + f.E1[0] * a + f.E2[0] * b + f.T[0] * (u.q.s - clamp(u.q.s, -1e9, 1e9));
      pos[i * 3 + 1] = f.c[1] + f.E1[1] * a + f.E2[1] * b;
      pos[i * 3 + 2] = f.c[2] + f.E1[2] * a + f.E2[2] * b;
    }
  }
  if (shoes) for (const k of [0, 1]) for (const i of [...G.foot[k], ...G.leg[k]]) if (pos[i * 3 + 1] < 9) { pos[i * 3] = pos[i * 3] * 0.97 + ba.fit.sk.legs[k].A[0] * 0.03; }
  // the mannequin head replaces the face: drop triangles above the jaw line
  const cut = ba._head?.cutY ?? 1e9;
  const src = baseGeo.index.array, keep = [];
  for (let t = 0; t < src.length; t += 3) { const a = src[t], b = src[t + 1], c = src[t + 2]; if (X[a * 3 + 1] > cut && X[b * 3 + 1] > cut && X[c * 3 + 1] > cut) continue; keep.push(a, b, c); }
  const g = new THREE.BufferGeometry();
  for (let i = 0; i < n * 3; i++) pos[i] *= CM;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(keep); g.computeVertexNormals();
  return g;
}

// heat map colouring: ease (cm of circumference) between cloth and skin
export function heatColors(easeToColor) {
  const col = (sh, s, i) => {
    const f = clamp((s - sh.s0) / DS, 0, sh.ns - 1), j = Math.round(f), g = sh.G[j * NA + i], m = sh.Gmin[j * NA + i] - GAP * 0.6;
    return easeToColor((g - m - GAP) * TAU);
  };
  return { top: () => col, bottom: () => col };
}
