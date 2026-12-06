#!/usr/bin/env node
// Quick checks for the pure parts of the closet AI: retrieval metrics and garment inpainting.
//   node tools/test-fit-ai.mjs
// (The browser-only parts — SegFormer, FashionSigLIP, MI-GAN — need a browser; MI-GAN's input/output
// contract can be checked by pointing INPAINT_CONFIG at a local ORT build and a stand-in model.)
import assert from 'node:assert/strict';
import { recallAtK, ndcgAtK, reciprocalRank, relevanceFor, evaluate } from '../assets/fit/retrieval-metrics.js';
import { restoreGarment } from '../assets/fit/inpaint.js';

// --- metrics ---------------------------------------------------------------
const ranked = ['A', 'B', 'C', 'D', 'E'];
assert.equal(recallAtK(ranked, ['C'], 1), 0);
assert.equal(recallAtK(ranked, ['C'], 3), 1);
assert.equal(reciprocalRank(ranked, ['C']), 1 / 3);
// DCG@3 = (2^1-1)/log2 2 + (2^2-1)/log2 4 = 2.5 ; ideal = 3 + 1/log2 3
assert.ok(Math.abs(ndcgAtK(ranked, new Map([['C', 2], ['A', 1]]), 3) - 2.5 / (3 + 1 / Math.log2(3))) < 1e-9);
const brands = [{ name: 'A', styles: ['street'], price: 2 }, { name: 'B', styles: ['street'], price: 3 }, { name: 'C', styles: ['luxury'], price: 5 }, { name: 'D', styles: ['luxury'], price: 4 }];
const { rel, exact } = relevanceFor(['c'], brands);
assert.deepEqual(exact, ['C']); assert.equal(rel.get('C'), 2); assert.equal(rel.get('D'), 1); assert.equal(rel.get('A'), undefined);
const ev = evaluate([{ id: 1, ranked, exact: ['C'], rel }, { id: 2, ranked: ['C', 'A'], exact: ['C'], rel }], [1, 3]);
assert.equal(ev.recall[1], 0.5); assert.equal(ev.recall[3], 1); assert.ok(Math.abs(ev.mrr - 2 / 3) < 1e-9);
console.log('metrics ok');

// --- inpainting: a striped garment with an arm-shaped gap must come back striped --------------
const W = 200, H = 240, px = new Uint8ClampedArray(W * H * 4), garment = new Uint8Array(W * H), hole = new Uint8Array(W * H);
const stripe = y => (y % 16) < 4;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const p = y * W + x, inG = x > 30 && x < 170 && y > 20 && y < 225;
  const c = !inG ? [255, 255, 255] : stripe(y) ? [200, 190, 150] : [70, 90, 60];
  px.set([...c, 255], p * 4);
  // a diagonal band (an arm across the body) is hidden
  if (inG && Math.abs((y - 120) - (x - 100) * 0.4) < 9) { hole[p] = 1; px.set([255, 255, 255, 255], p * 4); } else if (inG) garment[p] = 1;
}
const r = await restoreGarment(px, W, H, garment, hole, { ai: false });
assert.equal(r.method, 'classic');
let ok = 0, n = 0, white = 0;
for (let p = 0; p < W * H; p++) if (hole[p]) {
  const y = (p / W) | 0, want = stripe(y) ? [200, 190, 150] : [70, 90, 60];
  const d = Math.abs(px[p * 4] - want[0]) + Math.abs(px[p * 4 + 1] - want[1]) + Math.abs(px[p * 4 + 2] - want[2]);
  n++; if (d < 90) ok++; if (px[p * 4] > 240 && px[p * 4 + 1] > 240) white++;
}
console.log(`inpaint: ${n} hidden px, ${(ok / n * 100).toFixed(1)}% match the stripe that should be there, ${white} left white`);
assert.equal(white, 0); assert.ok(ok / n > 0.85);
console.log('inpaint ok');
