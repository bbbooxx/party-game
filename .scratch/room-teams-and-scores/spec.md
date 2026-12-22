# Spec：裝置互動 — 分組、名單認領、記分與頒獎台

- **Status**: resolved
- **後續調整**（以較新的規格為準）：
  - 加減分按鈕由 `-2/-1/+1/+2` 簡化為 `-1/+1`。
  - `釋出 / 踢出` 按鈕統一叫 `踢出`。
  - 管理頁改名「主控台」，版面、角色隔離與名稱長度上限見 ADR 0005。
  - 現場投票已改版為「選我正解」，見 `.scratch/live-vote-quiz/spec.md`。
- **Date**: 2026-12-21
- **No Database**: 使用現有 Supabase Realtime Broadcast + Host 瀏覽器記憶體／`localStorage` 單一權威狀態。

## 目標

擴充「裝置互動」房間功能，讓主持人開房即可管理 **分組（2～5 組 A～E）**、**預建名單認領（防重複認領、標記臨時加入）**、**指定隊長**、**組別／個人分數（`-2 / -1 / +1 / +2`）** 與 **投影頒獎台**；觀眾手機掃碼加入後常駐顯示身分／組別顏色／分數與「離開房間」，並直接套用該身分到 **舉手搶答** 與 **現場投票**（移除重複填寫暱稱的輸入框）。

## 設計約束

- 嚴格延用現有共用元件與 tokens：`PAPER_THEME`、`SwitchTrack`、`StageFrame`、`ReadyCover`、`FullscreenButton`、`GamePageLayout`。
- 組別高對比色票：
  - `A`：`#2F3B52`（海軍藍）
  - `B`：`#C85A3F`（磚紅）
  - `C`：`#2F855A`（森綠）
  - `D`：`#B7791F`（琥珀）
  - `E`：`#6B46C1`（梅紫）

## 功能規格

### 1. 主持人開房設定（`RoomProjectionModal`）
- 啟用分組 Switch（`SwitchTrack`），開啟時可選 **2～5 組**（`A/B/C/D/E`）。
- 預建名單 textarea：一行一個名字；支援 `王小明,A`（或全形逗號 `，`）指定預設組別。
- 開房後保留：QR Code、房間代碼、開放搶答／舉手順序、**開啟組別與分數管理視窗**（`?room=XXXXXX&mode=roster`）按鈕、關閉房間。

### 2. 名單認領與併發仲裁（`roomRoster.ts` + `roomSync.ts`）
- 每個成員具備：`id`、`name`、`teamId: TeamId | null`、`isCaptain: boolean`、`isManual: boolean`（手動輸入加入者為 `true`，預建名單為 `false`）、`claimedByClientId: string | null`、`score: number`（不分組時使用）。
- **Host 單一權威**：觀眾送出 `CLAIM_MEMBER`（認領或臨時手動輸入）→ Host 驗證該成員尚未被其他 `clientId` 認領 → 成功送 `CLAIM_ACK` 並廣播最新 `ROSTER_SYNC`；失敗送 `CLAIM_REJECTED`（理由：`已被其他人認領`）。
- **離開房間**：觀眾按「離開房間」送 `LEAVE_ROOM` → Host 清除 `claimedByClientId`（預建名單回到未認領、組別保留或依設計重設；`isManual` 成員可直接移除或釋出，此處釋出時**清空組別並移除臨時成員**，預建成員則釋出 `claimedByClientId` 與清除 `isCaptain`）→ 觀眾清除 `localStorage`。
- **切 app 續接**：觀眾以 `localStorage` 記住 `roomCode`、`memberId`、`clientId`，重開頁面自動送 `ROSTER_REQUEST` / 續接確認；若被主持人踢出或關房則清空並回到加入畫面。

### 3. 觀眾手機端（`ViewerIdentityGate` + 身分列）
- 尚未確認身分時，顯示加入介面：
  - 若有未認領的預建名單：列出名單按鈕（已認領變灰 disabled，未認領可點選）。
  - 下方保留「臨時手動輸入名稱」輸入框＋送出按鈕。名單裡有預建成員時，主持人端才標記 `臨時加入`；沒有預建名單時大家都是自己輸入，不標記。
  - 若房間啟用分組：組別必選（預建名單已有組別時固定用該組，觀眾不能改；要換組由主控台調整）。
- 加入後常駐頂部身分列：色點＋姓名＋組別（含「隊長」標記）＋（若公開分數則顯示）組別／個人分數＋**`離開房間`** 按鈕。
- **舉手搶答 (`ViewerBuzzPanel`) 與現場投票 (`LiveVoteStage`)**：移除原本手動填寫暱稱欄位，直接使用已認領身分與組別顏色。

### 4. 獨立管理頁（`?room=XXXXXX&mode=roster`，`RosterManagerView`）
- 延用 `GamePageLayout` 與卡片視覺 tokens。
- 頂部控制：
  - **`觀眾端顯示分數`** Switch（`SwitchTrack`）
  - **`投影頒獎台`** Switch / 按鈕（一鍵將所有投影視窗與觀眾手機切換至頒獎台畫面，再按一次結束）
  - 手動新增名單（支援選填組別）
- 分組模式：依組別（A～E）分卡片顯示組色、組別分數、`[-2] [-1] [+1] [+2]` 按鈕、組員列表（標記 `臨時加入`／`已連線`、`隊長` 切換、調組下拉、`釋出 / 踢出`）。
- 不分組模式：單一列表顯示每位成員個人分數與 `[-2] [-1] [+1] [+2]` 按鈕、標記 `臨時加入`、`釋出 / 踢出`。
- 同裝置或跨裝置同步：透過現有 `BroadcastChannel`（或 room bridge）＋ Supabase Realtime Broadcast 即時同步 Host 權威狀態。

### 5. 頒獎台投影（`AwardsPodiumView`）
- 當 Host 開啟 `showPodium: true` 時，投影視窗與觀眾手機統一覆蓋顯示頒獎台（延用 `StageFrame`）。
- 依分數由高至低排序，呈現前 3 名頒獎台階梯（同分並列顯示）與完整排行榜。

## 驗收條件

1. 單元測試覆蓋 `roomRoster.ts`（解析名單、認領/拒絕、臨時加入、離開釋出、調組、隊長、加減分、頒獎排序）。
2. `ViewerBuzzPanel` 與 `LiveVoteStage` 在有房間身分時不再要求輸入暱稱，直接帶出姓名與組色。
3. `oxlint` 0 warnings / 0 errors、`vitest run` 全綠、`npm run build` 通過。
