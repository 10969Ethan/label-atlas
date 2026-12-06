import {directionLooks,openSavedLook} from '../assets/looks/lookbook.js';
import {
  createFitViewer, analyzeFit, normalizeBody, normalizeGarment, DEFAULT_BODY, BODY_PRESETS, GARMENT_TYPES, FIELD_LABELS, SIZE_TEMPLATES, EASE_SCALE,
  estimateBody, recommendSize, parseSizeChart, PREF_LABELS
} from '../assets/fit/fit3d.js';
import {
  classifyImage, clipLoaded, dominantColors, recommendBrands, nameColor,
  segLoaded, segmentOutfit, readOutfit, SLOT_LABELS, SLOT_CATEGORIES,
  CATEGORY_LABELS, CATEGORY_TO_TYPE, CATEGORY_GARMENT_STYLE, OUTER_CATEGORIES, STYLE_LABELS, MATERIAL_LABELS, PATTERN_LABELS, PRICE_TIERS
} from '../assets/fit/vision.js';
import { evaluate as evalRetrieval, relevanceFor, randomRecall } from '../assets/fit/retrieval-metrics.js';
import { pickDirections, colorPairs, outfitFormula, directionBrands, SLOT_NAMES } from '../assets/fit/styling.js';
import { prepareTagImage, ocrTag, parseTag, judgeTag, chartLinks, fetchChartOnline, FIBRE_TO_MATERIAL } from '../assets/fit/tag-reader.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = 'la-closet-v1', LS_AI = 'la-clip-ready';
const KIND_LABELS = { select: '選品店', hype: '潮牌', fast: '快時尚', designer: '設計師品牌' };
const REGION_LABELS = { japanese: '日本', korean: '韓國', asian: '亞洲', european: '歐洲', american: '美洲' };
const BODY_FIELDS = { height: '身高', chest: '胸圍', waist: '腰圍', hip: '臀圍', shoulder: '肩寬', inseam: '內側腿長', arm: '手臂長', neck: '頸圍' };
const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL'];

// ---------- storage ----------
function loadState() {
  try { const s = JSON.parse(localStorage.getItem(LS)); if (s && Array.isArray(s.items)) return s; } catch {}
  return { body: { ...DEFAULT_BODY }, items: [] };
}
let state = loadState();
state.outfits = Array.isArray(state.outfits) ? state.outfits : [];
state.profile = state.profile || { height: state.body.height, weight: 65, sex: 'm', pref: 'regular', estimated: false };
// earlier versions estimated legs from Western proportions (inseam ≈ 45.5% of height); bring estimated bodies in line
if (state.profile.estimated && state.body.inseam > state.body.height * 0.445) state.body.inseam = Math.round(state.body.height * (state.profile.sex === 'f' ? 0.44 : 0.438) * 2) / 2;
const viewBody = () => ({ ...state.body, sex: state.profile.sex });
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
// Phones: less GPU memory, so render at a lower pixel ratio, only keep the hero model while it is on
// screen, and pause both models while the AI models run (they need the memory far more).
const LOW_MEM = (navigator.deviceMemory || 8) <= 4 || matchMedia('(pointer: coarse)').matches;
const VIEW_OPTS = LOW_MEM ? { maxDpr: 1.5 } : {};
let viewer = null, heroViewer = null;
const canGL = webglOK();
function mountHero() {
  if (heroViewer || !canGL) return;
  heroViewer = createFitViewer($('#hero-stage'), { ...VIEW_OPTS, autoRotate: !reduceMotion });
  heroViewer.controls.enableZoom = false;
  heroViewer.setBody(viewBody());
  heroViewer.setGarment('shirt', SIZE_TEMPLATES.shirt.L);
  heroViewer.setLayers([{ type: 'pants', size: SIZE_TEMPLATES.pants.M, color: '#3d434b' }]);
}
function mountViewer() {
  if (viewer || !canGL) return;
  viewer = createFitViewer($('#viewer'), { ...VIEW_OPTS, autoRotate: !reduceMotion && $('#auto-rotate').checked, grid: true });
  viewer.setBody(viewBody());
  if (!$('#view3d').checked) { viewer.setView2D(true); $('#viewer').classList.add('is-2d'); }
  const m = document.querySelector('[data-mode][aria-pressed="true"]')?.dataset.mode; if (m && m !== 'fabric') viewer.setMode(m);
  applyFit();
}
if (canGL) {
  if (reduceMotion) $('#auto-rotate').checked = false;
  new IntersectionObserver(es => {
    const on = es[0].isIntersecting;
    if (on) mountHero();
    else if (LOW_MEM && heroViewer) { heroViewer.dispose(); heroViewer = null; }
  }, { rootMargin: '120px' }).observe($('#hero-stage'));
  const near = new IntersectionObserver(es => { if (es[0].isIntersecting) { near.disconnect(); mountViewer(); } }, { rootMargin: '700px 0px' });
  near.observe($('#viewer'));
} else {
  $('#viewer-fallback').hidden = false;
  $('#hero-stage').innerHTML = '';
}
function pauseViewers(v) { heroViewer?.pause(v); viewer?.pause(v); }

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
  state.body = { ...BODY_PRESETS[k] }; state.profile.estimated = false; save(); renderBody(); renderProfileChip(); bodyChanged(); refreshRecommendation(false);
  toast(`已套用「${k}」身形，可以再微調`);
});
let bodyT;
$('#body-fields').addEventListener('input', e => {
  const k = e.target.name; if (!k) return;
  const v = parseFloat(e.target.value);
  if (Number.isFinite(v) && v > 0) state.body[k] = v;
  clearTimeout(bodyT); bodyT = setTimeout(() => { if (state.profile) state.profile.estimated = false; save(); renderProfileChip(); bodyChanged(); refreshRecommendation(false); }, 180);
});
function bodyChanged() {
  heroViewer?.setBody(viewBody());
  viewer?.setBody(viewBody());
}

