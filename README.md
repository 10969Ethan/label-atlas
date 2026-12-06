# LABEL ATLAS

品牌故事、服裝歷史與設計探索。原本以 ChatGPT 製作於 chatgpt.site，已搬到 GitHub Pages。

- 網站：https://10969ethan.github.io/label-atlas/
- **AI 衣櫃（拍照辨識服裝、找相似品牌、3D 試穿）：https://10969ethan.github.io/label-atlas/closet/**
- 時光機：https://10969ethan.github.io/label-atlas/#time-machine
- 設計師宇宙書庫：https://10969ethan.github.io/label-atlas/designers/

推送到 `main` 後，GitHub Actions 會自動部署（約 20 秒）。

## 結構
- `index.html`：主站（品牌書庫、星區、服裝歷史、3D 時光機）
- `designers/`：設計師宇宙書庫
- `designers.json`：設計師資料
- `assets/`：品牌標誌與圖片
- `time-machine/index.html`：時光機獨立預覽版（輪廓示意圖，無外部圖片）

## 頁面
- `/`：首頁（品牌圖書館、時光機、服裝歷史、小辭典）
- `/designers/`：設計師宇宙書庫，91 位設計師的人物誌、職涯經歷與聯名合作
- `/closet/`：我的衣櫃與 3D 試穿間（拍吊牌／洗標讀品牌、尺寸、號型與材質並判斷合不合身；推薦品牌可依類型與預算篩選；上傳單件或整身穿搭照→瀏覽器內服裝分割＋CLIP 逐件辨識→推薦相似品牌；整套存進衣櫃；身形與尺寸紀錄；依身高與量身數字生成的真人比例 3D 人台，上衣＋褲子一起試穿、比較 S–XL）
- `/care/`：洗滌保養（洗標解讀、材質保養、去漬速查、洗衣步驟、晾曬熨燙收納、課堂測驗）
- 交給 GPT 同步到 chatgpt.site：見 `docs/HANDOFF-FOR-GPT.md`；12/07 AI 衣櫃更新（辨識、修補、品牌檢索評估）貼 `docs/GPT-SYNC-1207-PROMPT.md`；2026-12-02 這次更新可直接貼 `docs/PROMPT-FOR-GPT-2026-12-02.md`（含 Grok 影片提示詞）

## 靜態版（GitHub Pages）
GitHub Pages 沒有伺服器，所以這個版本所有資料都存在 repo 裡，不呼叫任何 API：
- **設計師人物誌**：91 位設計師的完整人物誌都在 `designers.json` 的 `profile` 欄位（原始稿在 `tools/profiles/*.json`，改完執行 `python3 tools/merge_profiles.py` 合併）。
- **人像與作品圖**：存在 `assets/designers/<id>/`，來自維基共享資源，附作者與授權。由 GitHub Actions「Fetch designer media」（`tools/fetch_media.py`）下載；新增設計師後到 Actions 手動執行它即可補圖。不合適的圖片記在 `rejectedPortraits`／`rejectedWorks`，之後不會再被抓回來。
- **服裝小辭典**：首頁內建 12 條 + `data/glossary.json` 的詞條，查不到時提供相近詞與維基百科連結。
- **品牌研究書**：有對應設計師的品牌（如 COMME des GARÇONS、Yohji Yamamoto、Maison Margiela）會顯示站內人物誌內容；其他品牌需要 chatgpt.site 版的線上搜尋。
- **時光機人物照片**：改讀 `designers.json`，不再即時查維基百科。
- 收藏與筆記存在瀏覽器 localStorage；登入、線上翻譯在靜態版停用。

同一份 `index.html` 也能放回 chatgpt.site：程式只在網址是 `github.io` 時切換成靜態模式，在 chatgpt.site 上仍會使用原本的 API。

## 新增服裝歷史節點（給 GPT / Claude 修改時參考）
「穿越服裝史」的畫面（時間軸導覽、全部一覽、放大檢視）會自動讀取資料，新增內容時只要在 `index.html` 的資料陣列加一筆，不用改版面程式：
- 全球精選／歐洲／美洲：`fashionHistory`、`regionalArchive.europe`、`regionalArchive.america`
- 日本：`japaneseHistory`；亞洲其他：`regionalArchive.asia`
- 每筆欄位：`year`、`era`、`category`、`title`（用「：」分隔短標與副標）、`en`、`intro`、`detail`、`piece`、`url`、`source`，有圖片再加 `image`、`imageTitle`、`imageDate`、`credit`、`imageSource`
- 年代分組（1800 年以前、19 世紀…）依 `year` 開頭的數字自動判斷
- 版面樣式集中在 `<style id="archive-v2">`

