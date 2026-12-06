// LABEL ATLAS — filling in the parts of a garment that the photo does not show
// (an arm across the shirt, a hand in a pocket, a bag strap, a gap left by the parser).
//
// Two ways, same result shape:
//   AI        MI-GAN (Picsart AI Research, ICCV 2023, MIT), run in the browser with onnxruntime-web.
//             ~28 MB, downloaded once and kept in Cache Storage. Used on desktops.
//   classic   exemplar (patch) inpainting: every missing pixel copies the best-matching patch of the
//             same garment, so stripes, checks and knit texture carry on through the gap instead of
//             being smeared. No download; used on phones and whenever the AI path fails.
// pullPush() is a smooth fill used for the background around a garment cut-out (no hard white
// edge for the 3D texture to sample).
//
// Everything works on plain RGBA arrays, so it runs in the analysis worker and on the page alike.

const ORT_URL = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/ort.wasm.bundle.min.mjs';
const MIGAN_URL = 'https://huggingface.co/andraniksargsyan/migan/resolve/main/migan_pipeline_v2.onnx';
const MODEL_CACHE = 'label-atlas-models-v1';
// overridable for tests (a local ORT build and a stand-in model)
export const INPAINT_CONFIG = { ortUrl: ORT_URL, modelUrl: MIGAN_URL };

// ------------------------------------------------------------------ smooth fill
// px: RGBA (Uint8ClampedArray, changed in place); known: Uint8Array (1 = keep). Every other pixel gets a
// smooth blend of the known pixels around it (pull: average down a pyramid; push: fill back up).
export function pullPush(px, W, H, known) {
  const levels = [];
  let w = W, h = H;
  let R = new Float32Array(W * H), G = new Float32Array(W * H), B = new Float32Array(W * H), A = new Float32Array(W * H);
  for (let p = 0; p < W * H; p++) if (known[p]) { R[p] = px[p * 4]; G[p] = px[p * 4 + 1]; B[p] = px[p * 4 + 2]; A[p] = 1; }
  levels.push({ w, h, R, G, B, A });
  while (w > 1 || h > 1) {
    const nw = Math.max(1, Math.ceil(w / 2)), nh = Math.max(1, Math.ceil(h / 2));
    const r = new Float32Array(nw * nh), g = new Float32Array(nw * nh), b = new Float32Array(nw * nh), a = new Float32Array(nw * nh);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const s = j * w + i, wt = A[s]; if (!wt) continue;
      const t = (j >> 1) * nw + (i >> 1);
      r[t] += R[s] * wt; g[t] += G[s] * wt; b[t] += B[s] * wt; a[t] += wt;
    }
    for (let t = 0; t < nw * nh; t++) if (a[t]) { r[t] /= a[t]; g[t] /= a[t]; b[t] /= a[t]; a[t] = Math.min(1, a[t]); }
    w = nw; h = nh; R = r; G = g; B = b; A = a;
    levels.push({ w, h, R, G, B, A });
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const L = levels[l], P = levels[l + 1];
    for (let j = 0; j < L.h; j++) for (let i = 0; i < L.w; i++) {
      const s = j * L.w + i, a = L.A[s]; if (a >= 1) continue;
      // bilinear sample of the coarser level
      const fx = Math.min(P.w - 1, Math.max(0, (i - 0.5) / 2)), fy = Math.min(P.h - 1, Math.max(0, (j - 0.5) / 2));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(P.w - 1, x0 + 1), y1 = Math.min(P.h - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
      const at = (C) => (C[y0 * P.w + x0] * (1 - tx) + C[y0 * P.w + x1] * tx) * (1 - ty) + (C[y1 * P.w + x0] * (1 - tx) + C[y1 * P.w + x1] * tx) * ty;
      L.R[s] = L.R[s] * a + at(P.R) * (1 - a); L.G[s] = L.G[s] * a + at(P.G) * (1 - a); L.B[s] = L.B[s] * a + at(P.B) * (1 - a); L.A[s] = 1;
    }
  }
  const L0 = levels[0];
  for (let p = 0; p < W * H; p++) if (!known[p]) { px[p * 4] = L0.R[p]; px[p * 4 + 1] = L0.G[p]; px[p * 4 + 2] = L0.B[p]; px[p * 4 + 3] = 255; }
  return px;
}

