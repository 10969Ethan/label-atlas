// LABEL ATLAS — styling ideas: what to wear a piece with, which brands to look at, and which
// style directions to try next. Pure data + small functions, no DOM.
import { nameColor, CATEGORY_LABELS, recommendBrands } from './vision.js';

// Eight style directions, each a mix of the five style axes used by the brand library.
export const DIRECTIONS = [
  { id: 'minimal', name: '極簡日常', en: 'Minimal', mix: { essential: 0.6, luxury: 0.25, avant: 0.15 },
    blurb: '版型乾淨、顏色少，靠布料與剪裁說話，最好搭也最耐看。',
    palette: [['#f4f1ea', '米白'], ['#d9cdb4', '燕麥'], ['#2b3447', '海軍藍'], ['#1d1d1d', '黑']],
    pieces: { top: ['素色牛津襯衫', '厚磅素 T', '細針織圓領毛衣'], bottom: ['直筒休閒褲', '直筒牛仔褲', '打褶寬褲'], outer: ['單排扣短大衣', '無領工作外套'], shoes: ['皮革小白鞋', '素面德訓鞋'] },
    tip: '全身控制在三個顏色以內，最亮的顏色只放一處。' },
  { id: 'layered', name: '日系層次', en: 'Japanese layering', mix: { essential: 0.5, avant: 0.25, outdoor: 0.25 },
    blurb: '寬鬆的長短疊穿，讓下襬、袖口露出不同長度，鬆而不垮。',
    palette: [['#b9a27e', '卡其'], ['#6f7550', '橄欖'], ['#33405a', '墨藍'], ['#efe9dc', '生成色']],
    pieces: { top: ['寬版襯衫外套', '長版素 T 當內搭', '粗針織背心'], bottom: ['寬版工作褲', '九分寬褲', '長裙或圍裙褲'], outer: ['覆蓋式外套', '開襟針織外套'], shoes: ['帆布鞋', '包頭涼鞋配襪'] },
    tip: '上鬆下鬆時，露出一點腳踝或手腕，比例就不會垮。' },
  { id: 'workwear', name: '美式工裝', en: 'Workwear', mix: { essential: 0.45, outdoor: 0.35, street: 0.2 },
    blurb: '耐磨的帆布、丹寧與口袋細節，越穿越有自己的痕跡。',
    palette: [['#a77b4f', '駝色'], ['#5b4636', '咖啡'], ['#3d5a80', '丹寧藍'], ['#68704c', '橄欖']],
    pieces: { top: ['厚磅口袋 T', '格紋法蘭絨襯衫', '亨利領長袖'], bottom: ['帆布工作褲', '雙膝褲', '直筒牛仔褲'], outer: ['帆布工作外套', '丹寧外套', '鋪棉背心'], shoes: ['工作靴', '麂皮短靴'] },
    tip: '選一件「有磨損感」的主角，其他用素色撐住。' },
  { id: 'street', name: '街頭運動', en: 'Streetwear', mix: { street: 0.7, outdoor: 0.15, avant: 0.15 },
    blurb: '寬鬆輪廓、圖像與運動元素，重點在鞋子和比例。',
    palette: [['#1d1d1d', '黑'], ['#8c8c8c', '灰'], ['#b8432f', '紅'], ['#f7f7f5', '白']],
    pieces: { top: ['寬版帽 T', '圖像大學 T', '運動球衣'], bottom: ['寬版運動褲', '工裝短褲', '寬版牛仔褲'], outer: ['教練外套', '刷毛外套', '棒球外套'], shoes: ['復古籃球鞋', '老爹鞋', '滑板鞋'] },
    tip: '上身寬、褲口收或堆在鞋上，讓球鞋成為焦點。' },
  { id: 'gorpcore', name: '戶外機能', en: 'Gorpcore / Techwear', mix: { outdoor: 0.65, street: 0.2, avant: 0.15 },
    blurb: '防風、防潑水與可調節的細節，城市裡也實用。',
    palette: [['#1f2326', '黑'], ['#4a4f54', '石墨灰'], ['#5f6b4e', '橄欖'], ['#e0782d', '亮橘點綴']],
    pieces: { top: ['快乾機能 T', '刷毛套頭衫', '半拉鍊上衣'], bottom: ['束口機能褲', '多口袋登山褲', '機能短褲＋長襪'], outer: ['防風殼層外套', '輕量羽絨背心'], shoes: ['越野跑鞋', '登山鞋'] },
    tip: '全身暗色，只留一個亮色在拉鍊、鞋帶或背包上。' },
  { id: 'avant', name: '前衛解構', en: 'Avant-garde', mix: { avant: 0.7, luxury: 0.2, street: 0.1 },
    blurb: '不對稱、層疊與黑色的輪廓實驗，穿的是態度。',
    palette: [['#121212', '黑'], ['#3a3a3a', '炭灰'], ['#ece9e2', '白'], ['#5a2a2a', '暗酒紅']],
    pieces: { top: ['不對稱剪裁上衣', '長版襯衫', '拼接針織'], bottom: ['垂墜寬褲', '褲裙', '低襠褲'], outer: ['無結構長外套', '解構西裝外套'], shoes: ['厚底靴', '分趾鞋'] },
    tip: '用長度和層次做變化，顏色反而越少越好。' },
  { id: 'tailored', name: '精品俐落', en: 'Tailored', mix: { luxury: 0.6, essential: 0.3, avant: 0.1 },
    blurb: '西裝與大衣的線條，乾淨的肩線和好布料。',
    palette: [['#3b3d40', '炭灰'], ['#a88a62', '駝色'], ['#151515', '黑'], ['#f3f0ea', '白']],
    pieces: { top: ['高針數針織', '府綢襯衫', '高領毛衣'], bottom: ['打褶西裝褲', '直筒羊毛褲', '中長裙'], outer: ['西裝外套', '長大衣'], shoes: ['樂福鞋', '切爾西靴'] },
    tip: '褲長剛好碰到鞋面、肩線落在肩點，就會很俐落。' },
  { id: 'preppy', name: '學院復古', en: 'Ivy / Preppy', mix: { essential: 0.45, luxury: 0.3, street: 0.25 },
    blurb: '牛津襯衫、針織與卡其，帶一點復古書卷氣。',
    palette: [['#26324a', '海軍藍'], ['#6b2737', '酒紅'], ['#2f4a3a', '墨綠'], ['#efe7d6', '奶油白']],
    pieces: { top: ['牛津襯衫', 'V 領毛衣', '針織背心'], bottom: ['斜紋休閒褲', '燈芯絨褲', '百褶裙'], outer: ['西裝外套', '開襟毛衣'], shoes: ['樂福鞋', '帆船鞋'] },
    tip: '襯衫領子露出毛衣外，是最簡單的學院感。' }
];
const AXES = ['avant', 'street', 'essential', 'luxury', 'outdoor'];
const vec = st => AXES.map(k => st?.[k] || 0);
function cos(a, b) { const d = a.reduce((s, x, i) => s + x * b[i], 0), na = Math.hypot(...a), nb = Math.hypot(...b); return na && nb ? d / (na * nb) : 0; }

