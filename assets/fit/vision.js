// LABEL ATLAS — in-browser garment reading.
// Colour comes from the pixels (instant). Category, style and material come from CLIP,
// run entirely in the browser with transformers.js; nothing is uploaded anywhere.
const TF_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const MODEL = 'Xenova/clip-vit-base-patch32';

export const CATEGORY_PROMPTS = {
  tee: ['a photo of a t-shirt', 'a short sleeve tee shirt'],
  shirt: ['a photo of a button-up shirt', 'a collared shirt jacket'],
  jacket: ['a photo of a jacket', 'a zip-up jacket or blazer'],
  coat: ['a photo of a long coat', 'a trench coat or overcoat'],
  hoodie: ['a photo of a hoodie', 'a crewneck sweatshirt'],
  knit: ['a photo of a knit sweater', 'a wool cardigan'],
  pants: ['a photo of trousers', 'a pair of jeans'],
  shorts: ['a photo of shorts', 'a pair of short pants'],
  skirt: ['a photo of a skirt', 'a pleated skirt'],
  dress: ['a photo of a dress', 'a long one-piece dress'],
  shoes: ['a photo of sneakers', 'a pair of shoes or boots'],
  bag: ['a photo of a bag', 'a tote bag or backpack']
};
export const CATEGORY_LABELS = { tee: 'T 恤', shirt: '襯衫', jacket: '外套', coat: '大衣', hoodie: '帽 T／大學 T', knit: '針織', pants: '長褲', shorts: '短褲', skirt: '裙子', dress: '洋裝', shoes: '鞋子', bag: '包款' };
// category → size-chart type used by the fitting room
export const CATEGORY_TO_TYPE = { tee: 'tee', shirt: 'shirt', jacket: 'jacket', coat: 'jacket', hoodie: 'hoodie', knit: 'hoodie', pants: 'pants', shorts: 'shorts', skirt: null, dress: null, shoes: null, bag: null };

export const STYLE_PROMPTS = {
  avant: ['avant-garde deconstructed fashion with asymmetric draping', 'an experimental black designer garment with raw edges'],
  street: ['streetwear with bold graphics and logos', 'sporty casual athletic clothing'],
  essential: ['a minimal everyday basic garment in plain fabric', 'classic workwear heritage clothing'],
  luxury: ['luxury high fashion runway clothing', 'an elegant tailored garment from a fashion house'],
  outdoor: ['technical outdoor gear made of nylon shell fabric', 'a functional hiking jacket with many zippers']
};
export const STYLE_LABELS = { avant: '前衛與解構', street: '街頭與運動', essential: '日常與工藝', luxury: '時裝與精品', outdoor: '戶外與機能' };

export const MATERIAL_PROMPTS = {
  denim: ['denim fabric'], leather: ['leather'], knit: ['knitted wool'], nylon: ['shiny nylon fabric'], canvas: ['cotton canvas or twill'],
  linen: ['wrinkled linen'], jersey: ['soft cotton jersey'], fleece: ['fleece or sherpa']
};
export const MATERIAL_LABELS = { denim: '丹寧', leather: '皮革', knit: '針織毛料', nylon: '尼龍', canvas: '帆布／斜紋棉', linen: '亞麻', jersey: '棉質針織', fleece: '刷毛' };
export const PATTERN_PROMPTS = {
  solid: ['a plain solid colour garment'], stripe: ['a striped pattern'], check: ['a plaid check pattern'], graphic: ['a garment with a large graphic print or logo'], floral: ['a floral print'], camo: ['camouflage pattern']
};
export const PATTERN_LABELS = { solid: '素色', stripe: '條紋', check: '格紋', graphic: '圖案印花', floral: '花卉', camo: '迷彩' };

const GROUPS = { category: CATEGORY_PROMPTS, style: STYLE_PROMPTS, material: MATERIAL_PROMPTS, pattern: PATTERN_PROMPTS };

let loading = null;
export function clipLoaded() { return !!(loading && loading.done); }