// ---------- profile (height / weight / fit preference) ----------
const prof = () => state.profile;
function renderProfileChip() {
  const p = prof();
  $('#profile-chip').innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="7" r="3.4"/><path d="M5 21v-3.5C5 14 8 12 12 12s7 2 7 5.5V21"/></svg>
    <b>${esc(state.body.height)}cm / ${esc(p.weight)}kg</b><span>${p.sex === 'f' ? '女性體型' : '男性體型'}・${PREF_LABELS[p.pref]}</span>${p.estimated ? '<span class="est">估算</span>' : ''}
    <button type="button" class="btn" id="chip-edit">修改</button>`;
  const f = $('#quick-body');
  if (f.hidden) { f.height.value = state.body.height; f.weight.value = p.weight; }
  f.querySelectorAll('[data-sex]').forEach(b => b.setAttribute('aria-checked', b.dataset.sex === p.sex));
  f.querySelectorAll('[data-pref]').forEach(b => b.setAttribute('aria-checked', b.dataset.pref === p.pref));
  if (document.activeElement?.closest?.('.estimate') == null) { $('#est-h').value = state.body.height; $('#est-w').value = p.weight; }
  document.querySelectorAll('#est-sex [data-sex]').forEach(b => b.setAttribute('aria-checked', b.dataset.sex === p.sex));
}
function toggleQuick(show) { const f = $('#quick-body'); f.hidden = show === undefined ? !f.hidden : !show; if (!f.hidden) f.height.focus(); }
$('#profile-chip').addEventListener('click', e => { if (e.target.closest('#chip-edit')) toggleQuick(); });
$('#profile-btn').addEventListener('click', () => { toggleQuick(true); $('#quick-body').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
$('#quick-body').addEventListener('click', e => {
  const s = e.target.closest('[data-sex]'), pr = e.target.closest('[data-pref]');
  if (s) { prof().sex = s.dataset.sex; save(); renderProfileChip(); bodyChanged(); }
  if (pr) { prof().pref = pr.dataset.pref; save(); renderProfileChip(); refreshRecommendation(true); }
});
$('#quick-body').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target; applyEstimate(+f.height.value, +f.weight.value, prof().sex);
  toggleQuick(false);
});
$('#est-sex').addEventListener('click', e => { const s = e.target.closest('[data-sex]'); if (s) { prof().sex = s.dataset.sex; save(); renderProfileChip(); bodyChanged(); } });
$('#est-go').addEventListener('click', () => applyEstimate(+$('#est-h').value, +$('#est-w').value, prof().sex));
function applyEstimate(h, w, sex) {
  if (!(h > 120 && w > 25)) { toast('請輸入身高（cm）和體重（kg）'); return; }
  state.body = { ...state.body, ...estimateBody(h, w, sex) };
  Object.assign(prof(), { weight: w, sex, estimated: true });
  save(); renderBody(); renderProfileChip(); bodyChanged(); refreshRecommendation(true);
  toast(`已依 ${h}cm / ${w}kg 估算身形`);
}

// ---------- fitting room ----------
const fit = { itemId: '', type: 'shirt', sizes: clone(SIZE_TEMPLATES.shirt), active: 'M', tab: 'try', compareKey: '', rec: null, pairId: '' };
function clone(o) { return JSON.parse(JSON.stringify(o)); }
const fitItem = () => state.items.find(i => i.id === fit.itemId);
const kindOf = t => GARMENT_TYPES[t]?.kind;

function renderGarmentPick() {
  const fittable = state.items.filter(i => i.type && GARMENT_TYPES[i.type]);
  $('#garment-pick').innerHTML = `<option value="">通用尺寸表（範本）</option>` +
    fittable.map(i => `<option value="${i.id}" ${i.id === fit.itemId ? 'selected' : ''}>${esc(i.name)}${i.brand ? '・' + esc(i.brand) : ''}</option>`).join('');
  $('#garment-type').innerHTML = Object.entries(GARMENT_TYPES).map(([k, t]) => `<option value="${k}" ${k === fit.type ? 'selected' : ''}>${t.label}</option>`).join('');
  $('#type-wrap').hidden = !!fit.itemId;
  renderPair();
}
// another wardrobe piece worn at the same time (trousers with a shirt, or the other way round)
const fittable = i => i && i.type && GARMENT_TYPES[i.type];
const sizeOf = i => (i.sizes && (i.sizes[i.size] || i.sizes.M)) || SIZE_TEMPLATES[i.type].M;
function renderPair() {
  const k = kindOf(fit.type);
  const opts = state.items.filter(i => fittable(i) && kindOf(i.type) !== k);
  if (fit.pairId && !opts.find(i => i.id === fit.pairId)) fit.pairId = '';
  $('#pair-pick').innerHTML = `<option value="">不搭配（只看這件）</option>` + opts.map(i => `<option value="${i.id}" ${i.id === fit.pairId ? 'selected' : ''}>${esc(i.name)}${i.size ? '（' + esc(i.size) + '）' : ''}</option>`).join('');
  $('#pair-wrap').hidden = !opts.length;
}
$('#pair-pick').addEventListener('change', e => { fit.pairId = e.target.value; applyFit(); });
function sortSizes(keys) { return keys.sort((a, b) => { const ia = SIZE_ORDER.indexOf(a.toUpperCase()), ib = SIZE_ORDER.indexOf(b.toUpperCase()); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b, undefined, { numeric: true }); }); }
function refreshRecommendation(jump) {
  const r = recommendSize(state.body, fit.type, fit.sizes, prof().pref);
  fit.rec = r[0] || null;
  if (jump && fit.rec) fit.active = fit.rec.size;
  renderSizes(); applyFit();
}
function renderSizes() {
  const keys = sortSizes(Object.keys(fit.sizes));
  if (!fit.sizes[fit.active]) fit.active = fit.rec?.size || keys[0];
  $('#size-tabs').innerHTML = keys.map(k => `<button type="button" role="tab" data-size="${esc(k)}" aria-selected="${k === fit.active}" class="${fit.rec?.size === k ? 'is-rec' : ''}">${esc(k)}</button>`).join('');
  const r = fit.rec;
  $('#rec-why').textContent = r ? `${prof().estimated ? '依身高體重估算，' : ''}${PREF_LABELS[prof().pref]}穿法推薦 ${r.size}（${r.why.join('、')}）${r.confidence === '介於兩個尺寸之間' ? '・介於兩個尺寸之間' : ''}` : '';
  renderChartFields(); renderCompareSource();
}
function renderChartFields() {
  const g = fit.sizes[fit.active] || {};
  $('#chart-fields').innerHTML = GARMENT_TYPES[fit.type].fields.map(k =>
    `<label><span>${FIELD_LABELS[k]}</span><input type="number" step="0.5" min="1" max="200" name="${k}" value="${g[k] ?? ''}"></label>`).join('');
  const it = fitItem();
  $('#chart-source').textContent = it ? (it.chartEdited ? `${it.name} 的尺寸表` : '尚未填寫，先用通用參考') : (fit.pasted ? '貼上的尺寸表' : '通用參考尺寸');
  $('#save-chart').disabled = !it;
  $('#save-chart').title = it ? '' : '先從「衣服」選一件衣櫃裡的衣服';
}
function renderProductRow() {
  const it = fitItem();
  $('#product-row').innerHTML = (it?.photo ? `<img src="${it.photo}" alt="">` : '<span class="ph0"></span>') +
    `<span><b>${esc(it ? it.name : (fit.pasted ? '貼上的尺寸表' : '通用尺寸表'))}</b>${it?.brand ? '｜' + esc(it.brand) : ''}<br><small>${it?.category ? esc(CATEGORY_LABELS[it.category]) + " · 通用" : ""}${GARMENT_TYPES[fit.type].label}示意</small></span><span class="sz">${esc(fit.active)}</span>`;
}
// compare: other sizes of this garment, or clothes already in the wardrobe
function renderCompareSource() {
  const others = sortSizes(Object.keys(fit.sizes)).filter(k => k !== fit.active).map(k => ({ key: 'size:' + k, label: `同款 ${k}` }));
  const own = state.items.filter(i => i.id !== fit.itemId && i.type && kindOf(i.type) === kindOf(fit.type))
    .map(i => ({ key: 'item:' + i.id, label: `我的：${i.name}${i.size ? '（' + i.size + '）' : ''}` }));
  const opts = [...own, ...others];
  if (!opts.find(o => o.key === fit.compareKey)) fit.compareKey = (own[0] || others[0])?.key || '';
  $('#compare-source').innerHTML = (own.length ? `<optgroup label="我的衣櫃">${own.map(o => `<option value="${o.key}" ${o.key === fit.compareKey ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</optgroup>` : '') +
    (others.length ? `<optgroup label="同款其他尺寸">${others.map(o => `<option value="${o.key}" ${o.key === fit.compareKey ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</optgroup>` : '');
}
function compareTarget() {
  const [kind, id] = (fit.compareKey || '').split(':');
  if (kind === 'size' && fit.sizes[id]) return { type: fit.type, size: fit.sizes[id], name: `同款 ${id}`, own: false };
  if (kind === 'item') {
    const it = state.items.find(i => i.id === id); if (!it) return null;
    const sz = (it.sizes && (it.sizes[it.size] || it.sizes.M)) || SIZE_TEMPLATES[it.type].M;
    return { type: it.type, size: sz, name: it.name + (it.size ? `（${it.size}）` : ''), own: true, estimated: !it.chartEdited };
  }
  return null;
}
function renderCompareTable(ct) {
  const el = $('#compare-table');
  if (!ct) { el.innerHTML = '<p class="hint">衣櫃裡還沒有同類型的衣服。先存一件你穿起來剛好的衣服，就能拿它來比較。</p>'; return; }
  const a = normalizeGarment(fit.type, fit.sizes[fit.active]), b = normalizeGarment(ct.type, ct.size);
  const keys = GARMENT_TYPES[fit.type].fields.filter(k => a[k] !== undefined && b[k] !== undefined);
  let bigger = 0, smaller = 0;
  const rows = keys.map(k => {
    const d = Math.round((a[k] - b[k]) * 10) / 10;
    if (d >= 1) bigger++; if (d <= -1) smaller++;
    return `<tr><td>${FIELD_LABELS[k].replace('（平量）', '')}</td><td>${a[k]}</td><td>${b[k]}</td><td class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '+' : ''}${d}</td></tr>`;
  }).join('');
  const main = kindOf(fit.type) === 'top' ? 'chest' : 'waist';
  const dm = Math.round((a[main] - b[main]) * 2 * 10) / 10;
  el.innerHTML = `<table><thead><tr><th>項目</th><th>這件 ${esc(fit.active)}</th><th>${ct.own ? '你的' : esc(ct.name)}</th><th>差</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="sum">和「${esc(ct.name)}」相比，${main === 'chest' ? '胸圍' : '腰圍'}一圈${dm === 0 ? '一樣' : dm > 0 ? `大 ${dm} cm` : `小 ${-dm} cm`}，有 ${bigger} 項比較大、${smaller} 項比較小。${ct.estimated ? '（你的那件還沒填尺寸表，目前用通用數字）' : ''}金色線框就是它。</p>`;
}
function applyFit() {
  const g = fit.sizes[fit.active]; if (!g) return;
  viewer?.setGarment(fit.type, g, CATEGORY_GARMENT_STYLE[fitItem()?.category] || {});
  const ct = fit.tab === 'compare' ? compareTarget() : null;
  viewer?.setCompare(ct ? ct.type : null, ct?.size, ct?.own);
  const it = fitItem();
  if (it?.color) { viewer?.setFabricColor(it.color); $('#fabric-color').value = it.color; }
  const pair = state.items.find(i => i.id === fit.pairId);
  const counterpart = kindOf(fit.type)==='top' ? 'pants' : 'tee';
  const basicSize=recommendSize(state.body,counterpart,SIZE_TEMPLATES[counterpart],'regular')?.[0]?.size || 'M';
  const basic={type:counterpart,size:SIZE_TEMPLATES[counterpart][basicSize] || SIZE_TEMPLATES[counterpart].M,color:counterpart==='tee'?'#f8f6f1':'#45505a'};
  // the photo becomes the 3D cloth (front, back, sleeves); with no official size chart the photo's
  // proportions (length, sleeve length…) also shape the 3D garment
  const usePhoto = $('#photo-texture').checked;
  const hasChart = x => !!x?.chartEdited;
  const pairPic = usePhoto && fittable(pair) ? pair.crop || pair.photo : null;
  viewer?.setLayers(fittable(pair) ? [{ type: pair.type, size: sizeOf(pair), color: pair.color || '#3c4650', photo: pairPic || undefined, pattern: pair.pattern, shape: !hasChart(pair) }] : $('#basic-layer').checked ? [basic] : []);
  const pic = it?.crop || it?.photo;
  $('#photo-texture').disabled = !pic;
  viewer?.setPhoto(usePhoto && pic ? pic : null, { pattern: it?.pattern, shape: !fit.pasted && !hasChart(it) });
  $('#photo-note').hidden = !(usePhoto && pic);
  $('#photo-note').textContent = !fit.pasted && !hasChart(it) ? '3D 衣服用你的照片做成：布面、顏色、印花都來自照片，衣長和袖長也照照片的比例。貼上官方尺寸表後，版型會改用尺寸表的數字。' : '3D 衣服用你的照片做成（布面、顏色、印花）；版型依官方尺寸表。';
  renderProductRow();
  if (fit.tab === 'compare') renderCompareTable(ct); else renderReport();
}
function renderReport() {
  const g = fit.sizes[fit.active]; if (!g) return;
  const rows = analyzeFit(state.body, fit.type, g);
  $('#tab-try').innerHTML = `<p class="mini">FIT REPORT · ${esc(fit.active)}</p>` + rows.map((r, i) => {
    const val = r.key === 'length' ? '' : `${r.ease > 0 ? '+' : ''}${r.ease} cm`;
    return `<div class="rep" style="animation-delay:${i * 60}ms"><b>${r.label}</b><span class="val">${val}</span><span class="tag" style="background:${r.verdict.color}">${r.verdict.label}</span><small>${esc(r.note)}</small></div>`;
  }).join('') + `<p class="note">鬆份 = 衣服一圈 − 身體一圈。依尺寸表計算，彈性布料與剪裁弧度會讓實際感受不同。</p>`;
}
function loadItemIntoFit(id) {
  const it = state.items.find(i => i.id === id);
  if (!it || !GARMENT_TYPES[it.type]) { fit.itemId = ''; }
  else {
    fit.itemId = it.id; fit.type = it.type; fit.pasted = false; fit.compareKey = '';
    fit.sizes = it.sizes && Object.keys(it.sizes).length ? clone(it.sizes) : clone(SIZE_TEMPLATES[it.type]);
    if (it.size && !fit.sizes[it.size]) fit.sizes[it.size] = clone(SIZE_TEMPLATES[it.type].M);
    fit.active = it.size || 'M';
    const partner = it.outfit && state.items.find(i => i.outfit === it.outfit && i.id !== it.id && fittable(i) && kindOf(i.type) !== kindOf(it.type));
    if (partner) fit.pairId = partner.id;
  }
  renderGarmentPick(); refreshRecommendation(!it?.size);
}
function setTab(t) {
  fit.tab = t;
  document.querySelectorAll('.uni-tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  $('#tab-try').hidden = t !== 'try'; $('#tab-compare').hidden = t !== 'compare';
  applyFit();
}
document.querySelector('.uni-tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
$('#compare-source').addEventListener('change', e => { fit.compareKey = e.target.value; applyFit(); });
$('#garment-pick').addEventListener('change', e => {
  if (e.target.value) loadItemIntoFit(e.target.value);
  else { fit.itemId = ''; fit.pasted = false; fit.compareKey = ''; fit.sizes = clone(SIZE_TEMPLATES[fit.type]); renderGarmentPick(); refreshRecommendation(true); }
});
$('#garment-type').addEventListener('change', e => { fit.type = e.target.value; fit.pasted = false; fit.compareKey = ''; fit.sizes = clone(SIZE_TEMPLATES[fit.type]); renderPair(); refreshRecommendation(true); });
$('#size-tabs').addEventListener('click', e => { const s = e.target.closest('[data-size]')?.dataset.size; if (!s) return; fit.active = s; renderSizes(); applyFit(); });
document.querySelectorAll('.chev').forEach(b => b.addEventListener('click', () => {
  const keys = sortSizes(Object.keys(fit.sizes)); const i = keys.indexOf(fit.active) + +b.dataset.step;
  if (keys[i]) { fit.active = keys[i]; renderSizes(); applyFit(); }
}));
let chartT;
$('#chart-fields').addEventListener('input', e => {
  const k = e.target.name, v = parseFloat(e.target.value); if (!k) return;
  if (Number.isFinite(v) && v > 0) fit.sizes[fit.active][k] = v; else delete fit.sizes[fit.active][k];
  clearTimeout(chartT); chartT = setTimeout(() => refreshRecommendation(false), 200);
});
$('#parse-chart').addEventListener('click', () => {
  const r = parseSizeChart($('#paste-chart').value);
  if (!r) { toast('讀不到尺寸表：請連同「S M L」那一列和各項數字一起貼上'); return; }
  const it = fitItem();
  const type = it && kindOf(it.type) === kindOf(r.type) ? it.type : r.type;
  fit.type = type; fit.sizes = r.sizes; fit.pasted = !it; fit.compareKey = '';
  if (it) { it.type = type; it.sizes = clone(r.sizes); it.chartEdited = true; save(); renderWardrobe(); }
  renderGarmentPick(); refreshRecommendation(!it?.size);
  toast(`讀到 ${Object.keys(r.sizes).length} 個尺寸、${r.fields.length} 個項目（${GARMENT_TYPES[type].label}）${it ? '，已存進這件衣服' : ''}`);
});
$('#add-size').addEventListener('click', () => {
  const keys = sortSizes(Object.keys(fit.sizes)), last = keys[keys.length - 1];
  const next = SIZE_ORDER.find((s, i) => !keys.includes(s) && i > SIZE_ORDER.indexOf(last)) || `F${keys.length + 1}`;
  const base = fit.sizes[last] || SIZE_TEMPLATES[fit.type].M;
  fit.sizes[next] = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, k === 'rise' || k === 'cuff' ? v : Math.round((v + (k === 'length' || k === 'inseam' || k === 'sleeve' ? 2 : 1.5)) * 2) / 2]));
  fit.active = next; refreshRecommendation(false); toast(`已新增 ${next}，數字是依上一個尺寸推估，記得改成實際值`);
});
$('#save-chart').addEventListener('click', () => {
  const it = fitItem(); if (!it) return;
  it.sizes = clone(fit.sizes); it.chartEdited = true; save(); renderChartFields(); renderWardrobe(); toast('尺寸表已存進這件衣服');
});
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x === b));
  viewer?.setMode(b.dataset.mode);
}));
$('#view3d').addEventListener('change', e => { viewer?.setView2D(!e.target.checked); $('#viewer').classList.toggle('is-2d', !e.target.checked); });
document.querySelectorAll('[data-rot]').forEach(b => b.addEventListener('click', () => { viewer?.rotateBy(+b.dataset.rot * Math.PI / 4); $('#auto-rotate').checked = false; }));
$('#auto-rotate').addEventListener('change', e => viewer?.setAutoRotate(e.target.checked));
// the photo is on by default; turning it off is remembered
try { $('#photo-texture').checked = localStorage.getItem('la-photo-cloth') !== '0'; } catch {}
$('#photo-texture').addEventListener('change', e => { try { localStorage.setItem('la-photo-cloth', e.target.checked ? '1' : '0'); } catch {} });
for(const id of ['#photo-texture','#basic-layer']) $(id).addEventListener('change',applyFit);
$('#fabric-color').addEventListener('input', e => viewer?.setFabricColor(e.target.value));

// ---------- hang tag / care label ----------
const tagState = { blob: null, rotate: 0, run: 0, parsed: null, url: '' };
$('#tag-close').onclick = () => { $('#tag-panel').hidden = true; };
$('#tag-rotate').onclick = () => { if (tagState.blob) { tagState.rotate = (tagState.rotate + 90) % 360; $('#tag-img').style.transform = `rotate(${tagState.rotate}deg)`; runTag(); } };
async function readTagPhoto(file) {
  let blob;
  try { blob = await shrinkPhoto(file, 2000); } catch { toast('這張照片無法讀取，請換成 JPG 或 PNG'); return; }
  tagState.blob = blob; tagState.rotate = 0;
  if (tagState.url) URL.revokeObjectURL(tagState.url);
  tagState.url = URL.createObjectURL(blob);
  $('#tag-img').src = tagState.url; $('#tag-img').style.transform = '';
  $('#tag-panel').hidden = false;
  $('#tag-panel').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  runTag();
}
async function runTag() {
  const run = ++tagState.run, st = $('#tag-status'), pr = $('#tag-progress');
  $('#tag-form').hidden = true; pr.hidden = false; pr.querySelector('i').style.width = '0%';
  st.textContent = '準備照片…';
  if (LOW_MEM) pauseViewers(true);
  try {
    const canvas = await prepareTagImage(tagState.blob, tagState.rotate);
    const { text, confidence } = await ocrTag(canvas, p => {
      if (run !== tagState.run) return;
      st.textContent = p.stage + (p.ratio != null ? ` · ${Math.round(p.ratio * 100)}%` : '');
      if (p.ratio != null) pr.querySelector('i').style.width = Math.round(p.ratio * 100) + '%';
    });
    if (run !== tagState.run) return;
    await brandsReady;
    const t = parseTag(text, brands);
    tagState.parsed = t;
    const found = [t.brand && '品牌', t.size && '尺寸', t.asia && '號型', t.materials.length && '材質'].filter(Boolean);
    st.textContent = found.length ? `讀到${found.join('、')}。可以直接修改下面的欄位。` : (text.trim().length < 6 ? '沒有讀到文字：請拍近一點、拍正，或按「轉 90° 再讀」。' : '讀到文字，但找不到尺寸。可以手動填，或轉 90° 再讀一次。');
    if (confidence && confidence < 45 && found.length) st.textContent += '（照片有點模糊，請核對）';
    renderTag(t);
  } catch (err) {
    if (run !== tagState.run) return;
    console.error('tag', err);
    st.textContent = '辨識沒有完成：' + String(err.message || err).slice(0, 120);
  } finally {
    if (run === tagState.run) { pr.hidden = true; if (LOW_MEM) pauseViewers(false); }
  }
}
function tagFromForm() {
  const f = $('#tag-form'), t = { ...(tagState.parsed || { materials: [] }) };
  const size = f.size.value.trim().toUpperCase();
  const reparsed = parseTag(`SIZE ${size}`, []);
  t.size = reparsed.size || size || null;
  if (/1[4-9]\d\s*\/\s*\d{2,3}/.test(size)) t.asia = reparsed.asia;
  if (reparsed.waist) { t.waist = reparsed.waist; t.inseam = reparsed.inseam; }
  const bn = f.brand.value.trim();
  const b = brands.find(x => x.name.toLowerCase() === bn.toLowerCase() || (x.zh || []).includes(bn));
  t.brand = bn ? { name: b ? b.name : bn } : null;
  t.code = f.code.value.trim() || null;
  return t;
}
function renderTag(t) {
  const f = $('#tag-form');
  f.hidden = false;
  f.brand.value = t.brand?.name || '';
  f.size.value = t.asia && t.size ? `${t.size} (${t.asia.code})` : t.asia ? t.asia.code : (t.size || '');
  f.code.value = t.code || '';
  $('#tag-raw').textContent = t.raw.trim() || '（沒有文字）';
  renderTagJudge();
  const targets = [];
  if (cur.photo && !cur.outfit) targets.push(['cur', '正在分析的這件']);
  state.items.forEach(i => targets.push([i.id, `衣櫃：${i.name}${i.size ? '（' + i.size + '）' : ''}`]));
  targets.push(['new', '只看結果，不套用']);
  $('#tag-target').innerHTML = targets.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
}
function renderTagJudge() {
  const t = tagFromForm();
  const brand = brands.find(b => b.name === t.brand?.name);
  const facts = [];
  if (t.materials?.length) facts.push('材質 <b>' + t.materials.map(m => `${esc(m.fibre)} ${m.pct}%`).join('、') + '</b>');
  if (t.origin) facts.push('產地 <b>' + esc(t.origin) + '</b>');
  if (brand) facts.push(`<a href="../?q=${encodeURIComponent(brand.name)}">翻開 ${esc(brand.name)} 研究書</a>`);
  $('#tag-facts').innerHTML = facts.join('・');
  const j = judgeTag(t, state.body, prof().sex, brand);
  $('#tag-judge').innerHTML = j.lines.length ? (j.label ? `<span class="verdict ${j.verdict}">${prof().estimated ? '依估算身形：' : ''}${j.label}</span>` : '') + j.lines.map(l => `<p>${esc(l)}</p>`).join('') : '<p class="hint">填入尺寸後，會和你的身形比對。</p>';
  const links = chartLinks(t).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`);
  links.push('<button type="button" data-tag-act="paste">貼上找到的尺寸表</button>');
  if (t.materials?.length) links.push('<a href="../care/">看這個材質怎麼洗</a>');
  $('#tag-links').innerHTML = links.join('');
}
$('#tag-form').addEventListener('input', () => renderTagJudge());
$('#tag-links').addEventListener('click', e => {
  if (e.target.closest('[data-tag-act="paste"]')) { $('#chart-edit').open = true; $('#fitting').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }); setTimeout(() => $('#paste-chart').focus({ preventScroll: true }), 500); }
});
$('#tag-form').addEventListener('submit', async e => {
  e.preventDefault();
  const t = tagFromForm(), target = $('#tag-target').value;
  const size = (t.size || '').toUpperCase();
  const material = t.materials?.map(m => FIBRE_TO_MATERIAL[m.fibre]).find(Boolean) || null;
  const tagInfo = { size: t.size, asia: t.asia?.code || null, waist: t.waist || null, materials: t.materials || [], code: t.code, origin: t.origin || null, read: Date.now() };
  if (target === 'new') { toast('結果已顯示在上方，沒有套用到任何衣服'); return; }
  if (target === 'cur') {
    const f = $('#save-form');
    if (t.brand) f.brand.value = t.brand.name;
    if (size) f.size.value = size;
    if (material && !cur.material) { cur.material = material; renderAnalysis(); }
    cur.tag = tagInfo;
    f.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    toast('已填進「加入我的衣櫃」，確認後按存進衣櫃');
    return;
  }
  const it = state.items.find(i => i.id === target); if (!it) return;
  if (t.brand) it.brand = t.brand.name;
  if (size) { it.size = size; if (it.type && it.sizes && !it.sizes[size] && SIZE_ORDER.includes(size)) it.sizes[size] = clone(SIZE_TEMPLATES[it.type][size] || SIZE_TEMPLATES[it.type].M); }
  if (material) it.material = material;
  it.tag = tagInfo;
  save(); renderWardrobe(); renderGarmentPick();
  // a server (chatgpt.site version) may find the real measurement table for this garment
  const online = it.type ? await fetchChartOnline(t, it.category) : null;
  if (online) {
    const r = online.table ? parseSizeChart(online.table) : { sizes: online.sizes };
    if (r?.sizes && Object.keys(r.sizes).length) { it.sizes = clone(r.sizes); it.chartEdited = true; save(); toast(`找到 ${it.brand || '這件'} 的尺寸表${online.source ? '（' + online.source + '）' : ''}`); }
  }
  if (it.type) { loadItemIntoFit(it.id); $('#fitting').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }); }
  if (!online) toast(`已把 ${size || '尺寸'} 套用到「${it.name}」${it.type ? '，3D 人台換上這個尺寸' : ''}`);
});

