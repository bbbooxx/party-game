import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { fakePopup } from '../test/fakePopup'
import { installMockBroadcastChannel } from '../test/mockBroadcastChannel'
import { createMockRoomHub } from './roomSync'
import { RoomProjectionModal } from './RoomProjectionModal'
import { ScreenLinkPanel } from './ScreenLinkPanel'

let restoreBroadcastChannel: (() => void) | null = null

beforeEach(() => {
  restoreBroadcastChannel = installMockBroadcastChannel()
  window.localStorage.clear()
  window.history.replaceState({}, '', '/')
})

afterEach(() => {
  restoreBroadcastChannel?.()
  restoreBroadcastChannel = null
  window.history.replaceState({}, '', '/')
  vi.restoreAllMocks()
})

describe('ScreenLinkPanel', () => {
  it('copies the 投影連結 and opens the 投影視窗, reporting when it is already open', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    render(<ScreenLinkPanel roomId="ROOM01" />)
    expect(await screen.findByRole('img', { name: /投影 QR Code/ })).toBeInTheDocument()

    const popup = fakePopup()
    vi.spyOn(window, 'open').mockReturnValue(popup)
    await user.click(screen.getByRole('button', { name: '開啟投影視窗' }))
    expect(popup.location.href).toContain('view=screen')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '開啟投影視窗' }))
    expect(screen.getByRole('status')).toHaveTextContent('投影視窗已開啟')

    await user.click(screen.getByRole('button', { name: '複製投影連結' }))
    const copied = String(writeText.mock.calls[0][0])
    expect(copied).toContain('room=ROOM01')
    expect(copied).toContain('mode=projector')
    expect(copied).toContain('view=screen')
    expect(await screen.findByText('已複製')).toBeInTheDocument()
  })

  it('shows a selected URL to copy by hand when the clipboard is unavailable (LAN http)', async () => {
    const user = userEvent.setup()
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    const expectFallback = (label: string) => {
      const field = screen.getByRole<HTMLInputElement>('textbox', { name: label })
      expect(field.value).toContain('room=ROOM01')
      expect(field.selectionEnd! - field.selectionStart!).toBe(field.value.length)
    }

    const { unmount } = render(<ScreenLinkPanel roomId="ROOM01" />)
    await user.click(screen.getByRole('button', { name: '複製投影連結' }))
    expectFallback('投影連結')
    unmount()

    const modal = (open: boolean) => (
      <RoomProjectionModal
        open={open}
        onClose={vi.fn()}
        roomId="ROOM01"
        status="connected"
        viewerCount={0}
        isConfigured
        onOpenRoom={vi.fn()}
        onCloseRoom={vi.fn()}
      />
    )
    const { rerender } = render(modal(true))
    await user.click(screen.getByRole('button', { name: '複製加入連結' }))
    expectFallback('加入連結')

    // Reopening the dialog must not replay the old failure
    rerender(modal(false))
    rerender(modal(true))
    expect(screen.queryByRole('textbox', { name: '加入連結' })).not.toBeInTheDocument()
  })

  it('a screen-link device skips the identity gate and is not counted as a viewer or member', async () => {
    const user = userEvent.setup()
    const hub = createMockRoomHub()
    const factory = (_roomId: string, role: Parameters<typeof hub.connect>[0]) => hub.connect(role)

    const { rerender } = render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="screen-host" createRoomTransport={factory} />
        </div>
      </div>,
    )
    const host = within(screen.getByTestId('host-pane'))
    await user.click(host.getByRole('button', { name: '裝置互動' }))
    const dialog = screen.getByRole('dialog', { name: '裝置互動房間' })
    await user.click(within(dialog).getByRole('button', { name: '建立互動房間' }))
    // Screen link lives only in the roster manager, never next to the audience QR
    expect(within(dialog).queryByRole('region', { name: '投影裝置' })).not.toBeInTheDocument()

    window.history.replaceState({}, '', '/?room=ROOM01&mode=projector&view=screen')
    rerender(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="screen-host" createRoomTransport={factory} />
        </div>
        <div data-testid="screen-pane">
          <App mode="projector" channelName="screen-tv" roomId="ROOM01" createRoomTransport={factory} />
        </div>
      </div>,
    )
    const tv = within(screen.getByTestId('screen-pane'))
    expect(tv.queryByRole('region', { name: '加入房間身分選擇' })).not.toBeInTheDocument()
    expect(tv.queryByRole('region', { name: '我的身分列' })).not.toBeInTheDocument()
    expect(await within(dialog).findByText(/0 台連線/)).toBeInTheDocument()
  })
})
