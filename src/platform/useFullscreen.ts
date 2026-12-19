import { useCallback, useEffect, useState } from 'react'

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tagName = target.tagName
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true
  }
  return target.isContentEditable
}

export interface FullscreenState {
  isFullscreen: boolean
  isSupported: boolean
  toggleFullscreen: () => Promise<void>
}

export function useFullscreen(enableShortcut = true): FullscreenState {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  )

  const isSupported =
    typeof document !== 'undefined' &&
    typeof document.documentElement?.requestFullscreen === 'function'

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return
    try {
      if (document.fullscreenElement) {
        if (typeof document.exitFullscreen === 'function') {
          await document.exitFullscreen()
        }
      } else if (
        typeof document.documentElement?.requestFullscreen === 'function'
      ) {
        await document.documentElement.requestFullscreen()
      }
    } catch {
      // Ignore user-gesture or browser policy rejections
    }
  }, [])

  useEffect(() => {
    if (typeof document === 'undefined') return

    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
    }
  }, [])

  useEffect(() => {
    if (!enableShortcut || typeof window === 'undefined') return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.repeat) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key !== 'f' && event.key !== 'F') return
      if (isEditableTarget(event.target)) return
      event.preventDefault()
      void toggleFullscreen()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [enableShortcut, toggleFullscreen])

  return { isFullscreen, isSupported, toggleFullscreen }
}