// ---------- upload & analysis ----------
const cur = { blob: null, img: null, photo: null, colors: [], color: null, category: null, styles: null, material: null, pattern: null, ai: null, outfit: null, single: false };
const drop = $('#drop');
$('#file').addEventListener('change', e => { const f = e.target.files[0]; if (f) handleFile(f); e.target.value = ''; });
['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => { const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/')); if (f) handleFile(f); });
$('#try-sample').addEventListener('click', async () => handleFile(await sampleGarment(), '範例襯衫外套'));

const cameraDialog = $('#camera-dialog');
const cameraVideo = $('#camera-video');
let cameraSession = 0;
function stopCamera() {
  cameraSession++;
  cameraVideo.srcObject?.getTracks().forEach(track => track.stop());
  cameraVideo.srcObject = null;
  $('#take-photo').disabled = true;
}
cameraDialog.addEventListener('close', stopCamera);
window.addEventListener('pagehide', () => { stopCamera(); if (cameraDialog.open) cameraDialog.close(); });
$('#cancel-camera').onclick = () => cameraDialog.close();
cameraVideo.onloadeddata = () => { $('#take-photo').disabled = !cameraVideo.videoWidth; };
let cameraMode = 'garment';
const CAMERA_TEXT = {
  garment: ['拍攝衣服或整身穿搭', '整件衣服放進畫面，光線均勻、背景越單純越好。', '拍下並分析'],
  tag: ['拍攝吊牌或洗標', '把印有尺寸的那一面拍清楚、拍正，文字盡量水平並填滿畫面，避免反光。', '拍下並讀取']
};
$('#open-camera').onclick = () => openCamera('garment');
$('#open-tag').onclick = () => openCamera('tag');
async function openCamera(mode) {
  cameraMode = mode;
  const [title, tip, shot] = CAMERA_TEXT[mode];
  $('#camera-title').textContent = title; $('#camera-tip').textContent = tip; $('#take-photo').textContent = shot;
  $('#camera-status').textContent = '';
  if (!navigator.mediaDevices?.getUserMedia) { $('#native-camera').click(); return; }
  const session = ++cameraSession;
  cameraDialog.showModal();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: 'environment'}, width: {ideal: 1920}, height: {ideal: 1080}}, audio: false});
    if (session !== cameraSession || !cameraDialog.open) { stream.getTracks().forEach(track => track.stop()); return; }
    cameraVideo.srcObject = stream;
    await cameraVideo.play();
  } catch (err) {
    if (session !== cameraSession || !cameraDialog.open) return;
    cameraDialog.close();
    $('#camera-status').textContent = err.name === 'NotAllowedError' ? '請允許使用相機後再試一次，或從下方選擇照片。' : '無法開啟相機，請確認裝置已連接，或從下方選擇照片。';
  }
}
$('#take-photo').onclick = () => {
  if (!cameraVideo.videoWidth) return;
  $('#take-photo').disabled = true;
  const frame = document.createElement('canvas'), k = Math.min(1, MAX_SIDE / Math.max(cameraVideo.videoWidth, cameraVideo.videoHeight));
  frame.width = Math.round(cameraVideo.videoWidth * k); frame.height = Math.round(cameraVideo.videoHeight * k);
  frame.getContext('2d').drawImage(cameraVideo, 0, 0, frame.width, frame.height);
  const mode = cameraMode;
  cameraDialog.close();
  frame.toBlob(blob => {
    frame.width = frame.height = 0;
    if (!blob) { $('#camera-status').textContent = '照片未能儲存，請重新拍攝。'; return; }
    if (mode === 'tag') readTagPhoto(blob); else handleFile(blob);
  }, 'image/jpeg', 0.9);
};
$('#native-camera').onchange = e => {
  const photo = e.target.files[0];
  if (photo) (cameraMode === 'tag' ? readTagPhoto : handleFile)(photo);
  e.target.value = '';
};
$('#tag-file').onchange = e => { const f = e.target.files[0]; if (f) readTagPhoto(f); e.target.value = ''; };
async function handleFile(original, sampleName) {
  const revision = ++photoRevision;
  cancelAnalysis();
  let img, blob;
  // phone photos are 12–50 MP; everything downstream only needs ~1280 px, so shrink once, right away
  try { blob = await shrinkPhoto(original); img = await loadImage(blob); }
  catch { toast('這張照片無法讀取，請換成 JPG 或 PNG'); return; }
  if (revision !== photoRevision) return;
  Object.assign(cur, { brandSim: null, brandWeight: null, crop:null, masked:false, tag:null, blob, img, photo: thumb(img), category: null, styles: null, material: null, pattern: null, ai: null, outfit: null, single: !!sampleName });
  $('#preview').src = cur.photo; $('#preview').hidden = false;
  $('.drop-empty').hidden = true;
  $('.placeholder').hidden = true; $('#analysis-body').hidden = false;
  cur.colors = await dominantColors(img);
  cur.color = cur.colors[0]?.hex || '#cccccc';
  cur.styles = colorHeuristic(cur.colors);
  $('#save-form').reset();
  if (sampleName) { $('#save-form').name.value = sampleName; cur.category = 'shirt'; }
  renderAnalysis();
  $('#reco-wrap').hidden = false;
  runAI();
}
function loadImage(blob) {
  return new Promise((res, rej) => {
    const own = typeof blob !== 'string', u = own ? URL.createObjectURL(blob) : blob, i = new Image();
    i.decoding = 'async';
    i.onload = () => { res(i); };
    i.onerror = e => { if (own) URL.revokeObjectURL(u); rej(e); };
    i.src = u;
  });
}
const MAX_SIDE = 1280;
// Decode once at reduced size (createImageBitmap can resize while decoding), respect EXIF rotation,
// and hand back a small JPEG. Falls back to an <img> + canvas on browsers without resize options.
async function shrinkPhoto(blob, max = MAX_SIDE) {
  if (!(blob instanceof Blob)) return blob;
  let src = null, url = '';
  try {
    // oriented size from the file header, then decode straight to the small size
    const { w, h } = await imageSize(blob);
    const k = Math.min(1, max / Math.max(w, h)), tw = Math.max(1, Math.round(w * k)), th = Math.max(1, Math.round(h * k));
    src = await createImageBitmap(blob, { imageOrientation: 'from-image', resizeWidth: tw, resizeHeight: th, resizeQuality: 'high' });
    // some engines resize before rotating: if the shape came out wrong, decode the slow way
    if (Math.abs(src.width / src.height - tw / th) > 0.02) { src.close(); src = null; throw 0; }
  } catch {
    url = URL.createObjectURL(blob);
    src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  }
  const sw = src.width || src.naturalWidth, sh = src.height || src.naturalHeight, k = Math.min(1, max / Math.max(sw, sh));
  const c = document.createElement('canvas'); c.width = Math.round(sw * k); c.height = Math.round(sh * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  src.close?.(); if (url) { URL.revokeObjectURL(url); src.src = ''; }
  const out = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
  c.width = c.height = 0;
  return out || blob;
}
// width/height of an image without decoding all of its pixels (JPEG SOF / PNG IHDR / WebP headers)
async function imageSize(blob) {
  const b = new Uint8Array(await blob.slice(0, Math.min(blob.size, 512 * 1024)).arrayBuffer());
  const u16 = i => (b[i] << 8) | b[i + 1];
  if (b[0] === 0x89 && b[1] === 0x50) return { w: (b[16] << 24 | b[17] << 16 | b[18] << 8 | b[19]) >>> 0, h: (b[20] << 24 | b[21] << 16 | b[22] << 8 | b[23]) >>> 0 };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let orient = 1;
    for (let i = 2; i < b.length - 9;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = u16(i + 2);
      if (m === 0xe1 && b[i + 4] === 0x45 && b[i + 5] === 0x78) {
        // EXIF orientation (5–8 swap width and height)
        const t = i + 10, le = b[t] === 0x49, r16 = o => le ? b[t + o] | b[t + o + 1] << 8 : b[t + o] << 8 | b[t + o + 1];
        const r32 = o => le ? (b[t + o] | b[t + o + 1] << 8 | b[t + o + 2] << 16 | b[t + o + 3] << 24) : (b[t + o] << 24 | b[t + o + 1] << 16 | b[t + o + 2] << 8 | b[t + o + 3]);
        const ifd = r32(4), n = r16(ifd);
        for (let e = 0; e < n; e++) { const o = ifd + 2 + e * 12; if (r16(o) === 0x112) orient = r16(o + 8); }
      }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        const h = u16(i + 5), w = u16(i + 7);
        return orient >= 5 ? { w: h, h: w } : { w, h };
      }
      i += 2 + len;
    }
  }
  if (b[8] === 0x57 && b[9] === 0x45) { // WEBP
    if (String.fromCharCode(b[12], b[13], b[14], b[15]) === 'VP8X') return { w: 1 + (b[24] | b[25] << 8 | b[26] << 16), h: 1 + (b[27] | b[28] << 8 | b[29] << 16) };
    if (String.fromCharCode(b[12], b[13], b[14], b[15]) === 'VP8 ') return { w: (b[26] | b[27] << 8) & 0x3fff, h: (b[28] | b[29] << 8) & 0x3fff };
    if (String.fromCharCode(b[12], b[13], b[14], b[15]) === 'VP8L') { const v = b[21] | b[22] << 8 | b[23] << 16 | b[24] << 24; return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }; }
  }
  throw Error('unknown size');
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
const SLOT_COLORS = { top: '#c9a24f', bottom: '#2f7d86', dress: '#b8432f', shoes: '#6c4f8a', bag: '#3f8a5a', hat: '#d9782d', scarf: '#9a7b3c' };
function overlayImage(img, seg) {
  const c = document.createElement('canvas'); c.width = seg.width; c.height = seg.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
  const id = x.getImageData(0, 0, c.width, c.height);
  for (const p of seg.pieces) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(SLOT_COLORS[p.slot].slice(i, i + 2), 16));
    for (let i = 0; i < p.mask.length; i++) if (p.mask[i]) { const o = i * 4; id.data[o] = id.data[o] * 0.62 + r * 0.38; id.data[o + 1] = id.data[o + 1] * 0.62 + g * 0.38; id.data[o + 2] = id.data[o + 2] * 0.62 + b * 0.38; }
  }
  x.putImageData(id, 0, 0);
  const fs = Math.max(12, Math.round(c.width / 34));
  x.font = `600 ${fs}px system-ui, sans-serif`;
  seg.pieces.forEach((p, n) => {
    const [bx, by, bw, bh] = p.box, X = bx * c.width, Yy = by * c.height;
    x.strokeStyle = SLOT_COLORS[p.slot]; x.lineWidth = Math.max(2, fs / 7); x.setLineDash([fs / 2, fs / 3]); x.strokeRect(X, Yy, bw * c.width, bh * c.height); x.setLineDash([]);
    const label = `${n + 1} ${SLOT_LABELS[p.slot]}`, w = x.measureText(label).width + fs;
    x.fillStyle = SLOT_COLORS[p.slot]; x.fillRect(X, Math.max(0, Yy - fs * 1.5), w, fs * 1.5);
    x.fillStyle = '#fff'; x.fillText(label, X + fs / 2, Math.max(fs * 1.1, Yy - fs * 0.4));
  });
  return c.toDataURL('image/jpeg', 0.86);
}
let photoRevision = 0, analysisWorker, activeRun;
function cancelAnalysis() {
  if (activeRun) activeRun.abort();
}
// Runs the reader in a worker; if this browser cannot start a module worker (older iPhones), runs it
// on the page instead. A worker that goes silent for too long (a phone killed it for memory) counts
// as a failure instead of leaving the status line hanging forever.
let workerBroken = false;
function analyzeOnce(job, signal, onMsg) {
  return new Promise((resolve, reject) => {
    let last = Date.now(), settled = false, heard = false;
    const finish = (fn, v) => { if (settled) return; settled = true; clearInterval(dog); fn(v); };
    const handle = data => {
      last = Date.now(); heard = true;
      if (data.error === 'NO_OFFSCREEN') { workerBroken = true; analysisWorker?.terminate(); analysisWorker = null; return inline(); }
      if (data.error) return finish(reject, Error(data.error));
      if (data.result) return finish(resolve, data.result);
      onMsg(data);
    };
    const inline = () => import('../assets/fit/analysis-core.js')
      .then(m => m.analyzePhoto(job, d => { if (!settled) handle(d); }))
      .catch(e => finish(reject, e));
    const limit = LOW_MEM ? 150000 : 120000;
    const dog = setInterval(() => {
      if (Date.now() - last < limit) return;
      analysisWorker?.terminate(); analysisWorker = null;
      finish(reject, Error('STALL'));
    }, 3000);
    signal.onabort = () => { analysisWorker?.terminate(); analysisWorker = null; finish(reject, new DOMException('Cancelled', 'AbortError')); };
    if (workerBroken) { inline(); return; }
    let worker;
    try { worker = analysisWorker ||= new Worker(new URL('../assets/fit/analysis-worker.js', import.meta.url), { type: 'module' }); }
    catch { workerBroken = true; inline(); return; }
    worker.onerror = e => {
      worker.terminate(); analysisWorker = null;
      // the worker never started: this browser cannot run module workers, use the page
      if (!heard) { workerBroken = true; e.preventDefault?.(); inline(); return; }
      finish(reject, Error(e.message || '辨識執行緒中斷'));
    };
    worker.onmessage = ({ data }) => handle(data);
    worker.postMessage(job);
  });
}
function friendlyError(err) {
  const m = String(err?.message || err);
  if (m === 'STALL') return '這台裝置跑模型太久沒有回應（多半是手機記憶體不足）';
  if (/fetch|network|Failed to load|NetworkError|load failed/i.test(m)) return '模型下載失敗，請確認網路連線（電腦第一次約需下載 260 MB，手機約 120 MB）';
  if (/memory|allocation|RangeError|out of/i.test(m)) return '手機記憶體不足';
  return m.slice(0, 120);
}
async function runAI() {
  if (!cur.blob) return;
  cancelAnalysis();
  const controller = new AbortController(); activeRun = controller;
  const btn = $('#ai-run'), st = $('#ai-status'), pr = $('#ai-progress');
  btn.disabled = true; drop.classList.add('scanning');
  const slow = setTimeout(() => {
    if (controller.signal.aborted) return;
    $('#retry-note').hidden = false; btn.disabled = false; btn.textContent = '重新辨識';
  }, 45000);
  $('#retry-note').hidden = true;
  st.textContent = '下載模型 · 正在連線';
  if (LOW_MEM) pauseViewers(true);
  const onMsg = data => {
    if (data.isolated) {
      const main = data.isolated.find(p => p.slot === 'top') || data.isolated[0];
      if (main?.colors?.length) { cur.colors = main.colors; cur.color = main.colors[0].hex; cur.masked = true; renderAnalysis(); }
    }
    const p = data.progress;
    if (!p) return;
    pr.hidden = !p.total;
    if (p.total) pr.querySelector('i').style.width = Math.round(p.ratio * 100) + '%';
    st.textContent = p.stage || (p.ratio >= 1 ? '初始化模型 · 已下載 ' : '下載模型 · ') + Math.round(p.loaded / 1048576) + ' / ' + Math.round(p.total / 1048576) + ' MB';
  };
  try {
    let answer;
    try { answer = await analyzeOnce({ blob: cur.blob, single: cur.single, lowMem: LOW_MEM }, controller.signal, onMsg); }
    catch (err) {
      // whole-outfit reading needs a second model; on a struggling phone read the photo as one piece
      if (controller.signal.aborted || cur.single) throw err;
      console.warn('outfit reading failed, retrying as one garment', err);
      st.textContent = '整套拆解在這台裝置上沒有成功（' + friendlyError(err) + '），改用精簡模式重試…';
      answer = await analyzeOnce({ blob: cur.blob, single: true, lowMem: true }, controller.signal, onMsg);
    }
    const {res,seg,piece} = answer;
    if (answer.outfit) {
      localStorage.setItem(LS_AI, '1');
      cur.outfit = {
        styles: res.styles, overlay: overlayImage(cur.img, seg),
        pieces: res.pieces.map(p => ({ slot: p.slot, crop: p.crop, restored: p.restored, brandSim: p.brandSim || null, colors: p.colors, color: p.colors[0]?.hex || '#cccccc', category: p.category, ai: p.ai, material: p.material, pattern: p.pattern, styles: p.styles, inner: p.inner, fixed: p.fixed, area: p.area, include: !!p.category, size: '', brand: '' }))
      };
      cur.styles = { ...res.styles }; cur.ai = null; cur.category = null; cur.material = null;
      cur.brandWeight = res.brandWeight || null; cur.model = res.model || null; cur.brandSim = outfitVisual(cur.outfit.pieces);
      $('#preview').src = cur.outfit.overlay;
      const named = cur.outfit.pieces.map(p => p.category ? CATEGORY_LABELS[p.category] : SLOT_LABELS[p.slot]);
      st.textContent = `完成 · 拆成 ${named.length} 件：${named.join('、')}。${restoredNote(cur.outfit.pieces)}不準的話可以逐件修改。`;
      const nm = $('#save-form').name; if (!nm.value) nm.value = `${new Date().getMonth() + 1}/${new Date().getDate()} 的穿搭`;
    } else {
      // one garment: if the parser isolated it, read the clean cut-out instead of the whole photo
      cur.crop = piece?.crop || null;
      cur.brandSim = res.brandSim || null; cur.brandWeight = res.brandWeight || null; cur.model = res.model || null;
      localStorage.setItem(LS_AI, '1');
      cur.outfit = null; cur.ai = res;
      cur.category = piece?.fixed || res.category[0].id;
      cur.styles = Object.fromEntries(res.style.map(x => [x.id, x.p]));
      cur.material = res.material[0].p > 0.3 ? res.material[0].id : null;
      cur.pattern = res.pattern[0].id;
      if (piece?.colors?.length) { cur.colors = piece.colors; cur.color = piece.colors[0].hex; }
      $('#preview').src = cur.crop || cur.photo;
      st.textContent = `完成 · AI 判斷：${CATEGORY_LABELS[cur.category]}（${Math.round((res.category.find(c => c.id === cur.category)?.p || 0) * 100)}%）。${restoredNote(piece ? [piece] : [])}不準的話可以手動改。`;
      const nm = $('#save-form').name; if (!nm.value) nm.value = `${cur.colors[0]?.name || ''}${CATEGORY_LABELS[cur.category]}`;
    }
    btn.textContent = '重新辨識';
    renderAnalysis();
  } catch (err) {
    if (controller.signal.aborted) return;
    console.error('Garment analysis', err);
    // still useful without AI: the colours are read, the user picks the category below
    cur.outfit = null; cur.ai = null;
    renderAnalysis();
    st.textContent = 'AI 辨識沒有完成：' + friendlyError(err) + '。顏色已讀出，請在下方點選衣服類別；或連上 Wi-Fi 後按「重試辨識」。';
    btn.textContent = '重試辨識';
  } finally {
    clearTimeout(slow);
    if (activeRun === controller) {
      if (LOW_MEM) pauseViewers(false);
      activeRun = null; controller.signal.onabort = null;
      btn.disabled = false; pr.hidden = true; $('#retry-note').hidden = true; drop.classList.remove('scanning');
    }
  }
}
$('#ai-run').addEventListener('click', runAI);
$('#outfit-single').addEventListener('click', () => { cur.single = true; cur.outfit = null; $('#save-form').name.value = ''; runAI(); });

