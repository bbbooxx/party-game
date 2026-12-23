# ADR 0005：裝置互動房間、主控台排版與寬版舞台規範

- **Status**: accepted
- **Date**: 2026-12-21
- **Related**: [ADR 0001](./0001-ready-cover-and-round-flow.md), [ADR 0002](./0002-page-layout-and-card-system.md), [ADR 0003](./0003-device-projection-control.md), [ADR 0004](./0004-unified-single-mode-and-collapsible-host-tools.md)

## Context

新增「裝置互動」房間功能後（分組、預建名單認領、即時分數、組別戰績頒獎台、隨機抽人、1A2B 隊長競速），出現多個與單機雙視窗不同的架構與 UX 邊界問題：
1. 主控台視窗與純大螢幕投影若使用 `viewer` 角色，會被誤算進觀眾人數，造成關房時重複確認。
2. 同源多分頁若共用同一個 `BroadcastChannel`，會觸發 `BroadcastChannel ↔ Supabase Realtime` 無限回聲風暴。
3. 多分頁各自建立 Supabase client 時若開啟 auth session persistence，會互搶 `localStorage` auth lock 造成斷線。
4. 5 組戰績排行與大量抽人名單塞在 560px 正方形舞台會爆框裁切。

## Decision

1. **房間角色隔離（`RoomPeerRole`）**
   - 支援四種角色：`'host' | 'viewer' | 'roster' | 'screen'`。
   - 導航列的人數是**已加入的成員數**（`claimedCount`）；`viewerCount` 是開著房間頁的連線數，含還沒輸入名稱、已按離開和剛關掉尚未逾時的頁面，只在 `裝置互動` 視窗標示為「台連線」。
   - 有人加入或有觀眾連線時，關房要二次確認。`viewerCount` **僅計算 `'viewer'`**；主控台（`'roster'`）與純投影幕（`'screen'`）皆不列入觀眾人數。
2. **純大螢幕投影模式（`?room=XXXX&mode=projector&view=screen`）**
   - 跳過 `ViewerIdentityGate`、隱藏頂部身分列與底部舉手列與手機面板，專供現場大螢幕與投影機使用。
   - 統一透過 `openRoomProjectorWindow(roomId)`（`useProjectorWindow.ts`）開啟 `1280×800` 視窗；當 Host 已開房時，各遊戲內的「開啟投影視窗」會自動導向同一個房間大螢幕 URL。
3. **通道隔離與 Supabase Realtime 穩定性**
   - `ProjectorRouter` 在有房號時必須使用隔離通道 `${channelName}:room:${roomId}`，避免遠端 `SYNC_STATE` / `PROJECTOR_READY` echo 回 Host。
   - Realtime-only Supabase client 一律設定 `auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }`，並對非主動 `close()` 的斷線加入上限 10s 的指數退避重連。
4. **寬版舞台共用 `StageFrame`**
   - 單題遊戲維持正方形 `StageFrame`（`layout="square"`）；例外：`選我正解` 的手機直向畫面為 3:4，避免作答時選項被擋住。
   - 多欄戰績排行（`AwardsPodiumView`）與多人抽人舞台（`DrawStageView`）統一使用 `StageFrame` 的 `layout="wide"`（不手刻重複外框），並在 `overflow-y-auto` 容器內以 `my-auto` 避免溢位裁切頂部。
5. **主控台分類與最多 5 欄**
   - `RosterManagerView` 分為 4 個 `<section>`：**投影與場控** / **戰績與頒獎** / **隨機抽人** / **名單管理**。
   - 組別欄位依 `getTeamColumnGridClass` 動態切 2–5 欄；每組 **12 位以內不顯示內部捲軸**。
   - 顯示連線狀態膠囊（`ROOM_STATUS_META`），且初始同步每 1.5s 重試、6s 超時顯示「重新同步／回到首頁」。斷線重連後也重新檢查：先保留原名單，6s 仍無回應才換成上述畫面，主持人一回應就自動恢復。
6. **成員名稱長度上限**
   - 統一透過 `sanitizeMemberName`（`MAX_MEMBER_NAME_WIDTH = 12`：全形／CJK 算 2、英數算 1 → 最多 6 個中文字或 12 個英文字元），輸入框搭配 IME composition 保護。
7. **視窗與連結用詞統一**（2026-12-22 補充）
   - **投影視窗**：本機開啟的大螢幕頁；按鈕一律 `開啟投影視窗`。
   - **投影連結／投影裝置**：給平板、電視的 `view=screen` 連結；按鈕 `複製投影連結`，僅放在**主控台**（觀眾可見的 `裝置互動` 視窗不放，避免掃錯）。
   - **加入連結**：觀眾手機加入用；按鈕 `複製加入連結`。
   - 複製連結統一用 `useCopyLink`；剪貼簿不可用時（區網 http）以 `CopyLinkFallback` 顯示可手動複製的網址。
   - **主控台**：`?mode=roster` 頁（標題與按鈕 `開啟主控台`）；**QR 視窗**：`開啟 QR 視窗`。
   - 所有彈出視窗統一經 `openNamedWindow`：同名視窗已開啟**且停在同一網址**（忽略 `game` 參數）時不重新載入，改提示「{名稱}已開啟，請切換到該視窗查看」；被瀏覽器阻擋時提示允許彈出視窗。
8. **失效的房間連結**（2026-12-22 補充）
   - 觀眾與純投影端連線後每 1.5s 重試、6s 仍收不到主持人的 `roster_sync`，即顯示「找不到房間」，再 5s 自動回到首頁；期間主持人若回應則立即恢復。自身斷線時不計時，每次重新連線後都重新檢查，避免斷線期間錯過關房通知而一直停在舊畫面。每次按 `加入房間` 都重新檢查，避免手機留著已關閉房間的舊頁面而一直停在「確認中…」。
   - 以主持人模式啟動時清空 `window.name`，避免由彈出視窗「回到首頁」後重新開房時把自己導走。
9. **搶答**（2026-12-23 補充；規則在 `src/platform/buzz.ts`）
   - 只有主持頁能改狀態，每次都送完整的 `buzz_state`（啟用、開放、舉手順序）。
   - 手機按下後顯示「舉手中…」，看到自己在順序裡才顯示「已舉手」，3s 沒確認可再按。
   - 只收已加入的成員，名稱由主持頁查名單；同一支手機在清空前只能舉手一次，離開或改名都保留原紀錄。
   - 鎖定不清空順序，關閉搶答功能才會。

## Consequences

- 多視窗同時開房、控分、抽人、切換遊戲皆零迴圈、零誤算人數、不斷線。
- 5 組戰績（組別在上＋組內前 3 貢獻長條堆疊在下）與分組抽人（依組別多欄合併）在大螢幕皆清楚易讀。
- 全站所有舞台外框仍收斂於單一 `StageFrame` 元件。
