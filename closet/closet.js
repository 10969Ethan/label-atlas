import {
  createFitViewer, analyzeFit, normalizeBody, DEFAULT_BODY, BODY_PRESETS, GARMENT_TYPES, FIELD_LABELS, SIZE_TEMPLATES, EASE_SCALE
} from '../assets/fit/fit3d.js';
import {
  loadClip, classifyImage, clipLoaded, dominantColors, recommendBrands,
  CATEGORY_LABELS, CATEGORY_TO_TYPE, STYLE_LABELS, MATERIAL_LABELS, PATTERN_LABELS
} from '../assets/fit/vision.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = 'la-closet-v1', LS_AI = 'la-clip-ready';
const REGION_LABELS = { japanese: '日本', korean: '韓國', asian: '亞洲', european: '歐洲', american: '美洲' };
const BODY_FIELDS = { height: '身高', chest: '胸圍', waist: '腰圍', hip: '臀圍', shoulder: '肩寬', inseam: '內側腿長', arm: '手臂長', neck: '頸圍' };
const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL'];

// ---------- storage ----------
function loadState() {
  try { const s = JSON.parse(localStorage.getItem(LS)); if (s && Array.isArray(s.items)) return s; } catch {}
  return { body: { ...DEFAULT_BODY }, items: [] };
}
let state = loadState();
function save() {
  try { localStorage.setItem(LS, JSON.stringify(state)); return true; }
  catch { toast('瀏覽器儲存空間已滿，請先刪除或匯出幾件衣服'); return false; }
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }

// ---------- brands ----------
let brands = [];
const brandsReady = fetch('../data/brands.json').then(r => r.json()).then(b => {
  brands = b;
  $('#brand-list').innerHTML = b.map(x => `<option value="${esc(x.name)}">`).join('');
}).catch(() => { brands = []; });

// ---------- 3D viewers ----------
function webglOK() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let viewer = null, heroViewer = null;
if (webglOK()) {
  heroViewer = createFitViewer($('#hero-stage'), { autoRotate: !reduceMotion });
  heroViewer.controls.enableZoom = false;
  heroViewer.setBody(state.body);
  heroViewer.setGarment('shirt', SIZE_TEMPLATES.shirt.L);
  viewer = createFitViewer($('#viewer'), { autoRotate: !reduceMotion });
  if (reduceMotion) $('#auto-rotate').checked = false;
} else {
  $('#viewer-fallback').hidden = false;
  $('#hero-stage').innerHTML = '';
}

// ---------- legend ----------
$('#legend').innerHTML = EASE_SCALE.map((e, i) => {
  const ranges = ['< 0 cm', '0–6 cm', '6–14 cm', '14–26 cm', '> 26 cm'];
  return `<div><i style="background:${e.color}"></i><b>${e.label}</b><span>${ranges[i]} 鬆份</span></div>`;
}).join('');

// ---------- body form ----------
function renderBody() {
  $('#presets').innerHTML = Object.keys(BODY_PRESETS).map(k => `<button type="button" class="chip" data-preset="${esc(k)}" aria-checked="false">${esc(k)}</button>`).join('');
  $('#body-fields').innerHTML = Object.entries(BODY_FIELDS).map(([k, l]) =>
    `<label><span>${l}<small>cm</small></span><input type="number" inputmode="decimal" step="0.5" min="20" max="230" name="${k}" value="${state.body[k] ?? DEFAULT_BODY[k]}"></label>`).join('');
}
renderBody();
$('#presets').addEventListener('click', e => {
  const k = e.target.closest('[data-preset]')?.dataset.preset; if (!k) return;
  state.body = { ...BODY_PRESETS[k] }; save(); renderBody(); bodyChanged();
  toast(`已套用「${k}」身形，可以再微調`);
});
let bodyT;
$('#body-fields').addEventListener('input', e => {
  const k = e.target.name; if (!k) return;
  const v = parseFloat(e.target.value);
  if (Number.isFinite(v) && v > 0) state.body[k] = v;
  clearTimeout(bodyT); bodyT = setTimeout(() => { save(); bodyChanged(); }, 180);
});
function bodyChanged() {
  heroViewer?.setBody(state.body);
  viewer?.setBody(state.body);
  renderReport();
}