function renderAnalysis() {
  $('#color-title').textContent = cur.masked ? '衣物遮罩主色' : '初步主色（照片中央偏下）';
  const outfit = !!cur.outfit;
  document.querySelectorAll('#upload .single-only').forEach(el => { el.hidden = outfit || (el.id === 'detail-facet' && !cur.ai); });
  $('#outfit').hidden = !outfit;
  $('#style-title').textContent = outfit ? '整套穿搭的風格' : '風格';
  $('#save-title').textContent = outfit ? '把這套穿搭存進衣櫃' : '加入我的衣櫃';
  $('#name-label').textContent = outfit ? '穿搭名稱' : '名稱';
  $('#save-hint').textContent = outfit ? '勾選的單品會各自存成一件衣服，並記住它們是同一套；之後在試穿間可以整套穿上 3D 人台。' : '尺寸細節（肩寬、胸寬…）可以在下方「3D 試穿」輸入，會一起存進衣櫃。';
  $('#save-btn').textContent = outfit ? '整套存進衣櫃，並到試穿間' : '存進衣櫃，並到試穿間';
  $('#save-form').brand.required = false;
  if (outfit) renderOutfit();
  else {
    $('#colors').innerHTML = cur.colors.map(c => `<button type="button" class="swatch" data-hex="${c.hex}" aria-pressed="${c.hex === cur.color}"><i style="background:${c.hex}"></i>${c.name}<small>${Math.round(c.share * 100)}%</small></button>`).join('') || '<span class="hint">無法判斷</span>';
    const catP = cur.ai ? Object.fromEntries(cur.ai.category.map(x => [x.id, x.p])) : {};
    $('#cat-chips').innerHTML = Object.keys(CATEGORY_LABELS).map(k => `<button type="button" class="chip" role="radio" data-cat="${k}" aria-checked="${k === cur.category}">${CATEGORY_LABELS[k]}${catP[k] > 0.05 ? `<small>${Math.round(catP[k] * 100)}%</small>` : ''}</button>`).join('');
    if (cur.ai) {
      const mats = cur.ai.material.slice(0, 2), pat = cur.ai.pattern[0];
      $('#details').innerHTML = mats.map(m => `<span class="chip">${MATERIAL_LABELS[m.id]}<small>${Math.round(m.p * 100)}%</small></span>`).join('') + `<span class="chip">${PATTERN_LABELS[pat.id]}<small>${Math.round(pat.p * 100)}%</small></span>`;
    }
  }
  $('#style-bars').innerHTML = Object.entries(STYLE_LABELS).map(([k, l]) =>
    `<label class="bar"><span>${l}</span><input type="range" min="0" max="100" value="${Math.round((cur.styles?.[k] || 0) * 100)}" data-style="${k}" aria-label="${l}"><output>${Math.round((cur.styles?.[k] || 0) * 100)}%</output></label>`).join('');
  renderReco();
}
function renderOutfit() {
  const ps = cur.outfit.pieces;
  $('#outfit-sum').textContent = `${ps.length} 件・${ps.filter(p => p.include).length} 件會存進衣櫃`;
  $('#pieces').innerHTML = ps.map((p, n) => {
    const allowed = p.fixed ? [p.fixed] : SLOT_CATEGORIES[p.slot];
    const probs = p.ai ? Object.fromEntries(p.ai.category.map(x => [x.id, x.p])) : {};
    const chips = allowed ? allowed.map(k => `<button type="button" class="chip" role="radio" data-pcat="${k}" aria-checked="${k === p.category}">${CATEGORY_LABELS[k]}${probs[k] > 0.05 ? `<small>${Math.round(probs[k] * 100)}%</small>` : ''}</button>`).join('') : '<span class="hint">配件：只做顏色紀錄</span>';
    const sw = p.colors.map(c => `<button type="button" class="swatch" data-phex="${c.hex}" aria-pressed="${c.hex === p.color}"><i style="background:${c.hex}"></i>${c.name}</button>`).join('');
    const mat = p.material ? `${MATERIAL_LABELS[p.material]}・` : '';
    const pat = p.pattern ? PATTERN_LABELS[p.pattern] : '';
    const inner = p.inner ? `・內搭像${CATEGORY_LABELS[p.inner]}` : '';
    return `<article class="piece" data-i="${n}" style="--slot:${SLOT_COLORS[p.slot]}">
      <div class="piece-ph"><img src="${p.crop}" alt=""><span>${n + 1}</span></div>
      <div class="piece-body">
        <p class="piece-slot"><b>${SLOT_LABELS[p.slot]}</b>${p.category ? `｜${esc(CATEGORY_LABELS[p.category])}` : ''}<small>${mat}${pat}${inner}</small></p>
        <div class="chips">${chips}</div>
        <div class="swatches small">${sw}</div>
        ${allowed ? `<div class="piece-row"><label>尺寸<input data-pf="size" value="${esc(p.size)}" placeholder="M" maxlength="8"></label><label>品牌<input data-pf="brand" list="brand-list" value="${esc(p.brand)}" placeholder="選填"></label><label class="check"><input type="checkbox" data-pf="include" ${p.include ? 'checked' : ''}>存進衣櫃</label></div>` : ''}
      </div></article>`;
  }).join('');
}
$('#pieces').addEventListener('click', e => {
  const card = e.target.closest('[data-i]'); if (!card) return;
  const p = cur.outfit.pieces[+card.dataset.i];
  const c = e.target.closest('[data-pcat]')?.dataset.pcat, h = e.target.closest('[data-phex]')?.dataset.phex;
  if (c) { p.category = c; p.include = true; renderOutfit(); }
  if (h) { p.color = h; renderOutfit(); }
});
$('#pieces').addEventListener('input', e => {
  const f = e.target.dataset.pf; if (!f) return;
  const p = cur.outfit.pieces[+e.target.closest('[data-i]').dataset.i];
  if (f === 'include') { p.include = e.target.checked; $('#outfit-sum').textContent = `${cur.outfit.pieces.length} 件・${cur.outfit.pieces.filter(x => x.include).length} 件會存進衣櫃`; }
  else p[f] = e.target.value;
});
$('#colors').addEventListener('click', e => { const h = e.target.closest('[data-hex]')?.dataset.hex; if (!h) return; cur.color = h; renderAnalysis(); });
$('#cat-chips').addEventListener('click', e => { const c = e.target.closest('[data-cat]')?.dataset.cat; if (!c) return; cur.category = c; renderAnalysis(); });
$('#style-bars').addEventListener('input', e => {
  const k = e.target.dataset.style; if (!k) return;
  cur.styles[k] = e.target.value / 100; e.target.nextElementSibling.textContent = e.target.value + '%';
  renderReco();
});
$('#region').addEventListener('change', renderReco);
$('#brand-kind').addEventListener('change', renderReco);
$('#budget').addEventListener('change', renderReco);