export function loadClip(onProgress) {
  if (loading) return loading.promise;
  loading = { done: false };
  loading.promise = (async () => {
    const T = await import(TF_URL);
    T.env.allowLocalModels = false;
    const files = {};
    const progress_callback = p => {
      if (p.status === 'progress' && p.total) {
        files[p.file] = { loaded: p.loaded, total: p.total };
        const all = Object.values(files);
        const loaded = all.reduce((s, f) => s + f.loaded, 0), total = all.reduce((s, f) => s + f.total, 0);
        onProgress?.({ loaded, total, ratio: total ? loaded / total : 0 });
      }
    };
    const [processor, vision, tokenizer, text] = await Promise.all([
      T.AutoProcessor.from_pretrained(MODEL),
      T.CLIPVisionModelWithProjection.from_pretrained(MODEL, { dtype: 'q8', progress_callback }),
      T.AutoTokenizer.from_pretrained(MODEL),
      T.CLIPTextModelWithProjection.from_pretrained(MODEL, { dtype: 'q8', progress_callback })
    ]);
    // embed every prompt once; average the prompts that describe the same label
    const flat = [];
    for (const [group, labels] of Object.entries(GROUPS))
      for (const [label, prompts] of Object.entries(labels)) prompts.forEach(p => flat.push({ group, label, p }));
    const inputs = tokenizer(flat.map(f => f.p), { padding: true, truncation: true });
    const { text_embeds } = await text(inputs);
    const dim = text_embeds.dims[1], data = text_embeds.data;
    const emb = {};
    flat.forEach((f, i) => {
      const v = normalize(Array.from(data.subarray(i * dim, (i + 1) * dim)));
      const key = f.group + ':' + f.label;
      emb[key] = emb[key] ? emb[key].map((x, j) => x + v[j]) : v;
    });
    const labelEmb = {};
    for (const group of Object.keys(GROUPS)) labelEmb[group] = Object.keys(GROUPS[group]).map(label => ({ label, v: normalize(emb[group + ':' + label]) }));
    loading.done = true;
    return { T, processor, vision, labelEmb };
  })();
  loading.promise.catch(() => { loading = null; });
  return loading.promise;
}

function normalize(v) { const n = Math.hypot(...v) || 1; return v.map(x => x / n); }
function softmax(xs) { const m = Math.max(...xs); const e = xs.map(x => Math.exp(x - m)); const s = e.reduce((a, b) => a + b, 0); return e.map(x => x / s); }

export async function classifyImage(blob, onProgress) {
  const { T, processor, vision, labelEmb } = await loadClip(onProgress);
  const image = await T.RawImage.fromBlob(blob);
  const inputs = await processor(image);
  const { image_embeds } = await vision(inputs);
  const img = normalize(Array.from(image_embeds.data));
  const out = {};
  for (const [group, list] of Object.entries(labelEmb)) {
    const logits = list.map(({ v }) => 100 * v.reduce((s, x, i) => s + x * img[i], 0));
    const probs = softmax(logits);
    out[group] = list.map(({ label }, i) => ({ id: label, p: probs[i] })).sort((a, b) => b.p - a.p);
  }
  return out;
}

// --- colour --------------------------------------------------------------
const NAMED = [
  ['黑', '#1d1d1b'], ['炭灰', '#3c3c3a'], ['灰', '#8a8a86'], ['淺灰', '#c9c8c3'], ['白', '#f3f2ee'], ['米白', '#e9e1cf'], ['卡其', '#b8a27a'], ['駝色', '#a5784c'],
  ['咖啡', '#5e4030'], ['海軍藍', '#1f2a44'], ['藍', '#2f5aa8'], ['淺藍', '#9cb8d6'], ['丹寧藍', '#4a6584'], ['綠', '#3b6e48'], ['橄欖', '#6b6b3a'], ['墨綠', '#25332b'],
  ['紅', '#b0302a'], ['酒紅', '#6d2430'], ['粉紅', '#e7b9b6'], ['貝殼粉', '#e9c8c0'], ['橘', '#d9782d'], ['黃', '#e0c24a'], ['紫', '#6c4f8a'], ['薰衣草', '#b7a7cf']
];
const hexToRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgbToHex = c => '#' + c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
export function nameColor(hex) {
  const [r, g, b] = hexToRgb(hex);
  let best = NAMED[0], bd = Infinity;
  for (const n of NAMED) { const [R, G, B] = hexToRgb(n[1]); const d = (r - R) ** 2 * 0.3 + (g - G) ** 2 * 0.59 + (b - B) ** 2 * 0.11; if (d < bd) { bd = d; best = n; } }
  return best[0];
}

