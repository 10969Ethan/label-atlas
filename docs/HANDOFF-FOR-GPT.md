# 給 ChatGPT／Codex 的完整交接指令

把「交接指令」整段貼給 chatgpt.site 版 LABEL ATLAS 的 Codex 對話。它會先理解 GitHub 版做了哪些修改，再把修改同步到 chatgpt.site。只想省點數、直接覆蓋檔案的話，用 `docs/CODEX-SHORT-PROMPT.md`。

最後更新：2026-12-01（第三輪：真人比例 3D 人台、整身穿搭拆解、品牌搜尋加速；第二輪：我的衣櫃 3D 試穿間、全站動態效果、全站收藏、兩支新影片）

2026-12-02 3D 重做：真實男／女體型、人台頭與頭髮、平滑垂墜的衣服與實體細節（drape.js）、針織衫類型、照片貼圖改成布料紋理、32 張穿搭圖重新渲染。同步指令在 `docs/GPT-3D-REBUILD-PROMPT.md`。

2026-12-02 新增：51 個台灣常見品牌、「台灣買得到」書架、中文名搜尋、站內品牌簡介（data/brand-profiles.json）。同步指令在 `docs/GPT-TAIWAN-BRANDS-PROMPT.md`。

伺服器端的搜尋加速（要改 /api/search）另外寫在 `docs/SEARCH-SPEED-FOR-CODEX.md`，那份需要 Codex 改伺服器程式，和這份「只覆蓋前端」的交接分開。

---

## 交接指令（整段複製）