// ---------- fitting room ----------
const fit = { itemId: '', type: 'shirt', sizes: clone(SIZE_TEMPLATES.shirt), active: 'M', compare: 'L', compareOn: false };
function clone(o) { return JSON.parse(JSON.stringify(o)); }
const fitItem = () => state.items.find(i => i.id === fit.itemId);

function renderGarmentPick() {
  const fittable = state.items.filter(i => i.type && GARMENT_TYPES[i.type]);
  $('#garment-pick').innerHTML = `<option value="">通用尺寸表（範本）</option>` +
    fittable.map(i => `<option value="${i.id}" ${i.id === fit.itemId ? 'selected' : ''}>${esc(i.name)}${i.brand ? '・' + esc(i.brand) : ''}</option>`).join('');
  $('#garment-type').innerHTML = Object.entries(GARMENT_TYPES).map(([k, t]) => `<option value="${k}" ${k === fit.type ? 'selected' : ''}>${t.label}</option>`).join('');
  $('#garment-type').disabled = !!fit.itemId;
}
function sortSizes(keys) { return keys.sort((a, b) => { const ia = SIZE_ORDER.indexOf(a.toUpperCase()), ib = SIZE_ORDER.indexOf(b.toUpperCase()); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b); }); }
function renderSizes() {
  const keys = sortSizes(Object.keys(fit.sizes));
  if (!fit.sizes[fit.active]) fit.active = keys[0];
  $('#size-tabs').innerHTML = keys.map(k => `<button type="button" role="tab" data-size="${esc(k)}" aria-selected="${k === fit.active}">${esc(k)}</button>`).join('');
  const others = keys.filter(k => k !== fit.active);
  if (!others.includes(fit.compare)) fit.compare = others[Math.min(others.length - 1, keys.indexOf(fit.active))] || '';
  $('#compare-size').innerHTML = others.map(k => `<option ${k === fit.compare ? 'selected' : ''}>${esc(k)}</option>`).join('');
  $('#compare-on').disabled = !others.length;
  renderChartFields();
}
function renderChartFields() {
  const g = fit.sizes[fit.active] || {};
  $('#chart-fields').innerHTML = GARMENT_TYPES[fit.type].fields.map(k =>
    `<label><span>${FIELD_LABELS[k]}</span><input type="number" step="0.5" min="1" max="200" name="${k}" value="${g[k] ?? ''}"></label>`).join('');
  const it = fitItem();
  $('#chart-source').textContent = it ? (it.chartEdited ? `${it.name} 的尺寸表` : '尚未填寫，先用通用參考') : '通用參考尺寸';
  $('#save-chart').disabled = !it;
  $('#save-chart').title = it ? '' : '先從「衣服」選一件衣櫃裡的衣服';
}
function applyFit() {
  const g = fit.sizes[fit.active];
  viewer?.setGarment(fit.type, g);
  viewer?.setCompare(fit.compareOn && fit.compare ? fit.type : null, fit.sizes[fit.compare]);
  const it = fitItem();
  if (it?.color) { viewer?.setFabricColor(it.color); $('#fabric-color').value = it.color; }
  renderReport();
}
function renderReport() {
  const g = fit.sizes[fit.active]; if (!g) return;
  const rows = analyzeFit(state.body, fit.type, g);
  const cmp = fit.compareOn && fit.sizes[fit.compare] ? analyzeFit(state.body, fit.type, fit.sizes[fit.compare]) : null;
  const tagColor = v => v.color;
  $('#report').innerHTML = `<p class="mini">FIT REPORT · ${esc(fit.active)}${cmp ? ' vs ' + esc(fit.compare) : ''}</p>` + rows.map((r, i) => {
    const c = cmp?.[i];
    const val = r.key === 'length' ? '' : `${r.ease > 0 ? '+' : ''}${r.ease} cm`;
    return `<div class="rep" style="animation-delay:${i * 60}ms"><b>${r.label}</b><span class="val">${val}${c && c.key !== 'length' ? ` → ${c.ease > 0 ? '+' : ''}${c.ease}` : ''}</span><span class="tag" style="background:${tagColor(r.verdict)}">${r.verdict.label}</span><small>${esc(r.note)}${c ? `　｜${esc(fit.compare)}：${esc(c.note)}` : ''}</small></div>`;
  }).join('') + `<p class="note">鬆份 = 衣服一圈 − 身體一圈。數字依尺寸表計算，彈性布料、剪裁弧度會讓實際感受不同。</p>`;
}
function loadItemIntoFit(id) {
  const it = state.items.find(i => i.id === id);
  if (!it || !GARMENT_TYPES[it.type]) { fit.itemId = ''; }
  else {
    fit.itemId = it.id; fit.type = it.type;
    fit.sizes = it.sizes && Object.keys(it.sizes).length ? clone(it.sizes) : clone(SIZE_TEMPLATES[it.type]);
    if (it.size && !fit.sizes[it.size]) fit.sizes[it.size] = clone(SIZE_TEMPLATES[it.type].M);
    fit.active = it.size || 'M';
  }
  renderGarmentPick(); renderSizes(); applyFit();
}
$('#garment-pick').addEventListener('change', e => {
  if (e.target.value) loadItemIntoFit(e.target.value);
  else { fit.itemId = ''; fit.sizes = clone(SIZE_TEMPLATES[fit.type]); fit.active = 'M'; renderGarmentPick(); renderSizes(); applyFit(); }
});
$('#garment-type').addEventListener('change', e => { fit.type = e.target.value; fit.sizes = clone(SIZE_TEMPLATES[fit.type]); fit.active = 'M'; renderSizes(); applyFit(); });
$('#size-tabs').addEventListener('click', e => { const s = e.target.closest('[data-size]')?.dataset.size; if (!s) return; fit.active = s; renderSizes(); applyFit(); });
$('#compare-on').addEventListener('change', e => { fit.compareOn = e.target.checked; applyFit(); });
$('#compare-size').addEventListener('change', e => { fit.compare = e.target.value; fit.compareOn = true; $('#compare-on').checked = true; applyFit(); });
let chartT;
$('#chart-fields').addEventListener('input', e => {
  const k = e.target.name, v = parseFloat(e.target.value); if (!k) return;
  if (Number.isFinite(v) && v > 0) fit.sizes[fit.active][k] = v;
  clearTimeout(chartT); chartT = setTimeout(applyFit, 160);
});
$('#add-size').addEventListener('click', () => {
  const keys = Object.keys(fit.sizes);
  const next = SIZE_ORDER.find((s, i) => !keys.includes(s) && i > SIZE_ORDER.indexOf(sortSizes([...keys]).slice(-1)[0])) || `F${keys.length + 1}`;
  const base = fit.sizes[sortSizes([...keys]).slice(-1)[0]] || SIZE_TEMPLATES[fit.type].M;
  fit.sizes[next] = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, k === 'rise' || k === 'cuff' ? v : Math.round((v + (k === 'length' || k === 'inseam' || k === 'sleeve' ? 2 : 1.5)) * 2) / 2]));
  fit.active = next; renderSizes(); applyFit(); toast(`已新增 ${next}，數字是依上一個尺寸推估，記得改成實際值`);
});
$('#save-chart').addEventListener('click', () => {
  const it = fitItem(); if (!it) return;
  it.sizes = clone(fit.sizes); it.chartEdited = true; save(); renderChartFields(); renderWardrobe(); toast('尺寸表已存進這件衣服');
});
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x === b));
  viewer?.setMode(b.dataset.mode);
}));
$('#auto-rotate').addEventListener('change', e => viewer?.setAutoRotate(e.target.checked));
$('#fabric-color').addEventListener('input', e => viewer?.setFabricColor(e.target.value));

