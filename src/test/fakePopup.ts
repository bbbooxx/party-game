import { type Mock, vi } from 'vitest'

/** A stand-in for a freshly opened (about:blank) popup returned by `window.open`. */
export function fakePopup(href = 'about:blank'): Window & { focus: Mock } {
  return { location: { href }, focus: vi.fn() } as unknown as Window & { focus: Mock }
}