## 動態效果與試穿間
- `assets/motion/`：全站共用動態層（捲動淡入、標題遮罩、圖片展開、捲動進度線、游標、跨頁轉場）。`prefers-reduced-motion` 時全部關閉。首頁的「向下捲動以旋轉」區塊（`#fitting-room`）也在這裡驅動。
- `assets/fit/human.js` + `assets/fit/human/base-mesh.*`：3D 人台是 MakeHuman 的真人基礎模型（CC0），由 `tools/build-human-base.py` 轉成精簡格式；載入後依身高、胸腰臀、肩寬、腿長、手臂長逐段調整比例並擺成自然站姿，男女胸型不同。被衣服蓋住又穿出布料的皮膚會自動收進衣服裡。
- `assets/fit/sdf-body.js`：用距離場（SDF）雕出人體（軀幹斷面表、手臂、腿、頭、手腳）與衣服（上衣：肩線、落肩、下垂袖、下襬皺褶；褲子：褲襠、褲頭、直落褲管、褲長堆積），再用 surface nets 產生網格。`mesh-worker.js`／`mesh-jobs.js` 在 Web Worker 裡建網格。
- `assets/fit/fit3d.js`：3D 檢視器（`setBody` 可帶 `sex`、`setGarment`、`setLayers` 整套穿、`setCompare`、熱圖），以及鬆份計算、也包含身高體重估算身形（`estimateBody`）、尺寸推薦（`recommendSize`，合身／標準／寬鬆，會辨識寬鬆版型設計）、貼上尺寸表解析（`parseSizeChart`，自動判斷一圈或平量、支援腰圍拉伸）。是示意，不是布料模擬。
- `assets/fit/vision.js`：照片主色（k-means）＋ zero-shot 服裝辨識。電腦用 **Marqo-FashionSigLIP**（以時尚商品資料微調的 SigLIP ViT-B/16；Marqo 公布的類別檢索 MRR 0.81，FashionCLIP 2.0 為 0.74），手機或載入失敗時改用 CLIP ViT-B/32。照片與左右翻轉各讀一次取平均（test-time augmentation）。整身照先用 SegFormer 服裝分割（Xenova/segformer_b2_clothes，約 30 MB）拆成上身／下身／鞋／包，去掉零碎雜點，再逐件辨識（transformers.js，模型在使用者瀏覽器下載與執行；電腦第一次合計約 260 MB，手機約 120 MB，之後走瀏覽器快取）。
- `assets/fit/inpaint.js`：補回衣服被遮住的部分。分割時把「在衣服輪廓內、被手臂／頭髮／包包／圍巾蓋住」的像素標成缺口，電腦用 **MI-GAN**（Picsart AI Research，ICCV 2023，MIT；`migan_pipeline_v2.onnx` 約 28 MB，onnxruntime-web 在瀏覽器執行，存在 Cache Storage）修補，手機或 AI 失敗時用圖塊修補（exemplar inpainting：從同一件衣服複製最相近的小塊，條紋與織紋能接續）。`fit3d.js` 的 `photoGarment()` 也會把舊照片裡被挖空的純白洞與輪廓缺口修補後再貼到 3D，背景改用 pull-push 平滑延伸，3D 上不再出現空白破洞。
- 品牌搜尋：結果快取在 localStorage（`la-research-cache-v1`，7 天），滑鼠停在書封就預抓；伺服器端加速見 `docs/SEARCH-SPEED-FOR-CODEX.md`。
- `assets/vendor/three-bundle.min.js`：three.js r187 + OrbitControls（MIT）。
- `data/brands.json`：推薦用的品牌標籤，由 `python3 tools/extract_brands.py` 從 `index.html` 的 `libraryBooks` 產生；新增品牌後重跑。
- 衣櫃、身形與尺寸表都只存在瀏覽器 localStorage，可在頁面上匯出／匯入 JSON。

## 以照片找品牌：檢索排序與評估（Recall@k、nDCG）
「從照片找品牌」是檢索排序問題：一張照片是一次查詢，系統把 `data/brands.json` 的所有品牌排成一個名單。
- **排序分數**（`recommendBrands`）：風格分數（照片的風格分布 × 品牌風格標籤）與**影像相似度**（照片向量和每個品牌文字向量「clothing by 品牌」的 cosine，`brandSimilarity`）各自轉成 z 分數後加權：`(1 − w)·z(風格) + w·z(影像)`，FashionSigLIP 的 w = 0.4，CLIP 為 0.25。影像相似度特別高的品牌在推薦卡片上標「外觀相似」。
- **評估指標**（`assets/fit/retrieval-metrics.js`）：每件「填了品牌、且品牌在書庫裡」的衣服是一筆有標準答案的查詢。
  - Recall@k：正確品牌進入前 k 名的比例（k = 1、5、10）。
  - nDCG@k：依名次折扣的分數；正確品牌 2 分，同主風格且價格帶差一級內的替代品牌 1 分。
  - MRR：正確品牌名次倒數的平均；另附 95% bootstrap 信賴區間與隨機排序基準（Recall@k = k / N）。
