# Spec: 觀眾端手機／平板體驗優化（正方形舞台、橫向適配、防滾動、暱稱必填、關房踢出）

- **Status**: resolved
- **Related**: `.scratch/remote-room-and-buzz/spec.md`

## Context

以 iPhone 12 Pro 實測觀眾端時發現以下體驗問題：
1. `文字解體` / `瞎拼英文` 是正方形，`詞擅團體` / `頭尾拼字` / `算什麼東西` 是橫式長方形，視覺不一致。
2. 橫向擺放手機或平板時，舞台未依 `dvh` 與方向自動調整比例。
3. 觀眾頁在 iOS Safari 會產生滾動，手滑容易把題目畫走。
4. 舉手未填暱稱仍會以「匿名玩家」送出。
5. 主持人關閉房間後，觀眾端仍停在最後一題，不會被踢出或提示已結束。

## Requirements

1. **統一正方形舞台 + 橫向自動適配**：
   - `BopomofoStage`、`WordCueStage`、`FlashMathStage` 統一使用 `aspect-square`（`host` 與 `projector` 皆以正方形為基準，並依 `landscape:` / `dvh` 限制最大尺寸以免在手機橫向或投影機裁切）。
   - `PuzzleCanvas` / `EnglishScrambleStage` 維持既有正方形。
2. **觀眾端鎖定不可滾動**：
   - `ProjectorRouter` 最外層使用 `h-dvh w-full overflow-hidden overscroll-none flex flex-col`。
   - 舞台容器 `flex-1 min-h-0 overflow-hidden`，`ViewerBuzzPanel` 改為 `shrink-0` 自然排版（移除 `fixed bottom-0` 與 `pb-36` 硬留白）。
   - 各遊戲 `*Projector` 外層從 `min-h-screen` 改為 `h-full min-h-0 w-full`（或支援 embedded flex height），避免超過 `100dvh`。
3. **舉手暱稱必填（雙層防護）**：
   - `ViewerBuzzPanel` 在 `nickname.trim()` 為空時，停用按鈕並提示 `請先輸入暱稱`；`onBuzz` 不送出空白名稱。
   - `appendBuzzEntry` 同步拒收空白名稱（直接回傳原陣列，不產生「匿名玩家」）。
4. **主持人關房踢出觀眾**：
   - `RoomMessage` 新增 `{ kind: 'room_closed'; hostToken: string }`。
   - `handleCloseRoom()` 關房前先送出 `room_closed`，再關閉 transport。
   - 觀眾端收到 `room_closed` 後關閉連線，顯示乾淨的「主持人已關閉房間」畫面並提供「回到首頁」按鈕。

## Acceptance Criteria

- [x] `BopomofoStage`、`WordCueStage`、`FlashMathStage` 在直向與橫向皆為 `aspect-square` 且依可視高度縮放。
- [x] 觀眾端使用 `h-dvh overflow-hidden overscroll-none`，`ViewerBuzzPanel` 為 `shrink-0`（非 `fixed`），直橫向不重疊不滾動。
- [x] `ViewerBuzzPanel` 未填暱稱時無法點擊送出並顯示提示；`appendBuzzEntry` 忽略空白名稱。
- [x] 主持人按 `關閉房間` 後，觀眾端立即顯示「主持人已關閉房間」畫面與「回到首頁」按鈕。
- [x] `oxlint`、`tsc -b`、`vitest run`、`npm run build` 全數通過。