// ---------- upload & analysis ----------
const cur = { blob: null, photo: null, colors: [], color: null, category: null, styles: null, material: null, pattern: null, ai: null };
const drop = $('#drop');
$('#file').addEventListener('change', e => { const f = e.target.files[0]; if (f) handleFile(f); e.target.value = ''; });
['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => { const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/')); if (f) handleFile(f); });
$('#try-sample').addEventListener('click', async () => handleFile(await sampleGarment(), '範例襯衫外套'));

async function handleFile(blob, sampleName) {
  let img;
  try { img = await loadImage(blob); }
  catch { toast('這張照片無法讀取，請換成 JPG 或 PNG'); return; }
  Object.assign(cur, { blob, photo: thumb(img), category: null, styles: null, material: null, pattern: null, ai: null });
  $('#preview').src = cur.photo; $('#preview').hidden = false;
  $('.drop-empty').hidden = true;
  $('.placeholder').hidden = true; $('#analysis-body').hidden = false;
  cur.colors = await dominantColors(img);
  cur.color = cur.colors[0]?.hex || '#cccccc';
  cur.styles = colorHeuristic(cur.colors);
  if (sampleName) { $('#save-form').name.value = sampleName; cur.category = 'shirt'; }
  renderAnalysis();
  $('#reco-wrap').hidden = false;
  if (clipLoaded() || localStorage.getItem(LS_AI)) runAI();
}
function loadImage(blob) {
  return new Promise((res, rej) => { const u = URL.createObjectURL(blob); const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; });
}
function thumb(img, S = 360) {
  const c = document.createElement('canvas'); const r = Math.min(1, S / Math.max(img.width, img.height));
  c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}