```text
你好，這是 LABEL ATLAS 網站的交接說明。另一個 AI（Claude）已經在 GitHub 上完成修改，請你先讀懂，再同步到這個 chatgpt.site 網站。

━━━━━━━━━━━━━━━━━━
一、兩個版本的關係
━━━━━━━━━━━━━━━━━━
- chatgpt.site 版（這裡）：有伺服器 API（/api/search、/api/glossary、/api/translate、/api/me、/api/library、/api/designer-profile、/api/collection）。
- GitHub 版：https://github.com/10969Ethan/label-atlas（main 分支），部署在 https://10969ethan.github.io/label-atlas/，純靜態。
- 前端程式是「雙模式」：只在網址是 github.io 時改用靜態資料。在 chatgpt.site 上仍會呼叫原本的 API，所以前端檔案可以直接覆蓋，不要修改任何 /api 路由與伺服器程式。
- 所有路徑都是相對路徑（例如 assets/...、../data/...），放在網站根目錄就能用。

━━━━━━━━━━━━━━━━━━
二、第一輪（如果這個網站還沒同步過，也一起套用）
━━━━━━━━━━━━━━━━━━
- designers.json：91 位設計師的人物誌（profile）、職涯經歷（profile.career）、聯名合作（profile.collabs）、本地人像與作品圖（assets/designers/）。
- designers/：設計師宇宙書庫（atlas.js、atlas.css、media.js、people.js、universe.js）。人物誌直接讀 designers.json，不呼叫 /api/designer-profile，這是刻意的。
- care/index.html：洗滌保養（洗標解讀、材質與皮革保養、去漬、洗衣步驟、晾曬熨燙收納、測驗），圖片在 assets/care/、清單在 data/care-images.json。
- index.html：導覽列加「設計師」「洗滌保養」；修正時光機的 function render() 覆蓋品牌研究頁 render() 的錯誤（已改名 tmRender）；辭典讀 data/glossary.json。

━━━━━━━━━━━━━━━━━━
三、第二輪（2026-12-01，這次的重點）
━━━━━━━━━━━━━━━━━━
A. 新頁面 closet/：我的衣櫃與 3D 試穿間（closet/index.html、closet.css、closet.js）
   - 上傳衣服照片 → 抓主色；按「啟用 AI 辨識」後用 CLIP 在瀏覽器裡判斷類別、風格、材質（transformers.js 從 cdn.jsdelivr.net 載入，模型從 huggingface.co 下載約 150 MB，之後快取）→ 依 data/brands.json 推薦相近品牌，卡片連到 ../?q=品牌名（在 chatgpt.site 會走 /api/search，正常）。
   - 身高體重估算身形、合身／標準／寬鬆偏好、推薦尺寸（綠色標「推薦」）。
   - 可以貼上商品頁的尺寸表（自動判斷一圈或平量、支援腰圍拉伸）。
   - 試穿／比較分頁：和衣櫃裡已有的衣服比較差幾公分；3D／2D 切換、旋轉箭頭。
   - 3D 用 assets/vendor/three-bundle.min.js（three.js r187，MIT）與 assets/fit/fit3d.js；辨識在 assets/fit/vision.js。
   - 衣櫃、身形、尺寸表存在 localStorage（la-closet-v1），不需要伺服器。
B. 全站動態效果 assets/motion/（motion.css、motion.js）
   - 捲動淡入、標題遮罩、圖片展開、頂部進度線、游標跟隨、跨頁轉場（View Transitions）；系統開「減少動態」時關閉。
   - 首頁新增「向下捲動以旋轉」區塊（#fitting-room，在 #about 前面），3D 襯衫外套隨捲動旋轉，連到 closet/。
C. 全站收藏 assets/collect/（collect.css、collect.js）
   - 每頁右下角「收藏」按鈕打開收藏面板（依類型篩選、移除、匯出／匯入）；首頁頂部「我的收藏」改成打開同一個面板。
   - 收藏按鈕：首頁服裝史（時間軸導覽與全部一覽）、設計師人物誌與書庫導覽、洗滌保養章節標題、衣櫃推薦品牌。
   - 品牌仍使用原本的 saved 陣列與 localStorage['label-atlas']：在首頁會優先讀頁面上的 saved（chatgpt.site 登入時來自帳號），透過原本的 persist() 寫回，所以登入帳號的品牌收藏照常同步。設計師、服裝史、保養存在 localStorage['la-collection-v1']（只在這台裝置）。
D. 影片
   - 首頁時光機開頭換成 assets/time-machine/fashion-history-journey.mp4（約 1 分 45 秒，有聲音）：完整畫面不裁切，周圍有環境光、旋轉光框、光束與光點動態，右下角「開啟聲音」。舊的 warp.mp4 已不再使用，可以留著或刪除。
   - 設計師頁標題下方換成 assets/designers-universe/universe-journey-loop.mp4（封面 universe-journey-loop.jpg）。
E. index.html、care/index.html、designers/index.html 都多載入了 assets/motion 與 assets/collect 的 css／js；導覽列加「我的衣櫃」。
F. data/brands.json：123 個品牌的地區與風格標籤，給衣櫃推薦用（由 index.html 的 libraryBooks 產生）。

━━━━━━━━━━━━━━━━━━
三之二、第三輪（2026-12-01 下午）
━━━━━━━━━━━━━━━━━━
G. 3D 人台改成真人比例（assets/fit/）
   - 新增 sdf-body.js（用距離場雕出人體與衣服）、mesh-jobs.js、mesh-worker.js（在 Web Worker 裡產生網格，頁面不會卡）。fit3d.js 的 createFitViewer 改用它們，原本的 API（setBody、setGarment、setCompare、setMode…）不變，另外新增 setLayers()（上衣＋褲子整套穿）。
   - 人台依身高、胸腰臀、肩寬、腿長、手臂長生成；身高 178 就真的是 178 的比例。男女體型不同（setBody 可帶 sex: 'm' | 'f'）。
   - 褲子有褲襠、褲頭、直落的褲管與褲長堆積；上衣有肩線、落肩、下垂的袖子和下襬皺褶。
   - 第三輪補充：人台改用 MakeHuman 真人基礎模型（CC0，assets/fit/human/base-mesh.bin／.json，約 290 KB），human.js 依量身數字調整比例；預設腿長改成接近台灣人的比例（褲長約身高 43.8%）。
   - mesh-worker.js 是 ES module worker（new Worker(url, {type:'module'})），伺服器要用 JavaScript 的 MIME 類型提供 .js 檔（一般預設就是）。
H. 整身穿搭拆解（closet/）
   - vision.js 新增 segmentOutfit / readOutfit：先用 SegFormer 服裝分割模型（Xenova/segformer_b2_clothes，約 30 MB，同樣從 huggingface.co 下載並快取）把照片拆成上身、下身、洋裝、鞋子、包包、帽子、圍巾，再逐件用 CLIP 判斷類別、顏色、材質。
   - 衣櫃頁：整身照會顯示「穿搭拆解」，每件可改類別、顏色、尺寸、品牌，勾選後整套存進衣櫃（localStorage la-closet-v1 多了 outfits 陣列）；試穿間多了「一起穿」，可以把褲子和上衣一起穿到 3D 人台上。
H2. 穿搭建議（closet/、assets/fit/styling.js）
   - 上傳衣服或整身照後，在相似品牌下方多了「怎麼搭、可以試試什麼風格」：好搭的顏色、三個風格方向（最順手／跨一步／大膽試試，從 8 種風格中依相似度挑選）、每個方向的搭配公式、代表色、可以逛的牌子，以及「往這個風格推薦品牌」按鈕。衣櫃總覽也會顯示「下一步可以試試」。
   - 衣服改成依真人模型每一層的實際輪廓製作，寬鬆的布料從胸口直直垂下。
I. 品牌搜尋加速（index.html，前端部分）
   - 研究結果存在瀏覽器 localStorage['la-research-cache-v1']（7 天、最多 24 筆），讀過的品牌再開是瞬間；「更新資料」按鈕仍會強制重抓。
   - 滑鼠停在書封 0.22 秒就先開始查（每次瀏覽最多預抓 8 本），點下去時多半已經查到一半；同一個品牌同時只會發一個請求。
   - 書打開時立刻開始查（原本會先等翻頁動畫 0.7 秒），有站內人物誌的品牌會先顯示人物誌摘要。
   - 只動前端；/api/search 本身的速度要改伺服器，見 docs/SEARCH-SPEED-FOR-CODEX.md。

━━━━━━━━━━━━━━━━━━
四、請你做的事
━━━━━━━━━━━━━━━━━━
1. 從 GitHub repo 取得最新檔案，覆蓋到這個網站（路徑保持不變）：
   - 檔案：index.html、designers.json
   - 資料夾：designers/、care/、closet/、data/、assets/designers/、assets/care/、assets/time-machine/、assets/designers-universe/、assets/brand-logo/、assets/motion/、assets/fit/、assets/vendor/、assets/collect/
   - 不需要：tools/、.github/、docs/、README.md。
   最快的方法是在網站根目錄執行：
   curl -fsSL https://raw.githubusercontent.com/10969Ethan/label-atlas/main/tools/sync-to-chatgpt-site.sh | bash -s -- .
2. 不要改寫 Claude 寫好的內容與程式，不要改 /api。只有下面的檢查失敗時才修正，並說明改了哪裡。
3. 如果這個網站有 Content-Security-Policy，衣櫃的 AI 辨識需要允許 cdn.jsdelivr.net（script）、huggingface.co 與 cdn-lfs.huggingface.co（connect），以及 'wasm-unsafe-eval'。沒有 CSP 就不用管。

━━━━━━━━━━━━━━━━━━
五、完成後逐項檢查並回報
━━━━━━━━━━━━━━━━━━
1. 導覽列有「設計師」「洗滌保養」「我的衣櫃」，點了都能打開。
2. 首頁往下捲到「主理人與作品」前，3D 襯衫外套會隨捲動旋轉；標題與圖片捲動時會淡入。
3. 首頁時光機開頭的新影片完整顯示（沒有被裁切），周圍有光的動態，「開啟聲音」可以出聲。
4. /designers/ 標題下方是新的宇宙影片；/designers/#designer/raf-simons 看得到人物誌、職涯經歷、聯名與合作。
5. /closet/：按「用範例衣服試試看」會出現顏色、風格和推薦品牌；「3D 試穿間」看得到人台、尺寸按鈕與合身報告；按「啟用 AI 辨識」能下載模型並判斷出「襯衫」。
6. 收藏：在服裝史、設計師人物誌、洗滌保養按「收藏」，右下角數字會增加，打開面板看得到；首頁頂部「我的收藏」打開的是同一個面板。登入狀態下收藏品牌，重新整理後仍在。
7. 首頁搜尋 Nike 仍使用 /api/search，研究書能正常打開。
8. /care/ 洗標、材質搜尋「羊毛」、測驗都正常。
9. 手機寬度（390px）版面正常，右下角收藏按鈕不擋住主要內容。
10. Console 沒有新的紅色錯誤（外部圖片載入失敗的警告可以忽略）。
請回報每一項是「通過」或「失敗＋錯誤訊息」。
```

