# 給 GPT 的完整修改指令：手機辨識修復、標題列搜尋紀錄、時光機 HUD（2026-12-04）

**用法**：從「---- 以下整段貼給 GPT ----」那行開始，把到檔案結尾的全部內容（包含程式碼）複製給管理 chatgpt.site 版 LABEL ATLAS 的 GPT／Codex。這份指令不靠 GitHub，GPT 照著做就能自己完成修改。

---- 以下整段貼給 GPT ----

你好，請在 LABEL ATLAS 網站（chatgpt.site 版）完成下面三項修改。每一項都附了已經測過的參考程式碼。

**請遵守**
- 你那邊的檔案如果和參考程式碼不完全一樣（例如有站內專屬的 /api、登入或其他修改），**以「要達成的行為」為準**，把參考程式碼合併進你的版本。不要把你們專屬的功能蓋掉。
- 不要改 /api 伺服器程式、資料檔，或網站整體的視覺風格（米白紙感、Georgia 襯線字）。
- 既有的 id（`#recent-list`、`#clear-recent`、`#tm-cinema`、`.tm-sound`、`.tm-ambient`）保留，舊程式才不會壞。
- 做完請依最後的「驗收清單」逐項檢查，再回報結果。

---

## 任務一：修好手機上「匯入照片／拍照分析」無法辨識的問題

### 問題
在手機上選照片或拍照之後，AI 辨識常常不會完成，畫面一直停在「分析中」。原因有三個：
1. 手機要下載、執行兩個模型（衣物分割 SegFormer、CLIP），記憶體不夠時系統會直接殺掉 Web Worker。頁面收不到任何錯誤，所以永遠卡住。
2. 每次載入都要用 CLIP 文字模型重新計算約 150 個風格詞彙的向量。手機上這一步最慢，也最吃記憶體。
3. 舊版 iPhone（iOS 16.4 以前）的 Worker 裡沒有 2D OffscreenCanvas，有些也不能開 module worker。

### 要達成的行為
- CLIP 標籤向量只在第一次計算，結果存進 Cache Storage。之後只載入影像模型。
- 先算完文字向量、釋放文字模型，再載入影像模型，兩個模型不同時佔記憶體。
- 手機（觸控螢幕，或 `navigator.deviceMemory` ≤ 4）：
  - 每個標籤只用第一個 prompt。
  - 分割輸入縮到 512 px。
  - ONNX WASM 單執行緒。
- 看門狗：超過 120 秒（手機 150 秒）沒收到 worker 的任何訊息，就終止 worker，當作失敗。Worker 每 5 秒送一次心跳。
- Worker 開不起來，或 Worker 裡不能用 OffscreenCanvas → 自動改在頁面主執行緒跑同一份程式。
- 整套拆解失敗 → 自動用精簡模式（當單件衣服、lowMem）重試一次。
- 全部失敗 → 保留已讀出的顏色，用白話說明原因（網路、記憶體、逾時），請使用者在下方手動點類別，或按「重試辨識」。

### 1-1 新檔 `assets/fit/analysis-core.js`
辨識流程抽出來，worker 和頁面共用：
~~~js
// The garment-reading steps, shared by the analysis worker and the main-thread fallback
// (browsers that cannot start a module worker, e.g. older iPhones).
import { segmentOutfit, readOutfit, classifyImage, SLOT_CATEGORIES, setLowMemory, unloadSegmenter } from './vision.js';

async function decode(blob) {
  try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
  catch { try { return await createImageBitmap(blob); } catch {} }
  // last resort on a main thread: an <img>
  if (typeof Image !== 'undefined') {
    const u = URL.createObjectURL(blob);
    try { return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; }); }
    finally { setTimeout(() => URL.revokeObjectURL(u), 0); }
  }
  throw Error('照片無法解碼');
}

