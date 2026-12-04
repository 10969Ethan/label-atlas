# 給 GPT／Codex 的指令：同步 12/04 的 3D 與穿搭拆解修正

把下面 ```text 裡的整段複製給 chatgpt.site 版 LABEL ATLAS 的 GPT／Codex。

---

```text
你好，請把 GitHub 版 LABEL ATLAS 在 2026-12-04 的修正同步到這個 chatgpt.site 網站。GitHub 版（Claude）已完成並測試，照著同步即可，不要自己重新設計，也不要動 /api 伺服器程式。

Repo：https://github.com/10969Ethan/label-atlas（main）
Commit 標題：「Straight-hanging trousers, lapels for blazers and coats, more outfit categories」

一、改了什麼
1. 長褲（assets/fit/drape.js 的 buildBottom）：
   - 褲管改成從臀部、大腿自然垂下的直筒，微微收窄，不再跟著膝蓋彎、在膝蓋往外鼓。
   - 臀部改成均勻鬆份，臀下方的布直直落下。
   - 褲口落在鞋面上：前面較高、後面較低，太長時才有些微堆疊。
2. 西裝外套、大衣、風衣有 V 領和翻領（drape.js 的 lapels()）：
   - setGarment 第三個參數加了 lapel。
   - { lapel:true, open:false } 是扣起來的西裝外套，有兩顆扣、胸袋、口袋蓋。
   - { lapel:true, open:true } 是敞開的大衣。
3. 襯衫領改成貼著脖子：翻領沿著布面往下量固定長度，不會在肩膀上攤成披肩。
4. 手臂貼近身體一些（human.js 的 targetSkeleton：上臂 11 度、前臂 6 度）。
5. 布料光澤降低，不再像刷毛；頭髮加了紋理。
6. 首頁旋轉展示（assets/motion/motion.js）和衣櫃頁頂端的人台（closet/closet.js 的 mountHero）加上基本長褲，不再只穿上衣。
7. 穿搭拆解的類別（assets/fit/vision.js）：
   - 上身新增：Polo 衫、休閒外套、西裝外套、工作外套、牛仔外套、皮衣、飛行外套、防風外套、刷毛外套、羽絨外套、風衣。
   - 原本的「帽 T／大學 T」拆成「帽 T」和「大學 T」。
   - 下身新增：寬褲。
   - 新增 OUTER_CATEGORIES、CATEGORY_GARMENT_STYLE。
   - 新增長度檢查：外套下襬只到臀部附近時，不會判成大衣或風衣；蓋過大半條褲子時，才會判成大衣或風衣。
   - closet/closet.js 試穿時，會依類別把 CATEGORY_GARMENT_STYLE 傳給 setGarment，所以西裝外套會畫出翻領。
8. 32 張穿搭參考圖重新渲染（tools/render/looks.html 更新：俐落路線與長大衣用翻領，內搭在外套下改成合身）。

二、做法
用 GitHub main 版本覆蓋：
assets/fit/drape.js、assets/fit/fit3d.js、assets/fit/human.js、assets/fit/vision.js、assets/motion/motion.js、closet/closet.js、assets/looks/*.webp、tools/render/looks.html、tools/render/viewer.html、docs/GPT-3D-FIX-1204-PROMPT.md。
如果這裡的這些檔案有 GitHub 沒有的修改，先列出來告訴我，不要直接蓋掉。

三、驗收
1. 衣櫃試穿任何上衣時，側面看長褲是直的，褲口落在鞋上，不會蓋住整隻鞋。
2. 首頁「旋轉展示」的人台有穿長褲。
3. 上傳一張穿西裝外套的照片，穿搭拆解可以選「西裝外套」，選項裡也有風衣、牛仔外套等新類別；試穿時是 V 領加翻領。
4. 穿搭參考圖是新的版本（tailored、minimal 路線的外套有翻領）。
5. Console 沒有新的錯誤。

四、回報（繁體中文）：改了哪些檔案、5 項驗收結果和截圖。
```