// Rank directions against a style vector: the closest feel natural, the next ones are a step out.
export function rankDirections(styles, base = {}) {
  const v = vec(styles);
  return DIRECTIONS.map(d => ({ ...d, sim: cos(v, vec(d.mix)) + affinity(d,base) })).sort((a, b) => b.sim - a.sim);
}
// Pick: 1 natural fit, 1 step out, 1 bolder try.
function affinity(d,base) {
  if(!base.color || !base.category) return 0;
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
  const c=rgb(base.color);
  const delta=Math.min(...d.palette.map(([h])=>Math.hypot(...rgb(h).map((n,i)=>n-c[i]))));
  const match={shirt:['minimal','preppy','tailored'],hoodie:['street'],jacket:['workwear','gorpcore'],knit:['preppy','layered'],vest:['preppy','layered'],tank:['minimal','street'],baselayer:['minimal','gorpcore'],cardigan:['preppy','layered'],dresspants:['tailored','minimal'],jeans:['workwear','street'],linenpants:['minimal','layered'],chinos:['preppy','workwear'],cargopants:['workwear','gorpcore'],sweatpants:['street'],tee:['minimal','street']};
  return .1*(1-delta/442) + (match[base.category]?.includes(d.id) ? .09 : 0);
}
export function pickDirections(styles,base) {
  const r = rankDirections(styles,base);
  return [
    { ...r[0], tag: '最順手', note: '和你現在的風格最接近，直接加進衣櫃就能搭。' },
    { ...r[2], tag: '跨一步', note: '保留你熟悉的部分，再加一點新元素。' },
    { ...r[Math.min(r.length - 1, 5)], tag: '大膽試試', note: '和你平常不太一樣，可以從一件單品開始。' }
  ];
}

