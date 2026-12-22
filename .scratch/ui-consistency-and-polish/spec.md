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
- 特殊配色只有三個例外：誰是臥底的 `結束揭曉`（琥珀色，提前結束整局）、`判定猜中`（綠色），以及不可以色色的 `暫停輪播`（紅色）。新增例外要先寫進這裡。

## 設定卡排版規則（2026-12-22 補充）

- 模式選擇用 `ModeToggleBar` 放第一列（左標題、右膠囊按鈕）。
- 開關放在其下，以分隔線隔開（`grid gap-2.5 border-t pt-3`），文字在左、開關在右；參考 `瞎拼英文`。