async function renderReco() {
  await brandsReady;
  const list = recommendBrands(brands, cur.styles || {}, { category: cur.category, material: cur.material, region: $('#region').value, kind: $('#brand-kind').value, budget: +$('#budget').value || 0, limit: 8, visual: cur.brandSim, visualWeight: cur.brandWeight || 0.35 });
  if (!list.length) { $('#reco').innerHTML = '<p class="hint">這個類型與預算的組合沒有符合的品牌，放寬一個條件試試。</p>'; renderStyling([]); return; }
  $('#reco').innerHTML = recoCards(list);
  addSaveButtons($('#reco'));
  renderStyling(list.map(b => b.name));
}
// ---------- styling ideas: colours that pair, outfit formulas, brands, and styles to try ----------
function stylingBase() {
  if (cur.outfit) {
    const p = cur.outfit.pieces.find(x => ['tee', 'polo', 'shirt', 'vest', 'tank', 'baselayer', 'knit', 'cardigan', 'hoodie', 'sweatshirt', ...OUTER_CATEGORIES, 'dress'].includes(x.category)) || cur.outfit.pieces.find(x => x.category) || cur.outfit.pieces[0];
    return { category: p?.category || 'tee', color: p?.color || cur.color, label: `這套的${CATEGORY_LABELS[p?.category] || '上衣'}`, outfit: true };
  }
  const name = `${cur.colors.find(c => c.hex === cur.color)?.name || ''}${CATEGORY_LABELS[cur.category] || '衣服'}`;
  return { category: cur.category || 'tee', color: cur.color, label: `你的${name}`, outfit: false };
}
function renderStyling(shown = []) {
  const base = stylingBase();
  const dirs = pickDirections(cur.styles || {},base);
  const summary=$('#style-summary');
  summary.hidden=!(cur.ai||cur.outfit);
  if(!summary.hidden) {
    const main=cur.outfit?.pieces.find(p=>p.slot==='top') || cur.outfit?.pieces[0] || cur;
    const facts=[nameColor(base.color),CATEGORY_LABELS[main.category],MATERIAL_LABELS[main.material]||'材質未確認',PATTERN_LABELS[main.pattern]||'圖案未確認','版型鬆緊需量身或尺寸表確認'];
    summary.innerHTML='<h3>我的穿搭風格</h3><p>'+esc(base.label)+'偏向「'+esc(dirs[0].name)+'」。'+esc(dirs[0].tip)+'</p><small>'+esc(facts.filter(Boolean).join(' · '))+'</small>';
  }
  $('#styling-sub').textContent = base.outfit ? '依這套穿搭的風格，給你三個方向' : `以${base.label}為主角，給你三個方向`;
  const pairs = colorPairs(base.color);
  $('#pair-colors').innerHTML = `<p class="mini">和${base.outfit ? '主色' : '這件'}好搭的顏色</p><div class="pairs">` + pairs.map(c =>
    `<span class="pair"><i style="background:${c.hex}"></i><b>${esc(c.name)}</b><small>${esc(c.why)}</small></span>`).join('') + '</div>';
  const used = new Set(shown);
  $('#directions').innerHTML = dirs.map((d, i) => {
    const bs = directionBrands(brands, d, { region: $('#region').value, budget: +$('#budget').value || 0, exclude: [...used], limit: 3 });
    bs.forEach(b => used.add(b.name));
    const f = outfitFormula(d, base);
    const formula = `<b>${esc(base.label)}</b>` + f.map(x => `＋<span>${x.color ? `<i style="background:${x.color.hex}"></i>${esc(x.color.name)}` : ''}${esc(x.piece || SLOT_NAMES[x.slot])}</span>`).join('');
    return `<article class="direction" style="--i:${i}">
      <p class="dir-tag">${d.tag}</p>
      <h4>${d.name}<small>${d.en}</small></h4>
      <p class="dir-note">${d.note}${d.blurb}</p>
      <div class="dir-palette" aria-label="代表色">${d.palette.map(([h, n]) => `<span title="${n}"><i style="background:${h}"></i>${n}</span>`).join('')}</div>
      <p class="mini">${base.outfit ? '保留主角，換成這個風格' : '這樣搭'}</p>
      <p class="formula">${formula}</p>
      <p class="mini">可以逛的牌子</p>
      <p class="dir-brands">${bs.map(b => `<a href="../?q=${encodeURIComponent(b.name)}">${esc(b.name)}</a>`).join('') || '<span class="hint">書庫載入中</span>'}</p>
      <div data-looks="${d.id}" hidden></div>
      <p class="dir-tip">💡 ${d.tip}</p>
      <button type="button" class="btn" data-dir="${d.id}">往這個風格推薦品牌</button>
    </article>`;
  }).join('');
  for(const el of document.querySelectorAll('[data-looks]')) directionLooks(el,el.dataset.looks,base);
}
$('#directions').addEventListener('click', e => {
  const b = e.target.closest('[data-dir]'); if (!b) return;
  const d = pickDirections(cur.styles || {}).find(x => x.id === b.dataset.dir); if (!d) return;
  const st = {}; for (const k of Object.keys(STYLE_LABELS)) st[k] = (cur.styles?.[k] || 0) * 0.35 + (d.mix[k] || 0) * 0.65;
  cur.styles = st; renderAnalysis();
  $('#reco').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  toast(`已把風格往「${d.name}」調整，品牌推薦更新了`);
});
function addSaveButtons(scope) {
  if (!window.LACollect) return;
  scope.querySelectorAll('.reco-card[data-brand]').forEach(c => {
    c.appendChild(window.LACollect.button({ id: 'brand:' + c.dataset.brand, type: 'brand', title: c.dataset.brand, sub: c.dataset.sub + '｜品牌研究書' }, { compact: true, className: 'reco-save' }));
  });
}
// ---------- photo → brand retrieval helpers ----------
// the outfit's visual brand scores: each piece weighted by how much of the photo it covers
function outfitVisual(pieces) {
  const have = pieces.filter(p => p.brandSim && p.category);
  if (!have.length) return null;
  const tot = have.reduce((a, p) => a + (p.area || 1), 0), out = {};
  for (const p of have) for (const [k, v] of Object.entries(p.brandSim)) out[k] = (out[k] || 0) + v * (p.area || 1) / tot;
  return out;
}
// what an item keeps: the 40 most similar brands (enough to rank and to evaluate), 3 decimals
function visFields(sim, w) {
  if (!sim) return {};
  const vis = Object.fromEntries(Object.entries(sim).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => [k, Math.round(v * 1000) / 1000]));
  return { vis, vw: w || 0.35 };
}
function restoredNote(pieces) {
  const r = pieces.filter(p => p?.restored);
  if (!r.length) return '';
  const ai = r.some(p => p.restored.method === 'ai');
  return `已${ai ? '用 AI ' : ''}補回被手臂或包包遮住的部分（${r.map(p => SLOT_LABELS[p.slot] + ' ' + Math.max(1, Math.round(p.restored.ratio * 100)) + '%').join('、')}）。`;
}