---

## Grok 影片提示詞（貼到 grok.com 的 Imagine）

建議設定：影片、16:9、6–8 秒。生成後下載，交給 GPT 時一併附上。

**1. 洗滌保養開場 → 存成 `assets/care/care-intro.mp4`**

```text
Calm editorial close-up in soft natural daylight. A hand turns a cream knit sweater inside out and reads the small fabric care label, then gently lays the sweater flat on a white towel to dry. Muted palette of cream, oatmeal and deep forest green, slow gentle camera push-in, shallow depth of field, minimal and quiet, no text, no logos, no faces.
```

**2. 時光機轉場（已改用 `assets/time-machine/fashion-history-journey.mp4`，這段提示詞保留參考）**

```text
A vintage dressmaker's mannequin in a dark studio. Streaks of warm light rush past like time travel as the garment on the mannequin transforms through eras: an 1850s crinoline gown, a 1920s drop-waist dress, a 1947 cinched-waist full skirt, and a 1980s sculptural black asymmetrical piece. Cinematic, deep navy and warm gold, smooth continuous motion, no text, no logos, no real people.
```

**3. 設計師宇宙（可選，之後可用在設計師頁開場）**

```text
Floating cloth-bound books drift slowly in a starry deep-space scene around a ringed planet, each book softly glowing as the camera glides between them. Editorial, calm, dark navy with warm brass light, no text, no logos.
```