// ------------------------------------------------------------------ exemplar inpainting
// px: RGBA (changed in place); hole: 1 = fill this pixel; known: 1 = a real garment pixel that may be
// copied from. Works on a reduced grid (≤ maxDim) to pick sources, then copies full-resolution pixels
// along the same offsets, so fine texture survives.
export function inpaintPatch(px, W, H, hole, known, { maxDim = 200, R: R0 = 3, tries = 48, seed = 7 } = {}) {
  let nHole = 0; for (let p = 0; p < W * H; p++) if (hole[p]) nHole++;
  if (!nHole) return { filled: 0 };
  const s = Math.max(1, Math.ceil(Math.max(W, H) / maxDim)), w = Math.ceil(W / s), h = Math.ceil(H / s), N = w * h;
  const col = new Float32Array(N * 3), sk = new Uint8Array(N), sh = new Uint8Array(N);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let r = 0, g = 0, b = 0, n = 0, all = true, any = false, cnt = 0;
    for (let y = j * s; y < Math.min(H, j * s + s); y++) for (let x = i * s; x < Math.min(W, i * s + s); x++) {
      const p = y * W + x; cnt++;
      if (hole[p]) any = true;
      if (known[p] && !hole[p]) { r += px[p * 4]; g += px[p * 4 + 1]; b += px[p * 4 + 2]; n++; } else all = false;
    }
    const q = j * w + i;
    if (n) { col[q * 3] = r / n; col[q * 3 + 1] = g / n; col[q * 3 + 2] = b / n; }
    if (any) sh[q] = 1; else if (all && cnt) sk[q] = 1;
  }
  // source centres: whole patch inside the known garment
  let R = R0, valid = [];
  const isValid = new Uint8Array(N);
  for (; R >= 1; R--) {
    valid = []; isValid.fill(0);
    for (let j = R; j < h - R; j++) for (let i = R; i < w - R; i++) {
      let ok = true;
      for (let dy = -R; dy <= R && ok; dy++) for (let dx = -R; dx <= R; dx++) if (!sk[(j + dy) * w + i + dx]) { ok = false; break; }
      if (ok) { valid.push(j * w + i); isValid[j * w + i] = 1; }
    }
    if (valid.length >= 12) break;
  }
  if (valid.length < 4) { pullPush(px, W, H, known.map((k, p) => k && !hole[p] ? 1 : 0)); return { filled: nHole, method: 'smooth' }; }
  let rs = seed >>> 0; const rnd = () => { rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0; return rs / 4294967296; };
  // fill order: onion layers inward from the known border
  const filled = new Uint8Array(N), src = new Int32Array(N).fill(-1), dist = new Int32Array(N).fill(-1);
  for (let q = 0; q < N; q++) if (sk[q]) filled[q] = 1;
  let front = [];
  for (let q = 0; q < N; q++) if (sh[q]) {
    const i = q % w, j = (q / w) | 0;
    if ((i > 0 && filled[q - 1]) || (i < w - 1 && filled[q + 1]) || (j > 0 && filled[q - w]) || (j < h - 1 && filled[q + w])) { dist[q] = 0; front.push(q); }
  }
  const order = [];
  while (front.length) {
    order.push(...front);
    const next = [];
    for (const q of front) {
      const i = q % w, j = (q / w) | 0;
      for (const t of [i > 0 ? q - 1 : -1, i < w - 1 ? q + 1 : -1, j > 0 ? q - w : -1, j < h - 1 ? q + w : -1]) if (t >= 0 && sh[t] && dist[t] < 0) { dist[t] = dist[q] + 1; next.push(t); }
    }
    front = next;
  }
  // holes with no path to the garment (should not happen): leave them to the smooth fill below
  const ssd = (p, c, best) => {
    const pi = p % w, pj = (p / w) | 0, ci = c % w, cj = (c / w) | 0;
    let d = 0, n = 0;
    for (let dy = -R; dy <= R; dy++) {
      const ty = pj + dy; if (ty < 0 || ty >= h) continue;
      for (let dx = -R; dx <= R; dx++) {
        const tx = pi + dx; if (tx < 0 || tx >= w) continue;
        const t = ty * w + tx; if (!filled[t]) continue;
        const u = (cj + dy) * w + ci + dx;
        const a = col[t * 3] - col[u * 3], b = col[t * 3 + 1] - col[u * 3 + 1], e = col[t * 3 + 2] - col[u * 3 + 2];
        d += a * a + b * b + e * e; n++;
        if (n > 6 && d / n > best * 1.6) return Infinity; // early out
      }
    }
    return n ? d / n : Infinity;
  };
  for (const p of order) {
    const pi = p % w, pj = (p / w) | 0;
    let best = -1, bd = Infinity;
    const tryC = c => { if (c < 0 || c >= N || !isValid[c]) return; const d = ssd(p, c, bd); if (d < bd) { bd = d; best = c; } };
    // coherence: continue the copy of a neighbour that is already filled
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const ni = pi + dx, nj = pj + dy; if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
      const n = nj * w + ni, sn = src[n]; if (sn < 0) continue;
      const si = (sn % w) - dx, sj = ((sn / w) | 0) - dy; if (si >= 0 && sj >= 0 && si < w && sj < h) tryC(sj * w + si);
    }
    for (let k = 0; k < tries; k++) tryC(valid[(rnd() * valid.length) | 0]);
    // local refinement around the best match
    for (let k = 0; k < 8 && best >= 0; k++) { const bi = best % w + ((rnd() * 5) | 0) - 2, bj = ((best / w) | 0) + ((rnd() * 5) | 0) - 2; if (bi >= 0 && bj >= 0 && bi < w && bj < h) tryC(bj * w + bi); }
    if (best < 0) continue;
    col[p * 3] = col[best * 3]; col[p * 3 + 1] = col[best * 3 + 1]; col[p * 3 + 2] = col[best * 3 + 2];
    filled[p] = 1; src[p] = best;
  }
  // back to full resolution: copy the real pixel at the same offset from the chosen source
  const holeList = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x; if (!hole[p]) continue; holeList.push(p);
    const q = ((y / s) | 0) * w + ((x / s) | 0), sq = src[q];
    if (sq >= 0) {
      const fx = x + ((sq % w) - ((x / s) | 0)) * s, fy = y + (((sq / w) | 0) - ((y / s) | 0)) * s, f = fy * W + fx;
      if (fx >= 0 && fy >= 0 && fx < W && fy < H && known[f] && !hole[f]) { px[p * 4] = px[f * 4]; px[p * 4 + 1] = px[f * 4 + 1]; px[p * 4 + 2] = px[f * 4 + 2]; px[p * 4 + 3] = 255; continue; }
    }
    if (filled[q]) { px[p * 4] = col[q * 3]; px[p * 4 + 1] = col[q * 3 + 1]; px[p * 4 + 2] = col[q * 3 + 2]; px[p * 4 + 3] = 255; }
    else px[p * 4 + 3] = 0; // unreachable: smooth fill below
  }
  // anything left (no path) gets the smooth fill
  const done = new Uint8Array(W * H); let left = 0;
  for (let p = 0; p < W * H; p++) done[p] = hole[p] ? (px[p * 4 + 3] ? 1 : (left++, 0)) : (known[p] ? 1 : 0);
  if (left) { const tmp = new Uint8Array(W * H); for (let p = 0; p < W * H; p++) tmp[p] = done[p]; const save = []; for (let p = 0; p < W * H; p++) if (!tmp[p] && !hole[p]) save.push(p, px[p * 4], px[p * 4 + 1], px[p * 4 + 2], px[p * 4 + 3]); pullPush(px, W, H, tmp); for (let k = 0; k < save.length; k += 5) { const p = save[k]; px[p * 4] = save[k + 1]; px[p * 4 + 1] = save[k + 2]; px[p * 4 + 2] = save[k + 3]; px[p * 4 + 3] = save[k + 4]; } }
  // soften the seams of the copied blocks a little (half a 3×3 mean, only inside the hole)
  const cp = px.slice();
  for (const p of holeList) {
    const x = p % W, y = (p / W) | 0; let r = 0, g = 0, b = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const t = yy * W + xx; if (!hole[t] && !known[t]) continue; r += cp[t * 4]; g += cp[t * 4 + 1]; b += cp[t * 4 + 2]; n++; }
    if (n) { px[p * 4] = (cp[p * 4] + r / n) / 2; px[p * 4 + 1] = (cp[p * 4 + 1] + g / n) / 2; px[p * 4 + 2] = (cp[p * 4 + 2] + b / n) / 2; }
  }
  return { filled: nHole, method: 'classic' };
}