function recoCards(list) {
  if (!list.length) return '<p class="hint">書庫資料載入失敗。</p>';
  const max = list[0].score || 1, lo = Math.min(...list.map(b => b.score)), blended = list[0].visualZ !== undefined;
  const pct = b => blended ? 0.62 + 0.35 * (b.score - lo) / ((max - lo) || 1) : Math.min(0.97, b.score / max * 0.94);
  return list.map((b, i) => `<article class="reco-card" style="--i:${i}" data-reveal data-brand="${esc(b.name)}" data-sub="${esc(b.regions.map(r => REGION_LABELS[r]).join('・'))}">
    <a class="reco-link" href="../?q=${encodeURIComponent(b.name)}" aria-label="翻開 ${esc(b.name)} 研究書"></a>
    <span class="match">${Math.round(pct(b) * 100)}%</span>
    <div class="logo">${b.logo ? `<img src="../${b.logo}" alt="${esc(b.name)}" loading="lazy">` : `<span>${esc(b.name)}</span>`}</div>
    <div><h4>${esc(b.name)}</h4><p>${b.regions.map(r => REGION_LABELS[r]).join('・')}｜${b.styles.map(s => STYLE_LABELS[s] || KIND_LABELS[s]).filter(Boolean).join('、')}</p>
    ${b.price ? `<p class="price" title="${esc(PRICE_TIERS[b.price].range)}（一般單品參考價）"><b>${'$'.repeat(b.price)}</b>${PRICE_TIERS[b.price].label}・${PRICE_TIERS[b.price].range.replace('一件約 ', '')}</p>` : ''}
    <p>${b.lookAlike ? '<b class="look-alike">外觀相似</b>' : ''}${b.why ? `因為你的衣服偏「${STYLE_LABELS[b.why]}」` : ''}</p><span class="go">翻開研究書 ↗</span></div></article>`).join('');
}