// Dominant garment colour: k-means on centre-weighted pixels, ignoring the background colour seen at the edges.
export async function dominantColors(img, k = 4) {
  const c = document.createElement('canvas'); const S = 96;
  const ratio = img.width / img.height;
  c.width = ratio >= 1 ? S : Math.round(S * ratio); c.height = ratio >= 1 ? Math.round(S / ratio) : S;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
  const { data } = x.getImageData(0, 0, c.width, c.height);
  const W = c.width, H = c.height;
  const edge = [];
  for (let i = 0; i < W; i++) { edge.push(px(i, 0), px(i, H - 1)); }
  for (let j = 0; j < H; j++) { edge.push(px(0, j), px(W - 1, j)); }
  function px(i, j) { const o = (j * W + i) * 4; return [data[o], data[o + 1], data[o + 2], data[o + 3]]; }
  const bg = edge.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map(v => v / edge.length);
  const pts = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = px(i, j); if (p[3] < 128) continue;
    const dbg = Math.hypot(p[0] - bg[0], p[1] - bg[1], p[2] - bg[2]);
    if (dbg < 28) continue;
    const dx = (i / W - 0.5), dy = (j / H - 0.5);
    pts.push({ p, w: 1.4 - Math.hypot(dx, dy) * 1.6 });
  }
  const sample = pts.length > 200 ? pts : (() => { const all = []; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) all.push({ p: px(i, j), w: 1 }); return all; })();
  let cents = Array.from({ length: k }, (_, n) => sample[Math.floor((n + 0.5) * sample.length / k)].p.slice(0, 3));
  let counts = [];
  for (let it = 0; it < 10; it++) {
    const sum = cents.map(() => [0, 0, 0]); counts = cents.map(() => 0);
    for (const { p, w } of sample) {
      let bi = 0, bd = Infinity;
      cents.forEach((cc, n) => { const d = (p[0] - cc[0]) ** 2 + (p[1] - cc[1]) ** 2 + (p[2] - cc[2]) ** 2; if (d < bd) { bd = d; bi = n; } });
      const ww = Math.max(w, 0.05); sum[bi][0] += p[0] * ww; sum[bi][1] += p[1] * ww; sum[bi][2] += p[2] * ww; counts[bi] += ww;
    }
    cents = cents.map((cc, n) => counts[n] ? sum[n].map(v => v / counts[n]) : cc);
  }
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  return cents.map((cc, n) => ({ hex: rgbToHex(cc), share: counts[n] / total }))
    .filter(cc => cc.share > 0.06).sort((a, b) => b.share - a.share)
    .map(cc => ({ ...cc, name: nameColor(cc.hex) }));
}

// --- brand matching --------------------------------------------------------
// styles: {avant: p, ...}; brands: data/brands.json
export function recommendBrands(brands, styles, { category, material, region, exclude = [], limit = 8 } = {}) {
  const st = { ...styles };
  // category/material nudges: technical fabrics read as utility, graphics/hoodies as street, etc.
  const nudge = (k, v) => { st[k] = (st[k] || 0) + v; };
  if (material === 'nylon' || material === 'fleece') nudge('outdoor', 0.18);
  if (category === 'hoodie' || category === 'shoes') nudge('street', 0.12);
  if (category === 'shirt' || material === 'denim' || material === 'canvas') nudge('essential', 0.1);
  if (category === 'coat' || material === 'leather') nudge('luxury', 0.08);
  const sum = Object.values(st).reduce((a, b) => a + b, 0) || 1;
  for (const k in st) st[k] /= sum;
  const ranked = brands.filter(b => !exclude.includes(b.name)).map(b => {
    const s = b.styles.filter(x => x in st);
    let score = s.reduce((a, x) => a + st[x], 0) / Math.sqrt(Math.max(s.length, 1));
    if (b.styles.includes('select')) score += 0.6 * Math.max(...Object.values(st)) * 0.25;
    if (region && b.regions.includes(region)) score *= 1.35;
    const top = s.sort((x, y) => st[y] - st[x])[0];
    return { ...b, score, why: top };
  }).sort((a, b) => b.score - a.score);
  // keep the list varied: at most three brands from one region
  const out = [], perRegion = {};
  for (const b of ranked) {
    const r = b.regions[0] || 'other';
    if (!region && (perRegion[r] || 0) >= 3) continue;
    perRegion[r] = (perRegion[r] || 0) + 1;
    out.push(b);
    if (out.length >= limit) break;
  }
  return out;
}
