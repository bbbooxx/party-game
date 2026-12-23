# ADR 0006：手機互動由各遊戲自己負責

- **Status**: accepted
- **Date**: 2026-12-23
- **Related**: [ADR 0003](./0003-device-projection-control.md), [ADR 0005](./0005-room-interaction-and-manager-ux.md)

## Context

1A2B、選我正解、誰是臥底、發牌員都能用手機操作，但每種操作都是平台認得的獨立訊息。新增一款要改 `roomSync.ts` 的型別與驗證、`App.tsx` 約 8 處，再加一個 bridge；漏改驗證或轉送仍能編譯，而且模擬房間不跑驗證，測試抓不到。

## Decision

1. **一款遊戲一個 `phone.ts`**：用 `definePhonePlay`（`src/platform/phonePlay.ts`）宣告，操作與私密內容的驗證都是必填。主持頁用 `subscribeActions`／`sendPrivate`，手機的舞台與面板用 `usePhone`。
2. **房間只有兩種遊戲訊息**：`phone_action`（手機 → 主持頁）與 `private_content`（主持頁 → 手機）。平台只檢查外層，內容由遊戲驗證。模擬房間跑同一套 `isRoomMessage`。
3. **平台負責認人**：主持頁依名單找出成員再交給遊戲，沒加入的手機一律忽略。遊戲以成員為準，不自己用 `clientId` 查名單。`clientId` 只用來認出「同一支手機」：
   - 手動輸入的名稱離開後會換成新成員，`誰是臥底` 的座位和 `選我正解` 的票、淘汰狀態跟著手機走，換名字不能復活。
   - `選我正解` 同一支手機一題只算一票；分數給投票時的名稱。
   - `誰是臥底` 的報名記手機，下一支認領同一名稱的手機不算已報名。
   - 舊房間的對局、票和淘汰都不帶進新房間（`subscribeRoomOpened`）。
4. **私密內容依成員送，每次都是完整的一份**：沒列到的成員就是沒有內容。整組共用時，同一份內容列出多位成員，不要逐人複製，以免訊息過大。
5. **手機面板登記在 `gameRegistry` 的 `renderPhonePanel`**：大螢幕、頒獎台、抽人、尚未加入、待機時由平台統一不顯示；其他條件由遊戲決定，可以回傳 `null`。
6. **關閉 `同步投影` 就收起手機面板**：`SET_STANDBY` 會清掉手機上的遊戲狀態，四款一致。
7. **投票一定要開房間**：沒開房間的投影視窗只能觀看。原本的本機投票（`VOTE_CAST`）因為名稱輸入框早已移除而無法使用，2026-12-23 移除。

## Consequences

- 新增手機互動只需要動該遊戲的資料夾和 `gameRegistry`，`App.tsx` 不 import 任何遊戲。
- 去重、過期與改答案的規則各遊戲確實不同，留在各遊戲，不做共用抽象。
- 舊版與新版頁面的手機操作不相容；部署後主持頁和手機都要重新整理兩次：第一次可能仍是 PWA 快取的舊版，同時在背景更新。
- 私密內容仍廣播給整個房間（已接受的風險，見 `.scratch/remote-room-and-buzz/spec.md`）。要改成只送給該支手機時，只需要改平台。
- 早期 spec 提到的 `uc_*`、`bac_*`、`vote_cast` 等訊息與 `*HostBridge` 已由本 ADR 取代。