- **在網站上看**：`/closet/` →「我的衣櫃」底下的「品牌推薦有多準？」，會比較「風格分數」與「風格＋影像相似」。
- **在電腦上重算**：從同一個面板「匯出評估資料」，再執行
  ```sh
  node tools/eval-brand-retrieval.mjs label-atlas-brand-eval-YYYY-MM-DD.json          # 指標表
  node tools/eval-brand-retrieval.mjs label-atlas-brand-eval-YYYY-MM-DD.json --sweep  # 試不同的影像權重 w
  ```
  用同一批資料挑 w 再報告同一批的分數會偏樂觀：挑權重與報告請用不同批衣服。
- `node tools/test-fit-ai.mjs`：指標與修補的單元測試。

## 品牌分類與價格帶
- 書架分類：前衛、街頭運動、日常、精品、機能與戶外、潮牌（`hype`）、快時尚（`fast`）、設計師品牌（`designer`）、選品店（`select`）、台灣買得到。既有品牌的額外分類寫在 `index.html` 的 `Object.entries({...}).forEach` 那一行。
- 價格帶：`data/brand-prices.json`（1 平價 < NT$1,000、2 中價 1,000–3,000、3 中高價 3,000–8,000、4 高價 8,000–20,000、5 精品 > 20,000，指一般單品的台灣售價，參考用）。新增品牌時一併加上，再跑 `python3 tools/extract_brands.py`。
- `assets/fit/tag-reader.js`：吊牌 OCR（tesseract.js，在瀏覽器執行）與解析；chatgpt.site 版可實作 `/api/size-chart`（見 `docs/HANDOFF-FOR-GPT.md`）自動抓官方尺寸表。

## 收藏
- `assets/collect/`：全站收藏。右下角「收藏」按鈕打開收藏面板（可依類型篩選、移除、匯出／匯入），首頁頂部「我的收藏」也會打開同一個面板。
- 品牌仍存在原本的 `localStorage['label-atlas']`（品牌名稱陣列），舊收藏不受影響；設計師、服裝史、洗滌保養等存在 `la-collection-v1`。
- 收藏按鈕：首頁服裝史（時間軸導覽與全部一覽）、設計師人物誌與書庫導覽、洗滌保養各章節標題、衣櫃頁推薦品牌卡片；其他頁面可用 `LACollect.button({id, type, title, sub, url, image})` 加上。

## 官方穿搭參考與連結維護

穿搭卡片的縮圖是 LABEL ATLAS 自製 3D 人台示意，不下載、轉存或 hotlink 官方照片。點圖到官方網站看真人穿搭，點「搭配詳情」查看單品、建議、來源、查核日期與收藏。整季 lookbook 連結不是對該套提案的逐件商品認證。

- 來源與選用原因：[穿搭來源表](docs/LOOK-SOURCES.md)。資料位於 `data/style-looks.json`。
- Node.js 20 以上，在專案根目錄執行：

```sh
node tools/check-look-links.mjs
node tools/check-look-links.mjs --json > look-link-report.json
```

工具以 GET 檢查去重後的官方／嵌入網址，列出轉址鏈、最終 HTTP 狀態及連線失敗。404/410 記為 broken；403/429 等記為 non-200，不直接判定失效。失敗時 exit code 1；有轉址但最終 200 時 exit code 0。HTTP 200 不保證內容仍是穿搭頁，更新資料前仍須人工開啟查核，不可自動填入新的 checked 日期。

「回報連結失效」只將 URL、lookId、reportedAt 寫到此瀏覽器的 `la.lookLinkReports` localStorage，沒有上傳服務。維護時可由瀏覽器開發者工具匯出此鍵的 JSON。

「我的私人穿搭靈感」使用 IndexedDB `label-atlas-private-inspiration`，不上傳、不放入收藏同步、也不匯出到衣櫃 JSON。清除網站資料會移除截圖。

服裝細分類包含背心、無袖／長袖內搭、襯衫、針織衫、開襟衫，以及西裝褲、牛仔褲、亞麻褲、卡其褲、工裝褲與運動長褲。照片推測材質須由使用者依洗標確認；3D 對應相近通用版型，並非每個細分類的精確建模。
