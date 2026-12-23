import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import {
  createMockRoomHub,
  type RoomPeerRole,
  type RoomTransport,
} from './platform/roomSync'
import { installMockBroadcastChannel } from './test/mockBroadcastChannel'
import { fakePopup } from './test/fakePopup'

let restoreBroadcastChannel: (() => void) | null = null

beforeEach(() => {
  restoreBroadcastChannel = installMockBroadcastChannel()
  window.localStorage.clear()
  window.history.replaceState({}, '', '/')
})

afterEach(() => {
  restoreBroadcastChannel?.()
  restoreBroadcastChannel = null
  window.localStorage.clear()
  window.history.replaceState({}, '', '/')
  vi.restoreAllMocks()
})

describe('Remote QR room projection and buzz ordering', () => {
  it('shows setup notice and disables room creation when Supabase env is missing', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '')
    try {
      const user = userEvent.setup()
      render(<App mode="host" channelName="remote-unconfigured" />)

      await user.click(screen.getByRole('button', { name: '裝置互動' }))
      const dialog = screen.getByRole('dialog', { name: '裝置互動房間' })
      expect(within(dialog).getByRole('note')).toHaveTextContent(
        'VITE_SUPABASE_URL',
      )
      expect(
        within(dialog).getByRole('button', { name: '建立互動房間' }),
      ).toBeDisabled()
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('syncs game switches over the room bridge and hides/shows the buzz UI cleanly', async () => {
    const user = userEvent.setup()
    const hub = createMockRoomHub()
    let viewerTransport: RoomTransport | null = null
    const factory = (_roomId: string, role: RoomPeerRole) => {
      const t = hub.connect(role)
      if (role === 'viewer') viewerTransport = t
      return t
    }

    const { rerender } = render(
      <div>
        <div data-testid="host-pane">
          <App
            mode="host"
            channelName="remote-host-local"
            createRoomTransport={factory}
          />
        </div>
        <div data-testid="viewer-pane">
          <App
            mode="projector"
            channelName="remote-viewer-local"
            roomId={null}
            createRoomTransport={factory}
          />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))
    const viewer = within(screen.getByTestId('viewer-pane'))

    // Host opens modal and creates room
    await user.click(host.getByRole('button', { name: '裝置互動' }))
    const dialog = screen.getByRole('dialog', { name: '裝置互動房間' })
    await user.click(
      within(dialog).getByRole('button', { name: '建立互動房間' }),
    )
    expect(within(dialog).getByText(/房號：/)).toBeInTheDocument()

    // 開啟 QR 視窗 opens standalone ?mode=qr&room= popup
    const qrPopup = fakePopup()
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(qrPopup)
    await user.click(
      within(dialog).getByRole('button', { name: '開啟 QR 視窗' }),
    )
    expect(openSpy).toHaveBeenCalledWith('', 'party-game-qr', 'popup=yes,width=640,height=720')
    expect(qrPopup.location.href).toContain('mode=qr')
    openSpy.mockRestore()

    await user.click(within(dialog).getByRole('button', { name: '關閉視窗' }))

    // Viewer joins the room -> default buzzEnabled is false (pure tablet projector)
    rerender(
      <div>
        <div data-testid="host-pane">
          <App
            mode="host"
            channelName="remote-host-local"
            createRoomTransport={factory}
          />
        </div>
        <div data-testid="viewer-pane">
          <App
            mode="projector"
            channelName="remote-viewer-local"
            roomId="ROOM01"
            createRoomTransport={factory}
          />
        </div>
      </div>,
    )

    // Viewer joins via the onboarding identity gate (no duplicate nickname input needed later)
    expect(
      viewer.getByRole('region', { name: '加入房間身分選擇' }),
    ).toBeInTheDocument()
    // The nav badge counts people who joined, not open pages
    expect(host.getByRole('button', { name: /· 0 人$/ })).toBeInTheDocument()
    await user.type(
      viewer.getByRole('textbox', { name: /輸入你的名稱/ }),
      '阿明',
    )
    await user.click(viewer.getByRole('button', { name: '加入房間' }))
    expect(
      viewer.getByRole('region', { name: '我的身分列' }),
    ).toHaveTextContent('阿明')
    expect(host.getByRole('button', { name: /· 1 人$/ })).toBeInTheDocument()

    expect(
      viewer.queryByRole('region', { name: '舉手搶答控制列' }),
    ).not.toBeInTheDocument()

    // Host switches game on top nav -> remote viewer follows
    await user.click(host.getByRole('button', { name: /詞擅團體/ }))
    expect(
      await viewer.findByRole('region', { name: '注音搶答舞台' }),
    ).toBeInTheDocument()

    // Host enables 開放舉手搶答 via roster manager command -> viewer sees large buzz button (no duplicate nickname field), host shows HostBuzzBar
    const rosterManager = hub.connect('roster')
    act(() => {
      rosterManager.send({
        kind: 'roster_command',
        command: { action: 'set_buzz_enabled', enabled: true },
      })
    })

    const buzzBar = host.getByRole('region', { name: '舉手順序' })
    expect(
      viewer.getByRole('region', { name: '舉手搶答控制列' }),
    ).toBeInTheDocument()
    expect(
      viewer.queryByRole('textbox', { name: '你的暱稱' }),
    ).not.toBeInTheDocument()

    // Starts locked until host explicitly clicks 開放搶答
    expect(
      viewer.getByRole('button', { name: '等待主持人開放…' }),
    ).toBeDisabled()

    const extraPlayer = hub.connect('viewer')
    act(() => {
      extraPlayer.send({ kind: 'claim_member', clientId: 'p-first', manualName: '小美', teamId: null })
      extraPlayer.send({ kind: 'buzz', clientId: 'p-first' })
    })
    expect(buzzBar.textContent).not.toContain('小美')

    // Host opens buzzing -> viewer can immediately buzz using their claimed room identity
    await user.click(within(buzzBar).getByRole('button', { name: '開放搶答' }))
    expect(viewer.getByRole('button', { name: '舉手搶答' })).toBeEnabled()

    act(() => {
      extraPlayer.send({ kind: 'buzz', clientId: 'stranger' })
      extraPlayer.send({ kind: 'buzz', clientId: 'p-first' })
    })
    await user.click(viewer.getByRole('button', { name: '舉手搶答' }))

    expect(viewer.getByRole('button', { name: '已舉手' })).toBeDisabled()
    expect(buzzBar.textContent).toContain('1.小美')
    expect(buzzBar.textContent).toContain('2.阿明')

    // Host clears buzz -> viewer button unlocks
    await user.click(within(buzzBar).getByRole('button', { name: /^清空順序/ }))
    expect(viewer.getByRole('button', { name: '舉手搶答' })).toBeEnabled()
    expect(buzzBar.textContent).toContain('等待成員舉手')

    // Host locks buzzing again -> viewer button returns to locked waiting state
    await user.click(within(buzzBar).getByRole('button', { name: '鎖定搶答' }))
    expect(
      viewer.getByRole('button', { name: '等待主持人開放…' }),
    ).toBeDisabled()

    // Host closes room -> requires second confirmation when members are present
    await user.click(host.getByRole('button', { name: /·/ }))
    const closeDialog = screen.getByRole('dialog', { name: '裝置互動房間' })
    await user.click(within(closeDialog).getByRole('button', { name: '關閉房間' }))
    expect(
      within(closeDialog).getByRole('alertdialog', { name: '確認關閉房間' }),
    ).toBeInTheDocument()
    await user.click(within(closeDialog).getByRole('button', { name: '確定關閉' }))
    expect(
      viewer.getByRole('region', { name: '房間已關閉' }),
    ).toBeInTheDocument()
    expect(
      viewer.getByRole('button', { name: '回到首頁' }),
    ).toBeInTheDocument()

    extraPlayer.close()
    void viewerTransport
  })
})
