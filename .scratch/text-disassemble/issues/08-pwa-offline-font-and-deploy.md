# 08: PWA 離線快取、本地字型打包與部署驗證

**What to build:** 導入 `vite-plugin-pwa` 配置 Service Worker 離線快取與 Web App Manifest，並將芫荽體 WOFF2 字型檔及 `OFL.txt` 授權聲明打包進專案靜態資源中，確保部署至 Vercel 或 GitHub Pages 後，使用者只要在有網路時開啟過一次網頁，即可於完全斷網的聚會現場正常載入字型、執行即時拆字、雙視窗同步與 PNG 匯出。

**Blocked by:** 03: 高頻偏旁 SVG 向量庫與缺字自動退回保護, 06: 主持人／觀眾雙視窗同步與純淨投影模式, 07: 1:1 高解析度 PNG 題目卡匯出

**Status:** ready-for-agent

- [ ] 專案內隨附芫荽體本地 WOFF2 字型備援與 `OFL.txt`（SIL OFL 1.1）授權文件，斷網時字型不退化為系統預設字體
- [ ] 配置 `vite-plugin-pwa` 預快取（Precache）所有靜態資源、IDS 資料集、SVG 庫與字型檔
- [ ] 支援正確的靜態託管路徑配置（相容 Vercel 與 GitHub Pages）
- [ ] `npm run build` 與全部自動化測試（Vitest）全數通過無警告錯誤
- [ ] 透過預覽伺服器驗證：離線模式（Offline）下仍可開啟單機遊玩、彈出投影視窗同步操作與匯出 PNG 圖卡
