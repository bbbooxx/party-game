# Spec: ReadyCover 與「下一題／翻開題目」跨遊戲統一

- **Status**: resolved
- **ADR**: [docs/adr/0001-ready-cover-and-round-flow.md](../../docs/adr/0001-ready-cover-and-round-flow.md)

## Goals

1. 移除 `text-disassemble` 與 `english-scramble` 內 `ReadyCover` 裡面的按鈕，使 `ReadyCover` 成為純展示元件（與 `bopomofo-party`、`english-word-cue` 一致）。
2. 將 `翻開題目`（與 `下一題`）固定放在舞台外操作列。
3. `text-disassemble` 與 `english-scramble` 在 **單機遊玩** 按 `隨機抽題`（或遮罩狀態按 `下一題`）時，一律**先蓋上遮罩**，待按 `翻開題目` 才顯示題目；**主持人控制台** 維持直接顯示方便預覽微調。

## Non-goals

- 不變更 `bopomofo-party`、`english-word-cue`、`flash-math` 的既有外部操作列與同步邏輯。
- 不變更 `text-disassemble`／`english-scramble` 的雙視窗投影同步協議（`待機 → 推送題目`）。

## Acceptance Criteria

- [x] `ReadyCover` 在 4 款使用它的遊戲中皆不含任何按鈕。
- [x] `text-disassemble` 單機模式下，遮罩時底部操作列顯示 `翻開題目` 與 `下一題`；按 `隨機抽題` 會先蓋上遮罩。
- [x] `english-scramble` 單機模式下，遮罩時舞台外操作列顯示 `翻開題目` 與 `下一題`；按 `隨機抽題` 會先蓋上遮罩。
- [x] `text-disassemble` 與 `english-scramble` 在主持人模式下，抽題不會蓋上遮罩。
- [x] `tsc -b`、`npm run lint`、`npm test -- --run` 全數通過。
