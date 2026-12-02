# 給 GPT／Codex 的修改指令：LABEL ATLAS 2026-12-02 更新

> 使用方式：把這整份文件（從「你是 LABEL ATLAS 的工程師」開始到最後）原封不動貼給 GPT／Codex。
> 它會把 GitHub 版已完成的更新，套用到 chatgpt.site 版，並補上只有伺服器才能做的「線上抓尺寸表 API」。

---

你是 LABEL ATLAS 的工程師。LABEL ATLAS 是一個服裝知識網站（品牌研究書、設計師人物誌、服裝史、洗滌保養、我的衣櫃與 3D 試穿間），目標是讓高中生與一般人學會「怎麼穿、怎麼選、怎麼保養」。網站有兩個版本：

- **chatgpt.site 版（你要修改的這個）**：有伺服器與 `/api/*`（品牌搜尋 `/api/search`、小辭典 `/api/glossary`、帳號 `/api/library` 等）。
- **GitHub Pages 版**：https://github.com/10969Ethan/label-atlas （公開 repo），純靜態、沒有 API。同一份前端程式在網址是 `github.io` 時自動切換成靜態模式，在 chatgpt.site 上照常呼叫 `/api`。

這次的更新已經在 GitHub 版完成並測試過。你的工作是：**把它完整同步到 chatgpt.site 版，並在伺服器上新增 `/api/size-chart`。**

- 更新前的基準 commit：`6edc0e8`
- 更新後的 commit：`c9215c3`
- 全部差異（可在瀏覽器開來看）：https://github.com/10969Ethan/label-atlas/compare/6edc0e8...c9215c3
- 單一檔案原始碼網址格式：`https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/<路徑>`

---

## 0. 必須遵守的規則（不要違反）

1. **不要刪除、改名或改變任何既有 `/api/*` 的行為**（`/api/search`、`/api/glossary`、`/api/library` 等）。只新增 `/api/size-chart`。
2. **保留雙模式判斷**：程式裡所有 `location.hostname.endsWith('github.io')`／`/github\.io$/` 的判斷都要留著，不要拿掉。
3. **照片永遠不上傳**。衣服照片、吊牌照片、AI 辨識、文字辨識（OCR）都在使用者瀏覽器裡執行。不要新增任何把圖片送到伺服器的程式。`/api/size-chart` 只收品牌名稱、貨號、尺寸、類別這幾個文字參數。
4. **使用者資料只存在瀏覽器**：衣櫃仍是 `localStorage['la-closet-v1']`，收藏仍是 `localStorage['label-atlas']` 與 `la-collection-v1`。不要改 key 名稱，舊資料要能直接讀。
5. **不要改淡入動畫與換頁動畫的時間**。`assets/motion/motion.css` 裡 `.m-reveal`、`.m-mask`、`.m-img` 的 transition 時間，以及 `::view-transition-*` 的動畫，維持 GitHub 版 `c9215c3` 的數值（就是原本的數值：0.9s／1.15s／1.1s／1.3s／1.8s、0.45s／0.75s）。使用者明確要求不要改。
6. **`prefers-reduced-motion` 的處理要保留**：使用者開啟「減少動態」時，所有動態都要關掉。
7. 檔案編碼一律 UTF-8，中文用繁體。
8. 如果 chatgpt.site 版的某個檔案和 GitHub 版的基準 `6edc0e8` 不一樣（例如你們之前在 chatgpt.site 上改過），**不要直接覆蓋**，改用第 2 節的「逐項修改說明」把這次的改動合併進去，並保留 chatgpt.site 版自己的修改。

---

## 1. 最快的做法：直接覆蓋這些檔案

如果 chatgpt.site 版這些檔案和 GitHub `6edc0e8` 相同（之前都是從 GitHub 同步過去的），請直接從 `c9215c3` 下載並覆蓋：

| 檔案 | 狀態 | 下載網址 |
|---|---|---|
| `assets/fit/tag-reader.js` | **新檔** | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/assets/fit/tag-reader.js |
| `data/brand-prices.json` | **新檔** | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/data/brand-prices.json |
| `data/brands.json` | 修改 | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/data/brands.json |
| `data/brand-profiles.json` | 修改 | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/data/brand-profiles.json |
| `assets/fit/fit3d.js` | 修改 | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/assets/fit/fit3d.js |
| `assets/fit/drape.js` | 修改 | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/assets/fit/drape.js |
| `assets/fit/vision.js` | 修改 | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/assets/fit/vision.js |
| `assets/fit/analysis-worker.js` | 修改 | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/assets/fit/analysis-worker.js |
| `assets/fit/styling.js` | 修改 | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/assets/fit/styling.js |
| `assets/motion/motion.js` | 修改 | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/assets/motion/motion.js |
| `assets/motion/motion.css` | 修改 | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/assets/motion/motion.css |
| `closet/index.html` | 修改 | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/closet/index.html |
| `closet/closet.js` | 修改 | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/closet/closet.js |
| `closet/closet.css` | 修改 | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/closet/closet.css |
| `tools/extract_brands.py` | 修改 | https://raw.githubusercontent.com/10969Ethan/label-atlas/c9215c3/tools/extract_brands.py |
| `index.html` | 修改 | **不要整份覆蓋**（chatgpt.site 版的 index.html 可能有伺服器相關的差異），請套用本文件最後「附錄 A」的 diff |
| `README.md`、`docs/HANDOFF-FOR-GPT.md` | 文件 | 可選，照抄即可 |

覆蓋完成後，跳到第 3 節實作 `/api/size-chart`，再做第 4 節的驗收測試。

如果你沒辦法連網下載，或檔案已經分歧，就照第 2 節逐項修改。

---

## 2. 逐項修改說明（每一項做什麼、為什麼、怎麼驗收）

### 2.1 修正：手機 Chrome 拍照後分頁閃退（最重要）

**原因**：手機照片有 1200 萬到 5000 萬像素。原本程式用原尺寸解碼（一張 4000×3000 的照片在記憶體裡約 48 MB，5000 萬像素約 200 MB），同時頁面上還有兩個 WebGL 3D 人台，AI 又在手機上用 WebGPU 載入兩個模型（約 180 MB）。Android 系統因為記憶體不足，直接把 Chrome 分頁殺掉，看起來就是「系統跳掉」。

**修改內容**：

1. `closet/closet.js`：新增 `shrinkPhoto(blob, max = 1280)` 與 `imageSize(blob)`。
   - `imageSize` 只讀檔頭（JPEG 的 SOF 標記、PNG 的 IHDR、WebP 的 VP8/VP8L/VP8X），取得寬高，並讀 EXIF orientation：5 到 8 時寬高要對調。
   - `shrinkPhoto` 用 `createImageBitmap(blob, { imageOrientation: 'from-image', resizeWidth, resizeHeight, resizeQuality: 'high' })` 直接解碼成小尺寸。如果結果的長寬比和預期差超過 2%（代表瀏覽器先縮放才旋轉），就改用 `<img>` 加 canvas 的方式。最後輸出 JPEG（品質 0.9），並把 canvas 寬高設為 0 以釋放記憶體。
   - `handleFile()` 一開始就呼叫 `shrinkPhoto`，之後所有處理（預覽、主色、AI）都用縮小後的 blob。
   - `loadImage()` 載入失敗時要 `URL.revokeObjectURL`。
   - 相機拍照（`#take-photo`）時，畫到 canvas 前先把影像縮到最長邊 1280；`getUserMedia` 的約束加上 `width: {ideal: 1920}, height: {ideal: 1080}`。
2. `closet/closet.js`：新增 `LOW_MEM = (navigator.deviceMemory || 8) <= 4 || matchMedia('(pointer: coarse)').matches`。
   - 3D 檢視器改成延遲建立：上方 hero 人台在 `#hero-stage` 進入畫面時才建立；手機上離開畫面就 `dispose()`，回來再建。試穿間人台在 `#viewer` 距離畫面 700px 內才建立（`mountViewer()`），建立時要套用目前的 2D/3D 切換與「布料／鬆份熱圖」模式。
   - 手機上 `createFitViewer` 傳 `{ maxDpr: 1.5 }`。
   - AI 辨識與吊牌辨識進行時呼叫 `pauseViewers(true)`，結束後 `pauseViewers(false)`。
   - 傳給 worker 的訊息加上 `lowMem: LOW_MEM`。
3. `assets/fit/vision.js`：新增 `setLowMemory(v)`。低記憶體時 `loadOnDevice` 不嘗試 WebGPU，只用 WASM。新增 `unloadSegmenter()`，會呼叫分割 pipeline 的 `dispose()` 並清掉快取的 promise。
4. `assets/fit/analysis-worker.js`：收到 `lowMem` 就呼叫 `setLowMemory`。分割完成後立刻 `bitmap.close()`；低記憶體時先 `await unloadSegmenter()`，再載入 CLIP。
5. `assets/fit/fit3d.js`：`setPixelRatio(Math.min(devicePixelRatio, opts.maxDpr || 2))`；`dispose()` 後設 `disposed = true`，render loop 和 `rebuild()` 都要先檢查並直接 return；`document.hidden` 時不繪製。

