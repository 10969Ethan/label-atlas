// LABEL ATLAS — a real human body for the fitting room.
// The mesh is MakeHuman's CC0 base model (see tools/build-human-base.py). It is re-posed into
// a relaxed A-pose and fitted to the user's measurements bone by bone: the torso keeps its
// anatomy while each cross-section is scaled to the user's chest / waist / hip, limbs are
// stretched to the user's leg and arm lengths and thickened to the matching girths.
// The fitted body also yields a simple proxy (cross-sections and limb tubes) that the
// garment builder in sdf-body.js wraps clothes around.
import { bodyLandmarks, armCircAt, legCircAt } from './sdf-body.js';

let basePromise = null;
export function loadHumanBase(dir = new URL('./human/', import.meta.url)) {
  return basePromise ||= (async () => {
    const [meta, buf] = await Promise.all([
      fetch(new URL('base-mesh.json', dir)).then(r => r.json()),
      fetch(new URL('base-mesh.bin', dir)).then(r => { if (!r.ok) throw Error('human mesh ' + r.status); return r.arrayBuffer(); })
    ]);
    const n = meta.vertices, t = meta.triangles;
    const q = new Int16Array(buf, 0, n * 3), P = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) P[i] = q[i] / meta.posScale;
    let o = n * 6;
    const index = new Uint16Array(buf.slice(o, o + t * 6)); o += t * 6;
    const bones = new Uint8Array(buf, o, n * 2); o += n * 2;
    const w = new Uint8Array(buf, o, n);
    const w0 = new Float32Array(n); for (let i = 0; i < n; i++) w0[i] = w[i] / 255;
    return { meta, P, index, bones, w0, n };
  })().catch(e => { basePromise = null; throw e; });
}

// ---------------------------------------------------------------- small vector helpers
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const addS = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const len = a => Math.hypot(a[0], a[1], a[2]);
const nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function rotBetween(u, v) { // 3x3 rotation (row-major) taking unit u onto unit v
  const c = dot(u, v), k = cross(u, v), s = len(k);
  if (s < 1e-8) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const [x, y, z] = [k[0] / s, k[1] / s, k[2] / s], C = 1 - c;
  return [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C];
}
const mul = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
function piecewise(xs, ys, x) {
  if (x <= xs[0]) return ys[0] + (x - xs[0]) * (ys[1] - ys[0]) / (xs[1] - xs[0]);
  for (let i = 0; i < xs.length - 1; i++) if (x <= xs[i + 1]) return ys[i] + (ys[i + 1] - ys[i]) * (x - xs[i]) / (xs[i + 1] - xs[i]);
  const k = xs.length - 1; return ys[k] + (x - xs[k]) * (ys[k] - ys[k - 1]) / (xs[k] - xs[k - 1]);
}

// Target skeleton for a body (cm). Shared with the garment builder through the proxy.
export function targetSkeleton(base, m) {
  const { meta } = base, J = meta.joints, M = meta.measures, H = m.height, s = H / M.height;
  const L = bodyLandmarks(m);
  const hipScale = Math.pow(m.hip / M.hip, 0.8);
  const arms = [1, -1].map(side => {
    const k = side > 0 ? 'l' : 'r';
    const Jt = [side * (m.shoulder / 2 - 3.4 * s), L.shoulder - 3.2, J['shoulder_' + k][2] * s];
    const total = m.arm * 0.96, up = total * 0.5, lo = total * 0.5;
    const ua = 15 * Math.PI / 180, fa = 9 * Math.PI / 180, fwd = 12 * Math.PI / 180;
    const dU = [side * Math.sin(ua), -Math.cos(ua), 0];
    const E = addS(Jt, dU, up);
    const dF = nrm([side * Math.sin(fa), -Math.cos(fa) * Math.cos(fwd), Math.sin(fwd)]);
    const W = addS(E, dF, lo);
    return { side, k, J: Jt, E, W, dU, dF, up, lo, len: up + lo };
  });
  const legs = [1, -1].map(side => {
    const k = side > 0 ? 'l' : 'r';
    const hx = Math.abs(J['hip_' + k][0]) * s * hipScale * 0.84;
    const Jh = [side * hx, L.crotch + (J['hip_' + k][1] - M.crotch) * s, J['hip_' + k][2] * s];
    const K = [side * hx * 0.9, L.knee, J['knee_' + k][2] * s * 0.6];
    const A = [side * hx * 0.86, L.ankle, J['ankle_' + k][2] * s];
    return { side, k, Jh, K, A };
  });
  return { s, L, arms, legs };
}

