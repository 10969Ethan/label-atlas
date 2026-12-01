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
function bodyFor(m, sex) {
  const key = JSON.stringify([m, sex]);
  if (!bodyCache.has(key)) { if (bodyCache.size > 6) bodyCache.delete(bodyCache.keys().next().value); bodyCache.set(key, buildBodySDF(m, sex)); }
  return bodyCache.get(key);
}
const stepFor = (m, fine) => Math.max(0.95, m.height / (fine ? 165 : 150));

export function bodyMesh({ body, sex }) {
  const B = bodyFor(body, sex);
  return meshSDF(B.sdf, stepFor(body, false));
}
// job: { body, sex, garment: {kind, g}, under: {kind, g} | null, heat }
export function garmentMesh({ body, sex, garment, under, heat: wantHeat }) {
  const B = bodyFor(body, sex);
  let G;
  if (garment.kind === 'top') {
    const U = under && under.kind === 'bottom' ? bottomSDF(B, under.g).sdf : null;
    G = topSDF(B, garment.g, U);
  } else G = bottomSDF(B, garment.g);
  return meshSDF(G.sdf, stepFor(body, true), { colorFn: wantHeat ? (x, y, z, out) => heat(G.ease(x, y, z), out) : null });
}
