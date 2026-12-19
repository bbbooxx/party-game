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
    name: '文字解體 — 派對猜字遊戲',
    short_name: '文字解體',
    description:
      '純前端、離線可用的中文字體拆解與雙視窗投影派對猜字遊戲。',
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
        purpose: 'any maskable',
      },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,svg,woff2,ico,png,txt}'],
    maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
    ignoreURLParametersMatching: [/^mode$/, /^utm_/, /^fbclid$/],
    cleanupOutdatedCaches: true,
    clientsClaim: true,
    skipWaiting: true,
  },
}
