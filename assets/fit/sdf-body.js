// LABEL ATLAS — smooth mannequin and garments as signed distance fields (cm, y up, +z = front).
// The body is a sculpted blend of anatomical parts driven by the user's measurements, so a
// 178 cm body is really 178 cm tall with matching proportions. Garments are volumes wrapped
// around those parts from the size chart, then meshed with surface nets.
// No DOM / three.js dependency: meshes come back as typed arrays.

// ---------------------------------------------------------------- math helpers
const { sqrt, max, min, abs, PI, sin, cos } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const norm3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const add3 = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Ramanujan ellipse circumference per unit semi-major axis, for minor/major ratio r.
export const ellipseK = r => PI * (3 * (1 + r) - sqrt((3 + r) * (1 + 3 * r)));
// A body cross-section is two half ellipses: shallow at the back, deeper at the front (or the other way at the hips).
function ringFromC(C, rf, rb) { const a = C / (0.5 * (ellipseK(rf) + ellipseK(rb))); return { a, bf: a * rf, bb: a * rb }; }
const ringC = r => 0.5 * r.a * (ellipseK(r.bf / r.a) + ellipseK(r.bb / r.a));

// iq's ellipse/ellipsoid approximations (good near the surface, which is all surface nets needs)
function dEllipse2(x, z, a, b) {
  const k0 = sqrt((x / a) ** 2 + (z / b) ** 2), k1 = sqrt((x / (a * a)) ** 2 + (z / (b * b)) ** 2);
  return k1 < 1e-9 ? -min(a, b) : k0 * (k0 - 1) / k1;
}
function ellipsoid(c, r, frame) {
  // frame: optional [u, v, w] unit axes; r = radii along them
  const [rx, ry, rz] = r;
  const pad = max(rx, ry, rz);
  const f = frame || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const d = (x, y, z) => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    const u = px * f[0][0] + py * f[0][1] + pz * f[0][2], v = px * f[1][0] + py * f[1][1] + pz * f[1][2], w = px * f[2][0] + py * f[2][1] + pz * f[2][2];
    const k0 = sqrt((u / rx) ** 2 + (v / ry) ** 2 + (w / rz) ** 2), k1 = sqrt((u / (rx * rx)) ** 2 + (v / (ry * ry)) ** 2 + (w / (rz * rz)) ** 2);
    return k1 < 1e-9 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1;
  };
  return part(d, [c[0] - pad, c[1] - pad, c[2] - pad], [c[0] + pad, c[1] + pad, c[2] + pad]);
}
// exact round cone between a (radius r1) and b (radius r2)
function roundCone(a, b, r1, r2) {
  const ba = sub3(b, a), l2 = dot3(ba, ba), rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const d = (x, y, z) => {
    const pax = x - a[0], pay = y - a[1], paz = z - a[2];
    const yy = pax * ba[0] + pay * ba[1] + paz * ba[2], zz = yy - l2;
    const qx = pax * l2 - ba[0] * yy, qy = pay * l2 - ba[1] * yy, qz = paz * l2 - ba[2] * yy;
    const x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(zz) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(yy) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
    return (sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
  };
  const R = max(r1, r2);
  return part(d, [min(a[0], b[0]) - R, min(a[1], b[1]) - R, min(a[2], b[2]) - R], [max(a[0], b[0]) + R, max(a[1], b[1]) + R, max(a[2], b[2]) + R]);
}
// A tube swept along a polyline [{p, r}] with a smoothly varying radius. Unlike a chain of
// cones blended together, the joints do not bulge.
function sweep(pts) {
  const segs = [];
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i].p, b = pts[i + 1].p, ab = sub3(b, a), l = Math.hypot(ab[0], ab[1], ab[2]) || 1e-6;
    segs.push({ a, ab, l, il2: 1 / (l * l), s0: acc }); acc += l;
  }
  const S = pts.map((p, i) => (i < segs.length ? segs[i].s0 : acc)), R = pts.map(p => p.r), n = pts.length;
  const tang = i => (i === 0 ? (R[1] - R[0]) / max(S[1] - S[0], 1e-6) : i === n - 1 ? (R[n - 1] - R[n - 2]) / max(S[n - 1] - S[n - 2], 1e-6) : (R[i + 1] - R[i - 1]) / max(S[i + 1] - S[i - 1], 1e-6));
  const radius = sv => { // cubic Hermite through the radii (Catmull-Rom tangents)
    if (sv <= 0) return R[0]; if (sv >= acc) return R[n - 1];
    let i = 0; while (i < n - 2 && sv > S[i + 1]) i++;
    const h = max(S[i + 1] - S[i], 1e-6), t = (sv - S[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * R[i] + (t3 - 2 * t2 + t) * h * tang(i) + (-2 * t3 + 3 * t2) * R[i + 1] + (t3 - t2) * h * tang(i + 1);
  };
  const d = (x, y, z) => {
    let best = 1e9, bs = 0;
    for (const g of segs) {
      const px = x - g.a[0], py = y - g.a[1], pz = z - g.a[2];
      const t = clamp((px * g.ab[0] + py * g.ab[1] + pz * g.ab[2]) * g.il2, 0, 1);
      const qx = px - g.ab[0] * t, qy = py - g.ab[1] * t, qz = pz - g.ab[2] * t, dd = qx * qx + qy * qy + qz * qz;
      if (dd < best) { best = dd; bs = g.s0 + t * g.l; }
    }
    return sqrt(best) - radius(bs);
  };
  const R0 = max(...R);
  return part(d, [0, 1, 2].map(i => min(...pts.map(p => p.p[i])) - R0), [0, 1, 2].map(i => max(...pts.map(p => p.p[i])) + R0));
}
// a chain of round cones through points [{p, r}]
function chain(pts, k = 0) {
  const cones = [];
  for (let i = 0; i < pts.length - 1; i++) cones.push(roundCone(pts[i].p, pts[i + 1].p, pts[i].r, pts[i + 1].r));
  return union(cones, k);
}
function part(d, lo, hi) { return { d, lo, hi }; }
// lower bound of the distance to a box: lets unions skip parts that are far away
function boxDist(p, x, y, z) {
  const dx = max(p.lo[0] - x, 0, x - p.hi[0]), dy = max(p.lo[1] - y, 0, y - p.hi[1]), dz = max(p.lo[2] - z, 0, z - p.hi[2]);
  return sqrt(dx * dx + dy * dy + dz * dz);
}
function union(parts, k) {
  parts = parts.filter(Boolean);
  const lo = [0, 1, 2].map(i => min(...parts.map(p => p.lo[i])) - k), hi = [0, 1, 2].map(i => max(...parts.map(p => p.hi[i])) + k);
  const n = parts.length;
  const d = (x, y, z) => {
    let best = 1e9;
    for (let i = 0; i < n; i++) {
      const p = parts[i];
      if (boxDist(p, x, y, z) > best + k) continue;
      const v = p.d(x, y, z);
      best = k > 0 ? smin(best, v, k) : (v < best ? v : best);
    }
    return best;
  };
  return part(d, lo, hi);
}
const offset = (p, r) => part((x, y, z) => p.d(x, y, z) - r, p.lo.map(v => v - r), p.hi.map(v => v + r));

// Distance to the skin of the fitted human mesh, sampled as a point cloud (grid lookup), minus r.
export function cloudPart(pts, r, cell = 1.6) {
  const n = pts.length / 3;
  if (!n) return null;
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { const v = pts[i * 3 + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; }
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  const head = new Int32Array(nx * ny * nz).fill(-1), next = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const c = (Math.floor((pts[i * 3 + 2] - lo[2]) / cell) * ny + Math.floor((pts[i * 3 + 1] - lo[1]) / cell)) * nx + Math.floor((pts[i * 3] - lo[0]) / cell);
    next[i] = head[c]; head[c] = i;
  }
  const far = cell * 1.5;
  const d = (x, y, z) => {
    const ix = Math.floor((x - lo[0]) / cell), iy = Math.floor((y - lo[1]) / cell), iz = Math.floor((z - lo[2]) / cell);
    let best = far * far;
    for (let k = max(0, iz - 1); k <= min(nz - 1, iz + 1); k++) for (let j = max(0, iy - 1); j <= min(ny - 1, iy + 1); j++) for (let i = max(0, ix - 1); i <= min(nx - 1, ix + 1); i++) {
      for (let q = head[(k * ny + j) * nx + i]; q >= 0; q = next[q]) {
        const dx = pts[q * 3] - x, dy = pts[q * 3 + 1] - y, dz = pts[q * 3 + 2] - z, dd = dx * dx + dy * dy + dz * dz;
        if (dd < best) best = dd;
      }
    }
    return sqrt(best) - r;
  };
  return part(d, [lo[0] - r, lo[1] - r, lo[2] - r], [hi[0] + r, hi[1] + r, hi[2] + r]);
}
const SKIN = 1.2; // garments stay this far outside the (densely sampled) skin

// ---------------------------------------------------------------- body
// Landmark heights as fractions of stature (anthropometric averages); the inseam moves the crotch.
export function bodyLandmarks(m) {
  const H = m.height, crotch = m.inseam + 2;
  return {
    H, crotch, hip: crotch + H * 0.06, waist: H * 0.615, lowChest: H * 0.68, chest: H * 0.73, armpit: H * 0.752,
    shoulder: H * 0.815, shoulderTop: H * 0.828, hps: H * 0.838, neck: H * 0.86, head: H * 0.935, knee: H * 0.27, ankle: H * 0.043
  };
}

// Cross-section table of the torso, sampled every 0.5 cm, as {a, bf, bb, zc}.
function torsoTable(m, sex) {
  const L = bodyLandmarks(m), f = sex === 'f', H = m.height;
  const neckR = m.neck / (2 * PI);
  const hip = ringFromC(m.hip, 0.6, f ? 0.8 : 0.74);
  const chest = ringFromC(m.chest, f ? 0.74 : 0.7, 0.62);
  const keys = [
    { y: L.crotch - 3, a: hip.a * 0.36, bf: hip.bf * 0.34, bb: hip.bb * 0.4, zc: -1.6 },
    { y: L.crotch + 0.5, ...ringFromC(m.hip * 0.8, 0.6, 0.72), zc: -1.9 },
    { y: L.crotch + 4.5, ...ringFromC(m.hip * 0.95, 0.6, f ? 0.8 : 0.74), zc: -2.1 },
    { y: L.hip, ...hip, zc: -2 },
    { y: (L.hip + L.waist) / 2, ...ringFromC((m.hip + m.waist) / 2, 0.64, 0.7), zc: -1 },
    { y: L.waist, ...ringFromC(m.waist, f ? 0.62 : 0.7, f ? 0.58 : 0.6), zc: 0 },
    { y: L.lowChest, ...ringFromC((m.waist + m.chest * 1.4) / 2.4, 0.68, 0.62), zc: 0.4 },
    { y: L.chest, ...chest, zc: 0.6 },
    { y: L.armpit, ...ringFromC(m.chest * 0.97, 0.66, 0.64), zc: 0.2 },
    { y: H * 0.785, a: chest.a * 0.98, bf: chest.bf * 0.86, bb: chest.bb * 0.98, zc: -0.4 },
    { y: L.shoulder, a: max(m.shoulder / 2 - 4.6, chest.a * 0.9), bf: chest.bf * 0.68, bb: chest.bb * 0.86, zc: -1 },
    { y: H * 0.828, a: m.shoulder / 2 - 8.8, bf: chest.bf * 0.52, bb: chest.bb * 0.68, zc: -1.4 },
    { y: L.hps, a: neckR * 1.5, bf: neckR * 1.12, bb: neckR * 1.25, zc: -1.5 },
    { y: L.hps + 2.2, a: neckR * 0.92, bf: neckR * 0.9, bb: neckR * 0.9, zc: -1.5 }
  ];
  return sampleKeys(keys, 2);
}
// Catmull-Rom through key rings, sampled every 0.5 cm
function sampleKeys(keys, smooth = 0) {
  const y0 = keys[0].y, y1 = keys[keys.length - 1].y, step = 0.5;
  const n = Math.ceil((y1 - y0) / step) + 1;
  const A = new Float32Array(n), BF = new Float32Array(n), BB = new Float32Array(n), ZC = new Float32Array(n);
  const get = i => keys[clamp(i, 0, keys.length - 1)];
  const cr = (p0, p1, p2, p3, t) => 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  let seg = 0;
  for (let i = 0; i < n; i++) {
    const y = min(y0 + i * step, y1);
    while (seg < keys.length - 2 && y > keys[seg + 1].y) seg++;
    const k0 = get(seg - 1), k1 = get(seg), k2 = get(seg + 1), k3 = get(seg + 2);
    const t = clamp((y - k1.y) / max(k2.y - k1.y, 1e-6), 0, 1);
    // monotone-ish: clamp the spline between neighbours to avoid bulges
    const f = key => { const v = cr(k0[key], k1[key], k2[key], k3[key], t); const lo = min(k1[key], k2[key]) - 0.6, hi = max(k1[key], k2[key]) + 0.6; return clamp(v, lo, hi); };
    A[i] = max(f('a'), 0.3); BF[i] = max(f('bf'), 0.3); BB[i] = max(f('bb'), 0.3); ZC[i] = f('zc');
  }
  if (smooth > 0) for (const arr of [A, BF, BB, ZC]) blur(arr, Math.round(smooth / step));
  return { y0, y1, step, A, BF, BB, ZC, n };
}
function blur(arr, w) { // two passes of a box filter ≈ gaussian
  for (let pass = 0; pass < 2; pass++) {
    const src = Float32Array.from(arr);
    for (let i = 0; i < arr.length; i++) { let sum = 0, c = 0; for (let j = max(0, i - w); j <= min(arr.length - 1, i + w); j++) { sum += src[j]; c++; } arr[i] = sum / c; }
  }
}
function tableAt(T, y) {
  const fi = clamp((y - T.y0) / T.step, 0, T.n - 1), i = Math.floor(fi), j = min(i + 1, T.n - 1), t = fi - i;
  return { a: T.A[i] + (T.A[j] - T.A[i]) * t, bf: T.BF[i] + (T.BF[j] - T.BF[i]) * t, bb: T.BB[i] + (T.BB[j] - T.BB[i]) * t, zc: T.ZC[i] + (T.ZC[j] - T.ZC[i]) * t };
}
// distance to a stack of cross-sections between T.y0 and T.y1
function stackPart(T, xMax, zMin, zMax) {
  const d = (x, y, z) => {
    const r = tableAt(T, y), zz = z - r.zc;
    const d2 = dEllipse2(x, zz, r.a, zz > 0 ? r.bf : r.bb);
    const dy = max(T.y0 - y, y - T.y1);
    return dy > 0 ? (d2 > 0 ? sqrt(d2 * d2 + dy * dy) : dy) : max(d2, dy);
  };
  return part(d, [-xMax, T.y0, zMin], [xMax, T.y1, zMax]);
}
function tableBounds(T) {
  let xm = 0, zlo = 0, zhi = 0;
  for (let i = 0; i < T.n; i++) { xm = max(xm, T.A[i]); zlo = min(zlo, T.ZC[i] - T.BB[i]); zhi = max(zhi, T.ZC[i] + T.BF[i]); }
  return [xm + 0.5, zlo - 0.5, zhi + 0.5];
}

// Skeleton points shared by the body and the garments.
export function skeleton(m) {
  const L = bodyLandmarks(m), s = m.height / 172;
  const hipRing = ringFromC(m.hip, 0.6, 0.8);
  const arms = [-1, 1].map(side => {
    const J = [side * (m.shoulder / 2 - 3.6), L.shoulder - 3.2, -0.9];
    const ua = 14 * PI / 180, fa = 11 * PI / 180, fwd = 9 * PI / 180;
    const up = m.arm * 0.53, lo = m.arm * 0.47;
    const dU = [side * sin(ua), -cos(ua), 0];
    const E = add3(J, dU, up);
    const dF = norm3([side * sin(fa), -cos(fa) * cos(fwd), sin(fwd)]);
    const W = add3(E, dF, lo);
    return { side, J, E, W, dU, dF, up, lo, len: up + lo };
  });
  const legs = [-1, 1].map(side => {
    const Jh = [side * hipRing.a * 0.5, L.crotch + 8, -1.8];
    const K = [side * hipRing.a * 0.33, L.knee, 0.4];
    const A = [side * hipRing.a * 0.36, L.ankle + 2.5 * s, -1.6];
    return { side, Jh, K, A };
  });
  return { L, s, arms, legs, hipRing };
}
export function armPoint(arm, u) { // u = cm along the arm from the shoulder joint
  return u <= arm.up ? add3(arm.J, arm.dU, u) : add3(arm.E, arm.dF, min(u - arm.up, arm.lo + 25));
}
export function armCircAt(m, u) { // circumference of the arm u cm below the joint (matches the sculpted arm)
  const b = m.chest * 0.31, t = clamp(u / m.arm, 0, 1);
  const pts = [[0, b * 1.12], [0.2, b * 0.98], [0.53, b * 0.8], [0.68, b * 0.86], [1, b * 0.58]];
  for (let i = 0; i < pts.length - 1; i++) if (t <= pts[i + 1][0]) { const [t0, c0] = pts[i], [t1, c1] = pts[i + 1]; return c0 + (c1 - c0) * (t - t0) / (t1 - t0); }
  return pts[pts.length - 1][1];
}
export function legCircAt(m, y) { // circumference of one leg at height y
  const L = bodyLandmarks(m), H = m.height;
  const thigh = m.hip * 0.6, knee = H * 0.212, calf = H * 0.218, ankle = H * 0.128;
  const calfY = L.knee - 0.28 * (L.knee - L.ankle);
  const pts = [[L.crotch, thigh], [L.crotch - 0.3 * (L.crotch - L.knee), thigh * 0.93], [L.knee + 4, knee * 1.02], [L.knee, knee], [calfY, calf], [L.ankle, ankle], [0, ankle]];
  if (y >= pts[0][0]) return thigh;
  for (let i = 0; i < pts.length - 1; i++) if (y >= pts[i + 1][0]) { const [y0, c0] = pts[i], [y1, c1] = pts[i + 1]; return c0 + (c1 - c0) * (y0 - y) / max(y0 - y1, 1e-6); }
  return ankle;
}

export function buildBodySDF(mIn, sex = 'm', proxy = null) {
  if (proxy) return bodyFromProxy(mIn, sex, proxy);
  const m = mIn, f = sex === 'f';
  const { L, s, arms, legs } = skeleton(m);
  const H = m.height, neckR = m.neck / (2 * PI);
  const T = torsoTable(m, sex);
  const [txm, tzlo, tzhi] = tableBounds(T);
  const chestRing = ringFromC(m.chest, f ? 0.74 : 0.7, 0.62);
  const hip = ringFromC(m.hip, 0.6, f ? 0.84 : 0.8);
  const bulk = sqrt(m.chest / 92);

  // torso + glutes + chest
  const torsoParts = [stackPart(T, txm, tzlo, tzhi)];
  for (const side of [-1, 1]) {
    if (f) torsoParts.push(ellipsoid([side * chestRing.a * 0.38, L.chest - 1.2, 0.6 + chestRing.bf * 0.55], [m.chest * 0.058, m.chest * 0.052, m.chest * 0.05]));
    else torsoParts.push(ellipsoid([side * chestRing.a * 0.42, L.chest + 2.6, 0.6 + chestRing.bf * 0.62], [m.chest * 0.075, m.chest * 0.04, m.chest * 0.026]));
  }
  const torso = union(torsoParts, 3);

  // neck + head (head size follows stature)
  const headC = [0, H - 11.4 * s, 0.4];
  const head = union([
    ellipsoid(headC, [7.6 * s, 11 * s, 9.7 * s]),
    ellipsoid([0, H - 18.2 * s, 2.6 * s], [5.5 * s, 4.6 * s, 6.1 * s]),
    ellipsoid([0, H - 12.8 * s, 9.5 * s], [1.05 * s, 2.3 * s, 1.5 * s]),
    ellipsoid([-7.5 * s, H - 12.2 * s, -0.4 * s], [1.1 * s, 3 * s, 2 * s]),
    ellipsoid([7.5 * s, H - 12.2 * s, -0.4 * s], [1.1 * s, 3 * s, 2 * s])
  ], 2);
  const neck = roundCone([0, L.hps - 2, -1.6], [0, H - 17.5 * s, -0.8], neckR, neckR * 0.95);

  // arms: deltoid, upper arm, forearm, hand
  const armParts = arms.map(a => {
    const bic = (m.chest * 0.31) / (2 * PI);
    const delt = ellipsoid([a.side * (m.shoulder / 2 - 3.4), L.shoulder - 4.6, -0.8], [4.1 * bulk, 5.3 * bulk, 4.8 * bulk]);
    const limbTube = sweep([{ p: a.J, r: bic * 1.08 }, { p: add3(a.J, a.dU, a.up * 0.45), r: bic * 1.0 }, { p: a.E, r: bic * 0.76 }, { p: add3(a.E, a.dF, a.lo * 0.25), r: bic * 0.84 }, { p: a.W, r: bic * 0.56 }]);
    const u = a.dF, v = norm3(cross3(u, [a.side, 0, 0])), w = norm3(cross3(u, v));
    const hand = ellipsoid(add3(a.W, a.dF, 7.6 * s), [8 * s, 4 * s, 1.7 * s], [u, v, w]);
    const thumb = ellipsoid(add3(add3(a.W, a.dF, 4.2 * s), v, 3.6 * s), [3.6 * s, 1.2 * s, 1.3 * s], [norm3(add3(u, v, 0.5)), v, w]);
    return { delt, limb: union([limbTube, union([hand, thumb], 1.2)], 2), all: null };
  });
  armParts.forEach(p => { p.all = union([p.delt, p.limb], 3.5); });

  // legs: thigh, quad, knee, calf, foot. A thin cleft between the thighs keeps them two legs.
  const footLen = H * 0.152;
  const legParts = legs.map(l => {
    const thighR = (m.hip * 0.6) / (2 * PI), kneeR = (H * 0.212) / (2 * PI), calfR = (H * 0.218) / (2 * PI), ankleR = (H * 0.128) / (2 * PI);
    const calfP = [l.K[0] * 1.02, l.K[1] - 0.28 * (l.K[1] - l.A[1]), -1.7];
    const limb = sweep([{ p: l.Jh, r: thighR * 1.1 }, { p: add3(lerp3(l.Jh, l.K, 0.42), [0, 0, 0.6]), r: thighR * 0.92 }, { p: add3(l.K, [0, 3, 0.2]), r: kneeR * 1.0 }, { p: l.K, r: kneeR * 0.95 }, { p: calfP, r: calfR * 0.98 }, { p: l.A, r: ankleR }]);
    const knee = ellipsoid(add3(l.K, [0, 0, 0.7]), [kneeR * 0.92, kneeR * 1.1, kneeR * 0.9]);
    const heel = [l.A[0], 3.6 * s, l.A[2] - 2.4 * s], ball = [l.A[0] + l.side * 1.2 * s, 2.7 * s, l.A[2] + footLen * 0.6];
    const footRaw = union([
      roundCone(heel, ball, 3.4 * s, 3.9 * s),
      ellipsoid([l.A[0] + l.side * 1.6 * s, 2.3 * s, l.A[2] + footLen * 0.8], [4 * s, 2.3 * s, 4.6 * s]),
      roundCone(l.A, heel, ankleR, 3.2 * s)
    ], 2.2);
    const foot = part((x, y, z) => max(footRaw.d(x, y, z), -y), footRaw.lo, footRaw.hi);
    const legOnly = union([limb, knee], 2);
    const cleft = (x, y, z, d) => (y < L.crotch + 1 ? smax(d, -l.side * x + 0.25, 1.2) : d);
    const leg = part((x, y, z) => cleft(x, y, z, legOnly.d(x, y, z)), legOnly.lo, legOnly.hi);
    return { leg, foot, all: union([leg, foot], 2.2) };
  });

  const core = union([torso, neck, head], 3.4);
  const upperBody = union([core, ...armParts.map(a => a.delt)], 4);
  const withArms = union([upperBody, ...armParts.map(a => a.limb)], 1.4);
  const bothLegs = union(legParts.map(l => l.all), 0);
  const body = union([withArms, bothLegs], 4.5);
  const hips = union([torso, union(legParts.map(l => l.leg), 0)], 4.5);
  return { sdf: body, hips, torso, armParts, legParts, T, L, arms, legs, s, m, sex };
}

// ---------------------------------------------------------------- garments
// Garment volumes. Each returns { sdf, ease(x,y,z) } where ease is the circumference
// difference (garment − body, cm) used for the heat map.
const GAP = 0.55; // fabric never sits closer than this to the skin

// Tops: body rings scaled to the garment circumference below the armpit, a shoulder cap
// that follows the body, and sleeves that hang from the top of the arm.
export function topSDF(B, g, under = null) {
  const { m, L, arms } = B;
  const hemY = max(L.hps - g.length, 3);
  const Cchest = g.chest * 2, Chem = (g.hem || g.chest) * 2;
  const dropSh = max(0, (g.shoulder - m.shoulder) / 2);       // dropped-shoulder seam (cm down the arm)
  const keys = [];
  const yTop = L.hps + 1.2;
  const ys = [];
  for (let y = hemY - 1; y < L.armpit; y += 3) ys.push(y);
  ys.push(L.armpit, (L.armpit + L.shoulder) / 2, L.shoulder, L.shoulderTop, L.hps, yTop);
  const Cg = y => { if (y > L.chest) return Cchest; const t = clamp((L.chest - y) / max(L.chest - hemY, 1), 0, 1); return Cchest + (Chem - Cchest) * t; };
  // soft vertical folds where a loose body hangs from the chest
  const chestAx = tableAt(B.T, L.chest);
  const foldTop = (x, y, z) => {
    const loose = clamp((Cg(y) - ringC(tableAt(B.T, clamp(y, B.T.y0, B.T.y1)))) / 30, 0, 1);
    if (loose <= 0.02) return 0;
    const t = clamp((L.chest - y) / max(L.chest - hemY, 1), 0, 1);
    const th = Math.atan2(z - chestAx.zc, x);
    return 0.42 * loose * t * sin(th * 9 + 0.7) * (0.6 + 0.4 * sin(th * 4 + 1.3));
  };
  const easeY = [];
  for (const y of ys) {
    const b = tableAt(B.T, clamp(y, B.T.y0, B.T.y1));
    const Cb = ringC(b);
    if (y <= L.armpit) {
      const C = max(Cg(y), Cb + 2 * PI * GAP * 0.9);
      // a loose garment hangs: below the chest the back no longer follows the waist inward
      const chestB = tableAt(B.T, L.chest);
      const k = C / Cb;
      const hang = clamp((Cg(y) - Cb) / 30, 0, 1);
      keys.push({ y, a: b.a * k, bf: max(b.bf * k, chestB.bf * (1 + (k - 1) * 0.4) * hang + b.bf * k * (1 - hang)), bb: b.bb * k, zc: b.zc });
      easeY.push([y, Cg(y) - Cb]);
    } else {
      const extra = y >= L.shoulder ? 0 : (y - L.armpit) / (L.shoulder - L.armpit);
      const wide = y <= L.shoulder ? dropSh * 0.55 * (1 - extra * 0.3) : 0;
      keys.push({ y, a: b.a + GAP + 0.3 + wide, bf: b.bf + GAP + 0.4, bb: b.bb + GAP + 0.4, zc: b.zc });
      easeY.push([y, (g.shoulder - m.shoulder) * 2]);
    }
  }
  const TT = sampleKeys(keys, 3);
  const [xm, zlo, zhi] = tableBounds(TT);
  const torso = stackPart(TT, xm, zlo, zhi);
  const shoulders = arms.map((a, i) => offset(B.armParts[i].delt, GAP + 0.3));
  const torsoBody = offset(B.torso, GAP);
  const pieces = [torso, torsoBody, ...shoulders];
  if (under) pieces.push(offset(under, 0.45));
  let tor = union(pieces, 0.5);
  if (B.star) { // real body outline available: follow it, and let loose cloth fall from the chest
    const st = starTopTorso(B, { hemY, yTop, Cg, dropSh });
    tor = under ? union([st.part, offset(under, 0.45)], 0.5) : st.part;
    easeY.length = 0; easeY.push(...st.ease);
  }

  // sleeves
  const neckZ = tableAt(B.T, L.hps).zc, neckHole = m.neck / (2 * PI) * 1.18 + 1.6; // crew-neck opening
  const sleeveLen = g.sleeve + dropSh - 2.5;               // along the arm from the joint (the joint sits ~2.5 cm below the shoulder point)
  const Cbic = g.sleeveWidth * 2, Ccuff = (g.cuff || g.sleeveWidth * 0.62) * 2;
  const sleeves = arms.map((a, i) => {
    const pts = [];
    const n = max(3, Math.round(sleeveLen / 8));
    for (let j = 0; j <= n; j++) {
      const u = -2 + (sleeveLen + 3) * (j / n);
      const Ca = armCircAt(m, max(u, 0));
      const t = clamp((u - dropSh) / max(g.sleeve, 1), 0, 1);
      let Cs = Cbic + (Ccuff - Cbic) * t;
      if (u < dropSh + 4) Cs = max(Cs, Cbic * 1.08);
      const r = max(Cs, Ca + 2 * PI * GAP) / (2 * PI), ra = Ca / (2 * PI);
      const c = armPoint(a, max(u, 0));
      c[1] -= max(0, r - ra) * 0.8;                       // loose sleeves hang from the top of the arm
      pts.push({ p: c, r });
    }
    const tube = sweep(pts);
    const armBody = offset(B.armParts[i].limb, GAP);
    const solid = union([tube, armBody], 0.35);
    // cut perpendicular to the arm at the cuff
    const cutP = armPoint(a, sleeveLen), cutN = sleeveLen <= a.up ? a.dU : a.dF;
    const d = (x, y, z) => smax(solid.d(x, y, z), (x - cutP[0]) * cutN[0] + (y - cutP[1]) * cutN[1] + (z - cutP[2]) * cutN[2], 0.8);
    return { a, part: part(d, solid.lo, solid.hi), tube, sleeveLen };
  });

  const easeSleeve = (a, u) => (Cbic + (Ccuff - Cbic) * clamp((u - dropSh) / max(g.sleeve, 1), 0, 1)) - armCircAt(m, max(u, 0));
  const lo = [min(tor.lo[0], ...sleeves.map(s => s.part.lo[0])), hemY - 1, min(tor.lo[2], ...sleeves.map(s => s.part.lo[2]))];
  const hi = [max(tor.hi[0], ...sleeves.map(s => s.part.hi[0])), yTop + 1, max(tor.hi[2], ...sleeves.map(s => s.part.hi[2]))];
  lo[1] = min(lo[1], ...sleeves.map(s => s.part.lo[1]));
  const d = (x, y, z) => {
    const shirtCurve = g.type === 'shirt' ? 1.25 * Math.min(1,Math.abs(x)/(m.chest*.16))**2 + .55*Math.tanh(z/5) : 0;
    let dt = smax(tor.d(x, y, z), hemY + shirtCurve - y, 0.55);
    if (y > L.shoulder - 3) { const zz = z - neckZ; dt = smax(dt, neckHole - sqrt(x * x + zz * zz * 1.15), 1.2); }
    dt = max(dt, y - yTop);
    if (y < L.chest && y > hemY - 2) dt += foldTop(x, y, z);
    let best = dt;
    for (const s of sleeves) if (boxDist(s.part, x, y, z) < best + 1.5) best = smin(best, s.part.d(x, y, z), 1.5);
    return best;
  };
  const ease = (x, y, z) => {
    // nearest region decides which ease applies
    let bestS = null, bestD = tor.d(x, y, z);
    for (const s of sleeves) { const v = s.tube.d(x, y, z); if (v < bestD - 0.5) { bestD = v; bestS = s; } }
    if (bestS) { const a = bestS.a; const u = clamp(projU(a, [x, y, z]), 0, bestS.sleeveLen); return easeSleeve(a, u); }
    return interp(easeY, y);
  };
  // which skin the garment covers (used to tuck stray body vertices under the fabric)
  const covers = (x, y, z) => {
    if (y < hemY + 0.8 || y > yTop) return false;
    for (const s of sleeves) if (s.tube.d(x, y, z) < tor.d(x, y, z) - 0.5) return projU(s.a, [x, y, z]) < s.sleeveLen - 0.8;
    return !(y > L.shoulder - 3 && sqrt(x * x + (z - neckZ) ** 2 * 1.15) < neckHole + 0.5);
  };
  return { sdf: part(d, lo, hi), ease, hemY, covers };
}
function projU(a, p) { // arc length of the closest point on the arm polyline
  const t1 = clamp(dot3(sub3(p, a.J), a.dU), 0, a.up), p1 = add3(a.J, a.dU, t1);
  const t2 = clamp(dot3(sub3(p, a.E), a.dF), 0, a.lo + 25), p2 = add3(a.E, a.dF, t2);
  const d1 = Math.hypot(...sub3(p, p1)), d2 = Math.hypot(...sub3(p, p2));
  return d1 <= d2 ? t1 : a.up + t2;
}
function interp(tab, y) { // tab sorted by y ascending
  if (y <= tab[0][0]) return tab[0][1];
  for (let i = 0; i < tab.length - 1; i++) if (y <= tab[i + 1][0]) { const [y0, v0] = tab[i], [y1, v1] = tab[i + 1]; return v0 + (v1 - v0) * (y - y0) / max(y1 - y0, 1e-6); }
  return tab[tab.length - 1][1];
}

// Trousers / shorts: a seat built from the hip and waist measurements, two legs that hang
// straight from the thigh (wide legs do not follow the calf inward), a waistband and an inseam cleft.
export function bottomSDF(B, g) {
  const { m, L, legs } = B;
  const waistY = min(L.crotch - 1.5 + g.rise * 0.86, L.waist + 1);
  const floorY = L.crotch - g.inseam;
  const restY = 3.6 * B.s;                                   // long trousers rest on the shoe here
  const hemY = max(floorY, restY);
  const stack = max(0, restY - floorY);                       // extra length that piles on the shoe
  // seat
  const keys = [], easeSeat = [];
  for (let y = L.crotch + 1.5; y <= waistY + 0.01; y += 2.5) {
    const yy = min(y, waistY);
    // below the fullest part of the hip the cloth hangs straight instead of following the body in
    const b = tableAt(B.T, max(yy, L.hip)), Cb = ringC(b);
    const t = clamp((yy - L.hip) / max(waistY - L.hip, 1), 0, 1);
    const Cg = yy >= L.hip ? g.hip * 2 + (g.waist * 2 - g.hip * 2) * t : g.hip * 2;
    const k = max(Cg, Cb + 2 * PI * 0.4) / Cb;
    const under = clamp((L.hip - yy) / max(L.hip - L.crotch, 1), 0, 1); // seat curves in under the glutes
    keys.push({ y: yy, a: b.a * k * (1 - 0.06 * under), bf: b.bf * k, bb: b.bb * k * (1 - 0.2 * under), zc: b.zc + 1.2 * under });
    easeSeat.push([yy, Cg - Cb]);
  }
  if (keys[keys.length - 1].y < waistY) { const b = tableAt(B.T, waistY); keys.push({ y: waistY, ...b }); }
  const TS = sampleKeys(keys, 2);
  const [xm, zlo, zhi] = tableBounds(TS);
  const seatStack = stackPart(TS, xm, zlo, zhi);
  const seatRaw = union([part((x, y, z) => smax(seatStack.d(x, y, z), L.crotch + 1.5 - y, 2), seatStack.lo, seatStack.hi), offset(B.hips, 0.45)], 0.4);
  let seat = part((x, y, z) => max(seatRaw.d(x, y, z), max(L.crotch - 2 - y, y - waistY)), seatRaw.lo, seatRaw.hi);
  let band = (() => { // waistband: a slightly proud ring at the top
    const r = tableAt(TS, waistY), y0 = waistY - 3.6;
    const d = (x, y, z) => { const rr = tableAt(TS, clamp(y, y0, waistY)); const zz = z - rr.zc; const d2 = dEllipse2(x, zz, rr.a + 0.35, (zz > 0 ? rr.bf : rr.bb) + 0.35); return max(d2, max(y0 - y, y - waistY)); };
    return part(d, [-r.a - 2, y0 - 1, -r.bb - 4], [r.a + 2, waistY + 1, r.bf + 4]);
  })();
  // legs
  let seatA = tableAt(TS, L.hip).a;
  if (B.star) { const sp = starSeat(B, g, waistY); seat = sp.seat; band = sp.band; seatA = sp.seatA; easeSeat.length = 0; easeSeat.push(...sp.ease); }
  const Cthigh = g.thigh * 2, Chem = g.hemWidth * 2;
  const kneeT = (L.crotch - L.knee) / max(L.crotch - floorY, 1);
  const legC = y => { // garment circumference along the leg
    const t = clamp((L.crotch - y) / max(L.crotch - floorY, 1), 0, 1);
    const Ck = Chem + (Cthigh - Chem) * 0.45;
    if (kneeT >= 1) return Cthigh + (Chem - Cthigh) * t;          // shorts
    if (t < 0.2) return Cthigh;
    if (t < kneeT) return Cthigh + (Ck - Cthigh) * (t - 0.2) / max(kneeT - 0.2, 0.01);
    return Ck + (Chem - Ck) * (t - kneeT) / max(1 - kneeT, 0.01);
  };
  const legParts = legs.map((l, i) => {
    const pts = [];
    const top = [l.Jh[0], L.crotch + 3, l.Jh[2]];
    const n = max(3, Math.round((top[1] - hemY) / 7));
    for (let j = 0; j <= n; j++) {
      const y = top[1] - (top[1] - (hemY - 1.5)) * (j / n);
      const Cl = legCircAt(m, y), Cg = legC(y) + (y < restY + 3 ? min(stack, 6) * 1.1 : 0);
      const r = max(Cg, Cl + 2 * PI * GAP) / (2 * PI);
      // follow the leg where the trouser is close; hang plumb from the hip where it is loose
      const yl = clamp(y, l.A[1], l.Jh[1]);
      const onLeg = yl > l.K[1] ? lerp3(l.Jh, l.K, (l.Jh[1] - yl) / (l.Jh[1] - l.K[1])) : lerp3(l.K, l.A, (l.K[1] - yl) / (l.K[1] - l.A[1]));
      const looseness = clamp((Cg - Cl) / 22, 0, 1);
      let x = onLeg[0] + (l.Jh[0] * 1.04 - onLeg[0]) * looseness;
      const z = onLeg[2] * (1 - looseness) + 0.3 * looseness;
      // near the crotch the leg opening sits inside the seat, never bulging past the hip line
      const near = clamp(1 - (L.crotch - y) / 22, 0, 1);
      if (near > 0) { const lim = seatA * 0.985 - r; if (l.side * x > lim) x = l.side * (l.side * x + (lim - l.side * x) * near); }
      pts.push({ p: [x, y, z], r });
    }
    const tube = sweep(pts);
    const solid = union([tube, offset(B.legParts[i].leg, GAP)], 0.35);
    const side = l.side;
    const d = (x, y, z) => { let v = smax(solid.d(x, y, z), y - (L.crotch - 0.5), 1.5); if (y < L.crotch - 0.5) v = smax(v, -side * x + 0.35, 1); return v; };
    const centerAt = y => { // tube centre (x, z) at height y
      for (let j = 0; j < pts.length - 1; j++) if (y <= pts[j].p[1] && y >= pts[j + 1].p[1]) { const t = (pts[j].p[1] - y) / max(pts[j].p[1] - pts[j + 1].p[1], 1e-6); return [pts[j].p[0] + (pts[j + 1].p[0] - pts[j].p[0]) * t, pts[j].p[2] + (pts[j + 1].p[2] - pts[j].p[2]) * t]; }
      const q = y > pts[0].p[1] ? pts[0].p : pts[pts.length - 1].p; return [q[0], q[2]];
    };
    return { part: part(d, solid.lo, solid.hi), tube, side, centerAt };
  });
  // folds: loose legs fall in soft vertical pleats, extra length breaks over the shoe
  const foldLeg = (x, y, z) => {
    const lp = x < 0 ? legParts[0] : legParts[1];
    const c = lp.centerAt(y);
    const loose = clamp((legC(y) - legCircAt(m, y)) / 26, 0, 1);
    const th = Math.atan2(z - c[1], x - c[0]);
    let f = 0.38 * loose * sin(th * 6 + y * 0.02 + lp.side);
    if (stack > 0 && y < restY + 7) f += 0.5 * min(1, stack / 4) * sin(y * 1.6 + th * 2);
    return f * clamp((L.crotch - 4 - y) / 12, 0, 1);
  };
  const all = union([union([seat, ...legParts.map(p => p.part)], 2.4), band], 0.8);
  const d = (x, y, z) => { let v = smax(all.d(x, y, z), hemY - y, 0.9); v = max(v, y - waistY); return y < L.crotch - 4 ? v + foldLeg(x, y, z) : v; };
  const ease = (x, y, z) => {
    if (y > L.crotch + 1) return interp(easeSeat, y);
    return legC(y) - legCircAt(m, y);
  };
  const covers = (x, y, z) => y > hemY + 0.8 && y < waistY - 0.5;
  return { sdf: part(d, [all.lo[0], hemY - 1, all.lo[2]], [all.hi[0], waistY + 1, all.hi[2]]), ease, waistY, hemY, covers };
}

// ---------------------------------------------------------------- meshing (surface nets)
// Returns { positions, normals, indices, colors? } in metres.
export function meshSDF(P, step = 1.2, { colorFn = null, pad = 2.5, scale = 0.01 } = {}) {
  const lo = P.lo.map(v => v - pad), hi = P.hi.map(v => v + pad);
  const nx = Math.ceil((hi[0] - lo[0]) / step) + 1, ny = Math.ceil((hi[1] - lo[1]) / step) + 1, nz = Math.ceil((hi[2] - lo[2]) / step) + 1;
  const F = new Float32Array(nx * ny * nz);
  const id = (i, j, k) => (k * ny + j) * nx + i;
  const fd = P.d;
  // coarse pass first; only points near the surface get the exact (expensive) field
  const C = 3, cx = Math.ceil((nx - 1) / C) + 1, cy = Math.ceil((ny - 1) / C) + 1, cz = Math.ceil((nz - 1) / C) + 1;
  const G = new Float32Array(cx * cy * cz), cs = step * C, band = cs * 1.35;
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) G[(k * cy + j) * cx + i] = fd(lo[0] + i * cs, lo[1] + j * cs, lo[2] + k * cs);
  for (let k = 0; k < nz; k++) {
    const z = lo[2] + k * step, kc = min(Math.floor(k / C), cz - 2), tz = k / C - kc;
    for (let j = 0; j < ny; j++) {
      const y = lo[1] + j * step, jc = min(Math.floor(j / C), cy - 2), ty = j / C - jc;
      let o = (k * ny + j) * nx;
      for (let i = 0; i < nx; i++) {
        const ic = min(Math.floor(i / C), cx - 2), tx = i / C - ic, b = (kc * cy + jc) * cx + ic;
        const c00 = G[b] + (G[b + 1] - G[b]) * tx, c10 = G[b + cx] + (G[b + cx + 1] - G[b + cx]) * tx;
        const b2 = b + cx * cy;
        const c01 = G[b2] + (G[b2 + 1] - G[b2]) * tx, c11 = G[b2 + cx] + (G[b2 + cx + 1] - G[b2 + cx]) * tx;
        const v = (c00 + (c10 - c00) * ty) * (1 - tz) + (c01 + (c11 - c01) * ty) * tz;
        F[o++] = abs(v) > band ? v : fd(lo[0] + i * step, y, z);
      }
    }
  }
  const cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cid = (i, j, k) => (k * (ny - 1) + j) * (nx - 1) + i;
  const pos = [];
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { const [a, b, e] = corners[c]; v[c] = F[id(i + a, j + b, k + e)]; if (v[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [e0, e1] of edges) {
      if ((v[e0] < 0) === (v[e1] < 0)) continue;
      const t = v[e0] / (v[e0] - v[e1]);
      const c0 = corners[e0], c1 = corners[e1];
      sx += c0[0] + (c1[0] - c0[0]) * t; sy += c0[1] + (c1[1] - c0[1]) * t; sz += c0[2] + (c1[2] - c0[2]) * t; n++;
    }
    cell[cid(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + sx / n) * step, lo[1] + (j + sy / n) * step, lo[2] + (k + sz / n) * step);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, d, c, a, c, b); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const f0 = F[id(i, j, k)] < 0;
    if (f0 !== (F[id(i + 1, j, k)] < 0)) quad(cell[cid(i, j - 1, k - 1)], cell[cid(i, j, k - 1)], cell[cid(i, j, k)], cell[cid(i, j - 1, k)], !f0);
    if (f0 !== (F[id(i, j + 1, k)] < 0)) quad(cell[cid(i - 1, j, k - 1)], cell[cid(i - 1, j, k)], cell[cid(i, j, k)], cell[cid(i, j, k - 1)], !f0);
    if (f0 !== (F[id(i, j, k + 1)] < 0)) quad(cell[cid(i - 1, j - 1, k)], cell[cid(i, j - 1, k)], cell[cid(i, j, k)], cell[cid(i - 1, j, k)], !f0);
  }
  // pull vertices onto the surface and take normals from the field gradient
  const nv = pos.length / 3, positions = new Float32Array(nv * 3), normals = new Float32Array(nv * 3);
  const colors = colorFn ? new Float32Array(nv * 3) : null;
  const h = step * 0.35, col = [0, 0, 0];
  for (let q = 0; q < nv; q++) {
    let x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2];
    let gx = 0, gy = 0, gz = 0;
    for (let it = 0; it < 1; it++) {
      const d = fd(x, y, z);
      gx = (fd(x + h, y, z) - fd(x - h, y, z)) / (2 * h); gy = (fd(x, y + h, z) - fd(x, y - h, z)) / (2 * h); gz = (fd(x, y, z + h) - fd(x, y, z - h)) / (2 * h);
      const g2 = gx * gx + gy * gy + gz * gz;
      if (g2 < 1e-6) break;
      let mx = d * gx / g2, my = d * gy / g2, mz = d * gz / g2;
      const ml = Math.hypot(mx, my, mz), lim = step * 0.6;
      if (ml > lim) { mx *= lim / ml; my *= lim / ml; mz *= lim / ml; }
      x -= mx; y -= my; z -= mz;
    }
    const gl = Math.hypot(gx, gy, gz) || 1;
    positions[q * 3] = x * scale; positions[q * 3 + 1] = y * scale; positions[q * 3 + 2] = z * scale;
    normals[q * 3] = gx / gl; normals[q * 3 + 1] = gy / gl; normals[q * 3 + 2] = gz / gl;
    if (colorFn) { colorFn(x, y, z, col); colors[q * 3] = col[0]; colors[q * 3 + 1] = col[1]; colors[q * 3 + 2] = col[2]; }
  }
  return { positions, normals, indices: nv > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), colors };
}