注意：提示詞刻意避免真實人物、品牌標誌與特定設計師的作品。

## 第四輪

前端加入 analysis-worker.js，SegFormer 與 CLIP 在 Worker 執行，支援 WebGPU 初始化及 WASM 回退。CLIP 文字分批編碼，超過 45 秒提供重新辨識。重新選照片會取消舊工作。衣物分割成功後以遮罩內像素取色，初步顏色採中央偏下區域。錯誤會顯示於畫面與 console。

新增 data/style-looks.json 與 assets/looks/，共八方向、32 張 Pexels 照片。各卡片顯示攝影者、原頁與授權連結，提供搭配建議、品牌入口和 type=look 收藏。照片為風格參考，建議購買品牌並非照片中的品牌鑑定。品牌研究書會顯示相符穿搭。

保留拍照分析入口。3D 新增 garment-details.js、領片、門襟鈕扣、袖口與口袋等結構，支援前面照片投影、基本配搭開關。通用尺寸為示意參考，正式商品尺寸應由使用者提供。

同步清單已加入 assets/looks。部署需要提供 .webp image/webp、.js text/javascript、.bin application/octet-stream，並包含 analysis-worker.js 與 garment-details.js。Worker 必須同源，模型下載需允許 Hugging Face、jsDelivr。維持 github.io 靜態與伺服器版本的雙模式。

檢查所有 classic script 的全域與區塊函式宣告，亦包含 GPT 自行增加的程式。此次掃描七段 script、108 個宣告，無重複；tmSearch 與 tmRender 使用獨立名稱。

驗證記錄
- 使用固定分割遮罩與 CLIP 測試上傳、白衣取色、穿搭摘要、放大、收藏、品牌跳轉，均通過。
- API 測試使用攔截回應，Nike query URL、Enter、衣櫃品牌連結均發出正確請求並開研究書。
- 真實 WASM 模型成功完成下載、初始化、分割與分類。合成白衣測試圖被判成針織且信心18%，識別準確度仍需真實照片評估。
- 178cm/70kg 男性與160cm/50kg 女性，六衣型正側背共36張測試截圖完成。另量測177cm M襯衫中心下襬75.42cm，HPS減72cm目標76.33cm，差0.91cm。
- 攝影來源逐張列於 data/style-looks.json。前側照片投影與服裝細節為視覺示意，無布料物理模擬。
- GPU硬體路徑、手機相機和各種人體姿態的穿模仍需實機補測。


## 第五輪：官方穿搭參考與服裝細分類（2026-12-02）

