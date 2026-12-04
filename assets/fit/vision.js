// LABEL ATLAS — in-browser garment reading.
// Colour comes from the pixels (instant). Category, style and material come from CLIP,
// run entirely in the browser with transformers.js; nothing is uploaded anywhere.
const TF_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const MODEL = 'Xenova/clip-vit-base-patch32';

export const CATEGORY_PROMPTS = {
  tee: ['a photo of a t-shirt', 'a short sleeve tee shirt'],
  shirt: ['a photo of a button-up shirt', 'a collared woven shirt'],
  vest: ['a photo of a sleeveless vest', 'a sleeveless knitted sweater vest'],
  tank: ['a photo of a tank top', 'a sleeveless cotton undershirt'],
  baselayer: ['a close fitting long sleeve base layer top', 'a thermal undershirt'],
  cardigan: ['a photo of a button front cardigan', 'an open front knit cardigan'],
  polo: ['a photo of a polo shirt', 'a short sleeve knit polo with a collar and buttons'],
  jacket: ['a photo of a casual jacket', 'a short zip-up jacket'],
  blazer: ['a tailored blazer with notch lapels', 'a suit jacket with lapels and front buttons', 'a double-breasted sport coat'],
  workjacket: ['a cotton work jacket with patch pockets', 'a chore coat or overshirt jacket'],
  denimjacket: ['a denim jacket', 'a blue jean trucker jacket'],
  leatherjacket: ['a leather jacket', 'a black leather biker jacket'],
  bomber: ['a bomber jacket', 'an MA-1 flight jacket with ribbed cuffs'],
  windbreaker: ['a nylon windbreaker', 'a lightweight shell jacket with a hood'],
  fleece: ['a fleece jacket', 'a fluffy pile fleece zip jacket'],
  puffer: ['a puffer jacket', 'a quilted down jacket'],
  coat: ['a photo of a long overcoat', 'a knee length wool coat'],
  trench: ['a trench coat', 'a belted beige trench coat'],
  hoodie: ['a photo of a hoodie', 'a hooded sweatshirt'],
  sweatshirt: ['a crewneck sweatshirt', 'a plain cotton sweatshirt without a hood'],
  knit: ['a photo of a pullover knit sweater', 'a crewneck wool sweater'],
  pants: ['a photo of casual long trousers', 'a pair of plain long pants'],
  dresspants: ['a pair of tailored suit trousers', 'formal pleated dress pants'],
  jeans: ['a pair of denim jeans', 'blue denim trousers with five pockets'],
  linenpants: ['a pair of linen trousers', 'relaxed lightweight linen pants'],
  chinos: ['a pair of cotton chino trousers', 'khaki twill pants'],
  widepants: ['a pair of wide leg trousers', 'very loose baggy wide pants'],
  cargopants: ['a pair of cargo trousers with flap pockets', 'utility cargo pants'],
  sweatpants: ['a pair of sweatpants', 'jersey jogger pants with elastic waist'],
  shorts: ['a photo of shorts', 'a pair of short pants'],
  skirt: ['a photo of a skirt', 'a pleated skirt'],
  dress: ['a photo of a dress', 'a long one-piece dress'],
  shoes: ['a photo of sneakers', 'a pair of shoes or boots'],
  bag: ['a photo of a bag', 'a tote bag or backpack']
};
export const CATEGORY_LABELS = { tee: 'T 恤', shirt: '襯衫', polo: 'Polo 衫', jacket: '休閒外套', blazer: '西裝外套', workjacket: '工作外套', denimjacket: '牛仔外套', leatherjacket: '皮衣', bomber: '飛行外套', windbreaker: '防風外套', fleece: '刷毛外套', puffer: '羽絨外套', coat: '大衣', trench: '風衣', hoodie: '帽 T', sweatshirt: '大學 T', knit: '針織衫', vest: '背心／針織背心', tank: '無袖內搭', baselayer: '長袖內搭', cardigan: '開襟衫', pants: '一般長褲', dresspants: '西裝褲', jeans: '牛仔褲', linenpants: '亞麻褲', chinos: '卡其褲', widepants: '寬褲', cargopants: '工裝褲', sweatpants: '運動長褲', shorts: '短褲', skirt: '裙子', dress: '洋裝', shoes: '鞋子', bag: '包款' };
// category → size-chart type used by the fitting room
export const CATEGORY_TO_TYPE = { tee: 'tee', polo: 'tee', shirt: 'shirt', jacket: 'jacket', blazer: 'jacket', workjacket: 'jacket', denimjacket: 'jacket', leatherjacket: 'jacket', bomber: 'jacket', windbreaker: 'jacket', fleece: 'jacket', puffer: 'jacket', coat: 'jacket', trench: 'jacket', hoodie: 'hoodie', sweatshirt: 'hoodie', widepants: 'pants', knit: 'knit', vest: 'tee', tank: 'tee', baselayer: 'knit', cardigan: 'jacket', pants: 'pants', dresspants: 'pants', jeans: 'pants', linenpants: 'pants', chinos: 'pants', cargopants: 'pants', sweatpants: 'pants', shorts: 'shorts', skirt: null, dress: null, shoes: null, bag: null };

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

