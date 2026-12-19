Status: ready-for-agent

# 派對遊戲平台全倉 Audit 修補與精簡重構規格書

## Problem Statement

經過 `/ponytail-audit` 全倉品質體檢後，系統雖已具備 5 款完整可玩的派對遊戲與 200 項通過測試，但仍存在以下具體缺陷與技術債：
- **離線與雙視窗邊界缺陷**：PWA 預快取規則遺漏忽略 `game` 參數（斷網開其他遊戲投影視窗可能失敗）；「文字解體」`scrambled` 投影 payload 未遮蔽 `id` / `charIndex` / `targetSlot`，且彈出投影視窗漏傳 `gameId`；`ProjectorRouter` 切換遊戲未清理舊狀態導致切回時閃現過期畫面。
- **操作細節與無障礙缺陷**：「詞擅團體」開啟允許重複後單邊重骰可能抽到同一個注音；`useFullscreen` 未擋中文組字與長按連發；`syncChannel` fallback 缺少 `pathname` 隔離與完整欄位驗證。
- **遺留垃圾與重複樣板膨脹**：`public/icons.svg` 等 Vite 模板遺留檔直接進入 `dist/` 與 SW precache（5,031 B）；5 款遊戲各自複製全螢幕按鈕、開投影視窗與 `popupBlocked`、Host 同步邏輯、以及 6 份測試檔的 Mock `BroadcastChannel`；另有若干死碼、無意義的啟動期 eager 拆字與 3 個過大的單一遊戲 App 檔。

## Solution

依照 **「缺陷修補 → 垃圾清理與共用化 → 死碼與效能收斂」** 三個安全層次逐步完成全倉修補，維持 100% 既有使用者功能不變且測試全綠：
1. **修補所有 Must fix 與行為邊界缺陷**：補齊 PWA `ignoreURLParametersMatching` 的 `/^game$/`、遮蔽「文字解體」未揭曉 payload、統一 `ProjectorRouter` 狀態映射避免閃現舊畫面、修正「文字解體」`buildProjectorUrl` 漏傳 `gameId`、修補「詞擅團體」單邊重骰與 `useFullscreen` 鍵盤守衛、強化 `syncChannel` fallback key 與型別守衛。
2. **刪除遺留檔與抽離平台共用層**：移除 5 個零引用的 Vite 模板遺留檔；於平台層抽離 `<FullscreenButton />`、`useProjectorWindow`、`useSyncChannelHost`、`clamp`、`resolveInitialViewMode`，並於測試共用層抽離 `mockBroadcastChannel`；更新網站與 Manifest 標題為「派對遊戲」平台。
3. **清理死碼與啟動期效能優化**：移除無 UI 入口的 `WordCueCase` / `'lower'`、`'1-20'` / `'1-99'`、`DEFAULT_PRESET.parts` 與多餘的 `pickFrom()` 呼叫；將「文字解體」靜態題庫改為選題時 lazy 拆解；視需要適度拆分過大的控制面板子元件以維持清晰度。

## User Stories

1. 身為**離線現場主持人**，我想要在斷網環境下開啟帶 `?mode=projector&game=...` 的任何一款遊戲投影視窗，以便正常命中離線快取的網頁而不出現錯誤頁。
2. 身為**「文字解體」主持人**，我想要在 `normal`／`hard` 模式推送題目時，投影端收到的同步 payload 不含 `charIndex`、`targetSlot` 與可還原原字順序的 `id`，以便徹底杜絕劇透。
3. 身為**多遊戲連續主持人**，我想要在「文字解體」與其他 4 款遊戲之間來回切換時，投影端不會閃出上一局的過時畫面，且在「文字解體」按開啟投影視窗能正確鎖定 `game=text-disassemble`。
4. 身為**「詞擅團體」主持人**，我想要就算開啟「允許重複注音」，按下「換左邊」或「換右邊」依然會換成不同注音，以便不會以為按鈕沒反應。
5. 身為**鍵盤操作使用者**，我想要在中文輸入法組字中或長按 `F` 鍵時不會誤觸連續閃爍全螢幕，以便操作更穩定。
6. 身為**平台使用者**，我想要網頁標題與 PWA Manifest 正確顯示「派對遊戲」（不再只寫「文字解體」），且離線快取不包含無用的 Vite 遺留 SVG 檔案。
7. 身為**維護開發者**，我想要全螢幕按鈕、開投影視窗／`popupBlocked`、Host 同步、測試用 Mock `BroadcastChannel`、`clamp` 與 `resolveInitialViewMode` 各自只有單一共用來源，以便未來修 bug 或新增遊戲時不用同時改 5～6 個地方。
8. 身為**首次開啟網頁的使用者**，我想要題庫不會在模組載入當下同步跑完 19 次 IDS 拆字，以便加快首屏開啟速度。

## Implementation Decisions

