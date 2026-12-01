// Pure mesh jobs shared by the worker and the main-thread fallback.
import { buildBodySDF, topSDF, bottomSDF, meshSDF } from './sdf-body.js';

// heat map stops (ease cm → colour), same scale as EASE_SCALE in fit3d.js
const STOPS = [-6, 3, 10, 20, 32];
const COLORS = ['#b8432f', '#d38b2c', '#3f8a5a', '#2f7d86', '#3a55a6'].map(h => [1, 3, 5].map(i => srgbToLinear(parseInt(h.slice(i, i + 2), 16) / 255)));
function srgbToLinear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
function heat(e, out) {
  let a, b, t;
  if (e <= STOPS[0]) { a = b = COLORS[0]; t = 0; }
  else if (e >= STOPS[4]) { a = b = COLORS[4]; t = 0; }
  else { let i = 0; while (e > STOPS[i + 1]) i++; a = COLORS[i]; b = COLORS[i + 1]; t = (e - STOPS[i]) / (STOPS[i + 1] - STOPS[i]); }
  out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t;
}

const bodyCache = new Map();
function bodyFor(m, sex, proxy) {
  const key = JSON.stringify([m, sex, !!proxy]);
  if (!bodyCache.has(key)) { if (bodyCache.size > 6) bodyCache.delete(bodyCache.keys().next().value); bodyCache.set(key, buildBodySDF(m, sex, proxy)); }
  return bodyCache.get(key);
}
const stepFor = (m, fine) => Math.max(0.95, m.height / (fine ? 165 : 150));

export function bodyMesh({ body, sex }) {
  const B = bodyFor(body, sex);
  return meshSDF(B.sdf, stepFor(body, false));
}
// the fitted human body (same code as the main thread), to tuck skin under the garment
const humanCache = new Map();
function humanFor(body, sex) {
  const key = JSON.stringify([body, sex]);
  if (!humanCache.has(key)) {
    if (humanCache.size > 6) humanCache.delete(humanCache.keys().next().value);
    humanCache.set(key, import('./human.js').then(async H => { const base = await H.loadHumanBase(); return { base, cm: H.fitHuman(base, body, sex).cm }; }).catch(() => null));
  }
  return humanCache.get(key);
}
// Body vertices that the garment covers but that poke through it are moved just under the
// fabric. Returns { idx, pos } (pos in metres) for the vertices that moved.
function tuck(G, human, kind) {
  const allowed = kind === 'top' ? [0, 2, 3, 5, 6] : [0, 8, 9, 11, 12];
  const { base, cm } = human, n = base.n, f = G.sdf.d, lo = G.sdf.lo, hi = G.sdf.hi;
  const idx = [], pos = [], h = 0.3, inset = 0.5;
  for (let i = 0; i < n; i++) {
    if (!allowed.includes(base.bones[i * 2])) continue;
    let x = cm[i * 3], y = cm[i * 3 + 1], z = cm[i * 3 + 2];
    if (x < lo[0] || x > hi[0] || y < lo[1] || y > hi[1] || z < lo[2] || z > hi[2]) continue;
    let d = f(x, y, z);
    if (d < -inset || d > 6 || !G.covers(x, y, z)) continue;
    for (let it = 0; it < 3 && d > -inset; it++) {
      const gx = f(x + h, y, z) - f(x - h, y, z), gy = f(x, y + h, z) - f(x, y - h, z), gz = f(x, y, z + h) - f(x, y, z - h);
      const gl = Math.hypot(gx, gy, gz) || 1, step = d + inset + 0.05;
      x -= gx / gl * step; y -= gy / gl * step; z -= gz / gl * step;
      d = f(x, y, z);
    }
    idx.push(i); pos.push(x * 0.01, y * 0.01, z * 0.01);
  }
  return { idx: Uint32Array.from(idx), pos: Float32Array.from(pos) };
}
// job: { body, sex, proxy?, garment: {kind, g}, under: {kind, g} | null, heat }
export async function garmentMesh({ body, sex, proxy, garment, under, heat: wantHeat }) {
  const B = bodyFor(body, sex, proxy);
  let G;
  if (garment.kind === 'top') {
    const U = under && under.kind === 'bottom' ? bottomSDF(B, under.g).sdf : null;
    G = topSDF(B, garment.g, U);
  } else G = bottomSDF(B, garment.g);
  const out = meshSDF(G.sdf, stepFor(body, true), { colorFn: wantHeat ? (x, y, z, o) => heat(G.ease(x, y, z), o) : null });
  if (proxy) { const human = await humanFor(body, sex); if (human) out.tuck = tuck(G, human, garment.kind); }
  return out;
}