**驗收**：用 Android Chrome（或 DevTools 模擬 Pixel 7）拍一張照片，或選一張 4000×3000 的照片，分頁不能重新整理或閃退；預覽圖正常；`#preview` 的 naturalWidth 不超過 360。

### 2.2 新功能：拍吊牌／洗標，讀出尺寸並判斷合不合身

**新檔 `assets/fit/tag-reader.js`**（請直接用 GitHub 版內容），匯出：

- `prepareTagImage(blob, rotate)`：最長邊 1600、轉灰階、用第 2 與第 98 百分位做對比拉伸，可旋轉 0／90／180／270 度。
- `ocrTag(canvas, onProgress)`：動態載入 `https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js`，`createWorker(['eng','chi_tra'], 1, { logger })` 辨識完就 `terminate()`。進度文字：「下載文字辨識資料（第一次約 15 MB）」「載入語言資料」「辨識文字」。
- `parseTag(text, brands)`，回傳：
  - `brand`：比對 `brands.json` 的品牌名稱與 `zh` 別名。長度 4 以上或含中日文字時用包含比對；GU、H&M、NET、Lee 這類短名稱只算完整單字；也容許長名稱有 1 個字被 OCR 讀錯（例如 `UNlQLO`）。
  - `size`：S–XXXL、2XL–5XL、LL/3L/4L、F/FREE/ONE SIZE。優先採用「SIZE／尺寸／尺碼／サイズ／EUR／USA」那一行或下一行的字；`M(170/92A)` 這種寫法分數最高。
  - `asia`：`170/92A` 號型，格式為身高／胸圍或腰圍加體型 Y/A/B/C。數字小於 80，或文字裡有「褲／PANTS」時，當作腰圍。
  - `waist`、`inseam`：`W30 L32`、`30x32` 換算成公分；「腰圍 76」直接採用。
  - `eu`（32–60 的偶數）、`kr`（85–120 可被 5 整除）、`jp`（0–5）、`jpgo`（日本女裝 5–21 号）。
  - `materials`：棉、聚酯纖維、尼龍、羊毛、喀什米爾、亞麻、嫘縈、萊賽爾、莫代爾、彈性纖維、壓克力、蠶絲、皮革，每種都對應中、英、日、韓的寫法。百分比的位置：一行以數字開頭（`99% COTTON 1% ELASTANE`）就取材質前面的數字，否則取後面的數字（`棉 100%`）。
  - `code`（貨號／品號／ART／STYLE／商品編號／ZARA 的 `0706/302/800` 格式）、`origin`（MADE IN／產地）。
  - **注意**：OCR 會在中文字之間插入空格（「商 品 編號」），解析前要先把中日文字之間的空白去掉。
- `judgeTag(tag, body, sex, brand)`：和使用者身形比對，回傳 `{lines, verdict: 'fit'|'small'|'big', label}`。
  - 號型：胸圍或腰圍差 2 cm 以內算合身；身高差 6 cm 以上要提醒長度。
  - 字母尺寸用一般對照表：亞洲品牌（日、韓、台、亞洲）與歐美品牌各一套，男女分開。文字一定要註明「一般對照，品牌之間會差一號，以官方尺寸表為準」。
- `chartLinks(tag)`：產生 Google 搜尋連結（「品牌 貨號 尺寸表」、「品牌 size guide 官方」、商品圖片）。
- `fetchChartOnline(tag, category)`：**在 chatgpt.site 上會呼叫 `/api/size-chart`**（見第 3 節）；在 github.io 或 file: 協定下回傳 null。

**`closet/index.html`**：
- 上傳區把原本的「拍照分析」改成三個按鈕：`#open-camera`「拍照分析衣服」、`#open-tag`「拍吊牌／洗標，讀尺寸」、`<label class="btn ghost">選吊牌照片<input type="file" accept="image/*" id="tag-file" hidden></label>`。
- 相機對話框加上 `<p class="hint" id="camera-tip">`，依模式顯示拍攝提示。
- 新增 `<section class="tag-panel" id="tag-panel" hidden>`，內容包括：吊牌照片、「↻ 轉 90° 再讀」按鈕、狀態文字、進度條，以及表單 `#tag-form`（品牌、尺寸、貨號欄位；`#tag-facts` 材質與產地；`#tag-judge` 合身判斷；`#tag-links` 搜尋連結；`#tag-target` 套用到哪一件；「套用尺寸與品牌」按鈕；原始文字 `<details>`）。
- 頁尾註明使用 Tesseract（tesseract.js）。

**`closet/closet.js`**：
- `openCamera(mode)` 共用同一個相機對話框（`garment` 或 `tag`），拍下後依模式交給 `handleFile` 或 `readTagPhoto`。
- 套用目標：「正在分析的這件」會填入「加入我的衣櫃」表單的品牌與尺寸，並記住 `cur.tag`；衣櫃裡的某件會更新該件的 `brand`、`size`、`material`、`tag`，並把 3D 人台換成那個尺寸；也可以選「只看結果，不套用」。
- **在 chatgpt.site 上**：套用到衣櫃某件時，呼叫 `fetchChartOnline`。有結果就用 `parseSizeChart(table)` 解析並存進 `item.sizes`，設 `chartEdited = true`，然後 toast「找到 ○○ 的尺寸表（來源）」。
- 存進衣櫃的資料新增 `tag` 欄位：`{size, asia, waist, materials, code, origin, read}`。

**`closet/closet.css`**：新增 `.capture-row`、`.btn.ghost`、`.tag-panel`、`.tag-grid`、`.tag-form`、`.tag-judge .verdict.fit/.small/.big`、`.tag-links`、`.tag-raw`。700px 以下排成單欄。

**驗收**：拍一張寫有「UNIQLO／尺寸 SIZE／M／170/92A／棉 100%／商品編號 465185／產地：越南」的吊牌，應該讀出品牌 UNIQLO、尺寸 `M (170/92A)`、貨號 465185、產地越南，並顯示合身判斷。

### 2.3 品牌收錄：新增 105 個品牌與 3 個書架

**`index.html` 的 `libraryCategories`** 在 `select` 前面新增：
```js
{id:'hype',label:'潮牌',en:'HYPE',type:'style'},
{id:'fast',label:'快時尚',en:'FAST FASHION',type:'style'},
{id:'designer',label:'設計師品牌',en:'DESIGNERS',type:'style'},
```
`outdoor` 的 label 從「戶外與機能」改成「機能與戶外」。

**`libraryBooks` 新增 105 本**，分成五類：
- **潮牌**：A BATHING APE、NEIGHBORHOOD、WTAPS、HUMAN MADE、mastermind JAPAN、WACKO MARIA、AMBUSH、Palace、Off-White、KITH、Noah、Awake NY、Corteiz、Denim Tears、Gallery Dept.、Represent、CLOT、MADNESS、Brain Dead、Pleasures、Cav Empt、Billionaire Boys Club、Anti Social Social Club、LMC、mahagrid、NERDY、EMIS、Remix
- **快時尚**：Bershka、Pull&Bear、Stradivarius、COS、Weekday、Monki、& Other Stories、MANGO、Primark、SHEIN、Forever 21、Old Navy、American Eagle、SPAO、8seconds、TOPTEN10、Urban Revivo、Bossini
- **機能與戶外**：Salomon、and wander、Goldwin、mont-bell、Norrøna、Haglöfs、Fjällräven、Klättermusen、Houdini、Mountain Hardwear、Marmot、Canada Goose、DESCENTE ALLTERRAIN、ACRONYM、Arc’teryx Veilance、HOKA、On、Gramicci、Wildland、MOUNTNEER
- **選品店**：Dover Street Market、SSENSE、END.、10 Corso Como、Ron Herman、EDIFICE、BEAUTY&YOUTH、1LDK、Graphpaper、29CM、W Concept、Boon the Shop、LABELHOOD、Opening Ceremony
- **設計師品牌**：Kiko Kostadinov、Craig Green、Simone Rocha、Martine Rose、Wales Bonner、Ann Demeulemeester、Raf Simons、Marni、JW Anderson、Y/Project、Hed Mayner、Our Legacy Work Shop、Kolor、TOGA、Mame Kurogouchi、AURALEE、Feng Chen Wang、Samuel Gui Yang、Susan Fang、APUJAN（詹朴）、Claudia Wang（王鈺涵）、Rokh、GANNI、Kenzo

完整的陣列內容（每本的 tags、art、theme、中文別名）請照附錄 A 的 diff 加入。