$('#save-form').addEventListener('submit', async e => {
  e.preventDefault();
  if (!cur.photo) return;
  const f = e.target;
  if (cur.outfit) { await saveOutfit(f.name.value.trim() || '我的穿搭'); return; }
  const type = CATEGORY_TO_TYPE[cur.category] || null;
  const size = (f.size.value || '').trim().toUpperCase();
  const item = {
    id: 'i' + Date.now().toString(36), name: f.name.value.trim() || '未命名衣服', brand: f.brand.value.trim(),
    category: cur.category, type, size, crop: cur.crop, photo: cur.photo, color: cur.color, colorName: cur.colors.find(c => c.hex === cur.color)?.name,
    styles: cur.styles, material: cur.material, pattern: cur.pattern, ai: !!cur.ai, tag: cur.tag || null, created: Date.now(),
    ...visFields(cur.brandSim, cur.brandWeight)
  };
  if (type) { item.sizes = clone(SIZE_TEMPLATES[type]); if (size && !item.sizes[size]) item.sizes[size] = clone(SIZE_TEMPLATES[type].M); }
  state.items.unshift(item);
  if (!save()) { state.items.shift(); return; }
  f.reset(); renderWardrobe(); renderGarmentPick();
  if (type) { loadItemIntoFit(item.id); $('#fitting').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }); $('#chart-edit').open = true; toast('已存進衣櫃。把官網的尺寸表填進「編輯尺寸表」會更準'); }
  else { $('#wardrobe').scrollIntoView({ behavior: 'smooth' }); toast(`已存進衣櫃（${CATEGORY_LABELS[cur.category] || '這類衣物'}目前沒有 3D 試穿）`); }
});
async function saveOutfit(name) {
  const chosen = cur.outfit.pieces.filter(p => p.include && p.category);
  if (!chosen.length) { toast('至少勾選一件要存進衣櫃的單品'); return; }
  const oid = 'o' + Date.now().toString(36), now = Date.now();
  const items = [];
  for (const [n, p] of chosen.entries()) {
    const type = CATEGORY_TO_TYPE[p.category] || null, size = (p.size || '').trim().toUpperCase();
    const photo = thumb(await loadImage(p.crop), 320);
    const item = {
      id: 'i' + (now + n).toString(36), name: `${nameColor(p.color)}${CATEGORY_LABELS[p.category]}`, brand: (p.brand || '').trim(),
      category: p.category, type, size, photo, crop: photo, color: p.color, colorName: nameColor(p.color),
      styles: p.styles || cur.styles, material: p.material, pattern: p.pattern, ai: true, outfit: oid, created: now,
      ...visFields(p.brandSim, cur.brandWeight)
    };
    if (type) { item.sizes = clone(SIZE_TEMPLATES[type]); if (size && !item.sizes[size]) item.sizes[size] = clone(SIZE_TEMPLATES[type].M); }
    items.push(item);
  }
  const outfit = { id: oid, name, photo: thumb(cur.img, 420), items: items.map(i => i.id), styles: cur.styles, created: now };
  state.items.unshift(...items); state.outfits.unshift(outfit);
  if (!save()) { state.items.splice(0, items.length); state.outfits.shift(); return; }
  $('#save-form').reset(); renderWardrobe(); renderGarmentPick();
  if (wearOutfit(oid)) { $('#fitting').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }); toast(`「${name}」已存進衣櫃（${items.length} 件），3D 人台正在整套試穿`); }
  else { $('#wardrobe').scrollIntoView({ behavior: 'smooth' }); toast(`「${name}」已存進衣櫃（${items.length} 件）`); }
}
// put a saved outfit on the mannequin: the top is the garment you size, the bottom is worn with it
function wearOutfit(oid) {
  const o = state.outfits.find(x => x.id === oid); if (!o) return false;
  const pieces = o.items.map(id => state.items.find(i => i.id === id)).filter(fittable);
  const top = pieces.find(i => kindOf(i.type) === 'top'), bottom = pieces.find(i => kindOf(i.type) === 'bottom');
  const main = top || bottom; if (!main) return false;
  loadItemIntoFit(main.id);
  const other = main === top ? bottom : top;
  if (other) { fit.pairId = other.id; renderPair(); applyFit(); }
  return true;
}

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
  renderOutfits();
  renderProfile();
  renderEval();
}
function renderOutfits() {
  const el = $('#outfits');
  const list = state.outfits.map(o => ({ ...o, pieces: o.items.map(id => state.items.find(i => i.id === id)).filter(Boolean) })).filter(o => o.pieces.length);
  el.hidden = !list.length;
  el.innerHTML = `<p class="mini">OUTFITS · ${list.length} 套穿搭</p><div class="outfit-row">` + list.map(o => `<article class="outfit-card" data-oid="${o.id}">
    <div class="oph"><img src="${o.photo}" alt="${esc(o.name)}" loading="lazy"></div>
    <div class="ometa"><h4>${esc(o.name)}</h4><div class="opieces">${o.pieces.map(i => `<img src="${i.photo}" alt="${esc(i.name)}" title="${esc(i.name)}">`).join('')}</div>
    <div class="acts">${o.pieces.some(fittable) ? '<button type="button" class="btn" data-oact="fit">整套試穿</button>' : ''}<button type="button" class="btn" data-oact="del">刪除這套</button></div></div></article>`).join('') + '</div>';
}
$('#outfits').addEventListener('click', e => {
  const b = e.target.closest('[data-oact]'); if (!b) return;
  const oid = b.closest('[data-oid]').dataset.oid, o = state.outfits.find(x => x.id === oid);
  if (b.dataset.oact === 'fit' && wearOutfit(oid)) $('#fitting').scrollIntoView({ behavior: 'smooth' });
  if (b.dataset.oact === 'del' && confirm(`刪除穿搭「${o.name}」？（裡面的衣服會留在衣櫃）`)) { state.outfits = state.outfits.filter(x => x.id !== oid); save(); renderWardrobe(); }
});
$('#wardrobe-grid').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.closest('[data-id]').dataset.id, it = state.items.find(i => i.id === id);
  if (b.dataset.act === 'fit') { loadItemIntoFit(id); $('#fitting').scrollIntoView({ behavior: 'smooth' }); }
  if (b.dataset.act === 'del') {
    if (!confirm(`從衣櫃刪除「${it.name}」？`)) return;
    state.items = state.items.filter(i => i.id !== id);
    state.outfits.forEach(o => { o.items = o.items.filter(x => x !== id); });
    state.outfits = state.outfits.filter(o => o.items.length);
    if (fit.pairId === id) fit.pairId = '';
    save();
    if (fit.itemId === id) { fit.itemId = ''; renderSizes(); }
    renderWardrobe(); renderGarmentPick();
  }
  if (b.dataset.act === 'reco') {
    if (revision !== photoRevision) return;
  Object.assign(cur, { brandSim: it.vis || null, brandWeight: it.vw || null, crop:null, masked:false, blob: null, img: null, photo: it.photo, colors: it.color ? [{ hex: it.color, name: it.colorName || '', share: 1 }] : [], color: it.color, category: it.category, styles: { ...it.styles }, material: it.material, pattern: it.pattern, ai: null, outfit: null });
    $('#preview').src = it.photo; $('#preview').hidden = false; $('.drop-empty').hidden = true; $('.placeholder').hidden = true; $('#analysis-body').hidden = false;
    $('#reco-wrap').hidden = false; renderAnalysis(); $('#upload').scrollIntoView({ behavior: 'smooth' });
  }
});
// ---------- evaluation: photo → brand as a ranking problem (Recall@k, nDCG@k, MRR) ----------
// Every wardrobe item whose brand is in the library is one query: its photo's style (and, for items
// read with the current model, its visual brand scores) ranks all brands; the brand the owner typed is
// the answer. Nothing here trains on the answers, so the numbers are an honest held-out check.
const EVAL_KS = [1, 5, 10];
function evalQueries(items, useVisual) {
  return items.map(i => {
    const ranked = recommendBrands(brands, i.styles, { category: i.category, material: i.material, limit: brands.length, diversify: false, visual: useVisual ? i.vis : null, visualWeight: i.vw || 0.35 });
    const { rel, exact } = relevanceFor([i.brand.trim()], brands);
    return { id: i.id, name: i.name, brand: exact[0], ranked: ranked.map(b => b.name), exact, rel };
  });
}
function evalItems() {
  const known = new Set(brands.map(b => b.name.toLowerCase()));
  return state.items.filter(i => i.brand && i.styles && known.has(i.brand.trim().toLowerCase()));
}
async function renderEval() {
  const el = $('#eval-body'); if (!el) return;
  await brandsReady;
  const items = evalItems(), withVis = items.filter(i => i.vis);
  $('#eval-count').textContent = items.length ? `${items.length} 件可評估` : '需要填品牌的衣服';
  if (items.length < 3) {
    el.innerHTML = `<p class="hint">把衣櫃裡的衣服填上品牌（要是品牌書庫有的 ${brands.length} 個品牌之一），至少 3 件就能算出推薦有多準。目前 ${items.length} 件。</p>`;
    return;
  }
  const N = brands.length, f = v => (v * 100).toFixed(1) + '%', ci = c => c ? `<small>${Math.round(c[0] * 100)}–${Math.round(c[1] * 100)}</small>` : '';
  const row = (label, r, note = '') => `<tr><th>${label}${note ? `<small>${note}</small>` : ''}</th>${EVAL_KS.map(k => `<td>${f(r.recall[k])}${ci(r.ci['recall@' + k])}</td>`).join('')}<td>${f(r.ndcg[5])}</td><td>${f(r.ndcg[10])}</td><td>${r.mrr.toFixed(3)}</td></tr>`;
  const style = evalRetrieval(evalQueries(items, false), [1, 5, 10]);
  let rows = `<tr><th>隨機排序<small>基準線</small></th>${EVAL_KS.map(k => `<td>${f(randomRecall(k, N))}</td>`).join('')}<td>—</td><td>—</td><td>${(Array.from({ length: N }, (_, i) => 1 / (i + 1)).reduce((a, b) => a + b, 0) / N).toFixed(3)}</td></tr>`;
  rows += row('風格分數', style, `${items.length} 件`);
  let both = null;
  if (withVis.length >= 3) {
    const sOnly = evalRetrieval(evalQueries(withVis, false), [1, 5, 10]);
    both = evalRetrieval(evalQueries(withVis, true), [1, 5, 10]);
    rows += row('風格分數（同一批）', sOnly, `${withVis.length} 件`) + row('風格＋影像相似', both, `${withVis.length} 件`);
  }
  const per = (both || style).perQuery.map(p => { const it = items.find(i => i.id === p.id); return `<li><b>${esc(it?.name || '')}</b>（${esc(it?.brand || '')}）→ ${p.rank ? `第 ${p.rank} 名` : '不在名單'}</li>`; }).join('');
  el.innerHTML = `<p class="hint">把「從照片找品牌」當成檢索排序問題：每件填了品牌的衣服是一次查詢，系統把 ${N} 個品牌排序，看你填的品牌排第幾。<b>Recall@k</b>：正確品牌進入前 k 名的比例；<b>nDCG@k</b>：考慮名次的分數，正確品牌算 2 分，同主風格且價格帶相差一級內的替代品牌算 1 分；<b>MRR</b>：正確品牌名次倒數的平均。小字是 95% bootstrap 信賴區間。</p>
    <div class="eval-table"><table><thead><tr><th>方法</th>${EVAL_KS.map(k => `<th>Recall@${k}</th>`).join('')}<th>nDCG@5</th><th>nDCG@10</th><th>MRR</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${withVis.length < 3 ? '<p class="hint">「影像相似」需要用新版 AI 辨識存進衣櫃的衣服（會記下照片與每個品牌的相似度），目前 ' + withVis.length + ' 件。</p>' : ''}
    <details class="eval-per"><summary>每件衣服的名次</summary><ul>${per}</ul></details>
    <button type="button" class="btn" id="eval-export">匯出評估資料（JSON）</button><span class="hint"> 可用 <code>node tools/eval-brand-retrieval.mjs 檔案.json</code> 在電腦上重算</span>`;
  $('#eval-export').onclick = () => {
    const data = { version: 1, created: new Date().toISOString(), brandsCount: N, items: items.map(i => ({ id: i.id, name: i.name, brand: i.brand.trim(), category: i.category, material: i.material, styles: i.styles, vis: i.vis || null, vw: i.vw || null })) };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
    a.download = `label-atlas-brand-eval-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  };
}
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
    <div><p class="mini">整體推薦（不含已擁有的品牌）</p><p style="margin:4px 0 0">${recs.map(b => `<a href="../?q=${encodeURIComponent(b.name)}">${esc(b.name)}</a>`).join('　')}</p>
    <p class="mini" style="margin-top:14px">下一步可以試試</p>${pickDirections(avg).slice(1).map(d => { const bs = directionBrands(brands, d, { exclude: [...owned, ...recs.map(b => b.name)], limit: 2 }); return `<p style="margin:4px 0 0"><b>${d.name}</b>（${d.tag}）　${bs.map(b => `<a href="../?q=${encodeURIComponent(b.name)}">${esc(b.name)}</a>`).join('　')}</p>`; }).join('')}</div>`;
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
    const oids = new Set(state.outfits.map(o => o.id));
    if (Array.isArray(s.outfits)) state.outfits.push(...s.outfits.filter(o => o && o.id && Array.isArray(o.items) && !oids.has(o.id)));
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
renderProfileChip();
renderWardrobe();
renderGarmentPick();
viewer?.setBody(viewBody());
refreshRecommendation(true);
if (location.hash === '#fitting' && state.items[0]?.type) { if (!(state.items[0].outfit && wearOutfit(state.items[0].outfit))) loadItemIntoFit(state.items[0].id); }

const lookId=new URL(location.href).searchParams.get('look');
if(lookId) openSavedLook(lookId).catch(console.warn);