// Body volume taken from the fitted human mesh (human.js): its measured cross-sections and limb
// tubes, so garments wrap the body that is actually on screen.
function bodyFromProxy(m, sex, proxy) {
  const Lp = proxy.L || {};
  const star = proxy.star ? { ...proxy.star, R: Float32Array.from(proxy.star.R), ZC: Float32Array.from(proxy.star.ZC) } : null;
  const L = { ...bodyLandmarks(m), ...Lp }, s = m.height / 172;
  const pt = proxy.table;
  const T = { y0: pt.y0, y1: pt.y0 + (pt.n - 1) * pt.step, step: pt.step, n: pt.n, A: Float32Array.from(pt.A), BF: Float32Array.from(pt.BF), BB: Float32Array.from(pt.BB), ZC: Float32Array.from(pt.ZC) };
  for (const arr of [T.A, T.BF, T.BB, T.ZC]) blur(arr, 1);
  const [xm, zlo, zhi] = tableBounds(T);
  const torso = stackPart(T, xm, zlo, zhi);
  const arms = proxy.arms;
  const armParts = arms.map(a => {
    const r0 = a.limb[0].r;
    const delt = ellipsoid(a.J, [r0 * 0.9, r0 * 1.0, r0 * 0.9]);
    const limb = sweep(a.limb);                     // the hand is left out: sleeves end at the wrist
    return { delt, limb, all: union([delt, limb], 2) };
  });
  const legs = proxy.legs;
  const legParts = legs.map(l => {
    const raw = sweep(l.limb);
    const leg = part((x, y, z) => { const d = raw.d(x, y, z); return y < L.crotch + 1 ? smax(d, -l.side * x + 0.25, 1.2) : d; }, raw.lo, raw.hi);
    const fr = sweep(l.foot);
    const foot = part((x, y, z) => max(fr.d(x, y, z), -y), fr.lo, fr.hi);
    return { leg, foot, all: union([leg, foot], 2) };
  });
  const head = ellipsoid([0, m.height - 11.4 * s, 0.8], [7.8 * s, 11.4 * s, 10 * s]);
  const core = union([torso, head], 3);
  const withArms = union([core, ...armParts.map(a => a.all)], 2);
  const sdf = union([withArms, union(legParts.map(l => l.all), 0)], 4);
  const hips = union([torso, union(legParts.map(l => l.leg), 0)], 4.5);
  return { sdf, hips, torso, armParts, legParts, T, L, arms, legs, s, m, sex, star };
}

