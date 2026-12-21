# 1A2B（猜數字 / Bulls and Cows）Spec

## 目標

新增經典邏輯推理派對遊戲 **1A2B（猜數字）**，同時支援：
- **A 模式：同謎底 · 輪流接力（公開推理）** — 不依賴手機，主持人輸入或現場口頭報數，大螢幕公開每次猜測與 `xAyB`，有撿尾刀／送頭的派對氣氛。
- **B 模式：同謎底 · 各組獨立競速（隊長代表輸入）** — 需搭配「裝置互動」房間與分組；同組共享自己組的推理紀錄，但**僅由隊長輸入並送出**，大螢幕只顯示各組即時戰況條，先猜中 `4A0B` 者獲勝。

## 遵循平台規範

- **ADR 0001**：使用純 `ReadyCover`（無內嵌按鈕），外部固定操作鈕（`開始回合` / `下一題`），所有模式預設蓋上等待開始。
- **ADR 0002**：使用 `GamePageLayout` 與 `StageFrame`（560px 主欄、5 層順序、`rounded-2xl p-4 gap-4`、`scrollbar-gutter: stable`）。
- **ADR 0003**：使用共用 `ProjectorControlCard`（標題 `裝置投影`、單一 `同步投影` 開關，不手刻投影區塊）。
- **ADR 0004**：單一頁面模式（不設 `單機 / 主持人` 切換），`答案預覽` 與 `自訂謎底` 等劇透／主持人工具卡片預設折疊。
- 共用既有元件與 tokens：`SwitchTrack`、`PAPER_THEME`、`TEAM_META`、`StageFrame`、`FullscreenButton`。

## 規則與設定

1. **位數（`digitLength`）**：`3` / `4`（預設）/ `5` 位。
   - 數字範圍 `0`–`9`，不可重複，**允許 `0` 放在首位**（例如 `0123`）。
2. **遊戲模式（`playMode`）**：
   - `relay`（A：輪流接力，預設）— 所有人看同一份公開猜測紀錄。
   - `race`（B：各組競速，需房間＋分組＋隊長）— 各組獨立猜測同一組謎底，過程互不可見。
3. **次數上限（`maxAttempts`）**：`無上限`（預設）/ `7` / `8` / `10` 次。
   - `relay` 模式為全場總次數；`race` 模式為**每組各自**的次數上限。
4. **單回合倒數（`turnSeconds`）**：`關閉`（預設）/ `15` / `20` / `30` / `45` / `60` 秒。
   - `relay` 模式倒數歸零時提示「時間到！換下一組」並重置計時（可由主持人手動跳下一組）。
   - `race` 模式倒數作為整局倒數或每手思考限時（MVP 先做 `relay` 單手倒數 + `race` 總計時統計用於顯示完賽耗時）。
5. **推理筆記列（`allowNotes`）**：主持人開關（預設 **開**）。
   - 開啟時提供 `0`–`9` 數字標記列，可循環切換狀態：`未標記` → `排除（灰刪線）` → `確定（綠框）`。
   - 關閉時隱藏筆記列，作為硬核無輔助模式。
6. **答案來源**：
   - 預設隨機產生不重複數字。
   - 折疊卡片「自訂謎底」（ADR 0004 預設收合）允許主持人手動指定謎底。
   - 折疊卡片「答案預覽」（ADR 0004 預設收合）供主持人核對答案。

## 畫面與角色設計

### 主持人端（Host）
- **第 1 層**：標題（`1A2B`）與簡短副標。
- **第 2 層**：`StageFrame`（`ReadyCover` → 遊戲中呈現公開紀錄／各組競速戰況條 → 揭曉答案）。
  - `relay` 模式：公開的猜測紀錄清單（序號、組別色標［選填］、猜測數字、`xAyB` 結果），若開啟 `allowNotes` 顯示 `0–9` 標記列。
  - `race` 模式：各組即時戰況條（組名、已猜次數 / 上限、最佳成績如 `2A1B`、是否猜中與完賽秒數／名次）。