// Phones (or ≤4 GB devices): WASM only. Mobile WebGPU plus the page's WebGL models can run the GPU
// process out of memory, which takes the whole Chrome tab down with it.
let lowMemory = false;
export function setLowMemory(v) { lowMemory = !!v || (self.navigator?.deviceMemory || 8) <= 4; }
// a canvas that works in a worker (OffscreenCanvas) and on older Safari main threads (<canvas>)
function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(w, h);
    return { c, x: c.getContext('2d', { willReadFrequently: true }), blob: o => c.convertToBlob(o) };
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return { c, x: c.getContext('2d', { willReadFrequently: true }), blob: (o = {}) => new Promise(r => c.toBlob(r, o.type || 'image/png', o.quality)) };
}
function blobToDataURL(b) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); }); }
function tuneRuntime(T) {
  // GitHub Pages cannot send the headers multi-threaded WASM needs; on phones ask for one thread
  // straight away instead of letting ONNX Runtime probe (and fail) for SharedArrayBuffer
  const w = T.env?.backends?.onnx?.wasm;
  if (w && (lowMemory || typeof SharedArrayBuffer === 'undefined' || !self.crossOriginIsolated)) { w.numThreads = 1; w.proxy = false; }
}
// The label vectors (CLIP text embeddings of every prompt) never change for a given prompt list,
// so they are computed once and kept in Cache Storage: later readings skip the text model entirely
// (one less 60+ MB download and the slowest step on a phone).
function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
const LABEL_CACHE = 'label-atlas-clip-v1';
async function cachedLabels(key) {
  try { const c = await caches.open(LABEL_CACHE); const r = await c.match('/labels/' + key); return r ? await r.json() : null; } catch { return null; }
}
async function storeLabels(key, data) {
  try { const c = await caches.open(LABEL_CACHE); await c.put('/labels/' + key, new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } })); } catch {}
}
async function loadOnDevice(factory, progress_callback, report) {
  const gpu = lowMemory ? null : await navigator.gpu?.requestAdapter?.().catch(() => null);
  for (const device of gpu ? ['webgpu', 'wasm'] : ['wasm']) {
    report?.({stage: '初始化模型 · ' + device.toUpperCase()});
    try { return await factory({device, dtype: 'q8', progress_callback}); }
    catch (error) {
      if (device === 'wasm') throw error;
      console.warn('WebGPU initialization failed, retrying with WASM', error);
    }
  }
}
let loading = null;
export function clipLoaded() { return !!(loading && loading.done); }