// ---------------------------------------------------------------- star-outline garments
// S: { y0, step, ny, na, R (ny × na radii), ZC (ny centres) } — see human.js starTable
function starRow(S, y) {
  const f = clamp((y - S.y0) / S.step, 0, S.ny - 1), j = Math.floor(f), k = min(j + 1, S.ny - 1), t = f - j, na = S.na;
  const row = new Float32Array(na);
  for (let a = 0; a < na; a++) row[a] = S.R[j * na + a] * (1 - t) + S.R[k * na + a] * t;
  return { row, zc: S.ZC[j] * (1 - t) + S.ZC[k] * t };
}
function rowPerim(row) {
  const na = row.length; let p = 0;
  for (let a = 0; a < na; a++) { const t0 = a / na * 2 * PI, t1 = (a + 1) / na * 2 * PI, r0 = row[a], r1 = row[(a + 1) % na]; p += Math.hypot(r1 * cos(t1) - r0 * cos(t0), r1 * sin(t1) - r0 * sin(t0)); }
  return p;
}
// a stack of outlines G = { y0, step, ny, na, R, ZC } as a solid
function starSolid(G) {
  const y1 = G.y0 + (G.ny - 1) * G.step, na = G.na;
  let rmax = 0, zlo = 1e9, zhi = -1e9;
  for (let j = 0; j < G.ny; j++) for (let a = 0; a < na; a++) { rmax = max(rmax, G.R[j * na + a]); zlo = min(zlo, G.ZC[j]); zhi = max(zhi, G.ZC[j]); }
  const d = (x, y, z) => {
    const f = clamp((y - G.y0) / G.step, 0, G.ny - 1), j = Math.floor(f), k = min(j + 1, G.ny - 1), t = f - j;
    const zc = G.ZC[j] * (1 - t) + G.ZC[k] * t, dz = z - zc, rho = Math.hypot(x, dz);
    const fa = ((Math.atan2(dz, x) / (2 * PI)) + 1) % 1 * na, a0 = Math.floor(fa) % na, a1 = (a0 + 1) % na, u = fa - Math.floor(fa);
    const r = (G.R[j * na + a0] * (1 - u) + G.R[j * na + a1] * u) * (1 - t) + (G.R[k * na + a0] * (1 - u) + G.R[k * na + a1] * u) * t;
    const d2 = (rho - r) * 0.92, dy = max(G.y0 - y, y - y1);
    return dy > 0 ? (d2 > 0 ? sqrt(d2 * d2 + dy * dy) : dy) : max(d2, dy);
  };
  return part(d, [-rmax - 1, G.y0, zlo - rmax - 1], [rmax + 1, y1, zhi + rmax + 1]);
}
// Build garment outlines from the body: offset each outline by the ease, then let cloth fall —
// going down, a radius may shrink at most `slope` cm per cm, so loose garments hang from the
// chest and shoulder blades instead of hugging the waist.
function drapeRows(S, y0, y1, offsetAt, slopeAt, extraAt, hang = null) {
  const step = 1, ny = Math.ceil((y1 - y0) / step) + 1, na = S.na;
  const R = new Float32Array(ny * na), ZC = new Float32Array(ny), ease = [];
  for (let j = ny - 1; j >= 0; j--) {
    const y = y0 + j * step, { row, zc } = starRow(S, y), Cb = rowPerim(row);
    const off = offsetAt(y, Cb);
    const hung = hang && y < hang.y;
    ZC[j] = hung ? hang.zc : zc;                       // hanging cloth keeps the chest's centre line
    for (let a = 0; a < na; a++) {
      let r = row[a] + off + (extraAt ? extraAt(y, a / na * 2 * PI) : 0);
      if (hung) r = max(row[a] + (zc - hang.zc) * sin(a / na * 2 * PI) + GAP, hang.row[a] * hang.k(y)); // fabric falls straight from the chest
      else if (j < ny - 1) r = max(r, R[(j + 1) * na + a] - slopeAt(y));
      R[j * na + a] = r;
    }
    ease.unshift([y, rowPerim(R.subarray(j * na, j * na + na)) - Cb]);
  }
  for (let pass = 0; pass < 8; pass++) { const P = R.slice(); for (let j = 0; j < ny; j++) for (let a = 0; a < na; a++) { const lo = P[max(0, j - 1) * na + a], hi = P[min(ny - 1, j + 1) * na + a]; R[j * na + a] = max(P[j * na + a] * 0.5 + (lo + hi) * 0.25, j === 0 || j === ny - 1 ? P[j * na + a] : 0); } }
  for (let pass = 0; pass < 6; pass++) { const P = ZC.slice(); for (let j = 1; j < ny - 1; j++) ZC[j] = (P[j - 1] + 2 * P[j] + P[j + 1]) / 4; }
  return { G: { y0, step, ny, na, R, ZC }, ease };
}
function starTopTorso(B, { hemY, yTop, Cg, dropSh }) {
  const { L } = B, S = B.star;
  const loose = clamp((Cg(B.L.chest) - rowPerim(starRow(S, L.chest).row)) / 30, 0, 1);
  // the garment outline at the chest; below it the cloth hangs from there (scaled to the hem width)
  const chest = starRow(S, L.chest), off = max(GAP, (Cg(L.chest) - rowPerim(chest.row)) / (2 * PI));
  const crow = chest.row.map(r => r + off), cC = rowPerim(crow);
  const hang = { y: L.chest, row: crow, zc: chest.zc, k: y => Cg(y) / cC };
  const { G, ease } = drapeRows(S, hemY - 1, yTop,
    (y, Cb) => y <= L.armpit ? max(GAP, (Cg(y) - Cb) / (2 * PI)) : GAP + 0.25 + (y < L.armpit + 4 ? (Cg(L.armpit) - Cb) / (2 * PI) * (1 - (y - L.armpit) / 4) * 0.8 : 0) * (y < L.armpit + 4 ? 1 : 0),
    y => (y < L.chest ? 0.55 - 0.42 * loose : 2),
    (y, th) => y > L.armpit && y < L.shoulder + 1 ? dropSh * 0.5 * Math.abs(cos(th)) : 0, hang);
  return { part: starSolid(G), ease };
}
function starSeat(B, g, waistY) {
  const { L } = B, S = B.star;
  const Cg = y => { const t = clamp((y - L.hip) / max(waistY - L.hip, 1), 0, 1); return y >= L.hip ? g.hip * 2 + (g.waist * 2 - g.hip * 2) * t : g.hip * 2; };
  const { G, ease } = drapeRows(S, L.crotch - 1.5, waistY, (y, Cb) => max(0.45, (Cg(y) - Cb) / (2 * PI)), y => (y < L.hip ? 0.25 : 2));
  const solid = starSolid(G);
  const seat = part((x, y, z) => smax(solid.d(x, y, z), L.crotch - 1.5 - y, 3), solid.lo, solid.hi);
  const bandY = waistY - 3.6;
  const band = part((x, y, z) => max(solid.d(x, y, z) - 0.35, max(bandY - y, y - waistY)), solid.lo, solid.hi);
  const { row } = starRow(G, L.crotch + 1);
  return { seat, band, ease, seatA: max(row[0], row[G.na / 2]) };
}