- **第 3 層**：主要操作鈕（`翻開／開始`、`下一題`、`揭曉答案`；`relay` 模式下包含數字輸入列與送出鍵，擋重複數字與錯誤位數）。
- **第 4 層**：`ProjectorControlCard`（`裝置投影` + `同步投影`）。
- **第 5 層**：設定卡片（模式 A/B、位數 3/4/5、次數上限、單回合倒數、開放推理筆記）。
- **第 6 層**：折疊主持人工具卡片（`自訂謎底`、`答案預覽`，預設收合）。

### 投影視窗（Projector / `view=screen`）
- `ReadyCover` → 進行中畫面：
  - `relay`：大字公開猜測紀錄 + 最近一筆 `xAyB` 強調顯示 + 倒數計時條（若有開）。
  - `race`：各組即時戰況條（隱藏具體數字與過程，避免互相抄襲）+ 猜中時慶祝揭曉。
- **絕不顯示**謎底，直到主持人揭曉或猜中結束。

### 觀眾手機（`?room=XXXXXX&mode=projector`，`race` 模式）
- 畫面顯示 **自己這組** 的猜測歷史與 `0–9` 推理筆記（若主持人開放）。
- **僅隊長（`member.isCaptain === true`）** 顯示數字輸入框與「送出猜測」按鈕。
- 非隊長隊員顯示提示：「由隊長代表送出猜測」，但一樣能即時看到自己組的紀錄與筆記協助推理。
- **安全與防作弊**：
  - 謎底 **絕不** 廣播給觀眾手機（僅留在 Host 記憶體中）。
  - 隊長送出 `guess_submit` 指令到 Host → Host 權威驗證位數、不重複、次數上限與計算 `xAyB` → 回傳：
    - 私有紀錄 `team_guess_sync`（僅該組顯示）
    - 公開摘要 `race_progress`（組名、已猜次數、最佳 `xAyB`、名次）給大螢幕與所有觀眾。

## 領域邏輯（純函式 + 單元測試）

新模組 `src/games/bulls-and-cows/engine.ts`：
- `generateSecret(length: DigitLength): string` — 不重複隨機數字，允許前導 `0`。
- `validateGuess(guess: string, length: DigitLength): { ok: true } | { ok: false; reason: string }` — 檢查純數字、長度、無重複。
- `evaluateGuess(secret: string, guess: string): { a: number; b: number; label: string }` — 精準計算 `xAyB`。
- `isBetterHint(candidate, currentBest): boolean` — 比較最佳進度（A 優先，再比 B）。
- `cycleNoteState(current: NoteState): NoteState` — `'none' | 'excluded' | 'confirmed'` 循環切換。

## 檔案規劃

- `src/games/bulls-and-cows/types.ts`
- `src/games/bulls-and-cows/engine.ts` + `engine.test.ts`
- `src/games/bulls-and-cows/BullsAndCowsApp.tsx`
- `src/games/bulls-and-cows/BullsAndCowsProjector.tsx`
- `src/games/bulls-and-cows/components/BullsAndCowsStage.tsx`
- `src/games/bulls-and-cows/components/NotePalette.tsx`
- 註冊進 `src/platform/games.ts` 與 `src/platform/gameRegistry.ts`
- 協定擴充（Phase 2 / `race` 模式）：在 `src/platform/roomSync.ts` 與 `src/App.tsx` 增加 `bac_guess`、`bac_team_sync`（謎底只留在 Host）。

## 驗收標準

1. 3 / 4 / 5 位數皆支援前導 `0`、正確擋重複數字與錯誤長度。
2. `evaluateGuess` 涵蓋 `5028` 對 `5139`→`1A0B`、`2850`→`0A4B`、`5280`→`1A3B`、`5028`→`4A0B`。
3. A 模式（輪流接力）在單機與房間投影皆可順暢遊玩，倒數與次數上限正常運作。
4. B 模式（各組競速）僅隊長可送出猜測，同組隊員即時共享自己組的紀錄，他組與大螢幕只看到次數與最佳 `xAyB`，謎底全程不外流至觀眾端。
5. `開放推理筆記` 開關可控制 `0–9` 標記列顯示。
6. 完整符合 ADR 0001～0004，`oxlint` / `vitest` / `npm run build` 全過。
