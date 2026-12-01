# 給 Claude 的修改指令：照片風格分析、模特兒穿搭參考、3D 襯衫

把「指令」整段貼給 Claude，最好是能連到 GitHub repo 的 Claude Code。

---

## 指令（整段複製）

```text
你好，請修改我的網站 LABEL ATLAS。

━━━━━━━━━━━━━━━━━━
零、專案背景（先讀）
━━━━━━━━━━━━━━━━━━
- Repo：https://github.com/10969Ethan/label-atlas（main 分支）。push 到 main 會自動部署到 GitHub Pages：https://10969ethan.github.io/label-atlas/
- 還有一個 chatgpt.site 版：https://label-atlas.rainy-dog-6631.chatgpt.site/ ，它有伺服器 API（/api/search 等），前端用 tools/sync-to-chatgpt-site.sh 從 GitHub 覆蓋過去。前端是「雙模式」：只有網址是 github.io 時才改用靜態資料，所以請只改前端，不要依賴或修改 /api。
- 改完請直接合併到 main（不要留 PR 給我），最後更新 docs/HANDOFF-FOR-GPT.md（加一節「第四輪」），讓 GPT 能同步到 chatgpt.site。
- 相關檔案：
  - closet/index.html、closet/closet.js、closet/closet.css：我的衣櫃（上傳照片、AI 辨識、品牌推薦、穿搭建議、3D 試穿間、衣櫃）
  - assets/fit/vision.js：照片辨識。SegFormer 服裝分割（Xenova/segformer_b2_clothes）負責把照片拆成上身／下身／鞋…，CLIP 負責類別／風格／材質，都透過 transformers.js 在瀏覽器執行。
  - assets/fit/styling.js：8 種風格方向（DIRECTIONS）、好搭的顏色、搭配公式
  - assets/fit/human.js + assets/fit/human/base-mesh.*：MakeHuman CC0 真人人台，依量身數字變形
  - assets/fit/sdf-body.js：衣服用距離場建模（topSDF、bottomSDF、starTopTorso、starSeat），mesh-jobs.js、mesh-worker.js 在 Worker 裡產生網格
  - assets/fit/fit3d.js：3D 檢視器（createFitViewer）、尺寸表（SIZE_TEMPLATES）、合身分析
  - index.html：首頁與品牌圖書館（品牌研究書 openResearchBook、search）
- 測試方式：用 python3 -m http.server 開 repo 根目錄，再用 Playwright + Chrome 截圖。transformers.js 和 Hugging Face 模型在沙盒可能連不到，可以用 page.route 攔截 transformers.min.js，換成假的模組（回傳固定的分割遮罩與 CLIP 向量）來測整個 UI 流程。每一項改完都要截圖確認。

━━━━━━━━━━━━━━━━━━
一、首頁搜尋與品牌連結（先驗證）
━━━━━━━━━━━━━━━━━━
問題：在衣櫃點推薦品牌會開 ../?q=品牌名，結果只回到首頁、沒有搜尋；首頁搜尋框按 Enter 也沒反應。
原因：index.html 第二個 <script>（時光機）裡，有一個寫在區塊 { } 裡的 function search()。非嚴格模式下，它會覆蓋第一個 <script> 的全域 search(q)（品牌搜尋），所以 ?q= 和搜尋表單呼叫到的其實是時光機的搜尋。
狀態：GitHub 版已修正，改名為 tmSearch。請：
1. 確認 index.html 裡已沒有第二個同名的全域函式。可以掃描所有 classic <script> 的頂層與區塊內的 function 宣告，列出重複的名字；之前 render 也發生過一樣的問題（後來改名 tmRender）。
2. 用 Playwright 測三件事：/?q=Nike 會打開研究書並呼叫 /api/search；首頁搜尋框輸入後按 Enter 會搜尋；衣櫃品牌卡片點下去會打開該品牌。
3. chatgpt.site 版有 GPT 自己加的東西（例如衣櫃頁的「拍照分析」按鈕）。在 HANDOFF 裡提醒 GPT：同步後要檢查它自己加的程式有沒有同樣的同名函式問題。

━━━━━━━━━━━━━━━━━━
二、照片風格分析要真的跑完，而且要分析「我」的穿搭
━━━━━━━━━━━━━━━━━━
現況（我的截圖）：上傳一張半身自拍（白襯衫，背景是教室），狀態停在「下載穿搭拆解模型 28 / 28 MB（只有第一次）」，之後沒有任何結果。顏色抓到的是整張照片（「薰衣草」灰 44%、炭灰、米白、橄欖），是牆壁與背景的顏色，不是襯衫的白色；類別也沒有被選。

請修正：
1. 找出卡住的原因並修好。可能是模型下載完、建立 pipeline 時失敗或很慢（q8 檔不存在後改抓 fp32？在 WASM 上推論太久？）。每個階段都要有明確狀態：下載 → 初始化 → 拆解中 → 逐件辨識 → 完成。瀏覽器支援時用 WebGPU（device: 'webgpu'），不支援再用 wasm。超過 45 秒要顯示可以重試，並說明原因。錯誤要印到 console，也要在畫面上簡短說明。
2. 半身照、自拍也要能用：只要分割出上身（upper-clothes），就用那件的去背裁切來抓顏色與類別，不要用整張照片。人臉、頭髮、皮膚、背景都不能算進衣服的顏色。分割還沒完成前，主色先用照片中央偏下的區域估計，並標示「初步」。
3. 「分析我的風格」：辨識完成後，在結果最上方用一段話總結這套穿搭。例如：「白色牛津襯衫、寬鬆版型、乾淨無圖案 → 你的穿搭偏『極簡日常』，帶一點『學院復古』」。判斷依據要列出來（顏色、類別、版型鬆緊、材質、圖案）。

━━━━━━━━━━━━━━━━━━
三、推薦「模特兒穿搭照片」當作可以嘗試的方向，不只是品牌
━━━━━━━━━━━━━━━━━━
我要的是：分析我的風格之後，像時尚網站的 lookbook 一樣，給我看真人模特兒的穿搭照片，告訴我「你可以往這個方向試」。每張照片要說明為什麼適合我、要買哪些單品、可以去哪些品牌找。

請做：
1. 新增資料檔 data/style-looks.json：styling.js 的 8 個風格方向，每個方向 4 套穿搭。每套包含：
   - 照片：放在 assets/looks/，壓縮成 WebP，寬 800px 以內
   - 單品清單（上身／下身／外套／鞋）
   - 配色
   - 適合的身形或場合
   - 2–3 個書庫裡有的品牌（名稱要和 data/brands.json 一致）
   - 照片來源與授權
2. 照片版權很重要：只能用可以合法重製的圖。例如 Wikimedia Commons 上 CC0、CC BY、CC BY-SA 的街拍與時裝週照片（要附作者、授權、原始網址），或 Unsplash／Pexels（遵守各自授權，並附攝影師名字與連結）。不可以直接抓品牌官網或新聞網站的照片。找不到合法照片的方向，就用「平拍穿搭示意圖」代替：用 SVG 畫單品的剪影組合，配色依照片的建議色，不要放假照片。每張圖的來源都要能在頁面上點開查看。
3. 衣櫃頁的「怎麼搭、可以試試什麼風格」改版：每個方向（最順手／跨一步／大膽試試）顯示 2 張模特兒穿搭照片，卡片可以左右滑。點開照片要有放大檢視，內容包含：
   - 單品清單
   - 「和你這件的關係」，例如「保留你的白襯衫，把褲子換成寬版卡其褲」
   - 品牌按鈕，點下去用 ../?q=品牌 打開品牌研究書
   - 「收藏這個穿搭」，用 assets/collect/collect.js 的收藏面板，type 設為 'look'
4. 品牌研究書裡（index.html）也要加一區「這個品牌的穿搭參考」：從 style-looks.json 找出有列這個品牌的穿搭，顯示 2–4 張；沒有就不顯示這一區。
5. 推薦的依據要和照片分析一致：用 CLIP 的風格分數（cur.styles）加上類別與顏色，排序 8 個方向，再挑出「最順手」「跨一步」「大膽試試」。同一個方向內，優先選和我這件衣服類別互補的穿搭（我上傳襯衫，就優先選有襯衫或適合搭襯衫的 look）。

━━━━━━━━━━━━━━━━━━
四、3D 試穿間的襯衫要像我那件襯衫
━━━━━━━━━━━━━━━━━━
現況（我的截圖）：我存了「白色襯衫・BEAMS」，3D 卻是一件灰色、沒有領子、長到大腿的套頭長版衣，像洋裝，沒穿褲子，根本看不出是襯衫。

請修正：
1. 顏色：布料顏色要用辨識出的衣服主色（白色），不是整張照片的平均色。存進衣櫃時寫入 item.color，試穿間讀取它。另外加一個選項「用照片貼圖」：把去背裁切後的衣服正面照片，當作貼圖投影到 3D 衣服正面，背面用主色。
2. 版型細節：依類型加上可辨識的結構。用 sdf-body.js 的距離場組合，或另外疊加簡單網格都可以，但要和身體一起縮放。
   - 襯衫 shirt：翻領（領台＋領片）、前中門襟與 5–7 顆鈕扣、袖口（cuff）、後片比前片長的弧形下襬（shirttail）、肩線。
   - T 恤 tee：圓領羅紋、短袖。
   - 帽 T hoodie：帽子、袋鼠口袋、羅紋袖口與下襬。
   - 外套 jacket：前開襟（拉鍊或扣子）、領子、口袋。
   - 長褲 pants：褲頭、門襟、前口袋、褲耳。
3. 長度：衣長從頸側點（HPS）往下量。先檢查 L.hps 的位置是否和真人人台的肩頸交界一致（human.js 的 targetSkeleton、fitHuman，以及 sdf-body.js 的 bodyLandmarks）。同一件 M 號襯衫（衣長 72 cm）穿在 177 cm 男生身上，下襬應該蓋過臀部、落在胯下附近，不能到大腿中段。用尺寸表數字算出下襬高度，和 3D 畫面比對，誤差要在 2 cm 內。
4. 只試穿上衣時，人台預設穿一件中性色的基本長褲（可以關掉），避免看起來像洋裝；試穿褲子時則預設穿白 T。
5. 預設尺寸表：通用模板的襯衫 M 胸寬 61 cm（一圈 122 cm），對 92 cm 胸圍的人會判成 Oversize。請把各類型的預設改成「標準版型」的常見數字，並在畫面提醒「目前用通用尺寸，貼上這件的官方尺寸表會更準」。BEAMS 這類品牌可以在 data/ 裡放幾個常見品牌的尺寸參考（要附來源），沒有來源就不要放。
6. 測試：用 178 cm／70 kg 男性、160 cm／50 kg 女性，分別試穿 tee、shirt、hoodie、jacket、pants、shorts，每種截正面、側面、背面三張，確認：衣服沒有穿模、看得出是哪一種衣服、長度與尺寸表一致。

━━━━━━━━━━━━━━━━━━
五、完成後
━━━━━━━━━━━━━━━━━━
1. 合併到 main，確認 GitHub Pages 部署成功。
2. 更新 docs/HANDOFF-FOR-GPT.md（第四輪）與 tools/sync-to-chatgpt-site.sh，新增的資料夾（例如 assets/looks/）要加進同步清單。
3. 回報給我（繁體中文）：
   - 改了什麼
   - 每個問題的原因
   - 截圖
   - 穿搭照片的來源清單
   - 還沒做到或做不到的部分
```