// ---- colour pairing
function hexToHsl(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  return [h, s, l];
}
function hslToHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
// Colours that go with a piece: a contrasting neutral, a calm neutral, and one accent.
export function colorPairs(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) hex = '#888888';
  const [h, s, l] = hexToHsl(hex);
  const out = [];
  const add = (c, why, label) => { const name = label || nameColor(c); if (!out.some(o => o.name === name) && name !== nameColor(hex)) out.push({ hex: c, name, why }); };
  if (l > 0.55) add('#22252b', '深色壓住淺色，最穩', '黑'); else add('#f2efe8', '淺色讓深色更清爽', '米白');
  add(s < 0.18 ? '#b8a27a' : '#2b3447', s < 0.18 ? '大地色讓中性色有溫度' : '海軍藍幾乎什麼都能搭', s < 0.18 ? '卡其' : '海軍藍');
  add(l > 0.55 ? '#8c8c8c' : '#c9c4b8', '灰色系，低調不出錯', l > 0.55 ? '灰' : '淺灰');
  if (s >= 0.18) add(hslToHex((h + 180) % 360, Math.min(s, 0.45), 0.42), '對比色只放在小地方（鞋、包、內搭）');
  else add(hslToHex(h > 0 ? h : 15, 0.4, 0.45), '中性色身上加一個有彩度的小配件');
  return out.slice(0, 4);
}

const SLOT_OF = { tee: 'top', vest: 'top', tank: 'top', baselayer: 'top', cardigan: 'outer', dresspants: 'bottom', jeans: 'bottom', linenpants: 'bottom', chinos: 'bottom', cargopants: 'bottom', sweatpants: 'bottom', shirt: 'top', knit: 'top', hoodie: 'top', jacket: 'outer', coat: 'outer', pants: 'bottom', shorts: 'bottom', skirt: 'bottom', dress: 'dress', shoes: 'shoes', bag: 'bag' };
// What to add to a piece for a direction: the other slots, in colours that pair with it.
export function outfitFormula(dir, { category, color }) {
  const slot = SLOT_OF[category] || 'top';
  const pairs = colorPairs(color);
  const pick = (arr, i = 0) => arr?.[i % arr.length];
  const want = slot === 'top' ? ['bottom', 'shoes'] : slot === 'outer' ? ['top', 'bottom', 'shoes'] : slot === 'bottom' ? ['top', 'shoes'] : slot === 'shoes' ? ['top', 'bottom'] : slot === 'dress' ? ['outer', 'shoes'] : ['top', 'bottom', 'shoes'];
  return want.map((w, i) => ({ slot: w, piece: pick(dir.pieces[w]), color: w === 'shoes' ? null : pairs[i % pairs.length] }));
}

// Brands for a direction, avoiding ones already shown elsewhere.
export function directionBrands(brands, dir, { region, kind, budget, exclude = [], limit = 3 } = {}) {
  return recommendBrands(brands, dir.mix, { region, kind, budget, exclude, limit });
}
export const SLOT_NAMES = { top: '上身', bottom: '下身', outer: '外套', shoes: '鞋', dress: '洋裝', bag: '包' };
export { CATEGORY_LABELS };
