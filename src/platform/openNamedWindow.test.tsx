import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openNamedWindow } from './openNamedWindow'
import { WindowNoticeText } from './WindowNoticeText'

afterEach(() => {
  vi.restoreAllMocks()
})

function fakeWindow(href: string) {
  return { location: { href }, focus: vi.fn() } as unknown as Window
}

describe('openNamedWindow', () => {
  it('reports blocked when the popup is refused', () => {
    vi.spyOn(window, 'open').mockReturnValue(null)
    expect(openNamedWindow('/x', 'w', 'popup=yes')).toBe('blocked')
  })

  it('navigates a freshly created popup and reports opened', () => {
    const win = fakeWindow('about:blank')
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(win)
    expect(openNamedWindow('/x?mode=projector', 'w', 'popup=yes')).toBe('opened')
    expect(openSpy).toHaveBeenCalledWith('', 'w', 'popup=yes')
    expect(win.location.href).toBe('/x?mode=projector')
  })

  it('leaves an already-open window untouched and reports it', () => {
    const win = fakeWindow('http://localhost/?mode=projector')
    vi.spyOn(window, 'open').mockReturnValue(win)
    expect(openNamedWindow('/x', 'w', 'popup=yes')).toBe('already-open')
    expect(win.location.href).toBe('http://localhost/?mode=projector')
    expect(win.focus).toHaveBeenCalled()
  })

  it('explains blocked and already-open results', () => {
    const { rerender } = render(
      <WindowNoticeText notice={{ result: 'blocked', label: '投影視窗' }} />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('阻擋')
    rerender(<WindowNoticeText notice={{ result: 'already-open', label: '主控台' }} />)
    expect(screen.getByRole('status')).toHaveTextContent('主控台已開啟，請切換到該視窗查看。')
  })
})