export function loadClip(onProgress) {
  if (loading) return loading.promise;
  loading = { done: false };
  loading.promise = (async () => {
    const T = await import(TF_URL);
    T.env.allowLocalModels = false;
    tuneRuntime(T);
    const files = {};
    const progress_callback = p => {
      if (p.status === 'progress' && p.total) {
        files[p.file] = { loaded: p.loaded, total: p.total };
        const all = Object.values(files);
        const loaded = all.reduce((s, f) => s + f.loaded, 0), total = all.reduce((s, f) => s + f.total, 0);
        onProgress?.({ loaded, total, ratio: total ? loaded / total : 0 });
      }
    };
    // phones compute one prompt per label the first time (half the work); desktops use them all
    const lite = lowMemory;
    const flat = [];
    for (const [group, labels] of Object.entries(GROUPS))
      for (const [label, prompts] of Object.entries(labels))
        (lite ? prompts.slice(0, 1) : prompts).forEach(p => flat.push({ group, label, p }));
    const key = hashStr(MODEL + JSON.stringify(flat));
    let labelEmb = await cachedLabels(key);
    if (!labelEmb) {
      // text first, then free it, so the two halves of CLIP are never in memory together
      const tokenizer = await T.AutoTokenizer.from_pretrained(MODEL);
      const text = await loadOnDevice(opts => T.CLIPTextModelWithProjection.from_pretrained(MODEL, opts), progress_callback, onProgress);
      const emb = {};
      try {
        const B = lite ? 8 : 4;
        for (let i = 0; i < flat.length; i += B) {
          const batch = flat.slice(i, i + B);
          onProgress?.({stage: '初始化風格詞彙 ' + Math.min(flat.length, i + B) + ' / ' + flat.length + '（只有第一次需要）'});
          const { text_embeds } = await text(tokenizer(batch.map(f => f.p), { padding: true, truncation: true }));
          const dim = text_embeds.dims[1];
          batch.forEach((f, j) => {
            const v = normalize(Array.from(text_embeds.data.subarray(j * dim, (j + 1) * dim)));
            const k2 = f.group + ':' + f.label;
            emb[k2] = emb[k2] ? emb[k2].map((x, k) => x + v[k]) : v;
          });
          text_embeds.dispose?.();
        }
      } finally { await text.dispose?.(); }
      labelEmb = {};
      for (const group of Object.keys(GROUPS)) labelEmb[group] = Object.keys(GROUPS[group]).map(label => ({ label, v: normalize(emb[group + ':' + label]).map(x => Math.round(x * 1e5) / 1e5) }));
      await storeLabels(key, labelEmb);
    }
    const processor = await T.AutoProcessor.from_pretrained(MODEL);
    const vision = await loadOnDevice(opts => T.CLIPVisionModelWithProjection.from_pretrained(MODEL, opts), progress_callback, onProgress);
    loading.done = true;
    return { T, processor, vision, labelEmb };
  })();
  loading.promise.catch(() => { loading = null; });
  return loading.promise;
}

function normalize(v) { const n = Math.hypot(...v) || 1; return v.map(x => x / n); }
function softmax(xs) { const m = Math.max(...xs); const e = xs.map(x => Math.exp(x - m)); const s = e.reduce((a, b) => a + b, 0); return e.map(x => x / s); }

async function embedImage(blob, onProgress) {
  const { T, processor, vision, labelEmb } = await loadClip(onProgress);
  const image = await T.RawImage.fromBlob(blob);
  const inputs = await processor(image);
  const { image_embeds } = await vision(inputs);
  return { img: normalize(Array.from(image_embeds.data)), labelEmb };
}
function scoreGroups(img, labelEmb, only = {}) {
  const out = {};
  for (const [group, all] of Object.entries(labelEmb)) {
    const list = only[group] ? all.filter(x => only[group].includes(x.label)) : all;
    const logits = list.map(({ v }) => 100 * v.reduce((s, x, i) => s + x * img[i], 0));
    const probs = softmax(logits);
    out[group] = list.map(({ label }, i) => ({ id: label, p: probs[i] })).sort((a, b) => b.p - a.p);
  }
  return out;
}
// only: optional { category: ['tee', 'shirt', …] } to restrict a group to some labels
export async function classifyImage(blob, onProgress, only) {
  const { img, labelEmb } = await embedImage(blob, onProgress);
  return scoreGroups(img, labelEmb, only);
}

// --- whole-outfit reading ----------------------------------------------------
// A clothes-parsing model (SegFormer trained on ATR) finds each garment on a person;
// every piece is then cropped and read by CLIP on its own.
const SEG_MODEL = 'Xenova/segformer_b2_clothes';
export const SLOT_LABELS = { top: '上身', outer: '外套', bottom: '下身', dress: '洋裝', shoes: '鞋子', bag: '包款', hat: '帽子', scarf: '圍巾' };
// outerwear (the order is how the chips are shown)
export const OUTER_CATEGORIES = ['jacket', 'blazer', 'workjacket', 'denimjacket', 'leatherjacket', 'bomber', 'windbreaker', 'fleece', 'puffer', 'coat', 'trench'];
const LONG_COATS = ['coat', 'trench'];
// how each outer garment is drawn on the 3D mannequin (fit3d setGarment extras)
export const CATEGORY_GARMENT_STYLE = { blazer: { lapel: true, open: false }, coat: { lapel: true, open: false }, trench: { lapel: true, open: false }, cardigan: { open: true },
  jacket: { open: false }, workjacket: { open: false }, denimjacket: { open: false }, leatherjacket: { open: false }, bomber: { open: false }, windbreaker: { open: false }, fleece: { open: false }, puffer: { open: false } };
