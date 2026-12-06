# 給 GPT／Codex：同步 12/07 的 AI 衣櫃更新

**用法**：從「---- 以下整段貼給 GPT ----」那行開始，把到檔案結尾的全部內容複製給管理 chatgpt.site 版 LABEL ATLAS 的 GPT／Codex。

---- 以下整段貼給 GPT ----

你好，請把 GitHub 版 LABEL ATLAS 12/07 的 AI 衣櫃更新同步到 chatgpt.site 版。

**來源**：https://github.com/10969Ethan/label-atlas 的 main 分支，commit `2901310`「AI closet: FashionSigLIP reader, occlusion inpainting, brand retrieval eval」。上一次同步的基準是 `1a17346`。
原始檔網址：`https://raw.githubusercontent.com/10969Ethan/label-atlas/2901310/<路徑>`

**這次改了什麼**
1. 辨識更準：電腦改用 Marqo-FashionSigLIP（時尚專用模型），手機或載入失敗時用原本的 CLIP；照片和左右翻轉各讀一次取平均；服裝分割後去掉零碎雜點。
2. 被手臂、頭髮、包包遮住的衣服部分，會先用 AI（MI-GAN，onnxruntime-web）修補再辨識、再做成 3D；手機改用圖塊修補。舊照片在 3D 上的空白破洞也會補起來。
3. 以照片找品牌改成「檢索排序」：風格分數＋照片與品牌的影像相似度；衣櫃頁新增「品牌推薦有多準？」面板，用 Recall@k、nDCG@k、MRR 評估。
4. 首頁「主理人」GitHub 區塊加了「AI 衣櫃」連結。

## 一、要換的檔案

沒有站內專屬修改的，直接用 GitHub 版**整個覆蓋**；有站內修改（/api、登入）的，用 `git diff 1a17346 2901310 -- <檔案>` 手動合併，不要蓋掉站內功能。不要改 /api 伺服器程式和 data/ 資料檔。

新增：
- `assets/fit/inpaint.js`
- `assets/fit/retrieval-metrics.js`
- `tools/eval-brand-retrieval.mjs`、`tools/test-fit-ai.mjs`、`tools/render/test-photos/tee-occluded.jpg`（工具，網站可不放）

修改：
- `assets/fit/vision.js`、`assets/fit/analysis-core.js`、`assets/fit/fit3d.js`
- `closet/closet.js`、`closet/closet.css`、`closet/index.html`
- `index.html`（只有主理人區塊多一個 `closet/` 連結和它的英日翻譯，請手動合併這兩處）
- `README.md`

## 二、要注意

- 新模型都從外部下載，請確認網站的 CSP（若有）允許：`https://cdn.jsdelivr.net`（transformers.js、onnxruntime-web）、`https://huggingface.co` 與其轉址的 `https://cdn-lfs*.huggingface.co`／`https://*.hf.co`（模型檔）。`connect-src`、`script-src` 都要。
- `analysis-core.js` 會用 `new URL('../../data/brands.json', import.meta.url)` 讀品牌清單，路徑和現在一樣就不用改。
- 衣櫃資料格式向下相容；新存的衣服多了 `vis`（前 40 個品牌的影像相似度）與 `vw`（權重）兩個欄位。

## 三、改完請檢查

1. 衣櫃頁上傳一張整身照：狀態列最後應出現「已用 AI 補回被手臂或包包遮住的部分（上身 x%）」（沒有被遮住就不會出現）。
2. 推薦品牌卡片上，影像特別相似的品牌會有「外觀相似」標籤。
3. 「我的衣櫃」底下有「品牌推薦有多準？」；填了品牌的衣服滿 3 件就會出現 Recall@1／5／10、nDCG@5／10、MRR 表格。
4. 主控台沒有紅字錯誤。
