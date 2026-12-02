// LABEL ATLAS — read a hang tag or care label from a photo.
// OCR runs in the browser (tesseract.js, English + Traditional Chinese, downloaded once and cached);
// the text is then parsed for brand, size, Asian size codes (170/92A), waist/inseam, fibre content,
// product code and country of origin. Nothing is uploaded.
const TESS_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

let tessLoading = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  return tessLoading ||= new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = TESS_URL; s.async = true;
    s.onload = () => res(window.Tesseract); s.onerror = () => { tessLoading = null; rej(Error('文字辨識元件下載失敗，請確認網路連線')); };
    document.head.appendChild(s);
  });
}

// Grey, contrast-stretched, at most 1600 px: what OCR reads best, and small enough for phones.
export async function prepareTagImage(blob, rotate = 0) {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const swap = rotate % 180 !== 0, c = document.createElement('canvas');
  c.width = swap ? h : w; c.height = swap ? w : h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.translate(c.width / 2, c.height / 2); x.rotate(rotate * Math.PI / 180); x.drawImage(bmp, -w / 2, -h / 2, w, h);
  bmp.close();
  const id = x.getImageData(0, 0, c.width, c.height), d = id.data, hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) { const g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0; d[i] = g; hist[g]++; }
  // stretch between the 2nd and 98th percentile
  const n = d.length / 4; let lo = 0, hi = 255, acc = 0;
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc > n * 0.02) { lo = i; break; } }
  acc = 0; for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc > n * 0.02) { hi = i; break; } }
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) { const v = Math.max(0, Math.min(255, (d[i] - lo) * 255 / span)); d[i] = d[i + 1] = d[i + 2] = v; }
  x.setTransform(1, 0, 0, 1, 0, 0); x.putImageData(id, 0, 0);
  return c;
}

export async function ocrTag(canvas, onProgress) {
  const T = await loadTesseract();
  onProgress?.({ stage: '下載文字辨識資料（第一次約 15 MB）' });
  const worker = await T.createWorker(['eng', 'chi_tra'], 1, {
    logger: m => {
      if (m.status === 'recognizing text') onProgress?.({ stage: '辨識文字', ratio: m.progress });
      else if (/loading|initializ/.test(m.status)) onProgress?.({ stage: m.status.includes('language') ? '載入語言資料' : '初始化文字辨識', ratio: m.progress });
    }
  });
  try {
    const { data } = await worker.recognize(canvas);
    return { text: data.text || '', confidence: data.confidence || 0 };
  } finally { await worker.terminate(); canvas.width = canvas.height = 0; }
}

// ------------------------------------------------------------------ parsing
const LETTER = ['XXXS', 'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '4XL', '5XL'];
const FIBRES = [
  ['棉', /綿|棉|면|COTTON|COTON|ALGOD[OÓ]N|コットン/],
  ['聚酯纖維', /聚酯|滌綸|涤纶|POLYESTER|POLYESTERE|ポリエステル/],
  ['尼龍', /尼龍|尼龙|錦綸|锦纶|NYLON|POLYAMIDE|ナイロン/],
  ['羊毛', /羊毛|WOOL|LAINE|ウール/],
  ['喀什米爾', /喀什米爾|羊絨|CASHMERE|カシミヤ/],
  ['亞麻', /亞麻|亚麻|苧麻|LINEN|FLAX|リネン|麻/],
  ['嫘縈', /嫘縈|嫘萦|人造絲|粘膠|黏膠|RAYON|VISCOSE|レーヨン/],
  ['萊賽爾', /萊賽爾|天絲|LYOCELL|TENCEL|リヨセル/],
  ['莫代爾', /莫代爾|MODAL/],
  ['彈性纖維', /彈性纖維|聚氨酯|氨綸|SPANDEX|ELASTANE|ELASTHANE|POLYURETHANE|ポリウレタン/],
  ['壓克力', /壓克力|亞克力|腈綸|ACRYLIC|アクリル/],
  ['蠶絲', /蠶絲|真絲|SILK|シルク/],
  ['皮革', /皮革|真皮|LEATHER/]
];
// fibre → the closet's material tags
export const FIBRE_TO_MATERIAL = { 棉: 'jersey', 聚酯纖維: 'nylon', 尼龍: 'nylon', 羊毛: 'knit', 喀什米爾: 'knit', 亞麻: 'linen', 皮革: 'leather', 壓克力: 'knit' };

const keyOf = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s·.'’&+\-_/]/g, '');
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]; dp[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = dp[j]; dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return dp[b.length];
}