// Before (or without) AI: a rough style guess from colour alone.
function colorHeuristic(colors) {
  const s = { avant: 0.18, street: 0.2, essential: 0.24, luxury: 0.18, outdoor: 0.12 };
  const n = colors[0]?.name;
  if (['黑', '炭灰'].includes(n)) { s.avant += 0.14; s.luxury += 0.06; }
  if (['卡其', '駝色', '橄欖', '咖啡', '墨綠'].includes(n)) { s.essential += 0.1; s.outdoor += 0.08; }
  if (['紅', '橘', '黃', '藍'].includes(n)) s.street += 0.12;
  if (['米白', '白', '淺灰', '貝殼粉', '粉紅'].includes(n)) s.essential += 0.08;
  const t = Object.values(s).reduce((a, b) => a + b, 0); for (const k in s) s[k] /= t;
  return s;
}
async function runAI() {
  if (!cur.blob) return;
  const btn = $('#ai-run'), st = $('#ai-status'), pr = $('#ai-progress');
  btn.disabled = true; drop.classList.add('scanning');
  st.textContent = clipLoaded() ? '辨識中…' : '下載辨識模型中…（第一次較久，之後會快取）';
  pr.hidden = clipLoaded();
  try {
    const res = await classifyImage(cur.blob, p => { pr.querySelector('i').style.width = Math.round(p.ratio * 100) + '%'; st.textContent = `下載辨識模型 ${Math.round(p.loaded / 1048576)} / ${Math.round(p.total / 1048576)} MB`; });
    localStorage.setItem(LS_AI, '1');
    cur.ai = res;
    cur.category = res.category[0].id;
    cur.styles = Object.fromEntries(res.style.map(x => [x.id, x.p]));
    cur.material = res.material[0].p > 0.3 ? res.material[0].id : null;
    cur.pattern = res.pattern[0].id;
    st.textContent = `AI 判斷：${CATEGORY_LABELS[cur.category]}（${Math.round(res.category[0].p * 100)}%）。不準的話可以手動改。`;
    btn.textContent = '重新辨識';
    const nm = $('#save-form').name; if (!nm.value) nm.value = `${cur.colors[0]?.name || ''}${CATEGORY_LABELS[cur.category]}`;
    renderAnalysis();
  } catch (err) {
    console.warn(err);
    st.textContent = 'AI 模型載入失敗（可能是網路或瀏覽器不支援）。可以先用手動選擇的類別與風格。';
  } finally { btn.disabled = false; pr.hidden = true; drop.classList.remove('scanning'); }
}
$('#ai-run').addEventListener('click', runAI);

