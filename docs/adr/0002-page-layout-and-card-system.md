# ADR 0002：統一頁面骨架、560px 欄寬與卡片視覺系統

- **Status**: accepted
- **Date**: 2026-12-21
- **Related**: [ADR 0001](./0001-ready-cover-and-round-flow.md)

## Context

5 款遊戲先前各自撰寫外層容器、標題字級、舞台尺寸、按鈕與開關樣式，導致切換頂部導航分頁時出現肉眼可見的上下與左右跳動，且手機版 iOS Safari 會發生 `aspect-square` 溢位跑版。

## Decision

所有遊戲統一共用以下版面與視覺 tokens（新增遊戲必須直接沿用）：

1. **全域捲軸防跳動**：`src/index.css` 設定 `html { scrollbar-gutter: stable; }`，消除長短頁面切換時的水平位移。
2. **共用頁面外殼**：使用 `src/platform/GamePageLayout.tsx`（含 `GameHeader`）：
   - `<h1>`：`text-2xl font-normal tracking-[0.2em] sm:text-3xl`
   - 副標 `<p>`：`text-sm tracking-wider`（`PAPER_THEME.inkMuted`）
   - 外層間距：`px-4 py-6 sm:py-8`；`<main>`：`my-4 flex w-full max-w-[min(92vw,560px)] flex-col items-center gap-4`
3. **共用正方形舞台**：使用 `src/platform/StageFrame.tsx` 與 `src/platform/theme.ts` tokens：
   - Host：`w-full max-w-[min(92vw,560px)] aspect-square shrink-0`
   - Projector：`w-full max-w-[min(88vw,78dvh,640px)] aspect-square shrink-0 landscape:max-w-[min(68dvh,560px)]`
   - 內外層皆加 `overflow-hidden`，避免 iOS Safari flex-col 下 `aspect-square` 溢位。
4. **固定垂直層級順序**（第 5 層見 [ADR 0004](./0004-unified-single-mode-and-collapsible-host-tools.md)）：
   1. 標題區（`GameHeader`）
   2. 正方形舞台（`StageFrame`）
   3. 主操作列（緊貼舞台正下方，按鈕一律用 `src/platform/ActionButton.tsx`；icon 與 `primary`／`secondary` 對照見 `.scratch/ui-consistency-and-polish/spec.md`）
   4. 常駐控制與設定卡：**`裝置投影`（共用 `src/platform/ProjectorControlCard.tsx`）在上** → **遊戲設定／規則卡／示範題庫在下**
   5. 預設收合的進階工具卡：`自訂出題`、`答案預覽`／`答案核對`、`單字拆解微調`
   - **玩法模式**（`1A2B`／`詞擅團體`／`頭尾拼字`，2026-12-22 修訂）：用 `ModeToggleBar`（左標題、右膠囊按鈕）放在設定卡第一列，不得放在舞台上方，讓所有遊戲的舞台同高。舞台只以文字顯示目前模式（封面副標與題目左上角），不放可點的切換鈕。因模式而出現的卡片（如主題選擇）放在設定卡下方，避免切換時按鈕位移。
5. **統一卡片與開關樣式**：
   - 所有白底卡片：`rounded-2xl border p-4 shadow-sm`（`canvasBackground` + `frameInnerGold`），卡片間距一律 `gap-4`。
   - 卡片內按鈕與開關 pill：米白底金框（`pageBackground` + `frameInnerGold`）、`text-sm whitespace-nowrap`。
   - 在 `560px` 寬度內，長文案開關群組採 `grid-cols-2 gap-2.5`（避免 `sm:grid-cols-4` 撐爆）。
6. **待機畫面一致性**：`ReadyCover` 統一含星星 icon 與 `whitespace-nowrap` 自適應標題；`covered === true` 時不顯示左上角水印小灰字。
7. **遊戲註冊表與頂部導航**：遊戲清單定義於 `src/platform/games.ts`（陣列順序即導航順序，不分群），Host／Projector 元件映射集中於 `src/platform/gameRegistry.tsx`，`App.tsx` 不手寫個別遊戲分支。

## Consequences

- 瀏覽器 `1280×900` 實測切換 5 個頂部分頁，標題、舞台與主操作按鈕 `top` 與尺寸 **0px 跳動**。
- 未來新增遊戲直接註冊於 `games.ts` / `gameRegistry.tsx` 並套用 `GamePageLayout`、`ModeToggleBar`、`StageFrame`、`ProjectorControlCard`、`ReadyCover` 即可保持全站一致。