**既有品牌加上新分類**：在 `const libraryZh=` 那一行**前面**加入（完整內容見附錄 A）：
```js
Object.entries({"hype":[...],"fast":[...],"designer":[...],"outdoor":[...]}).forEach(([tag,names])=>names.forEach(n=>{const b=libraryBooks.find(x=>x.name===n);if(b&&!b.categories.includes(tag))b.categories.push(tag)}));
```

**`data/brand-profiles.json`**：新增 105 筆品牌簡介，欄位有 `name`、`zh`、`origin`、`founded`、`group`（選填）、`about`、`known`。新品牌沒有 `taiwan` 與 `sources` 欄位。

**`profileResearch()` 要修正**：原本直接寫 `'在台灣哪裡買：'+b.taiwan`，新品牌會顯示「undefined」。改成：
```js
(b.taiwan?'在台灣哪裡買：'+b.taiwan:'通路資訊：請以品牌官方網站與台灣代理商公告為準。')+(priceText(b.name)?'\n\n價格帶（參考）：'+priceText(b.name):'')
```
notice 也要依有沒有 `b.taiwan` 顯示不同文字（見附錄 A）。

**在 chatgpt.site 上**：書架與篩選照常運作。點新品牌時，chatgpt.site 會走 `/api/search` 線上搜尋（這是正確的，不用改）。`brand-profiles.json` 只有在 API 失敗或靜態模式時才會用到。

**`tools/extract_brands.py`**：TAGS 加上 `hype`、`fast`、`designer`；讀取 `data/brand-prices.json`，寫入每個品牌的 `price`；也讀取 `Object.entries({...})` 那一行，把額外的分類併進 `styles`。執行 `python3 tools/extract_brands.py` 應輸出「279 brands」。

### 2.4 新功能：價格帶與預算篩選

價格等級（指一般單品，例如一件 T 恤或襯衫的台灣售價，僅供參考）：

| 等級 | 名稱 | 區間 |
|---|---|---|
| 1 | 平價 | 一件約 NT$1,000 以下 |
| 2 | 中價 | 一件約 NT$1,000–3,000 |
| 3 | 中高價 | 一件約 NT$3,000–8,000 |
| 4 | 高價 | 一件約 NT$8,000–20,000 |
| 5 | 精品 | 一件約 NT$20,000 以上 |

- **`data/brand-prices.json`**：`{"品牌名": 等級}`，279 個品牌全部都有。`brands.json` 每筆也多了 `price`。
- **首頁 `index.html`**：
  - 在 `PRICE_TIERS`、`brandPrices`、`priceText()` 載入 `data/brand-prices.json` 後重新 render 書庫。
  - 書封下方顯示 `$`×等級加名稱（`.volume-price`），滑鼠移上去顯示區間。
  - 書架分類旁新增 `<select id="library-budget">`，選項有：不限價格、平價、NT$3,000 以內、NT$8,000 以內、NT$20,000 以內、只看精品。
  - `filteredLibraryBooks()` 加入預算條件：選「只看精品」時只留等級 5；其他選項保留等級不超過所選值的品牌，沒有資料的品牌當作 3。
  - 在 `</head>` 前加入 `<style id="price-band">`。
- **`assets/fit/vision.js`**：匯出 `PRICE_TIERS`、`withinBudget(b, budget)`。`recommendBrands(brands, styles, {category, material, region, kind, budget, exclude, limit})` 新增兩個條件：`kind`（品牌必須有這個 tag）和 `budget`。沒設預算時，同一價位最多占推薦名額的一半，讓推薦混合不同價位。
- **`assets/fit/styling.js`**：`directionBrands` 也接受 `kind` 與 `budget`。
- **`closet/index.html`**：推薦區標題旁新增 `#brand-kind`（全部類型、潮牌、快時尚、機能與戶外、選品店、設計師品牌、精品、日常基本款）與 `#budget` 兩個下拉選單。
- **`closet/closet.js`**：推薦卡片顯示 `<p class="price"><b>$$</b>中價・NT$1,000–3,000</p>`。品牌分類標籤用 `KIND_LABELS`（選品店、潮牌、快時尚、設計師品牌）顯示。如果篩選組合找不到品牌，顯示「這個類型與預算的組合沒有符合的品牌，放寬一個條件試試」。

### 2.5 改善：3D 人台的「用照片貼圖」

**原本的問題**：從照片中間剪一小塊 128px 的方形，像布料花紋一樣重複鋪滿整件衣服，所以 T 恤上的大圖案會變成一格一格，和實際穿上身差很多。

**新做法**：
- **`fit3d.js` 的 `photoPanel(img, kind, pattern)`**：
  - 取照片四邊的中位數顏色當作背景色，和背景色距離小於 34 的像素設為透明。
  - 上衣：在衣服下方 66%–96% 的高度，找通過中心的那一段寬度，取中位數當作衣身的左右邊界，把袖子裁掉；上緣取衣身範圍內最高的衣服像素（領口）。
  - 透明像素填入衣服的平均色，避免貼圖取樣時混到背景色。
  - 回傳 `{tex, back, avg, aspect}`。`back` 只有在花紋是 stripe、check、floral、camo 時才是 1（重複花紋背面也印）；graphic（單一圖案或 logo）背面不印。
- **`drape.js` 的 `projectPhoto(mat, photo)`**：用 `onBeforeCompile` 在 MeshPhysicalMaterial 上做正面投影，依物件座標 x/y 對應照片。依法線 z 值淡出側面（`smoothstep(0.08, 0.5, nz)`）。照片透明的地方顯示布料原色。`customProgramCacheKey` 設為 `'la-photo-print'`。
- **`fitPhotoBox(mat, geos)`**：衣身或褲子做好後計算範圍，左右各內縮 4%。依照片比例（`aspect`）決定高度，從領口或腰頭往下掛，**不要拉伸變形**。
- **`buildOutfit`**：有照片時，衣身（或褲子的骨盆加褲管）用投影材質，袖子用照片平均色的一般布料。
- **`setPhoto(src, {pattern})`**：快取每種 kind（top/bottom）的 panel，切換時 dispose 舊的。鬆份熱圖模式不貼照片。
- **`closet.js`**：沒有 AI 去背圖（`crop`）時，用原照片（`photo`）也可以貼，`#photo-texture` 只在完全沒有照片時停用；呼叫時帶上 `{ pattern: it.pattern }`。

**驗收**：上傳一件胸前有圓形圖案與文字的 T 恤，存進衣櫃並勾選「用照片貼圖」。圖案應該在胸前、保持圓形、不重複；袖子是衣服的主色。

### 2.6 改善：捲動與操作體驗（**動畫時間不變**）

- **`motion.js`**：
  - 第一次掃描之後，新出現的元素只有在畫面下方才加入淡入效果；已經在畫面上或在畫面上方的元素直接顯示。這修掉了「拖風格滑桿時推薦卡片一直重新淡入、閃爍」的問題。
  - 第一次掃描時，在畫面上方（bottom < 0）的元素不隱藏。
  - `hashchange` 或一次捲動超過 1.5 個螢幕高度時，畫面上方所有待顯示的元素立刻顯示，避免跳到錨點後內容還是空白。
  - 新增 `prefetch()`：瀏覽器支援時加入 `<script type="speculationrules">`，用 `{source:'document', where:{and:[{href_matches:'/*'},{not:{href_matches:'*.json'}}]}, eagerness:'moderate'}` 預先載入站內連結。`navigator.connection.saveData` 開啟時不做。
- **`motion.css`**：
  - 新增 `html{scroll-padding-top:72px;-webkit-tap-highlight-color:transparent}`，讓錨點不會被固定的頁首擋住。
  - 未開啟「減少動態」時加入 `html:focus-within{scroll-behavior:smooth}`。
  - `button,a,label,summary{touch-action:manipulation}`，消除點擊延遲。
  - `.m-ready .m-reveal:focus-within{opacity:1;transform:none}`。
  - 觸控裝置上按鈕按下時縮放到 0.97。
  - 首頁 `.rotate-show` 的高度從 340vh 改成 280vh，手機從 300vh 改成 220vh。
  - **淡入與換頁動畫的時間全部維持原本數值。**
- **`fit3d.js`**：觸控螢幕上，3D canvas 的 `touch-action` 設為 `pan-y`。手指上下滑可以捲動頁面，左右拖才是旋轉人台。

---

## 3. 只有 chatgpt.site 能做：`GET /api/size-chart`

前端（`assets/fit/tag-reader.js` 的 `fetchChartOnline`）會這樣呼叫：

```
GET /api/size-chart?brand=UNIQLO&code=465185&size=M&category=tee
Accept: application/json
```

| 參數 | 說明 |
|---|---|
| `brand` | 品牌名稱（可能沒有） |
| `code` | 吊牌上的貨號（可能沒有） |
| `size` | 吊牌上的尺寸，例如 M、W32 L32 |
| `category` | 衣服類別：tee、shirt、jacket、coat、hoodie、knit、vest、tank、baselayer、cardigan、pants、dresspants、jeans、linenpants、chinos、cargopants、sweatpants、shorts、skirt、dress |