// Fit the base mesh to measurements m (cm). Returns positions in metres and the garment proxy.
export function fitHuman(base, mIn, sex = 'm') {
  const m = mIn, { meta, P, bones, w0, n } = base, J = meta.joints, M = meta.measures;
  const H = m.height, s = H / M.height;
  const sk = targetSkeleton(base, m), L = sk.L;
  const sHead = Math.pow(s, 0.55);
  const neckB = J.neck[1], neckT = H * (J.neck[1] / M.height) + (H - H) * 0;

  // torso: base stations -> target heights and girth ratios
  const T = meta.torso; // [y, C, a, zf, zb]
  const tAt = (y, i) => piecewise(T.map(r => r[0]), T.map(r => r[i]), clamp(y, T[0][0], T[T.length - 1][0]));
  const chestYb = M.height * 0.72, chestCb = tAt(chestYb, 1);
  const shoulderYb = J.shoulder_l[1];
  const ysB = [M.crotch, M.hipY, M.waistY, chestYb, shoulderYb, neckB];
  // heights follow the model's own anatomy, stretched evenly between crotch and neck
  const lin = y => L.crotch + (y - M.crotch) * (neckT - L.crotch) / (neckB - M.crotch);
  const ysT = ysB.map(lin);
  const hipR = m.hip / M.hip, waistR = m.waist / M.waist, chestR = m.chest / chestCb, neckR = m.neck / Math.max(M.neck, 28);
  const shR = (m.shoulder - 6.5 * s) / (M.shoulder - 6.5);
  // a fuller waist grows mostly sideways (the base model is slim), so the belly does not jut out
  const wide = (r, p) => Math.pow(r, p);
  const kX = [hipR * 0.97, wide(hipR, 1.1), wide(waistR, 1.3), wide(chestR, 1.1), shR, neckR * 1.05];
  const kZ = [hipR * 0.97, wide(hipR, 0.85), wide(waistR, 0.6), wide(chestR, 0.85), chestR * 0.9, neckR];
  const f = sex === 'f';
  const torsoMap = (x, y, z, out) => {
    const yy = piecewise(ysB, ysT, y);
    const sx = piecewise(ysB, kX, clamp(y, ysB[0], ysB[5])), sz = piecewise(ysB, kZ, clamp(y, ysB[0], ysB[5]));
    const zc = (tAt(y, 3) + tAt(y, 4)) / 2;
    let zz = zc * s + (z - zc) * sz;
    // a soft bust for female bodies (the base model is neutral)
    // the base model is gender-neutral: a soft bust for female bodies, a flat chest for male ones
    if (z > zc + 3) {
      let g = 0;
      for (const side of [-1, 1]) { const dx = x - side * 7.2, dy = y - 119.5 * M.height / 166.59; g = Math.max(g, Math.exp(-(dx * dx) / 22 - (dy * dy) / 20)); }
      zz += g * (f ? m.chest * 0.04 : -1.9 * sz);
    }
    out[0] = x * sx; out[1] = yy; out[2] = zz;
  };

  // limb bones: base segment, target segment, radial girth ratio at both ends
  const limb = [];
  const armB = k => ({ S: J['shoulder_' + k], E: J['elbow_' + k], W: J['wrist_' + k], T: J['tip_' + k] });
  const legB = k => ({ Hh: J['hip_' + k], K: J['knee_' + k], A: J['ankle_' + k], T: J['toe_' + k] });
  const bic = m.chest * 0.31;
  for (const a of sk.arms) {
    const b = armB(a.k), id = a.side > 0 ? 2 : 5;
    limb[id] = { a: b.S, b: b.E, A: a.J, B: a.E, k0: bic / M.bicep, k1: (bic * 0.8) / Math.max(M.bicep * 0.82, 1) };
    limb[id + 1] = { a: b.E, b: b.W, A: a.E, B: a.W, k0: (bic * 0.84) / M.forearm, k1: (bic * 0.56) / M.wrist };
    limb[id + 2] = { rigid: true, a: b.W, A: a.W, parent: id + 1, scale: s };
  }
  for (const l of sk.legs) {
    const b = legB(l.k), id = l.side > 0 ? 8 : 11;
    limb[id] = { a: b.Hh, b: b.K, A: l.Jh, B: l.K, k0: (m.hip * 0.6) / M.thigh, k1: (H * 0.212) / M.knee };
    limb[id + 1] = { a: b.K, b: b.A, A: l.K, B: l.A, k0: (H * 0.218) / M.calf, k1: (H * 0.128) / M.ankle };
    limb[id + 2] = { rigid: true, a: b.A, A: l.A, parent: -1, scale: s };
  }
  for (const bn of limb) if (bn && !bn.rigid) {
    const d = sub(bn.b, bn.a); bn.L = len(d); bn.u = nrm(d);
    const D = sub(bn.B, bn.A); bn.L2 = len(D); bn.U = nrm(D);
    bn.R = rotBetween(bn.u, bn.U);
  }
  for (const bn of limb) if (bn && bn.rigid) bn.R = bn.parent >= 0 ? limb[bn.parent].R : [1, 0, 0, 0, 1, 0, 0, 0, 1];

  const out = new Float32Array(n * 3), tmp = [0, 0, 0];
  const apply = (bi, x, y, z, o) => {
    if (bi === 0) { torsoMap(x, y, z, o); return; }
    if (bi === 1) { o[0] = x * sHead * Math.pow(neckR, 0.3); o[1] = neckT + (y - neckB) * sHead; o[2] = J.neck[2] * s + (z - J.neck[2]) * sHead; return; }
    const bn = limb[bi];
    if (bn.rigid) { const v = mul(bn.R, [(x - bn.a[0]) * bn.scale, (y - bn.a[1]) * bn.scale, (z - bn.a[2]) * bn.scale]); o[0] = bn.A[0] + v[0]; o[1] = bn.A[1] + v[1]; o[2] = bn.A[2] + v[2]; return; }
    const v = [x - bn.a[0], y - bn.a[1], z - bn.a[2]], t = dot(v, bn.u);
    const r = [v[0] - bn.u[0] * t, v[1] - bn.u[1] * t, v[2] - bn.u[2] * t];
    const tt = clamp(t / bn.L, 0, 1), k = bn.k0 + (bn.k1 - bn.k0) * tt;
    const rr = mul(bn.R, r), along = t * bn.L2 / bn.L;
    o[0] = bn.A[0] + bn.U[0] * along + rr[0] * k; o[1] = bn.A[1] + bn.U[1] * along + rr[1] * k; o[2] = bn.A[2] + bn.U[2] * along + rr[2] * k;
  };
  const o1 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = bones[i * 2], b = bones[i * 2 + 1], w = w0[i];
    apply(a, x, y, z, tmp);
    if (w < 0.999) { apply(b, x, y, z, o1); for (let c = 0; c < 3; c++) tmp[c] = tmp[c] * w + o1[c] * (1 - w); }
    out[i * 3] = tmp[0]; out[i * 3 + 1] = tmp[1]; out[i * 3 + 2] = tmp[2];
  }
  // stand on the floor
  let minY = Infinity; for (let i = 1; i < n * 3; i += 3) if (out[i] < minY) minY = out[i];
  for (let i = 1; i < n * 3; i += 3) out[i] -= minY;

  const proxy = buildProxy(base, out, sk, m);
  proxy.L = { hip: lin(M.hipY), waist: lin(M.waistY), chest: lin(chestYb), lowChest: lin((M.waistY + chestYb) / 2) };
  const positions = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) positions[i] = out[i] * 0.01;
  return { positions, proxy, cm: out };
}

