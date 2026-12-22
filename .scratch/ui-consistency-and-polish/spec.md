# Spec: UI 視覺一致性、手機排版修復、自訂主題與單機／互動解耦

- **Status**: resolved
- **Related**: `docs/adr/0001-ready-cover-and-round-flow.md`, `.scratch/viewer-mobile-ux/spec.md`

## Goals

1. **待機畫面小灰字隱藏**：`BopomofoStage`、`WordCueStage` 在 `covered === true` 時不顯示左上角 `詞擅團體` / `頭尾拼字` 水印。
2. **首頁預設進入待機畫面**：`TextDisassembleApp` 透過 `App.tsx` 初次載入即進入 `ReadyCover`（按 `翻開題目` 才顯示題目）。
3. **手機導航列不跑版**：頂部導航列第一排固定 `派對遊戲`（左）＋ `裝置互動`（右），第二排（或桌機同行）為遊戲按鈕列表並支援橫向捲動／緊湊排法；所有按鈕加 `whitespace-nowrap`。
4. **統一 `單機遊玩` 名稱**：`單機遊玩（防劇透）` → `單機遊玩`（加 `whitespace-nowrap`，避免手機折行）。
5. **統一控制卡片與 `全螢幕` 位置**：
   - `BopomofoPartyApp`、`EnglishWordCueApp` 的玩法設定與投影區塊統一使用白底金框卡片（`canvasBackground` + `frameInnerGold`）。
   - `FlashMathApp` 的 `全螢幕` 按鈕從模式 tab 旁移至投影控制列內，與其他遊戲一致。
   - 統一模式切換列高度與字級（`whitespace-nowrap`）。
6. **自訂主題（詞擅團體、頭尾拼字）**：在主題模式下拉選單加入「自訂主題」，選擇後出現輸入框讓主持人輸入任意主題並同步投影。
7. **單機遊玩與裝置互動解耦**：`App.tsx` 僅在非單機模式下透過 `roomTransport` 轉送狀態；在 `text-disassemble` / `english-scramble` / `flash-math` 切回 `單機遊玩` 時不推送新狀態到遠端房間（透過本地 `SyncChannel` 不變，或於遊戲切模式時標記）。

## Acceptance Criteria

- [x] `BopomofoStage` / `WordCueStage` 在 `covered === true` 時不渲染左上角小灰字。
- [x] 首頁初次開啟 `文字解體` 時顯示 `ReadyCover`，按 `翻開題目` 後才顯示畫布。
- [x] 所有遊戲按鈕文字皆為 `單機遊玩`（無 `（防劇透）`），且 `whitespace-nowrap`。
- [x] 手機窄螢幕頂部導航列結構穩定（`派對遊戲` + `裝置互動` 同排，遊戲列表單排橫滑不亂折）。
- [x] `BopomofoPartyApp`、`EnglishWordCueApp` 控制區塊與投影區塊皆採白底金框卡片；`FlashMathApp` 的 `全螢幕` 按鈕不再放在模式 tab 旁。
- [x] `詞擅團體` 與 `頭尾拼字` 在主題模式選「自訂主題」後可輸入自訂主題並即時更新舞台與同步投影。
- [x] `oxlint`、`tsc -b`、`vitest run`、`npm run build` 全數通過。

## 主操作列按鈕規則（2026-12-22 補充）

舞台下方主操作列的按鈕一律用 `src/platform/ActionButton.tsx`，不得手寫 class 或配色。同功能必須同文字、同 icon、同樣式：

| 功能 | icon（lucide） | 樣式 |
|---|---|---|
| `翻開題目` | `Eye`（只用於翻開） | `primary` |
| `公布解答`／`截止並揭曉`／`結束揭曉` | `Sparkles` | `primary`（`結束揭曉` 除外，見下） |
| `下一題`，題目進行中或封面蓋著 | `Dices` | `secondary` |
| `下一題`，公布解答後（或沒有公布步驟的遊戲） | `Dices` | `primary` |
| 重播、重置倒數 | `RotateCcw` | `secondary` |
| 重新打亂、重新洗牌 | `Shuffle` | `secondary` |
| `換左邊`／`換主題` 等局部重抽 | `RefreshCw` | `secondary` |

- 同一時間只有一顆 `primary`，就是當下的下一步；輔助按鈕一律 `secondary`。
- `公布解答` 與公布後的 `下一題` 會在同一位置互換，兩者都加 `min-w-[136px]`，避免寬度跳動。
- 特殊配色只有兩個例外：誰是臥底的 `結束揭曉`（琥珀色，提前結束整局）與 `判定猜中`（綠色）。隊伍送出鈕用隊伍色。新增例外要先寫進這裡。

## 全站按鈕規則（2026-12-22 補充，含主控台與房間視窗）

**尺寸**：文字按鈕一律用 `ActionButton`，只有兩種大小。

| `size` | 用在哪 |
|---|---|
| `md`（預設） | 舞台下方主操作列、整頁提示、整寬的主要按鈕（`建立互動房間`、`加入房間`）、觀眾手機面板 |
| `sm` | 卡片與工具列內，包含主控台、`裝置投影`、`裝置互動` 視窗、舉手列 |

**樣式**

| `variant` | 用途 | 例子 |
|---|---|---|
| `primary` | 該區塊的主要動作 | `開始抽人`、`開放搶答`、`投影戰績／頒獎台`、`隨機抽題`、`出題` |
| `secondary` | 其他動作 | `預覽戰績`、`清空順序（N）`、`開啟投影視窗` |
| `danger`（紅底） | 停掉進行中的動作，或確認破壞性操作 | `鎖定搶答`、`暫停輪播`、`確定關閉` |
| `danger-outline`（紅框） | 結束或關閉的入口 | `結束投影戰績`、`結束抽人`、`關閉房間` |

- 紅色按鈕只用 `PAPER_THEME.danger`，不得另寫色碼。
- 開新視窗的按鈕用 `ExternalLink`，複製連結用 `Copy`（成功後換 `Check`），結束投影用 `X`。
- 自訂內容的送出鈕（`出題`、`設定謎底`、`下一局使用`）一律 `primary` + `sm` + `Send`。
- 搶答控制只用 `BuzzControls`，主持頁與主控台共用同一份。
- `Eye` 在主操作列只代表 `翻開題目`；主控台的 `預覽戰績` 可沿用。

**刻意保留的例外**：名單與拆解列的小按鈕（±分數、隊長、釋出、手動淘汰、再拆一層／合併）、觀眾身分列（離開房間、全螢幕）、組別配色按鈕、推理筆記、觀眾舉手鈕與作答選項、題庫清單、導航列、浮動全螢幕鈕。

## 設定卡排版規則（2026-12-22 補充）

- 單選設定用 `ModeToggleBar`（左標題、右膠囊按鈕）；標題列放不下時單用 `PillGroup`。玩法模式放第一列。
- 例外：選項多到固定會換行的用分開的按鈕（算什麼東西的 `問法模式`、`TopicSelector` 主題）。
- 開關放在其下，以分隔線隔開（`grid gap-2.5 border-t pt-3`），文字在左、開關在右；參考 `瞎拼英文`。
- 收合卡一律用 `CollapsibleCard`：點整列展開或收起，右側只放箭頭，不另寫「展開／顯示」文字；預設收合。