export function findBrand(text, brands) {
  const flat = keyOf(text), words = String(text).normalize('NFKC').split(/[^\p{L}\p{N}&'’.]+/u).map(keyOf).filter(w => w.length >= 4);
  let best = null;
  for (const b of brands) {
    for (const n of [b.name, ...(b.zh || [])]) {
      const k = keyOf(n); if (k.length < 2) continue;
      // short names (GU, H&M, NET, Lee) only count as a whole word
      const cjk = /[぀-ヿ一-鿿]/.test(k);
      const word = k.replace(/[^a-z0-9]/g, '');
      const hit = k.length >= 4 || cjk ? flat.includes(k) : !!word && new RegExp('(^|[^a-z0-9])' + word + '($|[^a-z0-9])', 'i').test(String(text).normalize('NFKC').toLowerCase().replace(/[&’'.]/g, ''));
      if (hit && (!best || k.length > best.len)) best = { name: b.name, len: k.length, via: n === b.name ? 'name' : 'alias' };
    }
  }
  if (best) return best;
  // one OCR slip is common on logos (UNlQLO, ZAPA): allow one edit on longer names
  for (const b of brands) {
    const k = keyOf(b.name); if (k.length < 5) continue;
    for (const w of words) if (lev(w, k) <= 1) return { name: b.name, len: k.length, via: 'fuzzy' };
  }
  return null;
}

const SIZE_WORDS = /\b(?:EUR?|USA?|UK|MEX|JP|CN|KR|INT)\b|SIZE|尺寸|尺碼|尺码|號型|号型|サイズ|규격|사이즈|TAILLE|TALLA|GR(?:Ö|O)SSE/i;

export function parseTag(raw, brands = []) {
  // OCR puts spaces between CJK characters (商 品 編號): join them back
  const text = String(raw || '').normalize('NFKC').replace(/([\u3040-\u30ff\u4e00-\u9fff])[ \t]+(?=[\u3040-\u30ff\u4e00-\u9fff])/g, '$1');
  const up = text.toUpperCase();
  const lines = up.split(/\n+/).map(l => l.trim()).filter(Boolean);
  const out = { raw: text, brand: findBrand(text, brands), size: null, sizes: [], asia: null, waist: null, inseam: null, eu: null, materials: [], code: null, origin: null, kind: null };

  // garment kind hints
  if (/褲|裤|PANTS|TROUSER|JEANS|DENIM PANT|SHORTS|BOTTOM|スラックス|パンツ/.test(up)) out.kind = 'bottom';
  else if (/上衣|襯衫|衬衫|外套|T恤|SHIRT|JACKET|TEE|HOODIE|SWEAT|KNIT|COAT|トップス|シャツ/.test(up)) out.kind = 'top';

  // Asian size code: 170/92A (height / chest-or-waist + body type)
  const am = up.match(/(1[4-9]\d)\s*[\/／]\s*(\d{2,3})\s*([ABCY])?(?![0-9])/);
  if (am) {
    const height = +am[1], girth = +am[2], type = am[3] || '';
    const waist = out.kind === 'bottom' || girth < 80;
    out.asia = { code: `${height}/${girth}${type}`, height, girth, type, part: waist ? 'waist' : 'chest' };
  }
  // letter sizes, preferring the ones on a "SIZE" line or next to the Asian code
  const cands = [];
  lines.forEach((l, li) => {
    const near = SIZE_WORDS.test(l) || (li > 0 && SIZE_WORDS.test(lines[li - 1])) || (am && l.includes(am[0].replace(/\s/g, '').slice(0, 3)));
    const re = /(?:^|[^A-Z0-9])(XXXS|XXS|XS|XXXL|XXL|XL|[2-5]XL|[2-5]X|S|M|L|LL|3L|4L|F|FREE|FREE SIZE|ONE SIZE|OS)(?=$|[^A-Z0-9])/g;
    let m;
    while ((m = re.exec(l))) {
      let s = m[1].replace(/^([2-5])X$/, '$1XL').replace(/^2XL$/, 'XXL').replace(/^3XL$/, 'XXXL').replace(/^LL$/, 'XL').replace(/^3L$/, 'XXL').replace(/^4L$/, 'XXXL');
      if (/^(F|FREE|FREE SIZE|ONE SIZE|OS)$/.test(s)) s = 'F';
      if ((s === 'F' || s === 'S' || s === 'M' || s === 'L') && !near && l.length > 6) continue; // lone letters inside running text
      cands.push({ s, score: (near ? 3 : 1) + (l.length <= 12 ? 1 : 0) });
    }
  });
  // "M(170/92A)" style
  const pm = up.match(/(XXS|XS|S|M|L|XL|XXL|[2-5]XL)\s*[\(（]\s*1[4-9]\d\s*[\/／]/);
  if (pm) cands.push({ s: pm[1], score: 6 });
  // Japanese women's 号, EU numbers, Korean chest sizes near a SIZE word
  const nm = up.match(/(?:SIZE|尺寸|尺碼|サイズ|사이즈)\s*[:：]?\s*(\d{1,3})(?![\d\/／])/);
  if (nm) {
    const v = +nm[1];
    if (v >= 85 && v <= 120 && v % 5 === 0) out.kr = v;              // 90 / 95 / 100 / 105 (Korea, chest cm)
    else if (v >= 32 && v <= 60 && v % 2 === 0) out.eu = v;          // EU 44–56 (men) or 34–44 (women)
    else if (v <= 5) out.jp = v;                                     // 0–5 (Japanese designer sizing)
    cands.push({ s: String(v), score: 2 });
  }
  const jgo = up.match(/(\d{1,2})\s*号/); if (jgo && +jgo[1] >= 5 && +jgo[1] <= 21) { out.jpgo = +jgo[1]; cands.push({ s: jgo[1] + '号', score: 2 }); }
  // waist / inseam in inches: W30 L32, 30x32, 腰圍 76
  const wl = up.match(/W\s*(2[4-9]|3\d|4[0-4])\b(?:[^\n]{0,6}?L\s*(2[6-9]|3[0-6]))?/) || up.match(/\b(2[6-9]|3\d|4[0-2])\s*[X×]\s*(2[6-9]|3[0-6])\b/);
  if (wl) { out.waist = Math.round(+wl[1] * 2.54); if (wl[2]) out.inseam = Math.round(+wl[2] * 2.54); out.kind ||= 'bottom'; cands.push({ s: 'W' + wl[1] + (wl[2] ? ' L' + wl[2] : ''), score: 4 }); }
  const wc = up.match(/腰圍|腰围|WAIST/) && up.match(/(?:腰圍|腰围|WAIST)\s*[:：]?\s*(\d{2,3})\s*(?:CM)?/);
  if (wc && +wc[1] >= 56 && +wc[1] <= 130) { out.waist = +wc[1]; out.kind ||= 'bottom'; }
  const merged = new Map();
  for (const c of cands) merged.set(c.s, (merged.get(c.s) || 0) + c.score);
  out.sizes = [...merged].sort((a, b) => b[1] - a[1]).map(([s]) => s);
  out.size = out.sizes.find(s => LETTER.includes(s) || s === 'F') || out.sizes[0] || null;

  // fibre content: every fibre with the nearest percentage on the same line
  for (const l of lines) {
    for (const [name, re] of FIBRES) {
      const m = l.match(re); if (!m) continue;
      if (name === '亞麻' && m[0] === '麻' && /大麻|麻煩/.test(l)) continue;
      const at = m.index, end = at + m[0].length, nums = [...l.matchAll(/(\d{1,3}(?:[.,]\d)?)\s*%/g)];
      if (!nums.length) continue;
      // "棉 100%" (number after) is the usual order; "100% COTTON" (before) the other
      const after = nums.find(n => n.index >= end && n.index - end <= 8);
      const before = [...nums].reverse().find(n => n.index + n[0].length <= at && at - (n.index + n[0].length) <= 4);
      const numFirst = /^[^\p{L}]*\d{1,3}(?:[.,]\d)?\s*%/u.test(l);
      const near = (numFirst ? before || after : after || before) || nums.sort((a, b) => Math.abs(a.index - at) - Math.abs(b.index - at))[0];
      const pct = parseFloat(near[1].replace(',', '.'));
      if (pct > 0 && pct <= 100 && !out.materials.some(x => x.fibre === name)) out.materials.push({ fibre: name, pct });
    }
  }
  out.materials.sort((a, b) => b.pct - a.pct);

  // product code
  const code = up.match(/(?:NO\.?|ART\.?|STYLE|REF\.?|ITEM|貨號|货号|品號|品号|商品編號|商品番号|型號|款號|款号|品番)\s*[:：#.]?\s*([A-Z0-9][A-Z0-9\-\/.]{3,18})/) || up.match(/\b(\d{4}\/\d{3}\/\d{3})\b/) || up.match(/\b([A-Z]{1,3}\d{4,8}(?:-\d{2,4})?)\b/);
  if (code) out.code = code[1].replace(/[.\-\/]+$/, '');
  const origin = up.match(/MADE IN\s+([A-Z][A-Z ]{2,20})/) || text.match(/(?:產地|产地|原產地|製造國)\s*[:：]?\s*([一-鿿A-Za-z]{2,10})/);
  if (origin) out.origin = origin[1].trim();
  return out;
}

// ------------------------------------------------------------------ what the size means for this body
// General letter-size body ranges (cm). Asian brands follow JIS-like ranges; American and European
// brands usually run one step bigger. Brands vary: the official chart always wins.
const RANGES = {
  asian: { m: { XS: [76, 84], S: [84, 90], M: [88, 96], L: [94, 102], XL: [100, 108], XXL: [106, 116], XXXL: [114, 124] },
           f: { XS: [72, 78], S: [76, 82], M: [80, 86], L: [84, 90], XL: [88, 96], XXL: [94, 102] } },
  western: { m: { XS: [82, 88], S: [88, 96], M: [96, 104], L: [104, 112], XL: [112, 120], XXL: [120, 130], XXXL: [130, 140] },
             f: { XS: [76, 82], S: [82, 88], M: [88, 94], L: [94, 102], XL: [102, 110], XXL: [110, 120] } }
};
export function sizeSystem(brand) {
  const r = brand?.regions || [];
  return r.some(x => x === 'american' || x === 'european') && !r.some(x => ['japanese', 'korean', 'asian'].includes(x)) ? 'western' : 'asian';
}
// Returns { lines: [...], verdict: 'small'|'fit'|'big'|null, label }
export function judgeTag(tag, body, sex = 'm', brand = null) {
  const lines = []; let verdict = null;
  const say = (t, v) => { lines.push(t); if (v && !verdict) verdict = v; };
  if (tag.asia) {
    const { height, girth, type, part } = tag.asia;
    const mine = part === 'waist' ? body.waist : body.chest;
    const dg = Math.round((mine - girth) * 10) / 10, dh = Math.round(body.height - height);
    const typeNote = { Y: 'Y 是偏瘦體型', A: 'A 是一般體型', B: 'B 是腰腹稍寬', C: 'C 是腰腹較寬' }[type] || '';
    say(`號型 ${tag.asia.code}：為身高約 ${height} cm、淨${part === 'waist' ? '腰圍' : '胸圍'}約 ${girth} cm 的人設計${typeNote ? '（' + typeNote + '）' : ''}。`);
    say(`你是 ${body.height} cm、${part === 'waist' ? '腰圍' : '胸圍'} ${mine} cm：${Math.abs(dg) <= 2 ? '剛好落在這個號型' : dg > 0 ? `比設計值大 ${dg} cm，可能偏緊，考慮大一號` : `比設計值小 ${-dg} cm，會偏寬鬆`}${Math.abs(dh) >= 6 ? `；身高${dh > 0 ? '高' : '矮'} ${Math.abs(dh)} cm，衣長／褲長可能${dh > 0 ? '偏短' : '偏長'}` : ''}。`,
      Math.abs(dg) <= 2 ? 'fit' : dg > 0 ? 'small' : 'big');
  }
  if (tag.waist && !tag.asia) {
    const d = Math.round(body.waist - tag.waist);
    say(`腰圍標示約 ${tag.waist} cm${tag.inseam ? `、內長約 ${tag.inseam} cm` : ''}；你的腰圍 ${body.waist} cm，${Math.abs(d) <= 2 ? '差不多剛好' : d > 0 ? `大 ${d} cm，可能扣不上或偏緊` : `小 ${-d} cm，需要皮帶或會偏鬆`}。${tag.inseam ? `你的內側腿長 ${body.inseam} cm，${Math.abs(body.inseam - tag.inseam) <= 2 ? '長度剛好' : body.inseam > tag.inseam ? '褲長可能偏短' : '會有堆積或需要修改褲長'}。` : ''}`,
      Math.abs(d) <= 2 ? 'fit' : d > 0 ? 'small' : 'big');
  }
  if (tag.size && RANGES.asian.m[tag.size]) {
    const sys = sizeSystem(brand), r = RANGES[sys][sex === 'f' ? 'f' : 'm'][tag.size];
    if (r) {
      const c = body.chest;
      const v = c < r[0] - 2 ? 'big' : c > r[1] + 1 ? 'small' : 'fit';
      say(`${sys === 'western' ? '歐美' : '亞洲'}品牌的 ${tag.size} 一般給胸圍約 ${r[0]}–${r[1]} cm 的人穿；你的胸圍 ${c} cm，${v === 'fit' ? '在範圍內' : v === 'small' ? '超過範圍，可能偏緊' : '低於範圍，上身會偏寬鬆'}（一般對照，品牌之間會差一號，以官方尺寸表為準）。`, v);
    }
  }
  if (tag.eu) say(`數字尺寸 ${tag.eu} 多半是歐規：男裝外套約等於胸圍 ${tag.eu * 2} cm，女裝 ${tag.eu} 約為台灣 ${tag.eu <= 36 ? 'S' : tag.eu <= 40 ? 'M' : 'L'}。`);
  if (tag.kr) say(`韓國尺寸 ${tag.kr} 指胸圍約 ${tag.kr} cm（${{ 85: 'XS', 90: 'S', 95: 'M', 100: 'L', 105: 'XL', 110: 'XXL' }[tag.kr] || '—'}）。`);
  if (tag.jp != null) say(`尺寸 ${tag.jp} 是日本設計師品牌常見的數字尺寸（0 最小），各牌差異大，請查該品牌尺寸表。`);
  if (tag.jpgo) say(`${tag.jpgo} 号是日本女裝尺寸：7 号約 S、9 号約 M、11 号約 L、13 号約 XL。`);
  const label = { fit: '大致合身', small: '可能偏小', big: '可能偏大' }[verdict] || null;
  return { lines, verdict, label };
}

// Search links for the exact garment's measurement table (a static site cannot fetch brand pages itself).
export function chartLinks(tag) {
  const b = tag.brand?.name || '', code = tag.code || '';
  const q = [b, code, '尺寸表'].filter(Boolean).join(' ');
  const links = [{ label: '搜尋這件的尺寸表', url: 'https://www.google.com/search?q=' + encodeURIComponent(q) }];
  if (b) links.push({ label: `${b} 官方尺寸指南`, url: 'https://www.google.com/search?q=' + encodeURIComponent(`${b} size guide 官方`) });
  if (b && code) links.push({ label: '看商品圖片', url: 'https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(`${b} ${code}`) });
  return links;
}

// On the chatgpt.site version a server can look the chart up. GitHub Pages has no server.
export async function fetchChartOnline(tag, category, signal) {
  if (/github\.io$/.test(location.hostname) || location.protocol === 'file:') return null;
  const u = new URL('/api/size-chart', location.origin);
  if (tag.brand?.name) u.searchParams.set('brand', tag.brand.name);
  if (tag.code) u.searchParams.set('code', tag.code);
  if (tag.size) u.searchParams.set('size', tag.size);
  if (category) u.searchParams.set('category', category);
  try {
    const r = await fetch(u, { signal, headers: { accept: 'application/json' } });
    if (!r.ok) return null;
    const j = await r.json();
    return j && (j.table || j.sizes) ? j : null;
  } catch { return null; }
}
