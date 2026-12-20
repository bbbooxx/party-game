import type { VitePWAOptions } from 'vite-plugin-pwa'

export function resolveBasePath(envBasePath?: string): string {
  const trimmed = envBasePath?.trim()
  return trimmed ? trimmed : './'
}

export const PWA_OPTIONS: Partial<VitePWAOptions> = {
  registerType: 'autoUpdate',
  injectRegister: 'auto',
  includeAssets: ['favicon.svg', 'OFL.txt'],
  manifest: {
    name: '派對遊戲',
    short_name: '派對遊戲',
    description:
      '純前端、離線可用的雙視窗投影派對遊戲平台（文字解體、詞擅團體、算什麼東西、瞎拼英文、頭尾拼字）。',
    lang: 'zh-Hant',
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#F4F1EA',
    theme_color: '#F4F1EA',
    icons: [
      {
        src: 'favicon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: 'favicon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,svg,woff2,ico,png,txt}'],
    maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
    ignoreURLParametersMatching: [/^mode$/, /^game$/, /^room$/, /^utm_/, /^fbclid$/],
    cleanupOutdatedCaches: true,
    clientsClaim: true,
    skipWaiting: true,
  },
}
