import { useCallback, useEffect, useState } from 'react'

export type WindowOpenResult = 'opened' | 'already-open' | 'blocked'

/** Ignores `game`: an open projector follows game switches without changing its URL. */
function pageKey(href: string): string {
  const url = new URL(href, window.location.href)
  url.searchParams.delete('game')
  return url.href
}

/**
 * Opens `url` in the popup called `name`, or detects that it already shows `url`.
 * Probing with an empty URL returns the existing named window without reloading it;
 * a new popup (`about:blank`) or one left on another page (e.g. a closed room) is navigated.
 * (Browsers usually ignore `focus()` on a window this page did not open, which is why
 * an already-open window is reported instead of silently reloaded.)
 */
export function openNamedWindow(
  url: string,
  name: string,
  features: string,
): WindowOpenResult {
  const win = window.open('', name, features)
  if (!win) return 'blocked'
  let isShowing: boolean
  try {
    isShowing = pageKey(win.location.href) === pageKey(url)
  } catch {
    isShowing = false // cross-origin page
  }
  if (!isShowing) win.location.href = url
  win.focus?.()
  return isShowing ? 'already-open' : 'opened'
}

export interface WindowNotice {
  result: Exclude<WindowOpenResult, 'opened'>
  /** e.g. 投影視窗 / QR 視窗 / 主控台 */
  label: string
}

/** Tracks the last open attempt so the UI can explain blocked / already-open popups. */
export function useWindowNotice(): {
  notice: WindowNotice | null
  report: (result: WindowOpenResult, label: string) => void
} {
  const [notice, setNotice] = useState<WindowNotice | null>(null)

  const report = useCallback((result: WindowOpenResult, label: string) => {
    setNotice(result === 'opened' ? null : { result, label })
  }, [])

  useEffect(() => {
    if (notice?.result !== 'already-open') return
    const timer = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])

  return { notice, report }
}