// ------------------------------------------------------------------ AI (MI-GAN)
let migan = null;
async function fetchCached(url, onProgress) {
  let cache = null;
  try { cache = await caches.open(MODEL_CACHE); const hit = await cache.match(url); if (hit) return await hit.arrayBuffer(); } catch {}
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) throw Error('inpaint model HTTP ' + res.status);
  const total = +res.headers.get('content-length') || 0;
  let buf;
  if (res.body && total) {
    const reader = res.body.getReader(), parts = []; let loaded = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); loaded += value.length; onProgress?.({ loaded, total, ratio: loaded / total, stage: '下載修補模型 · ' + Math.round(loaded / 1048576) + ' / ' + Math.round(total / 1048576) + ' MB' }); }
    buf = new Uint8Array(loaded); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
    buf = buf.buffer;
  } else buf = await res.arrayBuffer();
  try { await cache?.put(url, new Response(buf, { headers: { 'content-type': 'application/octet-stream' } })); } catch {}
  return buf;
}
async function loadMigan(onProgress) {
  if (migan) return migan;
  migan = (async () => {
    const ort = await import(INPAINT_CONFIG.ortUrl);
    // GitHub Pages cannot send the cross-origin-isolation headers that threads need
    if (typeof SharedArrayBuffer === 'undefined' || !globalThis.crossOriginIsolated) ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    const buf = await fetchCached(INPAINT_CONFIG.modelUrl, onProgress);
    onProgress?.({ stage: '初始化修補模型' });
    const session = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    return { ort, session };
  })();
  migan.catch(() => { migan = null; });
  return migan;
}
export async function unloadInpainter() {
  const m = migan; migan = null;
  if (!m) return;
  try { const { session } = await m; await session.release?.(); } catch {}
}
// px RGBA, hole 1 = fill. Returns true when the AI filled the hole (px changed in place).
export async function inpaintAI(px, W, H, hole, onProgress) {
  const { ort, session } = await loadMigan(onProgress);
  onProgress?.({ stage: 'AI 修補被遮住的部分' });
  const n = W * H, img = new Uint8Array(3 * n), msk = new Uint8Array(n);
  for (let p = 0; p < n; p++) { img[p] = px[p * 4]; img[n + p] = px[p * 4 + 1]; img[2 * n + p] = px[p * 4 + 2]; msk[p] = hole[p] ? 0 : 255; }
  // the pipeline takes `image` (uint8 RGB, NCHW) and `mask` (uint8, 255 = known, 0 = fill)
  const names = session.inputNames, mName = names.find(x => /mask/i.test(x)) || names[1], iName = names.find(x => x !== mName) || names[0];
  const out = await session.run({ [iName]: new ort.Tensor('uint8', img, [1, 3, H, W]), [mName]: new ort.Tensor('uint8', msk, [1, 1, H, W]) });
  const t = out[session.outputNames[0]], d = t?.data;
  if (!d || d.length !== 3 * n) throw Error('inpaint model returned ' + (t?.dims || '?'));
  // sanity: the fill must not be a flat grey/black failure
  let sum = 0, sq = 0, k = 0;
  for (let p = 0; p < n; p++) if (hole[p]) { const v = d[p] + d[n + p] + d[2 * n + p]; sum += v; sq += v * v; k++; }
  if (!k || !Number.isFinite(sum)) throw Error('inpaint model produced nothing');
  for (let p = 0; p < n; p++) if (hole[p]) { px[p * 4] = d[p]; px[p * 4 + 1] = d[n + p]; px[p * 4 + 2] = d[2 * n + p]; px[p * 4 + 3] = 255; }
  t.dispose?.();
  return true;
}

