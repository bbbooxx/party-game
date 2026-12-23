# Spec: 跨裝置 QR Code 房間投影與舉手搶答（Phase 1 + Phase 2）

- **Status**: resolved
- **Related**: [src/platform/syncChannel.ts](../../src/platform/syncChannel.ts), [src/App.tsx](../../src/App.tsx)

## Context & Problem

目前投影同步採用瀏覽器原生 `BroadcastChannel`，僅限同一台電腦、同一個瀏覽器視窗。
當現場沒有投影機時，需要支援兩種情境：
- **情境 A（平板當投影）**：1 台平板掃 QR Code 成為純淨投影畫面。
- **情境 B（各自手機看題）**：N 支手機掃 QR Code 同步看題目；可選配開啟「舉手搶答」讓主持人看到按下的先後順序。

## Decisions

1. **單一主持人模型**：1 個房間（4 碼隨機英數房號，如 `AB3K`）同一時間只有 1 位主持人；要換人當主持人直接重開新房。
2. **保留本地模式**：現有 `BroadcastChannel` 完整保留，離線／HDMI 投影零影響。
3. **跨裝置傳輸層**：使用 **Supabase Realtime Broadcast**（純 WebSocket 轉發 JSON，**不建資料表、不用 Auth、不寫 RLS**）。
   - 環境變數：`VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`（缺漏時安全降級並於彈窗顯示設定提示，不 crash）。
   - 開發與測試階段先以 **mock / local adapter** 驗證完整狀態流與 UI。
4. **防劇透沿用現有契約**：直接沿用 5 款遊戲既有的 `SYNC_STATE` / `SWITCH_GAME` / `SET_STANDBY` / `PROJECTOR_READY` 安全 payload。
5. **QR Code 入口位置**：放在**頂部導航列右側**（跨遊戲共用房間、不重複塞進 5 款遊戲、不佔主畫布高度）。
   - 未開房：`手機投影` 按鈕。
   - 已開房：房號與已加入人數膠囊（例如 `AB3K · 5 人`），點開 Modal 可看 QR Code、複製連結、開關「開放舉手搶答」、清空舉手或關閉房間。
6. **舉手按鈕設計（情境 A vs B）**：
   - `buzzEnabled === false`（預設，適合平板純投影）：觀眾端**完全隱藏**舉手按鈕與暱稱列，維持 100% 純淨投影畫面。
   - `buzzEnabled === true`（適合大家用手機）：觀眾端底部顯示**大尺寸、好按的拇指按鈕**（`min-h-14`～`h-16`、滿寬或置中大按鈕、`touch-manipulation`），首次點擊前或上方精簡列可設定暱稱（記住於 `localStorage`）。
7. **舉手排序權威性（Edge Case）**：
   - **排序一律以主持人端收到訊息的先後順序為準**，不信任各支手機的系統時鐘（`Date.now()` 可能差 0.5～3 秒）。
   - 同一回合每位 `clientId` 只計第一次點擊（防連點刷榜）。
   - 主持人端在「已開房 **且** `buzzEnabled === true`」時，於導航列下方顯示即時橫條（`1. 小明 → 2. 小華`，附 `清空` 按鈕），切任何遊戲都能直接看到。
   - 訊息附帶 `hostToken`，但目前沒有任何一端比對，**不具保護作用**；房間只靠房號保護，見「已知風險」。

## Scope

### Phase 1: 跨裝置同步 + QR Code 房間
- 抽象 `src/platform/roomSync.ts`（介面：`local` / `supabase` / `mock`），並與現有 `syncChannel` 整合或橋接（不破壞既有 `BroadcastChannel` 測試）。
- 產生 4 碼隨機 `roomId` 與 URL `?room=XXXX&mode=projector`。
- 頂部導航列右側新增 `手機投影` 按鈕與 QR Code Modal（內含 `qrcode` SVG 繪製、複製連結、房號、連線狀態、關閉房間）。
- 觀眾端掃碼進入時，自動依 `room` 參數連線並發送 `PROJECTOR_READY`，接收主持人目前遊戲與畫面狀態。

### Phase 2: 舉手搶答順序（選配開關）
- 主持人 Modal 內提供 `開放舉手搶答` Switch（預設 `false`）。
- 主持人導航列下方顯示可清空的即時舉手順序橫條。
- 觀眾端僅在 `buzzEnabled === true` 時渲染暱稱輸入（存 `localStorage`）與底部大顆 `✋ 舉手` 按鈕（已按過則鎖定並顯示「已舉手，等待主持人確認」）。
- 主持人按下 `清空舉手` 時廣播 `RESET_BUZZ`，所有手機立即解鎖按鈕。

## Non-goals

- 不實作帳號登入、DB 持久化或跨場次計分板。
- 不實作「主持人交接」（換人重開房即可）。
- 不實作 WebRTC P2P / TURN。

## 已知風險（2026-12-22 決定接受）

房號由 6 碼改為 4 碼（約 105 萬種組合），方便口頭報號。以朋友聚會的規模接受以下風險：

1. **撞號**：開房時不檢查房號是否已有主持人。兩間同時開著的房撞號時，名單與畫面會互相覆蓋，其中一間關房，另一間的觀眾也會看到房間已關閉。同時開 100 間時，新房撞號的機率約萬分之一；發生時關掉重開即可換號。
2. **猜中房號**：懂技術的人掃描房號後，可以送出主控台指令（踢人、改分數）、冒充主持頁，也能讀到所有私密內容（發牌員的手牌、誰是臥底的詞）。一般人用網頁猜中房號只能加入房間。

如果要公開給不認識的人使用，先補上：

- 開房時用 presence 檢查是否已有 `host`，有就換號。
- 主控台指令需帶密鑰，密鑰只放在主控台視窗的網址；觀眾的手機也要能辨認真正的主持頁。
- 私密內容改為只送給該支手機，不再廣播給整個房間。

## Acceptance Criteria

- [x] 未設定 Supabase env 時，全站運作正常且點擊 `手機投影` 會顯示清楚提示，不拋出錯誤。
- [x] 使用 mock transport 時，可驗證 Host 開房 → 生成含 `?room=XXXX&mode=projector` 的 QR Code → 觀眾端收到 `SWITCH_GAME` 與 `SYNC_STATE`。
- [x] 切換頂部導航列遊戲時，遠端觀眾不斷線且自動跟著切換遊戲。
- [x] `buzzEnabled === false` 時，觀眾端 DOM 中完全不出現舉手按鈕或暱稱輸入。
- [x] `buzzEnabled === true` 時，觀眾端底部顯示大尺寸好按的舉手按鈕；主持人端以**收到順序**顯示去重後的名單，`清空舉手` 後手機按鈕可再次點擊。
- [x] 所有既有 `BroadcastChannel` 測試、`tsc -b`、`npm run lint`、`npm test -- --run` 全數通過。