export const SLOT_CATEGORIES = {
  top: ['tee', 'polo', 'shirt', 'vest', 'tank', 'baselayer', 'knit', 'cardigan', 'hoodie', 'sweatshirt', ...OUTER_CATEGORIES],
  bottom: ['pants', 'dresspants', 'jeans', 'chinos', 'widepants', 'cargopants', 'linenpants', 'sweatpants', 'shorts', 'skirt'],
  dress: ['dress'], shoes: ['shoes'], bag: ['bag'], hat: null, scarf: null
};
const SEG_SLOTS = {
  'upper-clothes': 'top', 'upper clothes': 'top', pants: 'bottom', skirt: 'bottom', dress: 'dress',
  'left-shoe': 'shoes', 'right-shoe': 'shoes', 'left shoe': 'shoes', 'right shoe': 'shoes', bag: 'bag', hat: 'hat', scarf: 'scarf'
};
const PERSON_PARTS = ['face', 'hair', 'left-arm', 'right-arm', 'left-leg', 'right-leg', 'left arm', 'right arm', 'left leg', 'right leg'];
let segLoading = null;
export function segLoaded() { return !!(segLoading && segLoading.done); }
export function loadSegmenter(onProgress) {
  if (segLoading) return segLoading.promise;
  segLoading = { done: false };
  segLoading.promise = (async () => {
    const T = await import(TF_URL);
    T.env.allowLocalModels = false;
    tuneRuntime(T);
    const progress_callback = p => { if (p.status === 'progress' && p.total) onProgress?.({ loaded: p.loaded, total: p.total, ratio: p.loaded / p.total }); };
    const seg = await loadOnDevice(opts => T.pipeline('image-segmentation', SEG_MODEL, opts), progress_callback, onProgress);
    segLoading.done = true;
    return { T, seg };
  })();
  segLoading.promise.catch(() => { segLoading = null; });
  return segLoading.promise;
}
export async function unloadSegmenter() {
  const s = segLoading; segLoading = null;
  if (!s) return;
  try { const { seg } = await s.promise; await seg?.dispose?.(); } catch {}
}

// img: HTMLImageElement. Returns { person, pieces: [{slot, box, crop (dataURL), blob, colors, area, mask}] , width, height }
export async function segmentOutfit(img, onProgress) {
  const { T, seg } = await loadSegmenter(onProgress);
  onProgress?.({stage: '拆解中 · 尋找衣物輪廓'});
  const r = Math.min(1, (lowMemory ? 512 : 640) / Math.max(img.width, img.height));
  const W = Math.max(1, Math.round(img.width * r)), H = Math.max(1, Math.round(img.height * r));
  const cv = makeCanvas(W, H), x = cv.x;
  x.drawImage(img, 0, 0, W, H);
  const pixels = x.getImageData(0, 0, W, H).data;
  const out = await seg(await T.RawImage.fromBlob(await cv.blob({ type: 'image/jpeg', quality: .92 })));
  // merge masks per slot
  const slots = {}; let personPx = 0;
  for (const o of out) {
    const label = String(o.label || '').toLowerCase();
    const m = o.mask; if (!m) continue;
    const data = m.data, mw = m.width, mh = m.height, ch = m.channels || 1;
    const count = () => { let n = 0; for (let i = 0; i < data.length; i += ch) if (data[i] > 127) n++; return n; };
    if (PERSON_PARTS.includes(label)) { personPx += count(); continue; }
    const slot = SEG_SLOTS[label]; if (!slot) continue;
    const mask = slots[slot]?.mask || new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const mi = (Math.min(mh - 1, Math.floor(j * mh / H)) * mw + Math.min(mw - 1, Math.floor(i * mw / W))) * ch;
      if (data[mi] > 127) mask[j * W + i] = 1;
    }
    slots[slot] = { mask, labels: [...(slots[slot]?.labels || []), label] };
  }
  const pieces = [];
  for (const [slot, { mask, labels }] of Object.entries(slots)) {
    let n = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (mask[j * W + i]) { n++; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    const area = n / (W * H);
    if (area < (slot === 'shoes' || slot === 'hat' ? 0.004 : 0.012)) continue;
    const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.06);
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
    const cw = x1 - x0 + 1, chh = y1 - y0 + 1;
    // the piece on a white ground, so CLIP and the colour reader only see this garment
    const cc = makeCanvas(cw, chh);
    const cx = cc.x; const id = cx.createImageData(cw, chh);
    const sample = [];
    for (let j = 0; j < chh; j++) for (let i = 0; i < cw; i++) {
      const si = ((y0 + j) * W + (x0 + i)), di = (j * cw + i) * 4, on = mask[si];
      id.data[di] = on ? pixels[si * 4] : 255; id.data[di + 1] = on ? pixels[si * 4 + 1] : 255; id.data[di + 2] = on ? pixels[si * 4 + 2] : 255; id.data[di + 3] = 255;
      if (on && (i + j) % 2 === 0) sample.push([pixels[si * 4], pixels[si * 4 + 1], pixels[si * 4 + 2]]);
    }
    cx.putImageData(id, 0, 0);
    const pblob = await cc.blob({type:'image/jpeg',quality:.9});
    pieces.push({
      slot, labels, area, box: [x0 / W, y0 / H, cw / W, chh / H], blob: pblob, crop: await blobToDataURL(pblob),
      colors: kmeansColors(sample), mask, fixed: labels.includes('skirt') ? 'skirt' : labels.includes('dress') ? 'dress' : null
    });
  }
  const order = ['hat', 'scarf', 'top', 'dress', 'bottom', 'shoes', 'bag'];
  pieces.sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot));
  return { person: personPx / (W * H) > 0.01, pieces, width: W, height: H };
}

