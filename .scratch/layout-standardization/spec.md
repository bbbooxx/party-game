# Spec: 5 款遊戲標題與 5 層版面結構標準化

- **Status**: resolved
- **Related**: `docs/adr/0001-ready-cover-and-round-flow.md`, `.scratch/ui-consistency-and-polish/spec.md`

## Goals

統一全部 5 款遊戲（`文字解體`、`詞擅團體`、`算什麼東西`、`瞎拼英文`、`頭尾拼字`）的視覺層級與區塊順序：

1. **① 標題區（`GameHeader` 共用元件）**：
   - `<h1>`：`text-2xl font-normal tracking-[0.2em] sm:text-3xl`
   - 副標 `<p>`：`text-sm tracking-wider`（顏色 `PAPER_THEME.inkMuted`）
   - `<header>`：`flex flex-col items-center gap-1.5 text-center`
2. **② 模式切換列**：維持統一的 `rounded-2xl border p-1 shadow-sm`、`whitespace-nowrap`。
3. **③ 正方形舞台**：維持共用 `<StageFrame />`。
4. **④ 主操作列（一律緊貼舞台正下方）**：
   - `文字解體` 將原本在頁面最底部的 `<footer>`（`翻開題目`／`下一題`／`公布解答`／`重播組裝動畫`／`一鍵復原打亂`／`重新打亂`／`組裝動畫`）移到舞台正下方，與其他 4 款遊戲完全一致。
   - 按鈕尺寸統一為 `rounded-xl px-4 py-2 text-sm tracking-wider shadow-sm`。
5. **⑤ 遊戲設定與投影控制卡片**：皆為白底金框、`w-full max-w-[min(92vw,560px)]`，卡片內按鈕與開關 pill 為米白底金框。

## Acceptance Criteria

- [x] 5 款遊戲皆使用共用 `<GameHeader />`，標題與副標字級、字距、間距完全一致。
- [x] `文字解體` 的 `翻開題目`／`下一題`／`公布解答` 位於舞台正下方（與其他 4 款相同），不再置於頁面底部 `<footer>`。
- [x] 5 款遊戲主操作按鈕皆採用統一 `rounded-xl` 尺寸與配色。
- [x] `oxlint`、`tsc -b`、`vitest run`、`npm run build` 全數通過。