本節取代第四輪的 Pexels 縮圖說明。32 張縮圖全部換成自製 3D 人台 WebP（600×800），官方照片不下載、不轉存、不 hotlink。30 張卡片提供官方連結，2 張維持 LABEL ATLAS 示意（Ralph Lauren 網址回應異常，未收入資料）。來源查核於 2026-12-01，詳見 LOOK-SOURCES.md；查核日期不是系列上市日期。

實際共用元件是 assets/looks/lookbook.js 的 directionLooks / brandLooks / showLook；首頁 index.html 與 closet/closet.js 原本已呼叫此元件，因此未增加第二套 renderBrandLooks。品牌書優先精確匹配 source.brand；原有 items、palette、occasion、brands 保留，新增 pieces、why、note、source、render。官方縮圖點擊另開官方頁面；搭配詳情保留 type=look 收藏與品牌搜尋入口。卡片可能連向整季系列，已明示並非官方照片逐件復刻。

同步現有 tools/sync-to-chatgpt-site.sh 即會包含 data、closet、assets/fit、assets/looks 的全部更動，清單不需再擴充。請勿修改 /api。

新增 assets/looks/private-inspiration.js 與衣櫃私人截圖區，僅使用 IndexedDB。不能把這些圖片加入 account/collection API、同步或 JSON 匯出。失效回報寫 localStorage la.lookLinkReports，頁面明示不自動上傳。

vision.js 新增背心、無袖內搭、長袖內搭、開襟衫、西裝褲、牛仔褲、亞麻褲、卡其褲、工裝褲、運動長褲，保留原有 knit ID（文字改「針織衫」）。分類提示、分割後允許分類、手動選項、穿搭方向、互補單品及儲存的 category 都已接通。3D type 映射為相近既有版型，畫面保留細分類名稱並標明通用示意；材質不能僅憑照片確證。

部署後驗收：
1. 衣櫃的每個方向有兩張本機 3D 縮圖，官方來源標籤、品牌與網站可見。
2. 官方卡片及「看官方穿搭」均新分頁開啟，rel="noopener noreferrer"。
3. 詳情顯示單品、與目前衣服的關係、品牌連結、來源與查核日期，收藏 type=look 正常。
4. 品牌書以來源品牌精確匹配優先，沒有來源時維持原有相近品牌參考。
5. 回報失效網址後只更新 localStorage；私人截圖重整後仍在 IndexedDB，刪除可用，沒有圖片上傳。
6. 手動類別與照片辨識候選包含新衣型；存入衣櫃及重開保留分類。
7. 維持 tmSearch/tmRender 的獨立命名。前端雙模式與 /api 不變。
8. 執行 node tools/check-look-links.mjs，429/403 要人工確認，不能當作一定不存在。

本機驗證（Chrome / Playwright）：32 筆資料、每方向四筆及品牌名稱一致；官方新分頁連結、type=look 收藏、失效回報、私人圖片重整後保存與刪除、來源品牌優先、390px 無水平溢位均通過。上傳私人圖片沒有 POST。新增分類手動切換、開襟衫儲存／重整保留通過，pageerror 為零。AI 使用固定分割／CLIP 測試資料驗證流程，不代表真實照片細分類準確率已驗證。未新增或修改 /api。

---

## 2026-12-02 更新：品牌擴充、價格帶、吊牌辨識、手機拍照閃退、3D 照片貼圖、動態體驗

**請把以下內容整段交給 GPT / Codex，套用到 chatgpt.site 版本。** GitHub 版的檔案就是最新實作，可直接複製。