// Run CLIP on every piece. Returns pieces with category / material / pattern filled in, and
// the style of the whole outfit (from the full photo).
export async function readOutfit(fullBlob, pieces, onProgress) {
  const styles = {}; let area = 0;
  for (const p of pieces) {
    const cats = p.fixed ? [p.fixed] : SLOT_CATEGORIES[p.slot];
    if (!cats) { p.category = null; continue; }
    const { img, labelEmb } = await embedImage(p.blob, onProgress);
    onProgress?.({stage: '逐件辨識 · ' + SLOT_LABELS[p.slot]});
    const r = scoreGroups(img, labelEmb, { category: p.slot === 'bottom' && !p.fixed ? SLOT_CATEGORIES.bottom.filter(c=>c!=='skirt') : cats });
    for (const {id,p:weight} of r.style) styles[id] = (styles[id] || 0) + weight * p.area;
    area += p.area;
    p.ai = r;
    p.category = r.category[0].id;
    p.material = r.material[0].p > 0.3 ? r.material[0].id : null;
    p.pattern = r.pattern[0].id;
    p.styles = Object.fromEntries(r.style.map(x => [x.id, x.p]));
    // an open jacket over a tee is still "outerwear": remember the runner-up as the inner layer
    if (p.slot === 'top' && OUTER_CATEGORIES.includes(p.category)) { const inner = r.category.find(c => ['tee', 'polo', 'shirt', 'knit', 'hoodie', 'sweatshirt', 'vest', 'tank', 'baselayer', 'cardigan'].includes(c.id)); if (inner && inner.p > 0.18) p.inner = inner.id; }
  }
  // length decides coat vs jacket: a long coat reaches well down the trousers, a blazer or
  // jacket stops around the hips. CLIP alone mixes them up on photos of people.
  const top = pieces.find(p => p.slot === 'top' && p.ai), bot = pieces.find(p => p.slot === 'bottom' && p.box);
  if (top && bot) {
    const reach = (top.box[1] + top.box[3] - bot.box[1]) / Math.max(bot.box[3], 1e-3); // share of the trousers covered
    const ranked = top.ai.category.filter(c => OUTER_CATEGORIES.includes(c.id));
    if (LONG_COATS.includes(top.category) && reach < 0.38) { const alt = ranked.find(c => !LONG_COATS.includes(c.id)); if (alt) top.category = alt.id; }
    else if (OUTER_CATEGORIES.includes(top.category) && !LONG_COATS.includes(top.category) && reach > 0.55) { const alt = ranked.find(c => LONG_COATS.includes(c.id)); if (alt) top.category = alt.id; }
    top.reach = Math.round(reach * 100) / 100;
  }
  return { styles: Object.fromEntries(Object.entries(styles).map(([k,v]) => [k,v/(area||1)])), pieces };
}

