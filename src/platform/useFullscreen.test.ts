import { fireEvent, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useFullscreen } from './useFullscreen'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useFullscreen keyboard shortcut', () => {
  it('ignores F keydown during IME composition or key repeat, and toggles otherwise', () => {
    const requestFullscreen = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      writable: true,
      value: requestFullscreen,
    })

    renderHook(() => useFullscreen(true))

    fireEvent.keyDown(window, { key: 'f', isComposing: true })
    fireEvent.keyDown(window, { key: 'F', repeat: true })
    expect(requestFullscreen).not.toHaveBeenCalled()

    fireEvent.keyDown(window, { key: 'f' })
    expect(requestFullscreen).toHaveBeenCalledTimes(1)
  })
})