// Skin points of the fitted body grouped by where garments cover them (cm), so a garment can be
// made to enclose the real surface: { torso, arms: [left, right], legs: [left, right] }.
export function bodyClouds(base, cm) {
  const { bones, w0, n } = base;
  const groups = { torso: [], arms: [[], []], legs: [[], []] };
  for (let i = 0; i < n; i++) {
    const b = bones[i * 2], w = w0[i], p = [cm[i * 3], cm[i * 3 + 1], cm[i * 3 + 2]];
    if (b === 0) groups.torso.push(...p);
    else if (b === 2 || b === 3) groups.arms[0].push(...p);
    else if (b === 5 || b === 6) groups.arms[1].push(...p);
    else if (b === 8 || b === 9) groups.legs[0].push(...p);
    else if (b === 11 || b === 12) groups.legs[1].push(...p);
    // blended skin near a joint belongs to both sides of it
    if (w < 0.75) { const b2 = bones[i * 2 + 1]; if (b2 === 0 && b !== 0) groups.torso.push(...p); }
  }
  // denser sampling: triangle centres and edge midpoints too, so the wrapped surface stays smooth
  const { index } = base, gid = b => b === 0 ? groups.torso : b === 2 || b === 3 ? groups.arms[0] : b === 5 || b === 6 ? groups.arms[1] : b === 8 || b === 9 ? groups.legs[0] : b === 11 || b === 12 ? groups.legs[1] : null;
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2], g = gid(bones[a * 2]);
    if (!g || gid(bones[b * 2]) !== g || gid(bones[c * 2]) !== g) continue;
    for (const [i, j, k, wi, wj, wk] of [[a, b, c, 1 / 3, 1 / 3, 1 / 3], [a, b, c, 0.5, 0.5, 0], [b, c, a, 0.5, 0.5, 0]])
      g.push(cm[i * 3] * wi + cm[j * 3] * wj + cm[k * 3] * wk, cm[i * 3 + 1] * wi + cm[j * 3 + 1] * wj + cm[k * 3 + 1] * wk, cm[i * 3 + 2] * wi + cm[j * 3 + 2] * wj + cm[k * 3 + 2] * wk);
  }
  const F = a => Float32Array.from(a);
  return { torso: F(groups.torso), arms: groups.arms.map(F), legs: groups.legs.map(F) };
}