**回應**（兩種格式擇一）：

```json
{
  "table": "尺寸 S M L XL\n身長 66 69 72 75\n身寬 50 53 56 59\n肩寬 44 46 48 50\n袖長 19 20 21 22",
  "source": "UNIQLO 台灣官方網站",
  "url": "https://www.uniqlo.com/tw/...",
  "checked": "2026-12-02"
}
```

```json
{
  "sizes": { "M": { "chest": 53, "length": 69, "shoulder": 46, "sleeve": 20 } },
  "source": "...", "url": "..."
}
```

- `table` 會交給前端既有的 `parseSizeChart()` 解析。它看得懂第一列是尺寸（S M L…），之後每列是「項目名稱＋數字」，項目名稱可以是胸寬、身寬、胸圍、衣長、身長、肩寬、袖長、腰圍、臀圍、內長、褲長、股上、褲口等。圍度會自動判斷是一圈還是平量。
- `sizes` 的 key：上衣用 `chest`（平量）、`length`、`shoulder`、`sleeve`；褲子用 `waist`（平量）、`hip`（平量）、`thigh`、`hemWidth`（褲口平量）、`rise`、`inseam`。單位一律公分。
- 找不到資料時回 **404**（前端會靜靜改用搜尋連結），不要回 200 加空資料。

**實作建議**：
1. 沒有 `brand` 就回 400。
2. 用你們既有的品牌搜尋服務（`/api/search` 背後那套）搜尋 `"{brand} {code} 尺寸表"`、`"{brand} {code} size chart"`。有貨號時優先找官方商品頁。
3. 只接受品牌官方網站或大型通路（官方台灣站、momo、Yahoo 購物中心、ZOZOTOWN、MUSINSA 等）的頁面。把 HTML 的 `<table>`（或商品頁的尺寸表 JSON）轉成上面 `table` 的純文字格式。
4. 沒有貨號時，可以回傳品牌通用尺寸表（例如「UNIQLO 男裝 T 恤尺寸表」），並在 `source` 寫明「品牌通用尺寸表，非此貨號」。
5. 依 `brand+code+category` 快取 7 天。
6. 回應一定要附 `source` 與 `url`，前端會顯示來源。不要捏造數字；抓不到就回 404。
7. 頻率限制：每個 IP 每分鐘最多 10 次。

---

## 4. 驗收測試清單（全部要通過）

在 chatgpt.site 上，用桌機 Chrome 與手機 Chrome（或 DevTools 的 Pixel 7 模擬）各測一次：

1. **首頁**：書架按鈕有「前衛與解構、街頭與運動、日常與工藝、時裝與精品、機能與戶外、潮牌、快時尚、設計師品牌、選品店、台灣買得到」。點「潮牌」約有 43 本。
2. **首頁預算**：選「NT$3,000 以內」，書本數量變少，書封下方顯示 `$` 或 `$$`。選「只看精品」只剩 `$$$$$`。
3. **新品牌書**：點 APUJAN、Off-White、Salomon，能正常打開研究書（chatgpt.site 走線上搜尋）。不能出現 `undefined`。
4. **衣櫃頁**：選一張 4000×3000 以上的照片，頁面不閃退；手機上用「拍照分析衣服」拍一張也不閃退。
5. **推薦卡片**：每張都有價格帶；切換「品牌類型」與「預算」，結果即時改變；拖動風格滑桿時，卡片不會一直閃爍、重新淡入。
6. **吊牌**：「拍吊牌／洗標，讀尺寸」或「選吊牌照片」能讀出品牌、尺寸、號型；「轉 90° 再讀」能用；套用到衣櫃某件後，那件的尺寸會變。如果 `/api/size-chart` 找到資料，會跳出「找到 ○○ 的尺寸表」，試穿間的尺寸表來源也會變成那件衣服。
7. **3D 照片貼圖**：圖案在胸前、比例正確、不重複鋪滿；袖子是主色。
8. **手機捲動**：手指放在 3D 人台上往上下滑，頁面可以捲動；左右拖可以旋轉。
9. **動畫時間**：淡入與換頁動畫的速度和更新前一樣（不能變快）。
10. **Console**：沒有新的紅字錯誤（Google Fonts 或 CDN 被擋的錯誤除外）。
11. **既有功能**：品牌搜尋、小辭典、帳號同步、收藏、時光機、設計師書庫、洗滌保養都照常運作，`/api/*` 沒有任何變化。

完成後請回報：改了哪些檔案、`/api/size-chart` 用哪些來源、驗收清單每一項的結果，以及沒通過的項目和原因。

---

## 附錄 A：`index.html` 完整 diff（6edc0e8 → c9215c3）

請用 `git apply` 套用；套用失敗時，請依每段 `@@` 的上下文手動合併。

