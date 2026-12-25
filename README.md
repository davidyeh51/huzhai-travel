# 呼宅旅行

家庭旅行攻略平台的外殼。一趟旅行一份分頁籤的攻略，含地圖、餐廳、搜尋和管理頁。

- 這個 repo **只有程式**。行程內容放在 Supabase，用 Google 登入而且在成員名單內才讀得到。
- 前端是靜態網頁，沒有建置步驟：`index.html`、`assets/app.js`（登入、路由、搜尋、管理）、`assets/blocks.js`（攻略區塊與 SVG 圖）、`assets/style.css`。
- 地圖使用 Leaflet 與 OpenStreetMap，導航連到 Google 地圖。
- 新增一趟：管理頁下載空白範本，填好後匯入 JSON。
- 改了 `assets/` 之後，把 `index.html` 裡的 `?v=` 數字加一。