function renderAnalysis() {
  $('#colors').innerHTML = cur.colors.map(c => `<button type="button" class="swatch" data-hex="${c.hex}" aria-pressed="${c.hex === cur.color}"><i style="background:${c.hex}"></i>${c.name}<small>${Math.round(c.share * 100)}%</small></button>`).join('') || '<span class="hint">無法判斷</span>';
  const catP = cur.ai ? Object.fromEntries(cur.ai.category.map(x => [x.id, x.p])) : {};
  const cats = Object.keys(CATEGORY_LABELS);
  $('#cat-chips').innerHTML = cats.map(k => `<button type="button" class="chip" role="radio" data-cat="${k}" aria-checked="${k === cur.category}">${CATEGORY_LABELS[k]}${catP[k] > 0.05 ? `<small>${Math.round(catP[k] * 100)}%</small>` : ''}</button>`).join('');
  $('#style-bars').innerHTML = Object.entries(STYLE_LABELS).map(([k, l]) =>
    `<label class="bar"><span>${l}</span><input type="range" min="0" max="100" value="${Math.round((cur.styles?.[k] || 0) * 100)}" data-style="${k}" aria-label="${l}"><output>${Math.round((cur.styles?.[k] || 0) * 100)}%</output></label>`).join('');
  if (cur.ai) {
    $('#detail-facet').hidden = false;
    const mats = cur.ai.material.slice(0, 2), pat = cur.ai.pattern[0];
    $('#details').innerHTML = mats.map(m => `<span class="chip">${MATERIAL_LABELS[m.id]}<small>${Math.round(m.p * 100)}%</small></span>`).join('') + `<span class="chip">${PATTERN_LABELS[pat.id]}<small>${Math.round(pat.p * 100)}%</small></span>`;
  } else $('#detail-facet').hidden = true;
  renderReco();
}
$('#colors').addEventListener('click', e => { const h = e.target.closest('[data-hex]')?.dataset.hex; if (!h) return; cur.color = h; renderAnalysis(); });
$('#cat-chips').addEventListener('click', e => { const c = e.target.closest('[data-cat]')?.dataset.cat; if (!c) return; cur.category = c; renderAnalysis(); });
$('#style-bars').addEventListener('input', e => {
  const k = e.target.dataset.style; if (!k) return;
  cur.styles[k] = e.target.value / 100; e.target.nextElementSibling.textContent = e.target.value + '%';
  renderReco();
});
$('#region').addEventListener('change', renderReco);

async function renderReco() {
  await brandsReady;
  const list = recommendBrands(brands, cur.styles || {}, { category: cur.category, material: cur.material, region: $('#region').value, limit: 8 });
  $('#reco').innerHTML = recoCards(list);
}
function recoCards(list) {
  if (!list.length) return '<p class="hint">書庫資料載入失敗。</p>';
  const max = list[0].score || 1;
  return list.map((b, i) => `<a class="reco-card" href="../?q=${encodeURIComponent(b.name)}" style="--i:${i}" data-reveal>
    <span class="match">${Math.round(Math.min(0.97, b.score / max * 0.94) * 100)}%</span>
    <div class="logo">${b.logo ? `<img src="../${b.logo}" alt="${esc(b.name)}" loading="lazy">` : `<span>${esc(b.name)}</span>`}</div>
    <div><h4>${esc(b.name)}</h4><p>${b.regions.map(r => REGION_LABELS[r]).join('・')}｜${b.styles.map(s => STYLE_LABELS[s] || '選品').join('、')}</p>
    <p>${b.why ? `因為你的衣服偏「${STYLE_LABELS[b.why]}」` : ''}</p><span class="go">翻開研究書 ↗</span></div></a>`).join('');
}

