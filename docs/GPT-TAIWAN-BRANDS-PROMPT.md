# 給 GPT／Codex 的指令：同步「台灣常見品牌」到 chatgpt.site

把下面 ```text 裡的整段複製給 chatgpt.site 版 LABEL ATLAS 的 GPT／Codex。

GitHub 版已經完成，直接看效果：https://10969ethan.github.io/label-atlas/#brand-library（書架分類按「台灣買得到」，或在搜尋框輸入「無印良品」「力」「踢不爛」）。

---

```text
你好，請把 GitHub 版 LABEL ATLAS 的「台灣常見品牌」更新同步到這個 chatgpt.site 網站。GitHub 版（另一個 AI：Claude）已經做好也測試過，你照著做就好，不要自己重新設計。

━━━━━━━━━━━━━━━━━━
零、來源
━━━━━━━━━━━━━━━━━━
- Repo：https://github.com/10969Ethan/label-atlas（main 分支）
- 這次的 commit 標題：「Add 51 brands commonly found in Taiwan, a 台灣買得到 shelf and Chinese-name search」
- 原始檔下載（raw）：
  https://raw.githubusercontent.com/10969Ethan/label-atlas/main/index.html
  https://raw.githubusercontent.com/10969Ethan/label-atlas/main/data/brand-profiles.json
  https://raw.githubusercontent.com/10969Ethan/label-atlas/main/data/brands.json
  https://raw.githubusercontent.com/10969Ethan/label-atlas/main/tools/extract_brands.py
- 不要修改任何 /api 路由或伺服器程式。前端是「雙模式」：只有在 github.io 才用靜態資料，在 chatgpt.site 仍然呼叫 /api/search。

━━━━━━━━━━━━━━━━━━
一、這次改了什麼
━━━━━━━━━━━━━━━━━━
1. 品牌書架新增 51 個台灣常見品牌（LaLaport、三井 Outlet、百貨、電商買得到的）：
   - 日系：GU、MUJI、niko and ...、GLOBAL WORK、RAGEBLUE、LOWRYS FARM、LAKOLE、URBAN RESEARCH、nano·universe、B.C STOCK、WEGO、FREAK'S STORE、MOUSSY、Onitsuka Tiger、ASICS、MIZUNO、Snow Peak
   - 美系：Gap、Abercrombie & Fitch、Hollister、Timberland、Lee、Columbia、Champion、Dickies、Skechers、HUF、Hang Ten、Michael Kors、Kate Spade、Marc Jacobs
   - 歐系：ZARA、H&M、Massimo Dutti、Lacoste、le coq sportif、Mammut、Marithé + François Girbaud、Hugo Boss
   - 韓系：MLB、Discovery Expedition、Mark Gonzales、National Geographic Apparel
   - 台灣、港、星：NET、lativ、GIORDANO、G2000、iROO、plain-me、OB嚴選、Charles & Keith
   原本就有的品牌不重複加（例如 Roots、UNIQLO、Nike）。
2. 新的書架分類「台灣買得到」（id: taiwan）：上面 51 個品牌，加上原本就在台灣有店的 22 個（UNIQLO、Nike、adidas、Levi’s、BEAMS、UNITED ARROWS、Puma、FILA、New Balance、Converse、Vans、The North Face、Tommy Hilfiger、Calvin Klein、Under Armour、Coach、Ralph Lauren、Lululemon、Roots、Matin Kim、COVERNAT、SHIATZY CHEN），共 72 本。
3. 中文名、別名都能搜尋：例如「無印良品」→ MUJI、「力」→ Lee、「踢不爛」→ Timberland、「鬼塚虎」→ Onitsuka Tiger、「佐丹奴」→ GIORDANO、「A&F」→ Abercrombie & Fitch、「優衣庫」→ UNIQLO、「Polo」→ Ralph Lauren。大小寫、空白、點、撇號、&、+、- 都會忽略（「niko and」= 「niko and ...」、「hm」= H&M）。首頁搜尋框、品牌書架搜尋、網址 ?q= 都適用。
4. 站內品牌簡介 data/brand-profiles.json（51 筆）：國家、成立年份、所屬集團、簡介、代表單品、「在台灣哪裡買」以及來源連結（2026-12-02 查核）。
   - GitHub 版：沒有設計師人物誌的品牌，改用這份簡介當研究書內容。
   - chatgpt.site 版：照常呼叫 /api/search；只有當 /api/search 失敗時，才用這份簡介當備援。