// post({progress} | {isolated} | {result}); throws on failure
export async function analyzePhoto({ blob, single, lowMem }, post) {
  setLowMemory(!!lowMem);
  const progress = p => post({ progress: p });
  let bitmap = await decode(blob);
  try {
    const seg = single ? null : await segmentOutfit(bitmap, progress);
    bitmap.close?.(); bitmap = null;
    // on phones the two models do not fit in memory together: free the parser before CLIP loads
    if (lowMem) await unloadSegmenter();
    const pieces = seg?.pieces.filter(p => SLOT_CATEGORIES[p.slot]) || [];
    if (pieces.length) post({ isolated: pieces.map(({ colors, slot }) => ({ colors, slot })) });
    progress({ stage: '逐件辨識 · 載入風格模型' });
    if (pieces.length > 1) {
      const res = await readOutfit(blob, pieces, progress);
      post({ result: { seg, res, outfit: true } });
    } else {
      const piece = pieces[0];
      const res = await classifyImage(piece?.blob || blob, progress, piece ? { category: piece.fixed ? [piece.fixed] : SLOT_CATEGORIES[piece.slot] } : undefined);
      post({ result: { piece, res, outfit: false } });
    }
  } finally { bitmap?.close?.(); }
}
~~~

### 1-2 `assets/fit/analysis-worker.js` 整個換成
~~~js
import { analyzePhoto } from './analysis-core.js';

const post = m => self.postMessage(m);
// a rejected promise that nobody awaited still has to reach the page, or the status line hangs
self.addEventListener('unhandledrejection', e => post({ error: e.reason?.message || String(e.reason) }));
// iOS before 16.4 has no 2D OffscreenCanvas in workers; transformers.js needs one to read images.
// Say so at once so the page can run the reader itself instead.
function canDraw() { try { return !!new OffscreenCanvas(1, 1).getContext('2d'); } catch { return false; } }
self.onmessage = async ({ data }) => {
  if (!canDraw()) { post({ error: 'NO_OFFSCREEN' }); return; }
  // heartbeat: long model steps send no progress; the page treats silence as a crash
  const beat = setInterval(() => post({ beat: 1 }), 5000);
  try { await analyzePhoto(data, post); }
  catch (e) { post({ error: e?.message || String(e) }); }
  finally { clearInterval(beat); }
};
~~~

### 1-3 `assets/fit/vision.js`

**(a)** 在 `loadOnDevice()` 前面加入這些工具函式：
~~~js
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
~~~

**(b)** `loadClip()` 整個換成下面這版。標籤向量有快取；先文字、後影像；lowMemory 時每個標籤只用一個 prompt。`GROUPS`、`MODEL`、`TF_URL`、`lowMemory`、`normalize` 都沿用你檔案裡原本的。
~~~js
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
~~~

**(c)** `loadSegmenter()` 裡 `T.env.allowLocalModels = false;` 的下一行，加上：
~~~js
tuneRuntime(T);
~~~

**(d)** `segmentOutfit()`：

開頭改成手機用 512 px，並改用 `makeCanvas`：
~~~js
  const r = Math.min(1, (lowMemory ? 512 : 640) / Math.max(img.width, img.height));
  const W = Math.max(1, Math.round(img.width * r)), H = Math.max(1, Math.round(img.height * r));
  const cv = makeCanvas(W, H), x = cv.x;
  x.drawImage(img, 0, 0, W, H);
  const pixels = x.getImageData(0, 0, W, H).data;
  const out = await seg(await T.RawImage.fromBlob(await cv.blob({ type: 'image/jpeg', quality: .92 })));
~~~

每一件衣服的裁切也改用 `makeCanvas`：
- 把 `new OffscreenCanvas(cw, chh)` 換成 `makeCanvas(cw, chh)`，`getContext` 改用 `.x`。
- 把 `convertToBlob` 換成 `.blob(...)`。
- 把 `new FileReaderSync().readAsDataURL(pblob)` 換成 `await blobToDataURL(pblob)`。