// Cross-sections of the fitted torso and tubes around its limbs, for wrapping garments.
function buildProxy(base, X, sk, m) {
  const { bones, w0, n } = base, L = sk.L;
  const y0 = L.crotch - 2, y1 = L.hps + 2.5, step = 1, nb = Math.ceil((y1 - y0) / step) + 1;
  const A = new Float32Array(nb), ZF = new Float32Array(nb).fill(-1e9), ZB = new Float32Array(nb).fill(1e9);
  for (let i = 0; i < n; i++) {
    if (bones[i * 2] !== 0 || w0[i] < 0.55) continue;
    const y = X[i * 3 + 1]; if (y < y0 - 1.5 || y > y1 + 1.5) continue;
    const lo = Math.max(0, Math.floor((y - 1.5 - y0) / step)), hi = Math.min(nb - 1, Math.ceil((y + 1.5 - y0) / step));
    const ax = Math.abs(X[i * 3]), z = X[i * 3 + 2];
    for (let j = lo; j <= hi; j++) { if (ax > A[j]) A[j] = ax; if (z > ZF[j]) ZF[j] = z; if (z < ZB[j]) ZB[j] = z; }
  }
  const table = { y0, step, n: nb, A: [], BF: [], BB: [], ZC: [] };
  let last = null;
  for (let j = 0; j < nb; j++) {
    let r = ZF[j] > -1e8 && A[j] > 0 ? { a: A[j], zf: ZF[j], zb: ZB[j] } : last;
    if (!r) r = { a: 10, zf: 8, zb: -8 };
    last = r;
    const zc = (r.zf + r.zb) / 2;
    table.A.push(r.a * 1.035 + 0.2); table.BF.push((r.zf - zc) * 1.035 + 0.2); table.BB.push((zc - r.zb) * 1.035 + 0.2); table.ZC.push(zc);
  }
  // limb tubes: largest distance from the bone at stations along it
  const tube = (ids, pts, cap, pct = 0.9) => {
    const segs = [];
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], d = sub(pts[i + 1], a), l = len(d); segs.push({ a, u: [d[0] / l, d[1] / l, d[2] / l], l }); }
    const total = segs.reduce((s, g) => s + g.l, 0), NB = Math.max(4, Math.round(total / 5));
    const bins = Array.from({ length: NB + 1 }, () => []);
    for (let i = 0; i < n; i++) {
      if (!ids.includes(bones[i * 2]) || w0[i] < 0.6) continue;
      const p = [X[i * 3], X[i * 3 + 1], X[i * 3 + 2]];
      let best = 1e9, bs = 0, acc = 0, foot = null;
      for (const g of segs) { const v = sub(p, g.a), t = clamp(dot(v, g.u), 0, g.l), q = addS(g.a, g.u, t), d = len(sub(p, q)); if (d < best) { best = d; bs = acc + t; foot = q; } acc += g.l; }
      if (best < 16) bins[Math.round(bs / total * NB)].push(sub(p, foot));
    }
    // centre each station on the actual flesh (a thigh sits in front of its bone), then take a
    // high percentile of the distance so a few stray vertices do not inflate the tube
    const C = bins.map(b => { if (!b.length) return [0, 0, 0]; const c = [0, 0, 0]; for (const v of b) { c[0] += v[0]; c[1] += v[1]; c[2] += v[2]; } return [clamp(c[0] / b.length, -1.5, 1.5), clamp(c[1] / b.length, -1.5, 1.5), clamp(c[2] / b.length, -4, 4)]; });
    const R = bins.map((b, k) => { if (!b.length) return 0; const ds = b.map(v => len(sub(v, C[k]))).sort((p, q) => p - q); return ds[Math.min(ds.length - 1, Math.floor(ds.length * pct))]; });
    for (let k = 1; k < NB; k++) if (!R[k]) { R[k] = (R[k - 1] + (R[k + 1] || R[k - 1])) / 2; C[k] = C[k - 1]; }
    const out = [];
    for (let k = 0; k <= NB; k++) {
      let u = k / NB * total, acc = 0, p = pts[pts.length - 1];
      for (const g of segs) { if (u <= acc + g.l) { p = addS(g.a, g.u, u - acc); break; } acc += g.l; }
      p = addS(p, C[k], 1);
      const rr = Math.max(R[k] || R[Math.max(0, k - 1)] || 3, 1.5) * 1.03 + 0.15;
      out.push({ p, r: cap ? Math.min(rr, cap(u, p)) : rr });
    }
    return out;
  };
  const arms = sk.arms.map(a => {
    const id = a.side > 0 ? 2 : 5;
    const handEnd = addS(a.W, a.dF, 17 * sk.s);
    return { side: a.side, J: a.J, E: a.E, W: a.W, dU: a.dU, dF: a.dF, up: a.up, lo: a.lo, len: a.len, limb: tube([id, id + 1], [a.J, a.E, a.W], u => armCircAt(m, u) / (2 * Math.PI) * 1.1 + 0.3), hand: tube([id + 2], [a.W, handEnd]) };
  });
  const legs = sk.legs.map(l => {
    const id = l.side > 0 ? 8 : 11;
    const toe = [l.A[0], 2, l.A[2] + m.height * 0.13];
    return { side: l.side, Jh: l.Jh, K: l.K, A: l.A, limb: tube([id, id + 1], [l.Jh, l.K, l.A], (u, p) => legCircAt(m, p[1]) / (2 * Math.PI) * 1.02 + 0.3, 0.85), foot: tube([id + 2], [l.A, [l.A[0], 4, l.A[2] + 3], toe]) };
  });
  return { table, arms, legs, star: starTable(base, X, L) };
}

