# 給 GPT／Codex：完整同步 12/04–12/05 的所有修改（含上次漏掉的）

**用法**：從「---- 以下整段貼給 GPT ----」那行開始，把到檔案結尾的全部內容複製給管理 chatgpt.site 版 LABEL ATLAS 的 GPT／Codex。如果它讀不到 GitHub，請一起上傳 `label-atlas-sync-1205.zip`（裡面是這次要換的 18 個檔案，路徑和網站相同）。

---- 以下整段貼給 GPT ----

你好，chatgpt.site 版的 LABEL ATLAS 和 GitHub 版有落差，請完整同步。

**問題**
1. 衣櫃頁頂端的模特兒沒有穿褲子。
2. 3D 褲子還是舊的形狀：膝蓋外鼓、褲管像喇叭。
3. 手機上有些文字和按鈕疊在一起。

**原因**：上次只同步了手機辨識的部分。12/04 的 3D 長褲／翻領修正（commit 3c4ea9e）沒有同步過去，衣櫃 hero 加長褲那一行也沒有。

**這次新增**
- 辨識完的衣服照片直接做成 3D 衣服：照片包住正面、背面、袖子；衣長、袖長照照片比例。
- 手機版面修正。

**來源**：https://github.com/10969Ethan/label-atlas 的 main 分支，最新 commit 是 `337302f`「Trousers hang straight past the calf; garments drape more naturally」（前一個是 `81d0f47`「Photo-made 3D garments, phone layout fixes」）。上一次完整同步的基準是 `e1a0ddd`。

## 一、做法

**規則**
- 下表的檔案，你們那邊如果沒有站內專屬修改，就直接用 GitHub 版**整個覆蓋**。
- 如果有站內專屬修改（例如 /api 呼叫、登入），請拿 `git diff e1a0ddd 337302f -- <檔案>` 的差異手動合併，不要把站內功能蓋掉。
- 不要改 /api 伺服器程式和 data/ 資料檔。

**原始檔網址**：`https://raw.githubusercontent.com/10969Ethan/label-atlas/337302f/<路徑>`

| 檔案 | 內容 |
|---|---|
| assets/fit/drape.js | 3D 衣服引擎。長褲從臀部直直垂下，**小腿後側不再凸出**、膝蓋不外鼓；衣服從胸口自然垂落、沒有橫向波紋、肩膀沒有凸塊（hangEnvelope）；西裝外套與大衣有翻領、**照片做成 3D 布面**（mapPhoto、projectPhoto） |
| assets/fit/fit3d.js | 3D 檢視器。**photoGarment()**：照片去背、找身片和袖子、做正面與背面布面、讀比例。**photoShapedSize()**：用照片比例調 3D 版型。圖層（同一套的褲子）也可以帶照片 |
| assets/fit/human.js | 手臂角度 |
| assets/fit/vision.js | 手機辨識修正、更多穿搭類別（西裝外套、風衣、寬褲…） |
| assets/fit/analysis-core.js | 新檔：辨識流程（worker 和頁面共用） |
| assets/fit/analysis-worker.js | 辨識 worker（心跳、OffscreenCanvas 偵測） |
| closet/closet.js | **hero 模特兒加長褲**、辨識看門狗、照片做成 3D 預設開啟、同一套的褲子也用照片 |
| closet/index.html | 「照片做成 3D」選項（預設勾選）與說明文字 #photo-note |
| closet/closet.css | #photo-note 樣式、手機標題選單淡出 |
| assets/motion/motion.js | 首頁旋轉展示加長褲 |
| assets/motion/motion.css | 手機上「向下捲動以旋轉」不再壓到步驟文字 |
| assets/collect/collect.js | 手機往下捲時收藏按鈕自動收起，往上捲再出現；標題選單一開始捲到目前頁面 |
| assets/collect/collect.css | 同上的樣式；收藏按鈕避開 iPhone 底部安全區 |
| care/index.html | 影片區塊在手機上不再撐寬頁面（原本整頁可以左右滑） |
| designers/atlas.css | 「翻開人物誌」和「收藏」按鈕不再疊在一起、也不再蓋住品牌名稱 |
| designers/universe.js | 轉盤後方卡片的名字淡出，不再互相重疊 |
| time-machine/index.html | 年代轉盤兩側被切到的卡片文字淡出 |
| index.html | 拿掉 The Reading List、標題下方搜尋紀錄列、時光機影片 HUD、轉盤側卡淡出、手機章節標籤與頁尾換行 |

## 二、同步後請逐項確認（搜尋這些字串必須存在）

- `closet/closet.js` 有 `heroViewer.setLayers([{ type: 'pants'`（**衣櫃 hero 穿褲子**）
- `closet/closet.js` 有 `function analyzeOnce(`、`la-photo-cloth`、`chartEdited`、`#photo-note`
- `assets/motion/motion.js` 有 `setLayers([{ type: 'pants', size: m.SIZE_TEMPLATES.pants.M`
- `assets/fit/drape.js` 有 `function mapPhoto(`、`la-photo-cloth`、`drapeProfile(Rl`
- `assets/fit/drape.js` 有 `function hangEnvelope(`、`p < 90`、`NSCALE`
- `assets/fit/drape.js` **不再有** `fitPhotoBox`
- `assets/fit/fit3d.js` 有 `export function photoGarment(`、`export function photoShapedSize(`、`const layerPhotos = new Map()`
- `closet/index.html` 有 `<input id="photo-texture" type="checkbox" checked disabled>照片做成 3D`
- `assets/collect/collect.js` 有 `is-tucked`
- `designers/atlas.css` 有 `#guide button{position:static`
- `index.html`：
  - 有 `id="search-trail"`、`class="chrono-hud"`、`--to`
  - 沒有 `The Reading List`

## 三、功能驗收（手機 iPhone Safari 與 Android Chrome 都要試）

1. **衣櫃頁頂端模特兒**：上衣＋深灰長褲＋鞋子。長褲從臀部直直垂下，膝蓋不外鼓，褲口落在鞋面上；轉到側面和背面，小腿後側是直線、沒有凸起。襯衫正面沒有一條條橫向的明暗波紋，肩膀沒有凸出的小方塊。
2. **3D 試穿間**：
   - 選一件存過照片的衣服，「照片做成 3D」預設是勾選的。
   - 3D 衣服的正面就是照片，印花位置正確：照片左邊的袖子在模特兒的左手邊（從正面看）。
   - 袖子也有照片的顏色。
   - 轉到背面：正面胸口的 logo 不會出現在背面，橫條紋會延續到背面。
3. **整套穿搭**（上衣＋褲子一起存）：按「整套試穿」，褲子也用自己的照片。
4. **版型**：
   - 沒貼官方尺寸表時，衣長、袖長照照片比例（有上下限，不會變形）。
   - 貼了官方尺寸表後，改用尺寸表。
   - 說明文字 #photo-note 會跟著改。
5. **手機版面**：
   - 每一頁上下滑過一遍，沒有文字疊在一起。
   - 整頁不能左右滑（特別是洗滌保養頁）。
   - 收藏按鈕往下捲時收起，往上捲時出現。
   - 衣櫃與洗滌保養頁的標題選單，一開始就看得到目前所在的頁面。
6. **Console**：每一頁都沒有紅色錯誤。

## 四、回報格式

請列出：
- 覆蓋了哪些檔案、手動合併了哪些檔案；
- 第二節每個字串的檢查結果；
- 第三節每一項的結果（最好附手機截圖）；
- 和 GitHub 版不同的地方，以及原因。