- **修補層（Must fix + 邊界 bug）**：
  - PWA 設定：`ignoreURLParametersMatching` 加入 `/^game$/`；更新 `manifest.name` / `short_name` 與 `index.html` `<title>` 為「派對遊戲」（`manifest` 圖示分開宣告 `any` 與 `maskable`，並確保不將無用模板 SVG 預快取）。
  - 「文字解體」防劇透 payload：`toSafeProjectorState` 比照「瞎拼英文」在 `phase === 'scrambled'` 時改用不透明 `tile-${index}` id 並剝離 `charIndex` 與 `targetSlot`；`revealed` 階段再送出完整對應資料與 `targetSlot` 以完整保留空間方位歸位動畫。
  - 「文字解體」彈窗鎖定：`buildProjectorUrl` 補傳 `TEXT_DISASSEMBLE_GAME_ID`。
  - `ProjectorRouter` 狀態收斂：移除 4 個分散的 `last*State` state，改為單一 `lastStateByGame` 紀錄並在 `SWITCH_GAME` 切換離開時清除或正確以對應遊戲 `initialState` 交接，確保所有 5 款遊戲（含 `TextDisassembleProjector`）行為一致且切換絕不閃現舊題。
  - 「詞擅團體」與「頭尾拼字」抽題修正：`rerollPairSlot` 在 `allowDuplicate: true` 時仍優先排除 `currentSymbol`；移除 `drawBopomofoRound` 與 `drawWordCueRound` 迴圈前被立即覆蓋的冗餘 `pickFrom()` 呼叫。
  - `useFullscreen` 守衛：`F` 快捷鍵加入 `event.isComposing || event.repeat` 提前返回。
  - `syncChannel` 強化：`localStorage` fallback key 加入 `pathname` 隔離同網域子路徑站點；`isSyncMessage` 完整驗證 `typeof gameId === 'string'` 與 `SYNC_STATE` 具備 `state` 欄位；合併兩分支重複的 `subscribe` 實作。
- **垃圾清理與平台共用層**：
  - 刪除零引用 Vite 模板遺留檔：`public/icons.svg`、`src/App.css`、`src/assets/hero.png`、`src/assets/vite.svg`、`src/assets/react.svg`。
  - 抽出平台共用模組：`FullscreenButton`（共用浮動／工具列全螢幕按鈕）、`useProjectorWindow(gameId)`（封裝 `popup=yes,width=1280,height=720`、`focus()` 與 `popupBlocked` 狀態）、`useSyncChannelHost`（封裝 Host 端 `createSyncChannel`、`PROJECTOR_READY` 回推與 cleanup）、`clamp` 數學工具與 `resolveInitialViewMode` 參數工具。
  - 抽出測試共用替身：`src/test/mockBroadcastChannel.ts`，統一取代 6 個 `*Sync.test.tsx` 中重複實作的 Mock／Fake `BroadcastChannel`。
- **死碼移除與效能優化**：
  - 「頭尾拼字」：移除已無 UI 入口的 `WordCueCase` / `'lower'` 分支與對應 props（固定大寫渲染）。
  - 「算什麼東西」：移除已無 UI 入口的 `'1-20'` / `'1-99'` 範圍常數與測試分支，簡化為固定 `1～9`。
  - 「文字解體」：`presets.ts` 移除手寫但被覆蓋的 `DEFAULT_PRESET.parts`，並改為選題時 lazy 執行 `decomposeWord()`（不在模組 import 當下 eager 拆解全部 19 題）。
  - 單檔瘦身（選配低風險拆分）：將 `TextDisassembleApp`、`EnglishScrambleApp`、`FlashMathApp` 中獨立的設定／投影控制面板適度抽離為同遊戲目錄下的子元件，保持純搬移不改變任何既有互動行為。

## Testing Decisions

- **沿用既有測試框架（Vitest + React Testing Library）與最高層接縫，新增針對性回歸測試**：
  1. **PWA 與平台層測試接縫**：驗證 `ignoreURLParametersMatching` 匹配 `game` 參數；驗證 `syncChannel` 拒絕缺少 `gameId` 的無效訊息且 fallback key 含路徑隔離；驗證 `useFullscreen` 忽略 `isComposing` 與 `repeat` 事件。
  2. **防劇透與雙視窗整合測試接縫（共用 `mockBroadcastChannel`）**：驗證「文字解體」`scrambled` payload 不含 `charIndex` / `targetSlot` 與可推回順序的 `id`（且 `revealed` 動畫不破）；驗證「文字解體」彈窗 URL 必帶 `game=text-disassemble`；驗證 `ProjectorRouter` 來回切換遊戲不閃現上一局舊狀態。
  3. **抽題引擎單元測試接縫**：驗證「詞擅團體」在 `allowDuplicate: true` 時單邊重骰會優先避開 `currentSymbol`；驗證死碼清理與 lazy 題庫後既有行為 100% 維持不變。

## Out of Scope

- 不新增第 6 款遊戲或 Google Sheet 動態題庫同步功能。
- 不變更任何遊戲的視覺配色、字體選擇、動畫手感或已確認的玩法規則。
- 不更動真實瀏覽器 `html-to-image` 渲染引擎或引入新的第三方套件。

## Further Notes

- 預期可刪除約 **210 行遺留檔 + 13 KB binary**（立即減少 `dist/` 與 SW precache 5,031 B）以及透過共用化減少大量重複樣板與死碼，且 **零新增依賴套件**。
- 實作時可透過 `/to-tickets` 切為獨立垂直切片並交由 subagent 分批推進，維持每批合併皆通過 `npm test`、`npm run lint` 與 `npm run build`。