5. data/brands.json（衣櫃頁推薦品牌用）重新產生：174 個品牌；台灣買得到的加上 "taiwan": true，有中文名的加上 "zh": [...]。taiwan 不會被當成風格。

━━━━━━━━━━━━━━━━━━
二、做法（二選一）
━━━━━━━━━━━━━━━━━━
做法 A（建議，如果這裡的 index.html 一直都是從 GitHub 同步的）：
  直接用 GitHub main 的版本覆蓋這四個檔案：index.html、data/brand-profiles.json（新檔）、data/brands.json、tools/extract_brands.py。
  覆蓋前先比對：如果這裡的 index.html 有 GitHub 沒有的修改（例如你自己加過的功能），改用做法 B，不要把那些修改蓋掉。

做法 B（這裡的 index.html 和 GitHub 不一樣時）：
  先新增或覆蓋 data/brand-profiles.json、data/brands.json、tools/extract_brands.py，再對 index.html 做下面 7 處修改。

  B1. libraryCategories 陣列最後加一筆（加在 select 選品店後面）：
      {id:'taiwan',label:'台灣買得到',en:'IN TAIWAN',type:'style'}

  B2. libraryBooks 陣列：在最後一本（['visvim',...]）後面，貼上 GitHub index.html 裡註解
      「// Brands commonly found in Taiwan ...」底下的 51 列。每列格式：
      ['名稱','地區 風格… taiwan','art','theme',['中文名或別名',...]]
      然後把陣列結尾的 .map 改成接收第 5 個欄位：
      ].map(([name,tags,art,theme,zh])=>({name,zh:zh||[],categories:tags.split(' '),art,theme,subtitle:...原本的不變...}));

  B3. 緊接在 libraryBooks 定義之後、const logoRegistry= 之前，加入：
      // Existing books that are also sold in Taiwan stores or outlets.
      ['UNIQLO','Nike','adidas','Levi’s','BEAMS','UNITED ARROWS','Puma','FILA','New Balance','Converse','Vans','The North Face','Tommy Hilfiger','Calvin Klein','Under Armour','Coach','Ralph Lauren','Lululemon','Roots','Matin Kim','COVERNAT','SHIATZY CHEN'].forEach(n=>{const b=libraryBooks.find(x=>x.name===n);if(b&&!b.categories.includes('taiwan'))b.categories.push('taiwan')});
      const libraryZh={UNIQLO:['優衣庫'],MUJI:['無印良品'],Nike:['耐吉'],adidas:['愛迪達'],'New Balance':['紐巴倫'],'The North Face':['北臉'],'Levi’s':['Levis','李維斯'],Coach:['蔻馳'],'Ralph Lauren':['Polo','拉夫勞倫'],Lululemon:['露露檸檬']};libraryBooks.forEach(b=>{if(libraryZh[b.name])b.zh=[...b.zh,...libraryZh[b.name]]});
      function bookKey(s){return String(s||'').normalize('NFKC').toLowerCase().replace(/[\s·.'’&+\-]/g,'')}
      function findLibraryBook(q){const k=bookKey(q);if(!k)return null;return libraryBooks.find(b=>bookKey(b.name)===k)||libraryBooks.find(b=>(b.zh||[]).some(z=>bookKey(z)===k))||null}

  B4. filteredLibraryBooks() 的搜尋字串加上別名：
      把 [b.name,b.subtitle,...b.categories.map(categoryLabel)]
      改成 [b.name,b.subtitle,...(b.zh||[]),...b.categories.map(categoryLabel)]

  B5. 書架搜尋表單 #library-search-form 的 onsubmit：
      把 if(q.length>=2)openResearchBook(libraryBooks.find(b=>b.name.toLowerCase()===q.toLowerCase())?.name||q)
      改成 if(q.length>=2||findLibraryBook(q))openResearchBook(findLibraryBook(q)?.name||q)

  B6. openResearchBook(name,...) 開頭：
      原本 name=String(name||'').trim();if(name.length<2||name.length>80)return; … const book=libraryBooks.find(b=>b.name.toLowerCase()===name.toLowerCase())||{name,…
      改成 name=String(name||'').trim();const found=findLibraryBook(name);if(found)name=found.name;if(name.length<2||name.length>80)return; … const book=found||{name,…
      （先把別名換成正式名稱，再做長度檢查，這樣一個字的「力」也能找到 Lee。這樣 #form 首頁搜尋和 ?q= 也會自動支援別名，因為它們都經過 openResearchBook。）

  B7. 站內簡介：在 async function staticResearch(q){ 前面加上 loadBrandProfiles() 和 profileResearch(q) 兩個函式（從 GitHub index.html 原樣複製）。然後：
      - staticResearch：找不到設計師時，先試 profileResearch(q)，有結果就回傳。
      - fetchResearch 裡呼叫 /api/search 的那段包在 try{…}catch(e){const b=await profileResearch(q).catch(()=>null);if(b)return b;throw e}，讓 API 失敗時用站內簡介備援。
      profileResearch 回傳的物件格式和 /api/search 一樣（query、summary、facts、shops、overview、market、wiki、images），render() 不用改。

━━━━━━━━━━━━━━━━━━
三、注意
━━━━━━━━━━━━━━━━━━
- 不要為這些品牌下載或放置 logo 圖；沒有 logo 的書封會自動用文字封面。
- 不要改 data/brand-profiles.json 的內容或自己補資料。如果發現錯誤，回報給我，由 GitHub 版修正後再同步。
- RAGEBLUE 目前查不到台灣實體門市，所以沒有標「台灣買得到」，簡介裡寫的是可以從日本官網或 ZOZOTOWN 購買。這是刻意的，不要改。
- 衣櫃頁 closet/closet.js 不用改，它會讀新的 data/brands.json。

━━━━━━━━━━━━━━━━━━
四、驗收（全部通過才算完成）
━━━━━━━━━━━━━━━━━━
1. 首頁品牌書架的分類按鈕最後出現「台灣買得到」，點下去顯示「72 本品牌研究書」。
2. 書架搜尋框輸入「無印」，結果出現 MUJI。
3. 首頁搜尋或網址 ?q=無印良品 → 打開的研究書標題是 MUJI；?q=力 → Lee；?q=踢不爛 → Timberland；?q=niko and → niko and ...。
4. 打開 GU、NET、Timberland 的研究書：/api/search 會正常回傳線上研究結果。把網路請求 /api/search 擋掉再試一次，應該改顯示站內簡介（有「在台灣哪裡買」和來源連結），不是錯誤訊息。
5. 衣櫃頁 closet/ 能正常打開，Console 沒有錯誤；推薦品牌可以出現 GU、GLOBAL WORK 等新品牌。
6. 原本的品牌（例如 Maison Margiela、UNIQLO、Nike）一樣能打開，Console 沒有新的錯誤。

━━━━━━━━━━━━━━━━━━
五、回報（繁體中文）
━━━━━━━━━━━━━━━━━━
- 用了做法 A 還是 B，改了哪些檔案
- 上面 6 項驗收的結果（附「台灣買得到」書架和 ?q=無印良品 的截圖）
- 如果有任何一步和 GitHub 版不一樣，說明原因
```