改好後是這樣：
~~~js
    const cc = makeCanvas(cw, chh);
    const cx = cc.x; const id = cx.createImageData(cw, chh);
    // …中間逐像素填色的迴圈不變…
    const pblob = await cc.blob({type:'image/jpeg',quality:.9});
    pieces.push({
      slot, labels, area, box: [x0 / W, y0 / H, cw / W, chh / H], blob: pblob, crop: await blobToDataURL(pblob),
~~~

修改後，整個 vision.js 不應再出現 `new OffscreenCanvas`（`makeCanvas` 裡面那一處除外）和 `FileReaderSync`。

### 1-4 `closet/closet.js`
把原本的 `async function runAI() { … }` 整個換成下面這段（包含 `analyzeOnce`、`friendlyError` 和新的 `runAI`）。

這段會用到檔案裡原有的這些變數和函式，請確認名稱一致：
- `LOW_MEM`、`pauseViewers`、`analysisWorker`、`activeRun`、`cancelAnalysis`
- `cur`、`drop`、`renderAnalysis`、`overlayImage`
- `CATEGORY_LABELS`、`SLOT_LABELS`、`LS_AI`

`#ai-run`、`#ai-status`、`#ai-progress`、`#retry-note` 這些元素也沿用原本的。
~~~js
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
  if (/fetch|network|Failed to load|NetworkError|load failed/i.test(m)) return '模型下載失敗，請確認網路連線（第一次約需下載 100 MB）';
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
        pieces: res.pieces.map(p => ({ slot: p.slot, crop: p.crop, colors: p.colors, color: p.colors[0]?.hex || '#cccccc', category: p.category, ai: p.ai, material: p.material, pattern: p.pattern, styles: p.styles, inner: p.inner, fixed: p.fixed, area: p.area, include: !!p.category, size: '', brand: '' }))
      };
      cur.styles = { ...res.styles }; cur.ai = null; cur.category = null; cur.material = null;
      $('#preview').src = cur.outfit.overlay;
      const named = cur.outfit.pieces.map(p => p.category ? CATEGORY_LABELS[p.category] : SLOT_LABELS[p.slot]);
      st.textContent = `完成 · 拆成 ${named.length} 件：${named.join('、')}。不準的話可以逐件修改。`;
      const nm = $('#save-form').name; if (!nm.value) nm.value = `${new Date().getMonth() + 1}/${new Date().getDate()} 的穿搭`;
    } else {
      // one garment: if the parser isolated it, read the clean cut-out instead of the whole photo
      cur.crop = piece?.crop || null;
      localStorage.setItem(LS_AI, '1');
      cur.outfit = null; cur.ai = res;
      cur.category = piece?.fixed || res.category[0].id;
      cur.styles = Object.fromEntries(res.style.map(x => [x.id, x.p]));
      cur.material = res.material[0].p > 0.3 ? res.material[0].id : null;
      cur.pattern = res.pattern[0].id;
      if (piece?.colors?.length) { cur.colors = piece.colors; cur.color = piece.colors[0].hex; }
      $('#preview').src = cur.crop || cur.photo;
      st.textContent = `完成 · AI 判斷：${CATEGORY_LABELS[cur.category]}（${Math.round((res.category.find(c => c.id === cur.category)?.p || 0) * 100)}%）。不準的話可以手動改。`;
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
~~~

---

## 任務二：首頁拿掉「The Reading List」，搜尋紀錄移到標題列

### 2-1 刪除
在 `index.html` 的 `#landing` 裡，服裝歷史區塊（`#fashion-history`）後面有三段，整段刪除：
- `<div class="sectionline"><h2>The Reading List</h2>…</div>`
- 緊接著的 `<div class="grid">`，裡面是 UNIQLO／Nike／adidas 三張 `.card`
- 再下面的 `<div class="process">`，DISCOVER／UNDERSTAND／FIND 三欄

另外刪掉 hero 搜尋框下方原本的 `<div class="recent-searches">…</div>`，連同裡面的 `.local-note` 說明文字。這塊的功能要搬到標題列。

### 2-2 在 `</header>` 正後面加入搜尋紀錄列
~~~html
<nav id="search-trail" class="search-trail" aria-label="最近查詢紀錄" hidden><span class="trail-label mini"><i></i>RECENT / 最近查詢</span><div id="recent-list" class="trail-list"></div><button id="clear-recent" class="trail-clear" type="button" aria-label="清除所有查詢紀錄">清除</button></nav>
~~~

### 2-3 `renderRecent()` 換成
有紀錄才顯示；最多 10 筆；每筆有編號，點了重新翻開，按「＋」收藏：
~~~js
function renderRecent(){renderRailRecent();$('#search-trail').hidden=!recent.length;$('#recent-list').innerHTML=recent.slice(0,10).map((x,i)=>'<div class="recent-item" style="--i:'+i+'"><button class="recent-query" data-recent="'+esc(x.query)+'" title="重新翻開 '+esc(x.query)+'"><b>'+String(i+1).padStart(2,'0')+'</b>'+esc(x.query)+'</button><button class="recent-save" data-pin="'+esc(x.query)+'" aria-label="收藏 '+esc(x.query)+'">'+(saved.includes(x.query)?'★':'＋')+'</button></div>').join('');document.querySelectorAll('[data-recent]').forEach(b=>b.onclick=()=>search(b.dataset.recent));document.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>{const q=b.dataset.pin;saved=saved.includes(q)?saved.filter(x=>x!==q):[...saved,q];persist();renderRecent()})}
~~~

