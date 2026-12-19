import { describe, expect, it } from 'vitest'
import { PWA_OPTIONS, resolveBasePath } from './pwaConfig'

describe('resolveBasePath', () => {
  it('defaults to relative ./ for Vercel root and GitHub Pages subpath compatibility', () => {
    expect(resolveBasePath(undefined)).toBe('./')
    expect(resolveBasePath('')).toBe('./')
  })

  it('uses explicit VITE_BASE_PATH when provided', () => {
    expect(resolveBasePath('/party-game/')).toBe('/party-game/')
    expect(resolveBasePath('/')).toBe('/')
  })
})

describe('PWA_OPTIONS', () => {
  it('configures Web App Manifest with relative scope/start_url and paper theme', () => {
    const manifest = PWA_OPTIONS.manifest
    expect(manifest && typeof manifest === 'object').toBe(true)
    if (!manifest || typeof manifest !== 'object') return

    expect(manifest.name).toContain('派對遊戲')
    expect(manifest.short_name).toBe('派對遊戲')
    expect(manifest.start_url).toBe('./')
    expect(manifest.scope).toBe('./')
    expect(manifest.display).toBe('standalone')
    expect(manifest.background_color).toBe('#F4F1EA')
    expect(manifest.theme_color).toBe('#F4F1EA')
    expect(manifest.icons && manifest.icons.length).toBeGreaterThanOrEqual(2)
    for (const icon of manifest.icons ?? []) {
      expect(icon.src.startsWith('/')).toBe(false)
    }
    const purposes = (manifest.icons ?? []).map((icon) => icon.purpose)
    expect(purposes).toContain('any')
    expect(purposes).toContain('maskable')
  })

  it('configures Workbox precaching for app assets, woff2 fonts, and offline projector query params', () => {
    const workbox = PWA_OPTIONS.workbox
    expect(workbox).toBeDefined()

    const globPatterns = workbox?.globPatterns ?? []
    const combinedGlob = globPatterns.join(',')
    for (const ext of ['js', 'css', 'html', 'svg', 'woff2']) {
      expect(combinedGlob).toContain(ext)
    }

    expect(workbox?.maximumFileSizeToCacheInBytes).toBeGreaterThanOrEqual(
      5 * 1024 * 1024,
    )

    const ignoreParams = workbox?.ignoreURLParametersMatching ?? []
    expect(ignoreParams.some((pattern) => pattern.test('mode'))).toBe(true)
    expect(ignoreParams.some((pattern) => pattern.test('game'))).toBe(true)
  })
})
