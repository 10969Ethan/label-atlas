// LABEL ATLAS — evaluating "find the brand from a photo" as a retrieval / ranking problem.
//
// One query = one garment photo whose brand is known. The system returns a ranked list of brands.
//   Recall@k  share of the query's relevant brands that appear in the top k (with one true brand per
//             garment this is the hit rate: did the brand make the top k?)
//   nDCG@k    graded relevance with a log-discount on rank, normalized by the best possible order:
//             the true brand counts 2, a close substitute (same main style, price within one tier) 1,
//             so ranking a sensible neighbour high still earns partial credit
//   MRR       mean of 1 / rank of the first exact hit
// Every function is pure, so the same code runs on the page (/closet/ evaluation panel) and in Node
// (tools/eval-brand-retrieval.mjs).

const names = list => list.map(x => typeof x === 'string' ? x : x.name);

// ranked: brand names (or objects with .name), best first; relevant: Set / array of exact answers
export function recallAtK(ranked, relevant, k) {
  const rel = new Set(relevant); if (!rel.size) return 0;
  let hit = 0; for (const n of names(ranked).slice(0, k)) if (rel.has(n)) hit++;
  return hit / rel.size;
}
export function precisionAtK(ranked, relevant, k) {
  const rel = new Set(relevant); let hit = 0;
  for (const n of names(ranked).slice(0, k)) if (rel.has(n)) hit++;
  return hit / k;
}
// rel: Map name → grade (0 = not relevant)
export function dcgAtK(ranked, rel, k) {
  let d = 0; names(ranked).slice(0, k).forEach((n, i) => { const g = rel.get(n) || 0; if (g) d += (2 ** g - 1) / Math.log2(i + 2); });
  return d;
}
export function ndcgAtK(ranked, rel, k) {
  const ideal = [...rel.values()].filter(g => g > 0).sort((a, b) => b - a).slice(0, k);
  let id = 0; ideal.forEach((g, i) => { id += (2 ** g - 1) / Math.log2(i + 2); });
  return id ? dcgAtK(ranked, rel, k) / id : 0;
}
export function reciprocalRank(ranked, relevant) {
  const rel = new Set(relevant), list = names(ranked);
  for (let i = 0; i < list.length; i++) if (rel.has(list[i])) return 1 / (i + 1);
  return 0;
}

// Graded relevance for one garment: exact brand(s) 2; same main style tag and price within one tier 1.
export function relevanceFor(trueNames, brands, { partial = true } = {}) {
  const rel = new Map(), byName = new Map(brands.map(b => [b.name.toLowerCase(), b]));
  const truths = trueNames.map(n => byName.get(String(n).toLowerCase())).filter(Boolean);
  if (partial) for (const t of truths) for (const b of brands) {
    if (b.name === t.name || !b.styles?.length || !t.styles?.length) continue;
    if (b.styles[0] === t.styles[0] && Math.abs((b.price || 3) - (t.price || 3)) <= 1) rel.set(b.name, Math.max(rel.get(b.name) || 0, 1));
  }
  for (const t of truths) rel.set(t.name, 2);
  return { rel, exact: truths.map(t => t.name) };
}

// queries: [{ id, ranked: [...names], exact: [...names], rel: Map }]
export function evaluate(queries, ks = [1, 5, 10]) {
  const per = queries.map(q => {
    const r = { id: q.id, rr: reciprocalRank(q.ranked, q.exact), recall: {}, ndcg: {}, rank: 0 };
    const i = names(q.ranked).findIndex(n => q.exact.includes(n)); r.rank = i >= 0 ? i + 1 : null;
    for (const k of ks) { r.recall[k] = recallAtK(q.ranked, q.exact, k); r.ndcg[k] = ndcgAtK(q.ranked, q.rel, k); }
    return r;
  });
  const mean = f => per.length ? per.reduce((a, p) => a + f(p), 0) / per.length : 0;
  const out = { n: per.length, mrr: mean(p => p.rr), recall: {}, ndcg: {}, ci: {}, perQuery: per };
  for (const k of ks) {
    out.recall[k] = mean(p => p.recall[k]); out.ndcg[k] = mean(p => p.ndcg[k]);
    out.ci['recall@' + k] = bootstrapCI(per.map(p => p.recall[k]));
    out.ci['ndcg@' + k] = bootstrapCI(per.map(p => p.ndcg[k]));
  }
  return out;
}

// 95 % bootstrap interval of a mean (deterministic seed, so the numbers do not jump between runs)
export function bootstrapCI(values, iters = 1000, seed = 12345) {
  if (values.length < 2) return null;
  let s = seed >>> 0; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const means = [];
  for (let t = 0; t < iters; t++) { let sum = 0; for (let i = 0; i < values.length; i++) sum += values[(rnd() * values.length) | 0]; means.push(sum / values.length); }
  means.sort((a, b) => a - b);
  return [means[Math.floor(iters * 0.025)], means[Math.floor(iters * 0.975)]];
}

// A random ranking's expected Recall@k for one exact answer among N candidates: k / N (the floor any
// method has to beat)
export const randomRecall = (k, N) => Math.min(1, k / Math.max(1, N));