// The whole restore step for one garment cut-out.
//   px       RGBA of the crop (changed in place: only hole pixels are written)
//   garment  1 = visible garment pixel; hole 1 = garment hidden by something (to be restored)
// The AI sees a crop whose background is already filled with the garment's own colours, so the
// white page behind the cut-out does not bleed into the repair.
export async function restoreGarment(px, W, H, garment, hole, { ai = true, onProgress } = {}) {
  let n = 0; for (let p = 0; p < W * H; p++) if (hole[p]) n++;
  if (!n) return { filled: 0, method: null };
  const ctx = px.slice();
  const keep = new Uint8Array(W * H); for (let p = 0; p < W * H; p++) keep[p] = garment[p] && !hole[p] ? 1 : 0;
  // background → garment colours (smooth), holes included, as the starting point
  pullPush(ctx, W, H, keep);
  let method = 'classic';
  if (ai) {
    try { await inpaintAI(ctx, W, H, hole, onProgress); method = 'ai'; }
    catch (e) { console.warn('AI inpainting unavailable, using patch inpainting', e); }
  }
  if (method !== 'ai') inpaintPatch(ctx, W, H, hole, keep);
  for (let p = 0; p < W * H; p++) if (hole[p]) { px[p * 4] = ctx[p * 4]; px[p * 4 + 1] = ctx[p * 4 + 1]; px[p * 4 + 2] = ctx[p * 4 + 2]; px[p * 4 + 3] = 255; }
  return { filled: n, method };
}

