#!/usr/bin/env node
// Photo → brand retrieval, evaluated offline with Recall@k, nDCG@k and MRR.
//
//   node tools/eval-brand-retrieval.mjs <eval.json | closet-export.json> [--sweep] [--json]
//
// Input: the file from「匯出評估資料」on /closet/ (or a whole closet export: items with a `brand`).
// Each item is one query; the brand list is data/brands.json. Prints one row per method:
//   random            expected score of a random ranking (k / N)
//   style             the style-score ranking (recommendBrands without visual scores)
//   style+visual      style blended with the photo↔brand similarity (items read by the new model)
// --sweep also tries several visual weights. Picking the weight on the same items you report is
// optimistic: tune on one export, report on another.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { recommendBrands } from '../assets/fit/vision.js';
import { evaluate, relevanceFor, randomRecall } from '../assets/fit/retrieval-metrics.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), file = args.find(a => !a.startsWith('--'));
if (!file) { console.error('usage: node tools/eval-brand-retrieval.mjs <eval.json> [--sweep] [--json]'); process.exit(2); }
const brands = JSON.parse(readFileSync(join(ROOT, 'data/brands.json'), 'utf8'));
const raw = JSON.parse(readFileSync(file, 'utf8'));
const known = new Set(brands.map(b => b.name.toLowerCase()));
const items = (raw.items || []).filter(i => i.brand && i.styles && known.has(String(i.brand).trim().toLowerCase()));
if (!items.length) { console.error('no items with a brand from data/brands.json'); process.exit(1); }
const KS = [1, 5, 10];

function run(list, w) {
  return evaluate(list.map(i => {
    const ranked = recommendBrands(brands, i.styles, { category: i.category, material: i.material, limit: brands.length, diversify: false, visual: w != null ? i.vis : null, visualWeight: w ?? 0 });
    const { rel, exact } = relevanceFor([String(i.brand).trim()], brands);
    return { id: i.id, ranked: ranked.map(b => b.name), exact, rel };
  }), KS);
}
const N = brands.length, rows = [];
rows.push({ method: 'random', n: items.length, recall: Object.fromEntries(KS.map(k => [k, randomRecall(k, N)])), ndcg: {}, mrr: Array.from({ length: N }, (_, i) => 1 / (i + 1)).reduce((a, b) => a + b, 0) / N });
rows.push({ method: 'style', n: items.length, ...run(items, null) });
const vis = items.filter(i => i.vis);
if (vis.length) {
  rows.push({ method: 'style (visual subset)', n: vis.length, ...run(vis, null) });
  const weights = args.includes('--sweep') ? [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8] : [null];
  for (const w of weights) rows.push({ method: 'style+visual' + (w != null ? ` w=${w}` : ''), n: vis.length, ...run(vis, w ?? (vis[0].vw || 0.35)) });
}
if (args.includes('--json')) { console.log(JSON.stringify(rows.map(({ perQuery, ...r }) => r), null, 1)); process.exit(0); }
const pct = v => v == null ? '   —  ' : (v * 100).toFixed(1).padStart(5) + '%';
console.log(`brands N=${N}, queries=${items.length} (with visual scores: ${vis.length})\n`);
console.log('method'.padEnd(24) + '  n  ' + KS.map(k => `R@${k}`.padStart(7)).join('') + '  nDCG@5 nDCG@10    MRR');
for (const r of rows) console.log(r.method.padEnd(24) + String(r.n).padStart(3) + '  ' + KS.map(k => pct(r.recall[k]).padStart(7)).join('') + '  ' + pct(r.ndcg[5]) + '  ' + pct(r.ndcg[10]) + '  ' + r.mrr.toFixed(3));