$('#save-form').addEventListener('submit', e => {
  e.preventDefault();
  if (!cur.photo) return;
  const f = e.target;
  const type = CATEGORY_TO_TYPE[cur.category] || null;
  const size = (f.size.value || '').trim().toUpperCase();
  const item = {
    id: 'i' + Date.now().toString(36), name: f.name.value.trim() || '未命名衣服', brand: f.brand.value.trim(),
    category: cur.category, type, size, photo: cur.photo, color: cur.color, colorName: cur.colors.find(c => c.hex === cur.color)?.name,
    styles: cur.styles, material: cur.material, pattern: cur.pattern, ai: !!cur.ai, created: Date.now()
  };
  if (type) { item.sizes = clone(SIZE_TEMPLATES[type]); if (size && !item.sizes[size]) item.sizes[size] = clone(SIZE_TEMPLATES[type].M); }
  state.items.unshift(item);
  if (!save()) { state.items.shift(); return; }
  f.reset(); renderWardrobe(); renderGarmentPick();
  if (type) { loadItemIntoFit(item.id); $('#fitting').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }); $('#chart-edit').open = true; toast('已存進衣櫃。把官網的尺寸表填進「編輯尺寸表」會更準'); }
  else { $('#wardrobe').scrollIntoView({ behavior: 'smooth' }); toast(`已存進衣櫃（${CATEGORY_LABELS[cur.category] || '這類衣物'}目前沒有 3D 試穿）`); }
});

// ---------- wardrobe ----------
function renderWardrobe() {
  const items = state.items;
  $('#wardrobe-count').textContent = `${items.length} 件`;
  $('#wardrobe-grid').innerHTML = items.length ? items.map(i => {
    const topStyle = i.styles ? Object.entries(i.styles).sort((a, b) => b[1] - a[1])[0]?.[0] : null;
    return `<article class="item" data-id="${i.id}"><div class="ph">${i.photo ? `<img src="${i.photo}" alt="${esc(i.name)}" loading="lazy">` : ''}</div>
      <div class="meta"><h4>${esc(i.name)}</h4><p><span class="dot" style="background:${esc(i.color)}"></span>${esc(i.colorName || '')} ${esc(CATEGORY_LABELS[i.category] || '')}${i.size ? '・' + esc(i.size) : ''}</p>
      <p>${esc(i.brand || '')}${i.brand && topStyle ? '｜' : ''}${topStyle ? STYLE_LABELS[topStyle] : ''}</p>
      <div class="acts">${i.type ? '<button type="button" class="btn" data-act="fit">試穿</button>' : ''}<button type="button" class="btn" data-act="reco">相似品牌</button><button type="button" class="btn" data-act="del" aria-label="刪除 ${esc(i.name)}">刪除</button></div></div></article>`;
  }).join('') : '<p class="empty">衣櫃還是空的。從上面上傳第一件衣服吧。</p>';
  renderProfile();
}
$('#wardrobe-grid').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.closest('[data-id]').dataset.id, it = state.items.find(i => i.id === id);
  if (b.dataset.act === 'fit') { loadItemIntoFit(id); $('#fitting').scrollIntoView({ behavior: 'smooth' }); }
  if (b.dataset.act === 'del') {
    if (!confirm(`從衣櫃刪除「${it.name}」？`)) return;
    state.items = state.items.filter(i => i.id !== id); save();
    if (fit.itemId === id) { fit.itemId = ''; renderSizes(); }
    renderWardrobe(); renderGarmentPick();
  }
  if (b.dataset.act === 'reco') {
    Object.assign(cur, { blob: null, photo: it.photo, colors: it.color ? [{ hex: it.color, name: it.colorName || '', share: 1 }] : [], color: it.color, category: it.category, styles: { ...it.styles }, material: it.material, pattern: it.pattern, ai: null });
    $('#preview').src = it.photo; $('#preview').hidden = false; $('.drop-empty').hidden = true; $('.placeholder').hidden = true; $('#analysis-body').hidden = false;
    $('#reco-wrap').hidden = false; renderAnalysis(); $('#upload').scrollIntoView({ behavior: 'smooth' });
  }
});
async function renderProfile() {
  const el = $('#profile');
  const withStyles = state.items.filter(i => i.styles);
  if (withStyles.length < 2) { el.hidden = true; return; }
  const avg = {};
  withStyles.forEach(i => { for (const [k, v] of Object.entries(i.styles)) avg[k] = (avg[k] || 0) + v / withStyles.length; });
  await brandsReady;
  const owned = state.items.map(i => i.brand).filter(Boolean);
  const recs = recommendBrands(brands, avg, { exclude: owned, limit: 4 });
  const colors = { avant: '#25332b', street: '#b8432f', essential: '#b8a27a', luxury: '#9a7b3c', outdoor: '#2f7d86' };
  const sorted = Object.entries(avg).sort((a, b) => b[1] - a[1]);
  el.hidden = false;
  el.innerHTML = `<div><p class="mini">YOUR WARDROBE PROFILE · ${withStyles.length} 件</p><strong style="font:600 22px 'Noto Serif TC',serif">你的衣櫃偏向「${STYLE_LABELS[sorted[0][0]]}」</strong>
    <div class="bars-inline" style="margin:10px 0 6px">${sorted.map(([k, v]) => `<i style="width:${v * 100}%;background:${colors[k]}" title="${STYLE_LABELS[k]}"></i>`).join('')}</div>
    <div class="legend-inline">${sorted.map(([k, v]) => `<span><span class="dot" style="background:${colors[k]}"></span>${STYLE_LABELS[k]} ${Math.round(v * 100)}%</span>`).join('')}</div></div>
    <div><p class="mini">整體推薦（不含已擁有的品牌）</p><p style="margin:4px 0 0">${recs.map(b => `<a href="../?q=${encodeURIComponent(b.name)}">${esc(b.name)}</a>`).join('　')}</p></div>`;
}
$('#export').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
  a.download = `label-atlas-closet-${new Date().toISOString().slice(0, 10)}.json`; a.click();
});
$('#import').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const s = JSON.parse(await f.text());
    if (!Array.isArray(s.items)) throw 0;
    const ids = new Set(state.items.map(i => i.id));
    state.items.push(...s.items.filter(i => i && i.id && !ids.has(i.id)));
    if (s.body) state.body = normalizeBody(s.body);
    save(); renderBody(); renderWardrobe(); renderGarmentPick(); bodyChanged(); toast(`已匯入 ${s.items.length} 件`);
  } catch { toast('檔案格式不正確'); }
  e.target.value = '';
});