function kmeansColors(sample, k = 3) {
  if (sample.length < 20) return [];
  let cents = Array.from({ length: k }, (_, n) => sample[Math.floor((n + 0.5) * sample.length / k)].slice());
  let counts = [];
  for (let it = 0; it < 10; it++) {
    const sum = cents.map(() => [0, 0, 0]); counts = cents.map(() => 0);
    for (const p of sample) {
      let bi = 0, bd = Infinity;
      cents.forEach((cc, n) => { const d = (p[0] - cc[0]) ** 2 + (p[1] - cc[1]) ** 2 + (p[2] - cc[2]) ** 2; if (d < bd) { bd = d; bi = n; } });
      sum[bi][0] += p[0]; sum[bi][1] += p[1]; sum[bi][2] += p[2]; counts[bi]++;
    }
    cents = cents.map((cc, n) => counts[n] ? sum[n].map(v => v / counts[n]) : cc);
  }
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  return cents.map((cc, n) => ({ hex: rgbToHex(cc), share: counts[n] / total })).filter(c => c.share > 0.08).sort((a, b) => b.share - a.share).map(c => ({ ...c, name: nameColor(c.hex) }));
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
  c.width = ratio >= 1 ? S : Math.max(1, Math.round(S * ratio)); c.height = ratio >= 1 ? Math.max(1, Math.round(S / ratio)) : S;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
  const { data } = x.getImageData(0, 0, c.width, c.height);
  const W = c.width, H = c.height;
  const sample = [];
  for(let j=Math.floor(H*.43); j<Math.ceil(H*.76); j++)
    for(let i=Math.floor(W*.33); i<Math.ceil(W*.67); i++) {
      const o=(j*W+i)*4;
      if(data[o+3]>127) sample.push({p:Array.from(data.slice(o,o+3)),w:1});
    }
  if (!sample.length) return [];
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
// price tier of a brand (1 平價 … 5 精品); budget = highest tier wanted (5 = luxury only)
export const PRICE_TIERS = [null,
  { label: '平價', range: '一件約 NT$1,000 以下' }, { label: '中價', range: '一件約 NT$1,000–3,000' },
  { label: '中高價', range: '一件約 NT$3,000–8,000' }, { label: '高價', range: '一件約 NT$8,000–20,000' }, { label: '精品', range: '一件約 NT$20,000 以上' }];
export function withinBudget(b, budget) { if (!budget) return true; const t = b.price || 3; return budget >= 5 ? t === 5 : t <= budget; }
export function recommendBrands(brands, styles, { category, material, region, kind, budget, exclude = [], limit = 8 } = {}) {
  const st = { ...styles };
  // category/material nudges: technical fabrics read as utility, graphics/hoodies as street, etc.
  const nudge = (k, v) => { st[k] = (st[k] || 0) + v; };
  if (material === 'nylon' || material === 'fleece') nudge('outdoor', 0.18);
  if (['hoodie', 'sweatshirt', 'bomber', 'shoes'].includes(category)) nudge('street', 0.12);
  if (category === 'shirt' || material === 'denim' || material === 'canvas') nudge('essential', 0.1);
  if (['coat', 'trench', 'blazer'].includes(category) || material === 'leather') nudge('luxury', 0.08);
  const sum = Object.values(st).reduce((a, b) => a + b, 0) || 1;
  for (const k in st) st[k] /= sum;
  const ranked = brands.filter(b => !exclude.includes(b.name) && (!kind || b.styles.includes(kind)) && withinBudget(b, budget)).map(b => {
    const s = b.styles.filter(x => x in st);
    if (!s.length && kind) s.push(...Object.keys(st).filter(x => b.styles.includes(x)));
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
    const tk = 'p' + (b.price || 3);
    if (!budget && (perRegion[tk] || 0) >= Math.ceil(limit / 2)) continue; // mix price levels
    perRegion[tk] = (perRegion[tk] || 0) + 1;
    perRegion[r] = (perRegion[r] || 0) + 1;
    out.push(b);
    if (out.length >= limit) break;
  }
  return out;
}
