# 給 GPT／Codex 的指令：同步 12/04 第二批（手機辨識、首頁搜尋紀錄、時光機 HUD）

把下面 ```text 裡的整段複製給 chatgpt.site 版 LABEL ATLAS 的 GPT／Codex。

---

```text
你好，請把 GitHub 版 LABEL ATLAS 在 2026-12-04 第二批的修改同步到這個 chatgpt.site 網站。GitHub 版（Claude）已經做完也測過，請照著同步就好。不要重新設計，也不要動 /api 伺服器程式。

Repo：https://github.com/10969Ethan/label-atlas（main）
Commit 標題：「Mobile photo analysis that finishes, header search trail, chrono HUD for the time-machine film」

一、手機上傳照片／拍照辨識失敗的修正
1. 新檔 assets/fit/analysis-core.js：辨識流程（分割 → CLIP）抽出來。worker 和頁面本身都可以跑同一份。
2. assets/fit/analysis-worker.js 改成很薄的一層：
   - 每 5 秒回報 {beat:1} 心跳。
   - 未處理的 promise 錯誤也會回報給頁面。
   - 如果 worker 裡沒有 2D OffscreenCanvas（iOS 16.4 以前），回傳 {error:'NO_OFFSCREEN'}，頁面改在主執行緒跑。
3. assets/fit/vision.js：
   - CLIP 標籤向量（文字 embedding）算一次後存進 Cache Storage（'label-atlas-clip-v1'，key 是 prompt 清單的雜湊）。之後只載入影像模型，少下載一個文字模型，也省掉手機上最慢的步驟。
   - 先算文字向量、釋放文字模型，再載入影像模型，兩個模型不會同時佔記憶體。
   - 手機（lowMemory）每個標籤只用第一個 prompt。
   - ONNX WASM 強制單執行緒（numThreads=1、proxy=false），因為 GitHub Pages 沒有 COOP/COEP。
   - 分割輸入在手機縮到 512 px。
   - makeCanvas()：有 OffscreenCanvas 就用它，沒有就用 <canvas>。FileReaderSync 改成 FileReader，主執行緒也能跑。
4. closet/closet.js 的 runAI() 改成 analyzeOnce()：
   - 看門狗：沒有任何訊息超過 120 秒（手機 150 秒）就終止 worker，當作失敗。手機被系統殺掉 worker 時，畫面不會一直卡在「分析中」。
   - Worker 開不起來（舊 iPhone 不支援 module worker）→ 自動改在頁面跑。
   - 整套拆解失敗 → 自動用精簡模式（單件、lowMem）重試一次。
   - 全部失敗時，顏色照樣顯示，說明原因（網路、記憶體、逾時），並請使用者在下方點類別，或按「重試辨識」。
   我們在本機用假模型和 iPhone 13 模擬測過四種情況：正常、沒有 Worker、沒有 OffscreenCanvas、模型下載失敗。

二、首頁
1. 拿掉「The Reading List」（UNIQLO／Nike／adidas 三張卡）和下方 DISCOVER／UNDERSTAND／FIND 三欄。
2. 搜尋紀錄移到標題列下方：<nav id="search-trail" class="search-trail">。
   - 編號小卡可以點來重新翻開、按「＋」收藏，右邊有「清除」。
   - 沒有紀錄時整列隱藏。
   - 手機上是一行橫向捲動。
   - hero 裡原本的「RECENT SEARCHES」區塊移除；#recent-list、#clear-recent 這兩個 id 搬到新的這一列，舊程式不用改。
3. openResearchBook() 一打開書就呼叫 updateRecent()，所以從書庫點書封也會留下紀錄。
4. renderAccount() 不再寫入已刪除的 .local-note；那句說明改放在「清除」按鈕的 title。

三、時光機影片（#tm-cinema）改成「時空通訊」介面
1. 新增 .chrono-hud 疊在影片上：
   - 四角準星框、掃描線、LIVE 紅點、即時時間碼 T+mm:ss.s。
   - 左下角年代讀數：章節代號、年份、地點、座標。
   - 換章節時年份數字會亂跳再定格，並出現 RGB 錯位閃爍。
   - 經過時空隧道的片段，讀數會顯示 WARPING 和旋轉準星。
   - 注意：class 不能叫 .tm-hud，那個名字下方時光車已經用了。
2. 影片下方新增章節時間軸 .tm-timeline：
   - 9 個年代點：2026、c.100、1500s、1870s、1880s、1910s、1920s、1950s、NOW。
   - 進度條跟著影片走，點任何一個年代就跳過去。
   - 章節秒數是照影片內容對過的，在 index.html 的 CH 陣列。
3. 捲動進場：影片一開始是往後傾、只露出一條縫的全息面板，捲到畫面中間時展開攤平。桌機上滑鼠移動會有 3D 視差。
4. 手機：
   - 不做視差，也不顯示掃描線。
   - 時間軸只顯示目前的年代。
5. prefers-reduced-motion：全部靜態。
6. 原本的環境光、聲音按鈕照舊。
要同步的檔案：index.html 的 <style id="tm-cinema-fx"> 尾段、#tm-cinema 的 markup，以及 collect.js 前新增的那段 <script>。

四、同步檔案清單（直接覆蓋）
- assets/fit/analysis-core.js（新）
- assets/fit/analysis-worker.js
- assets/fit/vision.js
- closet/closet.js
- index.html（如果你們版本的 index.html 有站內專屬修改，請用上面第二、三點的說明手動合併）

五、同步後請檢查
- 手機（iPhone Safari、Android Chrome）在衣櫃頁選照片、拍照：
  - 第一次會下載模型，有進度。
  - 第二次開始明顯比較快，因為文字向量已經快取。
  - 失敗時會有明確的原因，不會一直卡在「分析中」。
- 首頁搜尋任何品牌後，標題下方出現紀錄列。
- 時光機影片：
  - 年份會跟著影片換。
  - 點時間軸會跳到該年代。
  - 影片跳轉需要伺服器支援 HTTP Range，請確認 mp4 回應有 Accept-Ranges: bytes。
```