// The torso as stacked star-shaped outlines (radius per angle, every cm): unlike an ellipse
// fitted through the extremes, this follows the real chest, shoulder blades, belly and seat.
function starTable(base, X, L) {
  const { bones, w0, n } = base, NA = 32, step = 1;
  const y0 = L.crotch + 1, y1 = L.hps + 2, ny = Math.ceil((y1 - y0) / step) + 1;
  const ok = i => {
    const b = bones[i * 2], y = X[i * 3 + 1];
    if (b === 0) { const b2 = bones[i * 2 + 1]; return !(w0[i] < 0.65 && b2 >= 2 && b2 <= 7); }
    return (b === 8 || b === 9 || b === 11 || b === 12) && y > L.crotch + 0.5;
  };
  const zmin = new Float32Array(ny).fill(1e9), zmax = new Float32Array(ny).fill(-1e9);
  for (let i = 0; i < n; i++) {
    if (!ok(i)) continue;
    const y = X[i * 3 + 1], j = Math.round((y - y0) / step); if (j < 0 || j >= ny) continue;
    const z = X[i * 3 + 2]; if (z < zmin[j]) zmin[j] = z; if (z > zmax[j]) zmax[j] = z;
  }
  const ZC = new Array(ny);
  for (let j = 0; j < ny; j++) ZC[j] = zmax[j] > -1e8 ? (zmin[j] + zmax[j]) / 2 : (j ? ZC[j - 1] : 0);
  for (let pass = 0; pass < 3; pass++) for (let j = 1; j < ny - 1; j++) ZC[j] = (ZC[j - 1] + 2 * ZC[j] + ZC[j + 1]) / 4;
  const R = new Float32Array(ny * NA);
  const addPt = (x, y, z, band) => {
    const lo = Math.max(0, Math.ceil((y - band - y0) / step)), hi = Math.min(ny - 1, Math.floor((y + band - y0) / step));
    for (let j = lo; j <= hi; j++) {
      const dz = z - ZC[j], r = Math.hypot(x, dz);
      const a = Math.round((Math.atan2(dz, x) / (2 * Math.PI) + 1) % 1 * NA) % NA;
      if (r > R[j * NA + a]) R[j * NA + a] = r;
    }
  };
  // sample the surface of every triangle (not only its corners): the mesh's horizontal edge
  // loops would otherwise show up as ridges every few centimetres
  const { index } = base, K = 4;
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    if (!ok(a) || !ok(b) || !ok(c)) continue;
    for (let u = 0; u <= K; u++) for (let v = 0; u + v <= K; v++) {
      const wa = u / K, wb = v / K, wc = 1 - wa - wb;
      addPt(X[a * 3] * wa + X[b * 3] * wb + X[c * 3] * wc, X[a * 3 + 1] * wa + X[b * 3 + 1] * wb + X[c * 3 + 1] * wc, X[a * 3 + 2] * wa + X[b * 3 + 2] * wb + X[c * 3 + 2] * wc, 0.6);
    }
  }
  for (let j = 0; j < ny; j++) { // fill empty angles from neighbours
    const row = R.subarray(j * NA, j * NA + NA);
    if (!row.some(v => v > 0)) { if (j) row.set(R.subarray((j - 1) * NA, j * NA)); continue; }
    for (let a = 0; a < NA; a++) if (!row[a]) {
      let l = 1; while (!row[(a - l + NA) % NA]) l++; let r = 1; while (!row[(a + r) % NA]) r++;
      row[a] = (row[(a - l + NA) % NA] * r + row[(a + r) % NA] * l) / (l + r);
    }
  }
  // the outline a tape measure follows: never dip inward between neighbouring angles, then smooth
  for (let pass = 0; pass < 2; pass++) for (let j = 0; j < ny; j++) {
    const row = R.slice(j * NA, j * NA + NA);
    for (let a = 0; a < NA; a++) R[j * NA + a] = Math.max(row[a], (row[(a + NA - 1) % NA] + row[(a + 1) % NA]) / 2 * 0.985);
  }
  for (let pass = 0; pass < 2; pass++) for (let j = 0; j < ny; j++) {
    const row = R.slice(j * NA, j * NA + NA);
    for (let a = 0; a < NA; a++) R[j * NA + a] = (row[(a + NA - 1) % NA] + 2 * row[a] + row[(a + 1) % NA]) / 4;
  }
  for (let pass = 0; pass < 8; pass++) { const S = R.slice(); for (let j = 1; j < ny - 1; j++) for (let a = 0; a < NA; a++) R[j * NA + a] = (S[(j - 1) * NA + a] + 2 * S[j * NA + a] + S[(j + 1) * NA + a]) / 4; }
  return { y0, step, ny, na: NA, R: Array.from(R, v => Math.round(v * 100) / 100), ZC: ZC.map(v => Math.round(v * 100) / 100) };
}