// ---------- sample garment (drawn, so no external image is needed) ----------
function sampleGarment() {
  const c = document.createElement('canvas'); c.width = 600; c.height = 720; const x = c.getContext('2d');
  x.fillStyle = '#f4f2ee'; x.fillRect(0, 0, 600, 720);
  x.fillStyle = '#e6bfb6'; x.strokeStyle = '#c99d93'; x.lineWidth = 3; x.lineJoin = 'round';
  x.beginPath();
  x.moveTo(240, 90); x.lineTo(150, 120); x.lineTo(60, 420); x.lineTo(130, 440); x.lineTo(175, 260);
  x.lineTo(170, 640); x.lineTo(430, 640); x.lineTo(425, 260); x.lineTo(470, 440); x.lineTo(540, 420);
  x.lineTo(450, 120); x.lineTo(360, 90); x.quadraticCurveTo(300, 130, 240, 90); x.closePath(); x.fill(); x.stroke();
  x.fillStyle = '#d9aea4'; x.beginPath(); x.moveTo(240, 90); x.lineTo(300, 190); x.lineTo(360, 90); x.lineTo(330, 80); x.lineTo(300, 140); x.lineTo(270, 80); x.closePath(); x.fill();
  x.strokeStyle = '#c99d93'; x.beginPath(); x.moveTo(300, 190); x.lineTo(300, 640); x.stroke();
  x.fillStyle = '#f7f3ee'; for (let y = 230; y < 620; y += 70) { x.beginPath(); x.arc(312, y, 6, 0, 7); x.fill(); }
  x.strokeStyle = '#c99d93'; x.strokeRect(195, 260, 70, 70); x.strokeRect(335, 260, 70, 70);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
}

// ---------- init ----------
renderWardrobe();
renderGarmentPick();
renderSizes();
applyFit();
viewer?.setBody(state.body);
if (location.hash === '#fitting' && state.items[0]?.type) loadItemIntoFit(state.items[0].id);