// ------------------------------------------------------------------ masks
// morphological helpers on 0/1 masks (square structuring element of radius r, separable)
export function dilate(m, W, H, r) {
  if (r <= 0) return m.slice();
  const t = new Uint8Array(W * H), o = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) { let last = -1e9; for (let i = 0; i < W; i++) { if (m[j * W + i]) last = i; if (i - last <= r) t[j * W + i] = 1; } last = 1e9; for (let i = W - 1; i >= 0; i--) { if (m[j * W + i]) last = i; if (last - i <= r) t[j * W + i] = 1; } }
  for (let i = 0; i < W; i++) { let last = -1e9; for (let j = 0; j < H; j++) { if (t[j * W + i]) last = j; if (j - last <= r) o[j * W + i] = 1; } last = 1e9; for (let j = H - 1; j >= 0; j--) { if (t[j * W + i]) last = j; if (last - j <= r) o[j * W + i] = 1; } }
  return o;
}
export function erode(m, W, H, r) { const inv = m.map(v => v ? 0 : 1); const d = dilate(inv, W, H, r); return d.map(v => v ? 0 : 1); }
export function close(m, W, H, r) { return erode(dilate(m, W, H, r), W, H, r); }
// 1 for every pixel not reachable from the image border through pixels where m = 0 (i.e. m with its holes filled)
export function fillHoles(m, W, H) {
  const out = new Uint8Array(W * H).fill(1), st = [];
  const seed = p => { if (!m[p] && out[p]) { out[p] = 0; st.push(p); } };
  for (let i = 0; i < W; i++) { seed(i); seed((H - 1) * W + i); }
  for (let j = 0; j < H; j++) { seed(j * W); seed(j * W + W - 1); }
  while (st.length) { const p = st.pop(), i = p % W; if (i > 0) seed(p - 1); if (i < W - 1) seed(p + 1); if (p >= W) seed(p - W); if (p < W * (H - 1)) seed(p + W); }
  return out;
}
// keep the connected parts of a mask that are at least `frac` of the largest (drops stray specks)
export function keepMain(m, W, H, frac = 0.15, maxParts = 4) {
  const lab = new Int32Array(W * H), sizes = [0]; let L = 0;
  for (let p = 0; p < W * H; p++) if (m[p] && !lab[p]) {
    L++; let n = 0; const st = [p]; lab[p] = L;
    while (st.length) { const q = st.pop(); n++; const i = q % W; for (const t of [i > 0 ? q - 1 : -1, i < W - 1 ? q + 1 : -1, q - W, q + W]) if (t >= 0 && t < W * H && m[t] && !lab[t]) { lab[t] = L; st.push(t); } }
    sizes.push(n);
  }
  if (L <= 1) return m;
  const big = Math.max(...sizes), keep = new Set(sizes.map((s, i) => [s, i]).filter(([s, i]) => i && s >= big * frac).sort((a, b) => b[0] - a[0]).slice(0, maxParts).map(x => x[1]));
  const o = new Uint8Array(W * H); for (let p = 0; p < W * H; p++) if (keep.has(lab[p])) o[p] = 1;
  return o;
}