### 2-4 打開研究書就記錄
在 `openResearchBook()` 裡，`const book=found||{…};` 的下一句加上 `updateRecent(book.name);`。這樣從書庫點書封也會留下紀錄。

### 2-5 修正會報錯的地方
`renderAccount()` 裡原本有 `$('.local-note').textContent='查詢紀錄與品牌筆記儲存在目前瀏覽器。'`。這個元素已經刪掉，那一句要改成：
~~~js
$('#clear-recent').title='查詢紀錄與品牌筆記儲存在目前瀏覽器'
~~~

也請搜尋整個 index.html，確認沒有其他程式還在讀寫 `.local-note`、`.recent-searches` 或 `.recent-label`。

### 2-6 CSS（加在主要的 `<style>` 最後）
~~~css
.search-trail{max-width:1540px;margin:0 auto;padding:9px 4%;display:flex;align-items:center;gap:14px;border-bottom:1px solid var(--line);background:linear-gradient(90deg,#f3f0e9,#fdfcf9 60%);overflow:hidden}.trail-label{flex:none;display:flex;align-items:center;gap:8px;color:#8d7748;font-size:8px;letter-spacing:2px}.trail-label i{width:6px;height:6px;border-radius:50%;background:#a18a58;box-shadow:0 0 0 0 #a18a5866;animation:trail-pulse 2.4s infinite}@keyframes trail-pulse{70%{box-shadow:0 0 0 7px #a18a5800}100%{box-shadow:0 0 0 0 #a18a5800}}#recent-list.trail-list{flex-wrap:nowrap;margin-top:0}.trail-list{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;flex:1;min-width:0;mask-image:linear-gradient(90deg,#000 92%,transparent)}.trail-list::-webkit-scrollbar{display:none}.search-trail .recent-item{flex:none;display:flex;border:1px solid #ddd5c4;background:#fff;animation:ink-in .35s both;animation-delay:calc(var(--i)*40ms)}.search-trail .recent-item button{border:0;background:none;font-size:11px;padding:5px 9px;color:var(--ink);white-space:nowrap}.search-trail .recent-query b{font:9px ui-monospace,monospace;color:#a18a58;margin-right:7px;font-weight:400}.search-trail .recent-save{border-left:1px solid #ece6d8!important;color:#8d7748!important}.search-trail .recent-item:hover{border-color:#a18a58}.search-trail .recent-item button:hover{background:#f3eee2}.trail-clear{flex:none;border:0;background:none;font-size:10px;color:var(--muted);padding:5px}.trail-clear:hover{color:var(--ink)}@media(max-width:600px){.search-trail{padding:8px 5%;gap:10px}.trail-label{font-size:0;gap:0;letter-spacing:0}.trail-label i{margin-right:2px}}@media(prefers-reduced-motion:reduce){.trail-label i{animation:none}}
~~~

如果你的 CSS 裡沒有 `@keyframes ink-in`，請補上：`@keyframes ink-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}`

---

## 任務三：時光機影片改成有科技感的「時空通訊」介面

### 目標
原本只是一個加框的影片，太單調，要改成有互動、有科技感的呈現：
- **HUD 疊在影片上**：四角準星框、掃描線、LIVE 紅點、即時時間碼。
- **年代讀數**：左下角顯示目前年代、地點、座標，跟著影片切換。
- **換年代特效**：年份數字亂跳再定格，加上 RGB 錯位閃爍。
- **經過時空隧道的片段**：顯示 WARPING 和旋轉準星。
- **章節時間軸**：影片下方 9 個年代點，進度條同步影片，點了就跳過去。
- **捲動進場**：影片一開始是往後傾、只露出一條縫的全息面板，捲到畫面中間時展開攤平。
- **桌機**：滑鼠移動時有 3D 視差。
- **手機**：關掉視差和掃描線，時間軸只顯示目前的年代。
- **`prefers-reduced-motion`**：全部靜態。

**注意**：HUD 的 class 一定要叫 `.chrono-hud`，不能用 `.tm-hud`。`.tm-hud` 在下方時光車已經用過，會互相干擾。

### 章節秒數
影片 `assets/time-machine/fashion-history-journey.mp4` 長 105.3 秒，章節秒數是逐段看過影片對出來的：

| 秒數 | 年代 | 地點 |
|---|---|---|
| 0 | 2026 | 時光車啟動 |
| 13 | c.100 | 古羅馬市集 |
| 31 | 1500s | 文藝復興・佛羅倫斯 |
| 44.5 | 1870s | 美國西部・丹寧工裝 |
| 60 | 1880s | 維多利亞・倫敦 |
| 79 | 1910s | 大正・東京 |
| 92 | 1920s | 爵士年代・紐約 |
| 97 | 1950s | 美式餐館 |
| 99.5 | NOW | 當代・你的衣櫃 |

時空隧道片段（秒）：4–12.5、28.5–31、74.5–79、89.5–92、94–97。

### 3-1 Markup
在 `#tm-cinema` 的 `.tm-frame` 裡，`</video>` 後面、`.tm-sound` 按鈕前面，加上：
~~~html
<div class="chrono-hud" aria-hidden="true"><span class="hud-c tl"></span><span class="hud-c tr"></span><span class="hud-c bl"></span><span class="hud-c br"></span><div class="hud-scan"></div><div class="hud-glitch"></div><div class="hud-top"><span class="hud-live"><i></i>CHRONO-LINK · LIVE</span><span class="hud-tc">T+00:00.0</span></div><div class="hud-reticle"><i></i></div><div class="hud-era"><span class="hud-kicker">LAUNCH</span><strong class="hud-year">2026</strong><span class="hud-place">時光車啟動</span><span class="hud-coord">25.03°N 121.56°E</span></div></div>
~~~

在 `.tm-frame` 的 `</div>` 後面、`</figure>` 前面，加上時間軸：
~~~html
<div class="tm-timeline" role="group" aria-label="影片章節：點一個年代跳過去"><div class="tl-track"><i class="tl-fill"></i></div><div class="tl-marks"></div></div>
~~~

### 3-2 CSS
加在 `<style id="tm-cinema-fx">` 的最後：
~~~css
/* chrono HUD: the film arrives as a tilted hologram that straightens as you scroll, with a live era readout */
.tm-cinema{--tmr:1;--tx:0;--ty:0;perspective:1500px}
.tm-cinema .tm-frame{transform-style:preserve-3d;transform:rotateX(calc((1 - var(--tmr))*26deg + var(--ty)*-3deg)) rotateY(calc(var(--tx)*4deg)) scale(calc(.84 + .16*var(--tmr)));clip-path:inset(calc((1 - var(--tmr))*46% - 6px) -6px calc((1 - var(--tmr))*46% - 6px) -6px round 14px);transition:transform .25s ease-out;will-change:transform}
.tm-cinema .tm-frame video{filter:saturate(calc(.6 + .4*var(--tmr))) brightness(calc(.7 + .3*var(--tmr)))}
.chrono-hud{position:absolute;inset:0;z-index:2;pointer-events:none;color:#dfe9ff;font:500 11px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:1.5px;text-shadow:0 0 8px #6aa8ff99;transform:translateZ(40px)}
.hud-c{position:absolute;width:26px;height:26px;border:1.5px solid #9fc4ff;opacity:.85}
.hud-c.tl{left:12px;top:12px;border-right:0;border-bottom:0}.hud-c.tr{right:12px;top:12px;border-left:0;border-bottom:0}.hud-c.bl{left:12px;bottom:12px;border-right:0;border-top:0}.hud-c.br{right:12px;bottom:12px;border-left:0;border-top:0}
.hud-scan{position:absolute;inset:0;border-radius:12px;background:repeating-linear-gradient(0deg,#0000 0 2px,#00000022 2px 3px),radial-gradient(ellipse at 50% 50%,#0000 55%,#000a 100%);mix-blend-mode:multiply}
.hud-scan:after{content:'';position:absolute;left:0;right:0;height:18%;top:-20%;background:linear-gradient(#8fb6ff00,#8fb6ff1f 70%,#cfe0ff40);animation:hud-sweep 5.5s linear infinite;mix-blend-mode:screen}
@keyframes hud-sweep{to{top:110%}}
.hud-top{position:absolute;left:46px;right:46px;top:20px;display:flex;justify-content:space-between}
.hud-live{display:flex;align-items:center;gap:7px}.hud-live i{width:7px;height:7px;border-radius:50%;background:#ff5d5d;box-shadow:0 0 8px #ff5d5d;animation:hud-blink 1.2s steps(2) infinite}
@keyframes hud-blink{50%{opacity:.2}}
.hud-tc{font-variant-numeric:tabular-nums}
.hud-reticle{position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px;border:1px solid #9fc4ff55;border-radius:50%;opacity:0;transition:opacity .4s}
.hud-reticle i{position:absolute;inset:-10px;border:1px dashed #9fc4ff66;border-radius:50%;animation:hud-rot 6s linear infinite}
@keyframes hud-rot{to{transform:rotate(360deg)}}
.tm-cinema.is-warp .hud-reticle{opacity:1}
.hud-era{position:absolute;left:22px;bottom:22px;display:grid;gap:3px;padding:10px 14px 11px;border-left:2px solid #9fc4ff;background:linear-gradient(90deg,#05091480,#0000);min-width:200px}
.hud-kicker{font-size:9px;letter-spacing:3px;color:#9fc4ff}
.hud-year{font:600 clamp(26px,4.4vw,52px)/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:2px;color:#fff;font-variant-numeric:tabular-nums}
.hud-place{font:500 13px/1.5 "Noto Sans TC",system-ui,sans-serif;letter-spacing:2px;color:#f4efe4}
.hud-coord{font-size:9px;color:#9fc4ffcc}
.tm-cinema.is-warp .hud-year{color:#bcd6ff;text-shadow:0 0 18px #6aa8ff}
.hud-glitch{position:absolute;inset:0;border-radius:12px;opacity:0;background:repeating-linear-gradient(180deg,#ff2bd61a 0 3px,#0000 3px 9px,#00e5ff24 9px 11px,#0000 11px 19px);mix-blend-mode:screen}
.tm-cinema.glitch .hud-glitch{animation:hud-glitch .5s steps(5) both}
.tm-cinema.glitch .tm-frame video{animation:vid-glitch .5s steps(5) both}
@keyframes hud-glitch{0%{opacity:1;transform:translateY(-6px)}40%{opacity:.8;transform:translateY(4px) scaleY(1.4)}80%{opacity:.6;transform:translateY(-2px)}100%{opacity:0}}
@keyframes vid-glitch{0%{transform:translateX(-6px) skewX(4deg);filter:hue-rotate(60deg) contrast(1.5)}25%{transform:translateX(5px);filter:hue-rotate(-40deg) saturate(2)}50%{transform:translateX(-3px) skewX(-2deg);filter:brightness(1.6)}75%{transform:translateX(2px);filter:none}100%{transform:none;filter:none}}
.tm-timeline{position:relative;z-index:3;max-width:1120px;margin:22px auto 0;padding:0 4px}
.tl-track{position:relative;height:3px;background:#ffffff1f;border-radius:3px;overflow:hidden}
.tl-fill{position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,#d6b673,#8fb6ff);box-shadow:0 0 10px #8fb6ff}
.tl-marks{position:relative;height:46px}
.tl-mark{position:absolute;top:-9px;transform:translateX(-50%);display:grid;justify-items:center;gap:3px;border:0;background:none;color:#c9d3e6;font:500 10px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:1px;cursor:pointer;padding:0 2px;white-space:nowrap;transition:color .25s}
.tl-mark:before{content:'';width:9px;height:9px;border-radius:50%;border:1.5px solid #9fc4ff;background:#05070d;transition:background .25s,box-shadow .25s,transform .25s}
.tl-mark small{font:400 10px/1.2 "Noto Sans TC",system-ui,sans-serif;letter-spacing:1px;color:#8a93a6;opacity:0;transition:opacity .25s}
.tl-mark:hover,.tl-mark.on{color:#fff}.tl-mark:hover small,.tl-mark.on small{opacity:1}
.tl-mark.on:before,.tl-mark:hover:before{background:#d6b673;box-shadow:0 0 12px #d6b673;transform:scale(1.25)}
.tl-mark:focus-visible{outline:1px solid #9fc4ff;outline-offset:3px}
.tl-mark:nth-child(1){transform:none}.tl-mark:last-child{transform:translateX(-100%);justify-items:end}
@media (max-width:700px){.hud-scan{background:radial-gradient(ellipse at 50% 50%,#0000 55%,#000a 100%)}.hud-top{left:34px;right:34px;top:14px;font-size:8px}.hud-c{width:16px;height:16px}.hud-era{left:12px;bottom:12px;padding:6px 9px;min-width:0}.hud-place{font-size:10px}.hud-coord,.hud-kicker{display:none}.tl-mark{font-size:8px}.tl-mark:not(.on) span{opacity:0}.tl-mark small{display:none}.tm-timeline{margin-top:14px}}
@media (prefers-reduced-motion:reduce){.tm-cinema .tm-frame{transform:none;clip-path:none;transition:none}.hud-scan:after,.hud-live i,.hud-reticle i{animation:none}.tm-cinema.glitch .hud-glitch,.tm-cinema.glitch .tm-frame video{animation:none}}
.tm-cinema.is-paused .hud-scan:after,.tm-cinema.is-paused .hud-reticle i{animation-play-state:paused}
~~~

### 3-3 JavaScript
加在原本 tm-cinema 那段 script（環境光、聲音按鈕）後面。原本那段保留：
~~~html
<script>
// chrono HUD: era readout + chapter timeline synced to the film, scroll-straightening hologram, glitch on jumps
(function(){var fig=document.getElementById('tm-cinema');if(!fig)return;var v=fig.querySelector('video'),frame=fig.querySelector('.tm-frame'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
var CH=[[0,'2026','時光車啟動','LAUNCH','25.03°N 121.56°E'],[13,'c.100','古羅馬市集','ANTIQUITY','41.89°N 12.49°E'],[31,'1500s','文藝復興 · 佛羅倫斯','RENAISSANCE','43.77°N 11.25°E'],[44.5,'1870s','美國西部 · 丹寧工裝','FRONTIER','37.77°N 122.42°W'],[60,'1880s','維多利亞 · 倫敦','VICTORIAN','51.51°N 0.13°W'],[79,'1910s','大正 · 東京','TAISHŌ','35.68°N 139.77°E'],[92,'1920s','爵士年代 · 紐約','JAZZ AGE','40.71°N 74.01°W'],[97,'1950s','美式餐館','MID-CENTURY','34.05°N 118.24°W'],[99.5,'NOW','當代 · 你的衣櫃','PRESENT','25.03°N 121.56°E']];
var WARP=[[4,12.5],[28.5,31],[74.5,79],[89.5,92],[94,97]];
var D=105.33,cur=-1,warp=false,$=function(c){return fig.querySelector(c)};
var yr=$('.hud-year'),pl=$('.hud-place'),kk=$('.hud-kicker'),co=$('.hud-coord'),tc=$('.hud-tc'),fill=$('.tl-fill'),marks=$('.tl-marks');
CH.forEach(function(c,i){var b=document.createElement('button');b.type='button';b.className='tl-mark';b.style.left=(i===CH.length-1?100:c[0]/D*100)+'%';b.innerHTML='<span>'+c[1]+'</span><small>'+c[2]+'</small>';b.setAttribute('aria-label','跳到 '+c[1]+' '+c[2]);b.onclick=function(){jump(c[0]+.05)};marks.appendChild(b)});
var btns=marks.children;
function glitch(){if(reduce)return;fig.classList.remove('glitch');void fig.offsetWidth;fig.classList.add('glitch');setTimeout(function(){fig.classList.remove('glitch')},520)}
function scramble(target){if(reduce){yr.textContent=target;return}var n=0,chars='0123456789';var id=setInterval(function(){n++;if(n>7){clearInterval(id);yr.textContent=target;return}yr.textContent=target.replace(/[0-9A-Z]/g,function(){return chars[Math.random()*10|0]})},55)}
function jump(t){glitch();try{v.currentTime=t}catch(e){}v.play().catch(function(){})}
function fmt(t){var m=Math.floor(t/60),s=t-m*60;return 'T+'+String(m).padStart(2,'0')+':'+(s<10?'0':'')+s.toFixed(1)}
function sync(){var t=v.currentTime||0;if(v.duration)D=v.duration;var i=0;for(var k=0;k<CH.length;k++)if(t>=CH[k][0])i=k;
var w=WARP.some(function(r){return t>=r[0]&&t<r[1]});if(w!==warp){warp=w;fig.classList.toggle('is-warp',w);if(w){kk.textContent='WARPING';pl.textContent='時空躍遷中…'}else{kk.textContent=CH[i][3];pl.textContent=CH[i][2]}}
if(i!==cur){var first=cur<0;cur=i;for(var k=0;k<btns.length;k++)btns[k].classList.toggle('on',k===i);co.textContent=CH[i][4];if(!warp){kk.textContent=CH[i][3];pl.textContent=CH[i][2]}if(first)yr.textContent=CH[i][1];else{scramble(CH[i][1]);glitch()}}
fill.style.width=(t/D*100)+'%';tc.textContent=fmt(t)}
v.addEventListener('timeupdate',sync);v.addEventListener('seeked',sync);sync();
// rAF only while visible: smooth timecode and the scroll straightening
var vis=false,raf=0;
function tick(){raf=0;if(!vis)return;var r=fig.getBoundingClientRect(),h=innerHeight;var p=Math.max(0,Math.min(1,(h-r.top)/(h*.75)));fig.style.setProperty('--tmr',reduce?1:p.toFixed(3));if(!v.paused)tc.textContent=fmt(v.currentTime||0);raf=requestAnimationFrame(tick)}
new IntersectionObserver(function(es){vis=es[0].isIntersecting;if(vis&&!raf)raf=requestAnimationFrame(tick)},{rootMargin:'200px'}).observe(fig);
if(!reduce&&matchMedia('(pointer:fine)').matches){fig.addEventListener('pointermove',function(e){var r=frame.getBoundingClientRect();fig.style.setProperty('--tx',(((e.clientX-r.left)/r.width-.5)*2).toFixed(3));fig.style.setProperty('--ty',(((e.clientY-r.top)/r.height-.5)*2).toFixed(3))});fig.addEventListener('pointerleave',function(){fig.style.setProperty('--tx',0);fig.style.setProperty('--ty',0)})}
})();
</script>
~~~

### 3-4 伺服器
點時間軸跳轉需要 mp4 支援 HTTP Range。請確認 mp4 的回應有 `Accept-Ranges: bytes`，range 請求也會回 `206 Partial Content`。沒有的話影片會跳回 0 秒。

---

## 驗收清單（請逐項確認後回報）
1. 手機 Chrome 和 iPhone Safari，在衣櫃頁「選擇照片」和「拍照」各試一次：
   - 第一次會顯示下載進度和「初始化風格詞彙 x / y（只有第一次需要）」。
   - 最後顯示「完成 · …」。
2. 同一支手機重新整理後再分析一張照片：不再出現「初始化風格詞彙」，速度明顯變快。
3. 用 DevTools 把網路設成離線再分析：大約幾秒內出現「AI 辨識沒有完成：模型下載失敗…」，顏色仍然顯示，不會一直卡在分析中。
4. 首頁沒有「The Reading List」和 DISCOVER／UNDERSTAND／FIND。搜尋一個品牌後，標題列下方出現「RECENT / 最近查詢」，點紀錄能重新翻開，「清除」能清空。手機上這一列是一行左右滑動。
5. 首頁 console 沒有 `Cannot set properties of null` 之類的錯誤。
6. 時光機影片：
   - 捲進畫面時從傾斜的細縫展開。
   - 左下角年份跟著影片換，例如 46 秒顯示 1870s 美國西部・丹寧工裝。
   - 點時間軸的「1500s」會跳到佛羅倫斯，並出現閃爍特效。
   - 聲音按鈕照常可用。
7. 開啟系統的「減少動態效果」後，影片區沒有傾斜、閃爍或掃描動畫。

回報時請列出：改了哪些檔案、驗收清單每一項的結果、跟參考程式碼不一樣的地方和原因。
