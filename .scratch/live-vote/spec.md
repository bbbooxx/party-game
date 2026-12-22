# Spec: 現場投票（多數派／少數派，2～4 自訂選項）

- **Status**: resolved（已由 `.scratch/live-vote-quiz/spec.md` 改版，多數派／少數派已移除，遊戲改名「選我正解」）
- **Related**: `docs/adr/0001-ready-cover-and-round-flow.md`, `docs/adr/0002-page-layout-and-card-system.md`

## Overview

由主持人自訂題目與 2～4 個選項（預設 2 個），透過「裝置互動」房間讓觀眾用手機即時投票；截止後於舞台與所有觀眾手機同步以橫向長條圖揭曉票數、百分比與勝出選項（支援「多數派勝出」或「少數派勝出」）。純使用 Supabase Realtime Broadcast，不需建資料庫表。

## Requirements

1. **純自訂題目與選項（無隨機題庫）**：
   - 題目文字（選填）。
   - 自訂選項：**至少 2 個、最多 4 個、預設 2 個**（A / B / C / D），可新增與刪除。
   - 至少需填寫 2 個非空選項才能「開放投票」。
2. **勝負規則與公開名單（收斂於下方設定卡）**：
   - `none`（純統計，預設）、`majority`（多數派勝出）、`minority`（少數派勝出）；揭曉後也可即時切換更新皇冠。
   - `揭曉時公開誰投什麼` 開關（預設關閉＝匿名）；開啟後於揭曉時同步顯示各選項投票人名標籤。
   - 觀眾端強制填寫暱稱，且與舉手搶答共用同一個底部「你的暱稱」互動列（`ViewerContext` + `ViewerBuzzPanel`）。
3. **投票流程與防劇透**：
   - `standby`：舞台顯示 `ReadyCover`（`現場投票`）。
   - `voting`：按 `開放投票` 後廣播題目與選項（不含各選項票數，僅同步 `totalVotes` 總票數）；觀眾手機舞台直接出現 A/B(/C/D) 大按鈕投票，依 `clientId` 每人一票，截止前可改選覆蓋。
   - `revealed`：按 `截止並揭曉` 後廣播各選項票數、百分比與勝出標記，舞台與手機同步呈現長條圖與勝出皇冠。
   - `下一題`：清空投票紀錄並回到 `standby`（同步廣播待機）。
4. **雙向傳輸**：
   - 擴充 `RoomMessage`（`vote_cast`）與 `SyncMessage`（`VOTE_CAST`），由 `App.tsx` 橋接觀眾端與主持人端。
5. **平台一致性**：
   - 歸類於 `category: 'prompt'`，套用 `GamePageLayout`、`ModeToggleBar`、`StageFrame`、`ReadyCover`、`ProjectorControlCard`（可開啟投影視窗）。

## Acceptance Criteria

- [x] 支援 2～4 個自訂選項（預設 2 個），可增減並驗證至少 2 個非空選項。
- [x] 多位觀眾透過裝置互動房間投票時依 `clientId` 去重且截止前可改票，投票期間不洩漏分項票數。
- [x] 揭曉後正確計算百分比與多數派／少數派勝出選項。
- [x] `oxlint`、`tsc -b`、`vitest run`、`npm run build` 全數通過。
