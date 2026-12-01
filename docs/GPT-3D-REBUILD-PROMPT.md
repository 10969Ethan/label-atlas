# 給 GPT／Codex 的指令：同步「3D 人台與衣服重做」到 chatgpt.site

把下面 ```text 裡的整段複製給 chatgpt.site 版 LABEL ATLAS 的 GPT／Codex。

---

```text
你好，請把 GitHub 版 LABEL ATLAS 的「3D 人台與衣服重做」同步到這個 chatgpt.site 網站。GitHub 版（Claude 做的）已經完成並測試過，請照著同步，不要自己重新設計。

━━━━━━━━━━━━━━━━━━
零、來源
━━━━━━━━━━━━━━━━━━
- Repo：https://github.com/10969Ethan/label-atlas（main 分支）
- Commit 標題：「Rebuild the 3D mannequin and garments: real male/female bodies, smooth draped cloth, garment details」
- 這次只改前端靜態檔案，不要動任何 /api 路由或伺服器程式。

━━━━━━━━━━━━━━━━━━
一、改了什麼
━━━━━━━━━━━━━━━━━━
1. 人體：改用 MakeHuman（CC0）官方的男／女體型 target，做成兩個基礎模型：
   assets/fit/human/base-mesh-m.bin/.json、base-mesh-f.bin/.json。
   舊的 base-mesh.bin/.json 已刪除。頭部換成平滑的人台頭，並加上頭髮（男短髮、女鮑伯頭）。
2. 新的衣服引擎 assets/fit/drape.js（取代舊的 SDF／體素做法）：
   - 沿著身體一圈一圈量出輪廓，再依尺寸表把布面放在外面：合身的貼身，寬鬆的從胸口與肩胛自然垂下並產生直向皺褶。
   - 每 0.5 cm 一圈、每圈 128 個點，表面平滑，沒有凹凸和橫紋。
   - 實體細節：襯衫領（領台＋翻領）、門襟、鈕扣、胸袋、後片育克線、袖口與袖扣、下襬反摺與車線；T 恤羅紋領；針織衫與帽 T 的羅紋袖口、下襬；帽 T 的帽子、抽繩、袋鼠口袋；外套開襟、門襟車線、口袋蓋、鈕扣；長褲腰頭、皮帶環、金屬釦、門襟 J 字車線、前口袋、後口袋、外側縫線、褲口車線；裙子；鞋子（鞋面、鞋底、鞋帶）。
   - 布料表面有程序產生的織紋（平織、針織、羅紋、斜紋）。
   - 「用照片貼圖」改成：只取衣服中間沒有背景的區域，做成能重複的布料貼圖，不再把整張照片（含背景）平貼在正面。
3. assets/fit/fit3d.js 的 createFitViewer 改用 drape.js（對外 API 不變，另外新增 setShoes(on, color)、ready()，setGarment 可帶第三個參數 {open:true} 做敞開的外套）。
4. 新的衣服類型「針織衫／毛衣」（knit）：GARMENT_TYPES、SIZE_TEMPLATES 都有。assets/fit/vision.js 的 CATEGORY_TO_TYPE 把 knit、baselayer 對應到 knit（原本錯誤地對應到短袖 T 恤）。
5. 刪除不再使用的檔案：assets/fit/garment-details.js、assets/fit/mesh-worker.js、assets/fit/mesh-jobs.js。
6. 穿搭參考的 32 張圖（assets/looks/*.webp）全部用新引擎重新渲染。渲染工具在 tools/render/（looks.html＋render-looks.py）。
7. tools/build-human-base.py 可以從 MakeHuman 的 base.obj 與 macrodetails targets 產生男女模型（說明在檔案開頭）。

━━━━━━━━━━━━━━━━━━
二、做法
━━━━━━━━━━━━━━━━━━
用 GitHub main 的版本覆蓋或新增以下檔案，並刪除上面第 5 點的三個檔案和舊的 base-mesh.bin/.json：
- assets/fit/drape.js（新）
- assets/fit/fit3d.js
- assets/fit/human.js
- assets/fit/vision.js
- assets/fit/human/base-mesh-m.bin、base-mesh-m.json、base-mesh-f.bin、base-mesh-f.json（新）
- assets/looks/*.webp（32 張）
- tools/build-human-base.py、tools/render/viewer.html、tools/render/looks.html、tools/render/render-looks.py（新）
- docs/HANDOFF-FOR-GPT.md、docs/GPT-3D-REBUILD-PROMPT.md

覆蓋前先比對：如果這裡的這些檔案有 GitHub 沒有的修改，先告訴我是哪些，不要直接蓋掉。
assets/fit/sdf-body.js 保留不動（drape.js 會用到它的 meshSDF）。

━━━━━━━━━━━━━━━━━━
三、驗收
━━━━━━━━━━━━━━━━━━
1. 開「我的衣櫃」closet/，3D 試穿間正常顯示：人台有頭髮、穿鞋，衣服表面平滑，看得到領子、鈕扣、袖口、褲子腰頭。Console 沒有錯誤。
2. 切換「鬆份熱圖」、「比較」（金色或深色半透明線框）、2D 都正常。
3. 加一件類別是「針織衫」的衣服，試穿時是長袖、有羅紋袖口和下襬，不是短袖 T 恤。
4. 勾「用照片貼圖」時，衣服是均勻的布料紋理，看不到照片的白色背景。
5. 首頁「旋轉展示」區的 3D 襯衫正常顯示。
6. 品牌研究書或衣櫃裡的「穿搭參考」圖片是新的人台圖（有頭髮、鞋子、敞開的外套）。

━━━━━━━━━━━━━━━━━━
四、回報（繁體中文）
━━━━━━━━━━━━━━━━━━
- 改了／刪了哪些檔案
- 6 項驗收結果和截圖
- 有任何和 GitHub 版不一樣的地方，說明原因
```