### 1. 需要同步的檔案（直接覆蓋）
- `assets/fit/tag-reader.js`（新）：吊牌／洗標 OCR（tesseract.js，英文＋繁中）與解析：品牌、尺寸（S–XXL、170/92A 號型、W30 L32、歐規、韓規 90–110、日本号）、材質百分比、貨號、產地；`judgeTag()` 會和使用者身形比對（偏小／合身／偏大）。
- `assets/fit/fit3d.js`、`assets/fit/drape.js`：3D 照片貼圖改成「正面投影印花」——照片去背、裁掉袖子後印在前胸，保留照片比例；袖子用照片平均色；條紋／格紋等重複花紋背面也會印。也加上 `maxDpr` 與觸控螢幕可直向捲動（`touch-action: pan-y`）。
- `assets/fit/vision.js`、`assets/fit/analysis-worker.js`：手機（或記憶體 ≤4 GB）只用 WASM、不用 WebGPU；分割模型用完先釋放再載入 CLIP。新增 `PRICE_TIERS`、`withinBudget()`，`recommendBrands()` 支援 `kind`（hype / fast / outdoor / select / designer…）與 `budget`。
- `assets/fit/styling.js`：`directionBrands()` 支援 `budget`。
- `closet/index.html`、`closet/closet.js`、`closet/closet.css`：拍吊牌按鈕與結果面板、品牌類型與預算篩選、推薦卡片顯示價格帶、照片先縮到 1280 px 再處理、3D 檢視器延遲建立（手機上 hero 模型離開畫面就釋放）、AI 辨識時暫停 3D 繪製。
- `assets/motion/motion.js`、`assets/motion/motion.css`：淡入與換頁動畫時間維持原樣；已在畫面上的內容不再重新淡入（修掉拖風格滑桿時卡片閃爍）、跳到錨點時上方內容立即顯示、Chrome 預先載入站內連結、手機上 `rotate-show` 縮短捲動距離。
- `data/brands.json`（279 個品牌，含 `price` 1–5）、`data/brand-prices.json`、`data/brand-profiles.json`（新增 105 個品牌簡介）。
- `index.html`：`libraryBooks` 新增 105 個品牌；新書架「潮牌」「快時尚」「設計師品牌」（原「戶外與機能」改名「機能與戶外」）；既有品牌加上新分類；書封下方顯示價格帶；書庫「預算」篩選；靜態品牌簡介在沒有台灣通路資料時不再顯示 undefined。

### 2. 價格帶定義（一般單品，例如一件 T 恤／襯衫的台灣售價，參考用）
1 平價：NT$1,000 以下 ・ 2 中價：NT$1,000–3,000 ・ 3 中高價：NT$3,000–8,000 ・ 4 高價：NT$8,000–20,000 ・ 5 精品：NT$20,000 以上

### 3. chatgpt.site 專屬：線上抓尺寸表 API（GitHub Pages 做不到，請在伺服器實作）
前端在非 github.io 網域會呼叫：
```
GET /api/size-chart?brand=UNIQLO&code=465185&size=M&category=tee
```
請回傳（任一形式即可，找不到回 404）：
```json
{ "table": "S M L\n胸寬 50 53 56\n衣長 66 69 72", "source": "UNIQLO 官方商品頁", "url": "https://..." }
```
或 `{ "sizes": { "M": { "chest": 53, "length": 69, "shoulder": 47, "sleeve": 20 } }, "source": "..." }`。
`table` 會交給既有的 `parseSizeChart()` 解析（可含一圈或平量）。實作建議：用既有的品牌搜尋服務搜尋「品牌 + 貨號 + 尺寸表」，抓官方商品頁的尺寸表格轉成純文字；結果快取 7 天；只回傳官方或大型通路的資料並附來源網址。

## 2026-12-04 第二批：手機辨識、標題列搜尋紀錄、時光機 HUD
完整同步指令見 `docs/GPT-MOBILE-HUD-1204-PROMPT.md`。重點：
- 手機辨識：
  - 新增 `assets/fit/analysis-core.js`，worker 與主執行緒共用。
  - CLIP 標籤向量快取在 Cache Storage；WASM 單執行緒。
  - 看門狗（120／150 秒無回應就終止）。
  - 自動改用主執行緒或精簡模式重試；失敗時保留顏色，改手動選類別。
- 首頁：
  - 拿掉 The Reading List 和三欄流程說明。
  - 搜尋紀錄移到標題列下方的 `#search-trail`。
- 時光機影片：
  - `.chrono-hud`（年代讀數、時間碼、掃描線、錯位閃爍）。
  - `.tm-timeline` 章節時間軸，點了就跳。
  - 捲動進場的全息傾斜展開。

## 2026-12-05：照片做成 3D 衣服、手機版面、補同步
完整指令：`docs/GPT-SYNC-1205-PROMPT.md`（含上次漏掉的衣櫃 hero 長褲與 3D 長褲引擎）。
