# 品牌搜尋加速：給 chatgpt.site 版 Codex 的指令（要改伺服器）

GitHub 版已經在前端做了快取與預抓（見 `HANDOFF-FOR-GPT.md` 第三輪 I），讀過的品牌會瞬間打開。但**第一次**查一個品牌的時間取決於 chatgpt.site 的 `/api/search`，那段程式只在 chatgpt.site 上，所以要請 Codex 改。把下面整段貼給 Codex。

```text
LABEL ATLAS 的品牌搜尋 /api/search 太慢（第一次查詢常常要 30–60 秒）。請在不改變回傳 JSON 格式的前提下加速，前端不用改。

請先讀 /api/search 的程式，量出每個步驟各花多久（在 log 印出各來源與摘要生成的耗時），再依序做：

1. 伺服器端快取：用目前專案可用的儲存（KV／資料庫／檔案皆可）以「品牌名稱小寫」為 key 存整份回傳結果，保存 7 天。命中快取直接回傳（目標 < 300 ms）。網址帶 refresh=1 時略過快取並更新。
2. 來源平行化：Google News、Bing RSS、Wikipedia、Wikidata、圖片等外部請求改成 Promise.allSettled 同時發出，每個來源設 6 秒逾時（AbortSignal.timeout(6000)），逾時的來源當作空陣列，不要讓整個搜尋失敗。
3. 摘要生成：如果有用語言模型整理品牌報告，改用較快的模型或較短的輸出上限；先用已到的來源開始生成，不要等全部來源。若模型呼叫超過 20 秒，先回傳沒有 report 的結果（summary.text 用 Wikipedia 摘要），並在背景完成後寫入快取，下一次查詢就會是完整版。
4. 預熱：寫一個只在伺服器執行的工作，把 index.html 裡 libraryBooks 的 123 個品牌依序查一次並寫入快取（每個間隔 2 秒，避免被來源封鎖）。可以手動觸發一次，之後每週一次。
5. 回傳 header 加上 Cache-Control: private, max-age=600。

完成後請回報：改了哪些檔案、預熱是否跑完、冷查詢與命中快取各花多久。不要修改 index.html 或其他前端檔案。
```
