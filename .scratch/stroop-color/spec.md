# Spec: 不可以色色（Stroop 色字干擾）

- **Status**: resolved
- **Related**: `docs/adr/0001-ready-cover-and-round-flow.md`, `docs/adr/0002-page-layout-and-card-system.md`

## Overview

經典 Stroop 色字干擾派對遊戲：舞台顯示一個帶有顏色的文字（例如用**藍色**寫的「**紅**」），玩家依指令（唸顏色／唸文字）即時喊出正確答案。零題庫成本，演算法自動出題。

## Requirements

1. **10 個高對比常見色（避開白底看不清的白色）**：
   - `紅` (RED)、`藍` (BLUE)、`綠` (GREEN)、`黃` (YELLOW / 琥珀黃)、`紫` (PURPLE)、`橘` (ORANGE)、`粉` (PINK)、`棕` (BROWN)、`灰` (GRAY)、`黑` (BLACK)。
2. **語言三選一**：
   - `zh`（中文）、`en`（英文）、`mixed`（中英混合，每張隨機抽中文或英文顯示）。
3. **逐張搶答，支援手動與自動輪播**：
   - **手動模式**：按 `翻開題目` / `預覽題目`、`下一題` 逐張切換。
   - **自動輪播**：按 `開始自動輪播` / `暫停輪播`，依設定秒數（`0.8s–4.0s`，步進 `0.1s`，預設 `1.5s`）自動換張，換張時直接顯示新卡不重新蓋遮罩，並同步投影（主持人模式下）。
4. **干擾設定**：
   - `必定色字不符`（`forceMismatch`，預設 `true`）：保證文字意義 ≠ 實際字色。
   - `隨機切換指令`（`randomPrompt`，預設 `false`）：關閉時固定為「唸顏色」；開啟時每張隨機為「唸顏色」或「唸文字」。
5. **平台一致性（ADR 0001 / 0002）**：
   - 歸類於 `category: 'puzzle'`（與文字解體、瞎拼英文、算什麼東西並列左區）。
   - 使用 `GamePageLayout`、`SoloHostModeToggle`、`StageFrame`、`ReadyCover`、`ProjectorControlCard`。
   - 單機遊玩不推送投影／裝置互動；主持人控制台可看當下標準答案（例如：`正解：藍色 (BLUE)`），投影端僅收安全 payload（無解答欄位）。
   - 初次載入、頂部導航切換、模式切換、按 `下一題`（手動）時先蓋上 `ReadyCover`（自動輪播除外）；主持人控制台遮罩時為 `預覽題目`，按 `推送題目` 自動掀開本機畫布並推送投影；按 `下一題` 若投影端進行中則自動回待機。

## Acceptance Criteria

- [x] 10 色皆有高對比 hex 色票與中英文標籤。
- [x] 支援中文／英文／中英混合、`必定色字不符`、`隨機切換指令`、手動與自動輪播（含秒數滑桿）。
- [x] 雙視窗／裝置互動同步無劇透，單機遊玩完全解耦。
- [x] `oxlint`、`tsc -b`、`vitest run`、`npm run build` 全數通過。