```diff
diff --git a/index.html b/index.html
index 4f91628..7705169 100644
--- a/index.html
+++ b/index.html
@@ -827,7 +827,8 @@ OTHER DEALINGS IN THE FONT SOFTWARE.
 .ai-video video{display:block;width:100%;max-height:360px;object-fit:cover}
 .tm-video{margin:72px 0 32px;z-index:7;box-shadow:0 0 0 1px #d8d3c7}
 .ai-video figcaption{position:absolute;right:12px;bottom:10px;font:11px/1.4 ui-monospace,Menlo,monospace;letter-spacing:.08em;color:#f4efe4cc;background:#0008;padding:3px 8px;border-radius:99px}
-</style><link rel="stylesheet" href="./assets/looks/lookbook.css"></head><body><header><a class="logo" href="./">LABEL ATLAS<span>®</span></a><nav><button id="home">探索品牌</button><button id="saved">我的收藏 <span id="count">0</span></button><a class="nav-history" href="#fashion-history">服裝歷史</a><a href="#time-machine" class="nav-time-machine">時尚時光機</a><button id="library-header-link" data-enter-library>品牌圖書館</button><a href="designers/" class="nav-designers">設計師</a><a href="care/" class="nav-care">洗滌保養</a><a href="closet/" class="nav-closet">我的衣櫃</a></nav><button id="account-button" class="account-trigger">登入 / 個人收藏</button><label class="language-control">◎ <select id="language" aria-label="Language / 語言"><option value="zh-Hant">繁體中文</option><option value="en">English</option><option value="ja">日本語</option></select></label></header><div id="language-note" class="language-note" role="status" aria-live="polite"></div><section id="account-panel" class="account-panel" hidden aria-label="個人帳號"><button id="account-close" class="account-close" aria-label="關閉帳號面板">×</button><span class="mini">YOUR PRIVATE READING ROOM</span><h2 id="account-name">你的個人閱讀室</h2><p id="account-description"></p><a id="account-signin" class="account-primary" href="/signin-with-chatgpt?return_to=%2F" target="_top">使用 ChatGPT 登入 ↗</a><button id="account-import" class="account-secondary" hidden>匯入此瀏覽器的訪客紀錄</button><button id="account-retry" class="account-secondary" hidden>重試同步</button><p id="account-sync-status" role="status" aria-live="polite"></p><a id="account-signout" href="/signout-with-chatgpt?return_to=%2F" target="_top" hidden>登出帳號 ↗</a></section>
+</style><link rel="stylesheet" href="./assets/looks/lookbook.css"><style id="price-band">.volume-price{margin:2px 0 0;font-size:12px;color:#6c6a5f;letter-spacing:.02em}.volume-price b{color:#9a7b3c;margin-right:6px;font-weight:600;letter-spacing:.08em}.library-budget{display:inline-flex;align-items:center;gap:8px;font-size:13px;color:#6c6a5f;margin:10px 0 0}.library-budget select{border:1px solid #d8d3c7;border-radius:99px;padding:6px 12px;background:#fff;color:#22261f;font:inherit}</style>
+</head><body><header><a class="logo" href="./">LABEL ATLAS<span>®</span></a><nav><button id="home">探索品牌</button><button id="saved">我的收藏 <span id="count">0</span></button><a class="nav-history" href="#fashion-history">服裝歷史</a><a href="#time-machine" class="nav-time-machine">時尚時光機</a><button id="library-header-link" data-enter-library>品牌圖書館</button><a href="designers/" class="nav-designers">設計師</a><a href="care/" class="nav-care">洗滌保養</a><a href="closet/" class="nav-closet">我的衣櫃</a></nav><button id="account-button" class="account-trigger">登入 / 個人收藏</button><label class="language-control">◎ <select id="language" aria-label="Language / 語言"><option value="zh-Hant">繁體中文</option><option value="en">English</option><option value="ja">日本語</option></select></label></header><div id="language-note" class="language-note" role="status" aria-live="polite"></div><section id="account-panel" class="account-panel" hidden aria-label="個人帳號"><button id="account-close" class="account-close" aria-label="關閉帳號面板">×</button><span class="mini">YOUR PRIVATE READING ROOM</span><h2 id="account-name">你的個人閱讀室</h2><p id="account-description"></p><a id="account-signin" class="account-primary" href="/signin-with-chatgpt?return_to=%2F" target="_top">使用 ChatGPT 登入 ↗</a><button id="account-import" class="account-secondary" hidden>匯入此瀏覽器的訪客紀錄</button><button id="account-retry" class="account-secondary" hidden>重試同步</button><p id="account-sync-status" role="status" aria-live="polite"></p><a id="account-signout" href="/signout-with-chatgpt?return_to=%2F" target="_top" hidden>登出帳號 ↗</a></section>
 <div class="atlas-shell">
 <main><section id="landing"><div class="hero"><div><div class="mini eyebrow">AN INDEPENDENT FASHION INDEX / VOL. 01</div><h1>Beyond<br> the <em>Label.</em></h1><h2 class="hero-chinese">每個品牌，都有一個故事。</h2><p class="intro">從主理人的第一個想法，到你衣櫃裡的那一件。<br>搜尋品牌，讀懂它的來歷、動態與購買去處。</p><form class="search" id="form"><input id="query" aria-label="品牌或設計師名稱" placeholder="輸入品牌或設計師，翻開研究書" maxlength="80" required minlength="2"><button>翻開研究書</button></form><button class="hero-library-entry" data-enter-library>走進品牌圖書館</button><div class="recent-searches"><div class="recent-label"><span class="mini">RECENT SEARCHES / 最近查詢</span><button id="clear-recent" type="button">清除紀錄</button></div><div id="recent-list"></div><p class="local-note">查詢紀錄與品牌筆記儲存在目前瀏覽器。</p></div></div><div class="art" role="img" aria-label="抽象服裝剪裁插畫"><svg viewBox="0 0 480 420" xmlns="http://www.w3.org/2000/svg"><rect width="480" height="420" fill="#d9d9cb"/><path d="M0 350 480 20M0 420 480 90M100 420 480 160" stroke="#c8c9bb"/><circle cx="370" cy="100" r="100" fill="#cbd64e"/><path d="M160 95 210 75Q240 105 270 75L320 95 380 210 320 242 302 200 313 365 167 365 178 200 160 242 100 210Z" fill="#343e33"/><path d="M210 75Q240 120 270 75L257 155 240 172 223 155Z" fill="#bfc2ac"/><path d="M240 172V365M180 250 220 258V292H178M260 258 301 250 303 292H260" fill="none" stroke="#879079" stroke-width="2"/><path d="M240 180 240 355" stroke="#d6ee3c" stroke-dasharray="2 18" stroke-width="4"/></svg><span class="mini number">STUDY NO. 001 / FORM & IDENTITY</span><div class="artlabel mini">BEYOND THE LABEL ↗</div></div></div><section id="brand-library" class="brand-library" aria-labelledby="library-title">
   <div class="library-mast"><span>LABEL ATLAS / THE READING ROOM</span><span class="library-motto">READ A LABEL. FIND A WORLD.</span></div>
@@ -853,7 +854,7 @@ OTHER DEALINGS IN THE FONT SOFTWARE.
   <div class="library-view-switch portal-view"><button id="shelf-view" aria-pressed="true">書架瀏覽</button><button id="map-view" aria-pressed="false">空間導覽</button></div>
 
   <div id="library-map" class="library-map" hidden aria-label="品牌圖書館分類地圖"><div class="library-floor-label">THE LIBRARY<br><em>Choose your aisle.</em></div><div id="library-map-zones"></div><p>依編輯分類探索；同一品牌可以出現在不同書區。</p></div>
-  <div id="library-regions" class="library-regions" role="group" aria-label="品牌地區分類"></div><div class="library-controls"><div id="library-categories" class="library-categories" role="group" aria-label="品牌書架分類"></div><form id="library-search-form" class="library-find"><label for="library-filter">搜尋品牌研究書</label><div class="library-search-row"><input id="library-filter" type="search" maxlength="80" minlength="2" required placeholder="輸入任何品牌，按 Enter 搜尋" autocomplete="off"><button>翻開並搜尋</button></div><p class="library-search-hint">輸入名稱後按 Enter，或直接點選下方書封，即開始品牌搜尋。</p></form></div>
+  <div id="library-regions" class="library-regions" role="group" aria-label="品牌地區分類"></div><div class="library-controls"><div id="library-categories" class="library-categories" role="group" aria-label="品牌書架分類"></div><label class="library-budget">預算<select id="library-budget"><option value="">不限價格</option><option value="1">平價（一件 NT$1,000 內）</option><option value="2">NT$3,000 以內</option><option value="3">NT$8,000 以內</option><option value="4">NT$20,000 以內</option><option value="5">只看精品</option></select></label><form id="library-search-form" class="library-find"><label for="library-filter">搜尋品牌研究書</label><div class="library-search-row"><input id="library-filter" type="search" maxlength="80" minlength="2" required placeholder="輸入任何品牌，按 Enter 搜尋" autocomplete="off"><button>翻開並搜尋</button></div><p class="library-search-hint">輸入名稱後按 Enter，或直接點選下方書封，即開始品牌搜尋。</p></form></div>
   <div class="library-shelf-label"><p id="library-count" role="status" aria-live="polite"></p><span>拿起書本 · 點開探索</span></div>
   <div id="library-shelves" class="library-shelves"></div><button id="library-load-more" class="library-load-more">展開更多品牌</button>
   <div id="library-empty" class="library-empty" hidden><p>按下書封，即時搜尋這個品牌的故事。</p><button id="library-open-query">為這個名字打開一本研究書</button></div>
@@ -1031,7 +1032,8 @@ const DESIGNER_ALIAS={'gabrielle chanel':'coco-chanel','comme des garcons':'rei-
 async function findDesigner(name){const norm=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s*[（(][^）)]*[）)]/g,'').trim();const q=norm(name),books=await loadDesignerBooks();return books.find(b=>b.id===DESIGNER_ALIAS[q])||books.find(b=>norm(b.name)===q||norm(b.zh)===q)||null}
 async function findDesignerByBrand(q){const norm=s=>String(s||'').normalize('NFKD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9぀-鿿]/g,'');const k=norm(q),books=await loadDesignerBooks();return books.find(b=>String(b.brand).split('/').some(x=>norm(x)===k))||books.find(b=>norm(b.name)===k||norm(b.zh)===k)||null}
 let brandProfilesPromise=null;function loadBrandProfiles(){return brandProfilesPromise||=fetch('data/brand-profiles.json').then(r=>r.ok?r.json():{brands:[]}).then(j=>j.brands||[]).catch(()=>[])}
-async function profileResearch(q){const k=bookKey(q),list=await loadBrandProfiles(),b=list.find(x=>bookKey(x.name)===k||(x.zh||[]).some(z=>bookKey(z)===k));if(!b)return null;const src=b.sources||[];return{query:b.name,updated:Date.now(),searchConfigured:true,notices:['站內品牌簡介（台灣常見品牌）：門市資訊查核於 2026-12，購買前請以官方公告為準'],warnings:[],summary:{text:b.about+(b.known?' 代表單品：'+b.known+'。':''),method:'LABEL ATLAS 站內簡介 · '+b.name,source:src[0]?.url||'https://www.google.com/search?q='+encodeURIComponent(b.name),sourceTitle:src[0]?.title||'搜尋 '+b.name,citations:src},facts:{country:b.origin||'—',year:b.founded?b.founded+' 年':'—',founder:'—',story:(b.group?'所屬集團：'+b.group+'。\n\n':'')+'在台灣哪裡買：'+b.taiwan,sources:src},images:[],overview:[],market:[],shops:src.map(x=>({...x,description:'台灣通路資訊來源'})),wiki:[]}}
+const PRICE_TIERS=[null,{label:'平價',range:'一件約 NT$1,000 以下'},{label:'中價',range:'一件約 NT$1,000–3,000'},{label:'中高價',range:'一件約 NT$3,000–8,000'},{label:'高價',range:'一件約 NT$8,000–20,000'},{label:'精品',range:'一件約 NT$20,000 以上'}];let brandPrices={};fetch('data/brand-prices.json').then(r=>r.ok?r.json():{}).then(j=>{brandPrices=j;if(typeof renderLibrary==='function'&&document.querySelector('#library-shelves'))renderLibrary()}).catch(()=>{});function priceText(n){const t=PRICE_TIERS[brandPrices[n]];return t?t.label+'・'+t.range:''}
+async function profileResearch(q){const k=bookKey(q),list=await loadBrandProfiles(),b=list.find(x=>bookKey(x.name)===k||(x.zh||[]).some(z=>bookKey(z)===k));if(!b)return null;const src=b.sources||[];return{query:b.name,updated:Date.now(),searchConfigured:true,notices:[b.taiwan?'站內品牌簡介（台灣常見品牌）：門市資訊查核於 2026-12，購買前請以官方公告為準':'站內品牌簡介：品牌背景與代表單品，價格帶為一般單品的參考區間'],warnings:[],summary:{text:b.about+(b.known?' 代表單品：'+b.known+'。':''),method:'LABEL ATLAS 站內簡介 · '+b.name,source:src[0]?.url||'https://www.google.com/search?q='+encodeURIComponent(b.name),sourceTitle:src[0]?.title||'搜尋 '+b.name,citations:src},facts:{country:b.origin||'—',year:b.founded?b.founded+' 年':'—',founder:'—',story:(b.group?'所屬集團：'+b.group+'。\n\n':'')+(b.taiwan?'在台灣哪裡買：'+b.taiwan:'通路資訊：請以品牌官方網站與台灣代理商公告為準。')+(priceText(b.name)?'\n\n價格帶（參考）：'+priceText(b.name):''),sources:src},images:[],overview:[],market:[],shops:src.map(x=>({...x,description:'台灣通路資訊來源'})),wiki:[]}}
 async function staticResearch(q){const d=await findDesignerByBrand(q);if(!d){const b=await profileResearch(q);if(b)return b}if(!d)throw Error('「'+q+'」的品牌研究需要線上搜尋服務，這個靜態版本還沒有收錄。可以先到「設計師宇宙書庫」看看有沒有相關的設計師。');const p=d.profile||{},wiki='https://en.wikipedia.org/wiki/'+encodeURIComponent(String(d.wiki||d.name).replaceAll(' ','_')),src=[{title:d.sourceLabel||'英文維基百科：'+d.name,url:d.source||wiki}];const pic=m=>({url:m.src,source:m.url,title:m.title,description:m.title,author:m.artist,license:m.license});return{query:q,updated:Date.now(),searchConfigured:true,notices:['靜態版：以下內容取自站內的設計師人物誌'],warnings:[],summary:{text:String(p.story||d.note||'').split('\n\n')[0],method:'站內人物誌 · '+d.name+(d.zh?'（'+d.zh+'）':''),source:'designers/#designer/'+d.id,sourceTitle:'閱讀完整人物誌',citations:src},facts:{country:p.country||'—',year:p.timeline?.[0]?.year?p.timeline[0].year+' 年起（年表首項）':'—',founder:d.name+(d.zh?'（'+d.zh+'）':''),story:[p.context,p.influence].filter(Boolean).join('\n\n'),sources:src},images:[...(d.portrait&&!d.portraitUnavailable?[d.portrait]:[]),...(d.works||[])].filter(m=>m?.src).map(pic),overview:[],market:[],shops:[],wiki:[]}}
 async function runBrandResearch(q,refresh=false){q=String(q||'').trim();if(q.length<2||q.length>80)return null;controller?.abort();controller=new AbortController();const signal=controller.signal;$('#landing').hidden=true;$('#results').hidden=false;$('#results').innerHTML='<div class="loading"><span class="spinner"></span><h2>正在翻閱 '+esc(q)+'</h2><p>整理品牌故事、設計特色與相關影像，可能需要約一分鐘。</p><button class="outline" id="cancel">取消搜尋</button></div>';$('#cancel').onclick=home;history.replaceState(null,'','?q='+encodeURIComponent(q));try{const j=await fetchResearch(q,refresh);if(signal.aborted)return null;data=j;updateRecent(q);tab='story';render();return j}catch(e){if(e.name==='AbortError')return null;$('#results').innerHTML='<div class="loading"><h2>暫時無法完成搜尋</h2><p>'+esc(e.message)+'</p><button class="outline" id="retry">重新翻閱</button> <button class="outline" id="back">返回圖書館</button></div>';$('#retry').onclick=()=>search(q,true);$('#back').onclick=enterLibrary;return null}}
 function search(q,refresh=false){return openResearchBook(q,null,refresh)}
@@ -1165,7 +1167,10 @@ const libraryCategories=[
  {id:'street',label:'街頭與運動',en:'MOVEMENT',type:'style'},
  {id:'essential',label:'日常與工藝',en:'EVERYDAY',type:'style'},
  {id:'luxury',label:'時裝與精品',en:'FASHION HOUSES',type:'style'},
- {id:'outdoor',label:'戶外與機能',en:'UTILITY',type:'style'},
+ {id:'outdoor',label:'機能與戶外',en:'UTILITY',type:'style'},
+ {id:'hype',label:'潮牌',en:'HYPE',type:'style'},
+ {id:'fast',label:'快時尚',en:'FAST FASHION',type:'style'},
+ {id:'designer',label:'設計師品牌',en:'DESIGNERS',type:'style'},
  {id:'select',label:'選品店',en:'CURATION',type:'style'},
  {id:'taiwan',label:'台灣買得到',en:'IN TAIWAN',type:'style'}
 ];
@@ -1266,11 +1271,119 @@ const libraryBooks=[
  ['iROO','asian essential taiwan','pleat','paper',[]],
  ['plain-me','asian essential street taiwan','court','sand',['plain me']],
  ['OB嚴選','asian essential taiwan','orbit','forest',['OB 嚴選','OB']],
- ['Charles & Keith','asian essential taiwan','arc','paper',['小 CK','CK 鞋包']]
+ ['Charles & Keith','asian essential taiwan','arc','paper',['小 CK','CK 鞋包']],
+ // 2026-12 expansion: streetwear (潮牌), fast fashion, technical/outdoor, select shops and designer labels. Profiles: data/brand-profiles.json
+ ['A BATHING APE','japanese street hype','seam','forest',['BAPE','猿人頭']],
+ ['NEIGHBORHOOD','japanese street hype','arc','paper',['NBHD']],
+ ['WTAPS','japanese street hype','weave','sand',['W)TAPS']],
+ ['HUMAN MADE','japanese street hype','court','forest',['HM']],
+ ['mastermind JAPAN','japanese street hype luxury','wing','paper',['MMJ']],
+ ['WACKO MARIA','japanese street hype','orbit','sand',['瓦可瑪莉亞']],
+ ['AMBUSH','japanese street luxury hype designer','pleat','forest',[]],
+ ['Palace','european street hype','branch','paper',['Palace Skateboards','三角牌']],
+ ['Off-White','european street luxury hype designer','shelf','sand',['Off-White c/o Virgil Abloh','OW']],
+ ['KITH','american street hype select','seam','forest',['基斯']],
+ ['Noah','american street essential hype','arc','paper',[]],
+ ['Awake NY','american street hype','weave','sand',[]],
+ ['Corteiz','european street hype','court','forest',['CRTZ']],
+ ['Denim Tears','american street hype designer','wing','paper',[]],
+ ['Gallery Dept.','american street hype luxury','orbit','sand',[]],
+ ['Represent','european street hype','pleat','forest',[]],
+ ['CLOT','asian street hype','branch','paper',['陳冠希潮牌']],
+ ['MADNESS','asian street hype','shelf','sand',[]],
+ ['Brain Dead','american street avant hype','seam','forest',[]],
+ ['Pleasures','american street hype','arc','paper',[]],
+ ['Cav Empt','japanese street avant hype','weave','sand',['C.E']],
+ ['Billionaire Boys Club','american street hype','court','forest',['BBC']],
+ ['Anti Social Social Club','american street hype','wing','paper',['ASSC']],
+ ['LMC','korean street hype','orbit','sand',['Lost Management Cities']],
+ ['mahagrid','korean street hype','pleat','forest',['馬哈格利']],
+ ['NERDY','korean street','branch','paper',['諾迪']],
+ ['EMIS','korean street essential','shelf','sand',[]],
+ ['Remix','asian street hype taiwan','seam','forest',['REMIX','瑞米克斯']],
+ ['Bershka','european street fast taiwan','arc','paper',[]],
+ ['Pull&Bear','european street fast taiwan','weave','sand',['Pull and Bear']],
+ ['Stradivarius','european essential fast taiwan','court','forest',[]],
+ ['COS','european essential fast taiwan','wing','paper',[]],
+ ['Weekday','european street fast','orbit','sand',[]],
+ ['Monki','european street fast','pleat','forest',[]],
+ ['& Other Stories','european essential fast','branch','paper',['Other Stories']],
+ ['MANGO','european essential fast taiwan','shelf','sand',['芒果']],
+ ['Primark','european essential fast','seam','forest',[]],
+ ['SHEIN','asian fast','arc','paper',['希音']],
+ ['Forever 21','american street fast','weave','sand',['F21']],
+ ['Old Navy','american essential fast','court','forest',[]],
+ ['American Eagle','american essential fast','wing','paper',['AE','美國老鷹']],
+ ['SPAO','korean essential fast','orbit','sand',['斯帕奧']],
+ ['8seconds','korean essential fast','pleat','forest',['8 seconds']],
+ ['TOPTEN10','korean essential fast','branch','paper',['TOPTEN']],
+ ['Urban Revivo','asian essential fast','shelf','sand',['UR 中國']],
+ ['Bossini','asian essential fast taiwan','seam','forest',['堡獅龍']],
+ ['Salomon','european outdoor street taiwan','arc','paper',['薩洛蒙']],
+ ['and wander','japanese outdoor designer','weave','sand',['アンドワンダー']],
+ ['Goldwin','japanese outdoor','court','forest',['ゴールドウイン']],
+ ['mont-bell','japanese outdoor taiwan','wing','paper',['montbell','モンベル','夢倍樂']],
+ ['Norrøna','european outdoor','orbit','sand',['Norrona','諾羅納']],
+ ['Haglöfs','european outdoor','pleat','forest',['Haglofs']],
+ ['Fjällräven','european outdoor essential taiwan','branch','paper',['Fjallraven','小狐狸']],
+ ['Klättermusen','european outdoor','shelf','sand',['攀爬鼠']],
+ ['Houdini','european outdoor essential','seam','forest',[]],
+ ['Mountain Hardwear','american outdoor','arc','paper',['MHW']],
+ ['Marmot','american outdoor','weave','sand',['土撥鼠']],
+ ['Canada Goose','american outdoor luxury','court','forest',['加拿大鵝']],
+ ['DESCENTE ALLTERRAIN','japanese outdoor designer','wing','paper',['迪桑特 水沢']],
+ ['ACRONYM','european outdoor avant designer','orbit','sand',['ACR']],
+ ['Arc’teryx Veilance','american outdoor luxury essential','pleat','forest',['Veilance']],
+ ['HOKA','american outdoor street taiwan','branch','paper',['HOKA ONE ONE']],
+ ['On','european outdoor street taiwan','shelf','sand',['On Running','昂跑']],
+ ['Gramicci','american outdoor essential taiwan','seam','forest',['格拉米奇']],
+ ['Satisfy','european outdoor designer','arc','paper',[]],
+ ['Wildland','asian outdoor taiwan','weave','sand',['荒野']],
+ ['MOUNTNEER','asian outdoor taiwan','court','forest',['山林']],
+ ['Dover Street Market','european select designer','wing','paper',['DSM']],
+ ['SSENSE','american select designer','orbit','sand',[]],
+ ['END.','european select street','pleat','forest',['END Clothing']],
+ ['10 Corso Como','european select luxury','branch','paper',[]],
+ ['Ron Herman','american select essential','shelf','sand',['朗赫曼']],
+ ['EDIFICE','japanese select essential','seam','forest',[]],
+ ['BEAUTY&YOUTH','japanese select essential','arc','paper',['B&Y']],
+ ['1LDK','japanese select essential designer','weave','sand',[]],
+ ['Graphpaper','japanese essential designer select','court','forest',[]],
+ ['29CM','korean select','wing','paper',[]],
+ ['W Concept','korean select designer','orbit','sand',[]],
+ ['Boon the Shop','korean select luxury','pleat','forest',[]],
+ ['LABELHOOD','asian select designer','branch','paper',['蕾虎']],
+ ['Opening Ceremony','american select designer','shelf','sand',[]],
+ ['Kiko Kostadinov','european avant designer outdoor','seam','forest',[]],
+ ['Craig Green','european avant designer','arc','paper',[]],
+ ['Simone Rocha','european avant designer luxury','weave','sand',[]],
+ ['Martine Rose','european street designer','court','forest',[]],
+ ['Wales Bonner','european essential designer luxury','wing','paper',[]],
+ ['Ann Demeulemeester','european avant designer','orbit','sand',[]],
+ ['Raf Simons','european avant designer luxury','pleat','forest',[]],
+ ['Marni','european avant designer luxury','branch','paper',[]],
+ ['JW Anderson','european avant designer luxury','shelf','sand',['JWA']],
+ ['Y/Project','european avant designer','seam','forest',[]],
+ ['Hed Mayner','european avant designer','arc','paper',[]],
+ ['Our Legacy Work Shop','european essential select','weave','sand',[]],
+ ['Kolor','japanese avant designer','court','forest',['カラー']],
+ ['TOGA','japanese avant designer','wing','paper',['TOGA ARCHIVES']],
+ ['Mame Kurogouchi','japanese avant designer luxury','orbit','sand',['マメクロゴウチ']],
+ ['AURALEE','japanese essential designer','pleat','forest',['オーラリー']],
+ ['Feng Chen Wang','asian avant designer','branch','paper',['王逢陳']],
+ ['Samuel Gui Yang','asian avant designer','shelf','sand',['桂陽']],
+ ['Susan Fang','asian avant designer','seam','forest',['方舒舒']],
+ ['APUJAN','asian avant designer taiwan','arc','paper',['詹朴','Apu Jan']],
+ ['Claudia Wang','asian avant designer','weave','sand',['王鈺涵']],
+ ['Rokh','european essential designer luxury','court','forest',[]],
+ ['GANNI','european essential designer','wing','paper',['甘妮']],
+ ['Kenzo','european street luxury designer','orbit','sand',['高田賢三']]
 ].map(([name,tags,art,theme,zh])=>({name,zh:zh||[],categories:tags.split(' '),art,theme,subtitle:'A STUDY OF '+(tags.includes('avant')?'FORM':tags.includes('street')?'CULTURE':tags.includes('outdoor')?'UTILITY':tags.includes('luxury')?'FASHION':'EVERYDAY')}));
 
 // Existing books that are also sold in Taiwan stores or outlets.
 ['UNIQLO','Nike','adidas','Levi’s','BEAMS','UNITED ARROWS','Puma','FILA','New Balance','Converse','Vans','The North Face','Tommy Hilfiger','Calvin Klein','Under Armour','Coach','Ralph Lauren','Lululemon','Roots','Matin Kim','COVERNAT','SHIATZY CHEN'].forEach(n=>{const b=libraryBooks.find(x=>x.name===n);if(b&&!b.categories.includes('taiwan'))b.categories.push('taiwan')});
+// Extra shelves for existing books (潮牌 / 快時尚 / 設計師品牌 / 機能).
+Object.entries({"hype": ["Supreme", "Stüssy", "Fear of God", "RHUDE", "Aimé Leon Dore", "thisisneverthat", "ADER ERROR", "COVERNAT", "Mark Gonzales", "HUF", "Carhartt WIP", "We11done", "Post Archive Faction", "Needles", "UNDERCOVER", "Telfar", "MLB", "Kith"], "fast": ["ZARA", "H&M", "UNIQLO", "GU", "Gap", "Hollister", "Abercrombie & Fitch", "niko and ...", "GLOBAL WORK", "LOWRYS FARM", "WEGO", "lativ", "NET", "GIORDANO", "OB嚴選", "MUSINSA STANDARD", "Massimo Dutti", "plain-me", "iROO", "RAGEBLUE", "LAKOLE"], "designer": ["Maison Margiela", "COMME des GARÇONS", "Issey Miyake", "sacai", "Yohji Yamamoto", "Lemaire", "mfpen", "Acne Studios", "Our Legacy", "Dries Van Noten", "Rick Owens", "Jacquemus", "Andersson Bell", "WOOYOUNGMI", "JUUN.J", "KUSIKOHC", "HYEIN SEO", "Thom Browne", "The Row", "Bode", "Pyer Moss", "Carla Fernández", "Vivienne Westwood", "Alexander McQueen", "Jil Sander", "UMA WANG", "SHUSHU/TONG", "XANDER ZHOU", "ANGEL CHEN", "SANKUANZ", "Seivson", "JUST IN XX", "PRONOUNCE", "Professor.E", "HAMCUS", "UNDERCOVER", "visvim", "NAMESAKE", "RECTO", "LOW CLASSIC", "Matin Kim", "Sabyasachi", "Raw Mango", "Bodice", "11.11 / eleven eleven", "SHIATZY CHEN", "oqLiq", "DYCTEAM", "KIRSH", "Mardi Mercredi", "Solid Homme", "JieDa", "MARKAWARE", "GOOPiMADE", "Telfar", "Martine Rose"], "outdoor": ["Stone Island", "C.P. Company", "Moncler", "Gramicci"]}).forEach(([tag,names])=>names.forEach(n=>{const b=libraryBooks.find(x=>x.name===n);if(b&&!b.categories.includes(tag))b.categories.push(tag)}));
 const libraryZh={UNIQLO:['優衣庫'],MUJI:['無印良品'],Nike:['耐吉'],adidas:['愛迪達'],'New Balance':['紐巴倫'],'The North Face':['北臉'],'Levi’s':['Levis','李維斯'],Coach:['蔻馳'],'Ralph Lauren':['Polo','拉夫勞倫'],Lululemon:['露露檸檬']};libraryBooks.forEach(b=>{if(libraryZh[b.name])b.zh=[...b.zh,...libraryZh[b.name]]});
 function bookKey(s){return String(s||'').normalize('NFKC').toLowerCase().replace(/[\s·.'’&+\-]/g,'')}
 function findLibraryBook(q){const k=bookKey(q);if(!k)return null;return libraryBooks.find(b=>bookKey(b.name)===k)||libraryBooks.find(b=>(b.zh||[]).some(z=>bookKey(z)===k))||null}
@@ -1354,15 +1467,15 @@ initLibraryScene();
 function coverMarkup(book){const logo=findCoverLogo(book.name);return '<div class="cover-layout" data-layout="'+coverStyle(book.name).layout+'"><span class="jacket-shape jacket-one" aria-hidden="true"></span><span class="jacket-shape jacket-two" aria-hidden="true"></span><div class="cover-identity '+(logo?'has-logo':'')+'">'+(logo?'<img class="cover-logo '+(['Patagonia','Supreme','Tommy Hilfiger'].includes(book.name)?'brand-mark-color ':'')+(['needles','nike','adidas','puma','new balance','the north face','under armour','carhartt','ralph lauren','stone island','arc’teryx'].includes(book.name.toLowerCase())?'brand-symbol':'')+'" src="assets/brand-logo/'+logo.slug+'.svg?v=20261122b" alt="'+esc(book.name)+' LOGO" loading="lazy" decoding="async">':'')+'<strong>'+esc(book.name)+'</strong></div></div>'}
 
 function categoryLabel(id){return libraryCategories.find(c=>c.id===id)?.label||id}
-function filteredLibraryBooks(){const term=$('#library-filter').value.trim().toLocaleLowerCase();return libraryBooks.filter(b=>(selectedRegion==='all'||b.categories.includes(selectedRegion))&&(selectedShelf==='all'||b.categories.includes(selectedShelf))&&(!term||[b.name,b.subtitle,...(b.zh||[]),...b.categories.map(categoryLabel)].join(' ').toLocaleLowerCase().includes(term)))}
+function filteredLibraryBooks(){const term=$('#library-filter').value.trim().toLocaleLowerCase();const budget=+($('#library-budget')?.value||0);return libraryBooks.filter(b=>(!budget||(budget===5?brandPrices[b.name]===5:(brandPrices[b.name]||3)<=budget))&&(selectedRegion==='all'||b.categories.includes(selectedRegion))&&(selectedShelf==='all'||b.categories.includes(selectedShelf))&&(!term||[b.name,b.subtitle,...(b.zh||[]),...b.categories.map(categoryLabel)].join(' ').toLocaleLowerCase().includes(term)))}
 function renderLibrary(){const term=$('#library-filter').value.trim(),books=filteredLibraryBooks(),shown=books.slice(0,visibleBookLimit);$('#library-count').textContent=(selectedRegion==='all'?'全球書架':categoryLabel(selectedRegion))+' · '+books.length+' 本品牌研究書';$('#library-empty').hidden=books.length>0;$('#library-open-query').hidden=term.length<2;$('#library-shelves').innerHTML=shown.map((b,i)=>volumeMarkup(b,i)).join('')+(term.length>=2&&!books.some(b=>b.name.toLowerCase()===term.toLowerCase())?volumeMarkup({name:term,subtitle:'OPEN A LIVE RESEARCH',theme:'paper',art:'orbit',categories:[],isQuery:true},shown.length):'');$('#library-load-more').hidden=books.length<=visibleBookLimit;$('#library-load-more').textContent='展開更多品牌（'+Math.max(0,books.length-visibleBookLimit)+'）';document.querySelectorAll('[data-book-name]').forEach(b=>{b.onclick=()=>openResearchBook(b.dataset.bookName,b);b.onpointerenter=b.onfocus=()=>schedulePrefetch(b.dataset.bookName);b.onpointerleave=()=>clearTimeout(prefetchTimer)});document.querySelectorAll('[data-shelf]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.shelf===selectedShelf)));document.querySelectorAll('[data-region]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.region===selectedRegion)));document.querySelectorAll('.cover-logo').forEach(img=>img.onerror=()=>{img.hidden=true;img.closest('.cover-identity')?.classList.add('logo-unavailable')});triggerLibraryScan()}
-function volumeMarkup(b,i){return '<article class="library-volume '+(b.isQuery?'live-query-volume':'')+'" style="'+coverPalette(b.name)+';--book-delay:'+Math.min(i,7)*35+'ms"><button class="shelf-book theme-'+b.theme+'" style="'+coverPalette(b.name)+'" data-book-name="'+esc(b.name)+'" aria-label="翻開 '+esc(b.name)+' 品牌研究書"><span class="book-spine" aria-hidden="true"></span><span class="book-face">'+coverMarkup(b)+'</span><span class="book-paper-edge" aria-hidden="true"></span></button><div class="volume-caption"><h3>'+esc(b.name)+'</h3><p>'+esc(b.isQuery?'按封面，即時搜尋這個品牌':b.categories.map(categoryLabel).slice(0,3).join(' / '))+'</p></div></article>'}
+function volumeMarkup(b,i){return '<article class="library-volume '+(b.isQuery?'live-query-volume':'')+'" style="'+coverPalette(b.name)+';--book-delay:'+Math.min(i,7)*35+'ms"><button class="shelf-book theme-'+b.theme+'" style="'+coverPalette(b.name)+'" data-book-name="'+esc(b.name)+'" aria-label="翻開 '+esc(b.name)+' 品牌研究書"><span class="book-spine" aria-hidden="true"></span><span class="book-face">'+coverMarkup(b)+'</span><span class="book-paper-edge" aria-hidden="true"></span></button><div class="volume-caption"><h3>'+esc(b.name)+'</h3><p>'+esc(b.isQuery?'按封面，即時搜尋這個品牌':b.categories.filter(c=>c!=='taiwan').map(categoryLabel).slice(0,3).join(' / '))+'</p>'+(!b.isQuery&&brandPrices[b.name]?'<p class="volume-price" title="'+esc(PRICE_TIERS[brandPrices[b.name]].range)+'（參考）"><b>'+'$'.repeat(brandPrices[b.name])+'</b>'+esc(PRICE_TIERS[brandPrices[b.name]].label)+'</p>':'')+'</div></article>'}
 function chooseShelf(id){if(!libraryCategories.some(c=>c.id===id))return;selectedShelf=id;visibleBookLimit=18;renderLibrary()}
 function chooseRegion(id){if(id!=='all'&&!libraryCategories.some(c=>c.id===id&&c.type==='region'))return;selectedRegion=id;visibleBookLimit=18;renderLibrary()}
 $('#library-regions').innerHTML='<button data-region="all" aria-pressed="true">全球書架</button>'+libraryCategories.filter(c=>c.type==='region').map(c=>'<button data-region="'+c.id+'" aria-pressed="false">'+esc(c.label)+'</button>').join('');
 $('#library-categories').innerHTML='<button data-shelf="all" aria-pressed="true">所有風格</button>'+libraryCategories.filter(c=>c.type==='style').map(c=>'<button data-shelf="'+c.id+'" aria-pressed="false">'+esc(c.label)+'</button>').join('');
 $('#library-map-zones').innerHTML=libraryCategories.filter(c=>c.type==='region').map(c=>'<button class="map-zone zone-'+c.id+'" data-region="'+c.id+'" aria-pressed="false"><span class="map-stacks" aria-hidden="true"></span><strong>'+esc(c.label)+'</strong><span>'+esc(c.en)+'</span></button>').join('');
-document.querySelectorAll('[data-shelf]').forEach(b=>b.onclick=()=>chooseShelf(b.dataset.shelf));document.querySelectorAll('[data-region]').forEach(b=>b.onclick=()=>chooseRegion(b.dataset.region));
+document.querySelectorAll('[data-shelf]').forEach(b=>b.onclick=()=>chooseShelf(b.dataset.shelf));$('#library-budget')?.addEventListener('change',()=>{visibleBookLimit=18;renderLibrary()});document.querySelectorAll('[data-region]').forEach(b=>b.onclick=()=>chooseRegion(b.dataset.region));
 $('#library-filter').oninput=()=>{visibleBookLimit=18;renderLibrary()};$('#library-search-form').onsubmit=e=>{e.preventDefault();const q=$('#library-filter').value.trim();if(q.length>=2||findLibraryBook(q))openResearchBook(findLibraryBook(q)?.name||q)};
 $('#library-load-more').onclick=()=>{visibleBookLimit+=18;renderLibrary()};$('#library-open-query').onclick=()=>openResearchBook($('#library-filter').value);$('#library-custom').onsubmit=e=>{e.preventDefault();openResearchBook($('#library-name').value)};
 function triggerLibraryScan(){const el=$('#library-shelves');el.classList.remove('is-scanning');requestAnimationFrame(()=>el.classList.add('is-scanning'))}
```
