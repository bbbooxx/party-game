import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { goHome } from './platform/goHome'
import { createMockRoomHub, type RoomPeerRole, type RoomStatus, type RoomTransport } from './platform/roomSync'
import { createInitialRosterState } from './platform/roomRoster'
import { fakePopup } from './test/fakePopup'
import { installMockBroadcastChannel } from './test/mockBroadcastChannel'

vi.mock('./platform/goHome', () => ({ goHome: vi.fn() }))

let restoreBroadcastChannel: (() => void) | null = null

beforeEach(() => {
  restoreBroadcastChannel = installMockBroadcastChannel()
  window.localStorage.clear()
  vi.mocked(goHome).mockClear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  window.name = ''
  restoreBroadcastChannel?.()
  restoreBroadcastChannel = null
})

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('stale room link', () => {
  function renderViewer() {
    vi.useFakeTimers()
    const hub = createMockRoomHub()
    render(
      <App
        mode="projector"
        channelName="stale-room"
        roomId="OLD123"
        createRoomTransport={(_id: string, role: RoomPeerRole) => hub.connect(role)}
      />,
    )
    return hub
  }

  const hostReply = (host: ReturnType<ReturnType<typeof createMockRoomHub>['connect']>) =>
    host.send({
      kind: 'roster_sync',
      hostToken: 't',
      roster: createInitialRosterState({ teamsEnabled: false, teamCount: 2 }),
    })

  it('explains that the room is gone, then returns home', async () => {
    renderViewer()
    await advance(5900)
    expect(screen.queryByRole('region', { name: '找不到房間' })).not.toBeInTheDocument()
    await advance(200)
    expect(screen.getByRole('region', { name: '找不到房間' })).toBeInTheDocument()
    expect(goHome).not.toHaveBeenCalled()
    await advance(5000)
    expect(goHome).toHaveBeenCalledTimes(1)
  })

  it('stays when the host answers, even after the notice appeared', async () => {
    const hub = renderViewer()
    await advance(6100)
    const host = hub.connect('host')
    act(() => void hostReply(host))
    expect(screen.queryByRole('region', { name: '找不到房間' })).not.toBeInTheDocument()
    await advance(20000)
    expect(goHome).not.toHaveBeenCalled()
  })

  it('shows no stage before the phone knows whether it still has to join', async () => {
    const hub = renderViewer()
    await advance(100)
    expect(screen.getByRole('status')).toHaveTextContent('正在連線到房間 OLD123')
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    act(() => void hostReply(hub.connect('host')))
    expect(screen.getByRole('region', { name: '加入房間身分選擇' })).toBeInTheDocument()
  })

  // The phone missed room_closed (asleep, or the host page was just closed)
  function joinAfterHostIsGone() {
    const hub = renderViewer()
    const host = hub.connect('host')
    act(() => void hostReply(host))
    host.close()
    fireEvent.change(screen.getByRole('textbox', { name: /名稱/ }), { target: { value: '小明' } })
    fireEvent.click(screen.getByRole('button', { name: '加入房間' }))
    expect(screen.getByRole('button', { name: '確認中…' })).toBeDisabled()
    return hub
  }

  it('joining from an old page of a closed room does not wait forever', async () => {
    joinAfterHostIsGone()
    await advance(6100)
    expect(screen.getByRole('region', { name: '找不到房間' })).toBeInTheDocument()
    await advance(5000)
    expect(goHome).toHaveBeenCalledTimes(1)
  })

  it('lets the player join again when the host comes back', async () => {
    const hub = joinAfterHostIsGone()
    await advance(3000)
    const host = hub.connect('host')
    act(() => void hostReply(host))
    expect(screen.getByRole('button', { name: '加入房間' })).toBeEnabled()
    await advance(20000)
    expect(screen.queryByRole('region', { name: '找不到房間' })).not.toBeInTheDocument()
    expect(goHome).not.toHaveBeenCalled()
  })

  // A viewer whose own connection drops and comes back
  async function reconnectAfterDrop(isHostAlive: boolean) {
    vi.useFakeTimers()
    const hub = createMockRoomHub()
    const host = hub.connect('host')
    let setStatus: (status: RoomStatus) => void = () => {}
    render(
      <App
        mode="projector"
        channelName="stale-room"
        roomId="OLD123"
        createRoomTransport={(_id: string, role: RoomPeerRole) => ({
          ...hub.connect(role),
          onStatusChange: (listener) => {
            setStatus = (status) => listener(status, 1)
            listener('connected', 1)
            return () => {}
          },
        })}
      />,
    )
    act(() => void hostReply(host))
    await advance(20000)
    expect(goHome).not.toHaveBeenCalled()

    act(() => setStatus('error'))
    await advance(20000)
    expect(screen.queryByRole('region', { name: '找不到房間' })).not.toBeInTheDocument()

    if (isHostAlive) {
      host.subscribe((msg) => {
        if (msg.kind === 'roster_request') hostReply(host)
      })
    }
    act(() => setStatus('connected'))
    await advance(6100)
  }

  it('checks the host again after reconnecting, in case room_closed was missed', async () => {
    await reconnectAfterDrop(false)
    expect(screen.getByRole('region', { name: '找不到房間' })).toBeInTheDocument()
    await advance(5000)
    expect(goHome).toHaveBeenCalledTimes(1)
  })

  it('stays in the room after reconnecting while the host is still there', async () => {
    await reconnectAfterDrop(true)
    await advance(20000)
    expect(screen.queryByRole('region', { name: '找不到房間' })).not.toBeInTheDocument()
    expect(goHome).not.toHaveBeenCalled()
  })
})

describe('two tabs of one browser in the same room', () => {
  it('does not pass PROJECTOR_READY back and forth forever', async () => {
    vi.useFakeTimers()
    const hub = createMockRoomHub()
    let sent = 0
    const factory = (_id: string, role: RoomPeerRole): RoomTransport => {
      const transport = hub.connect(role)
      return {
        ...transport,
        send: (message) => {
          if (message.kind !== 'game_sync' || message.message.type !== 'PROJECTOR_READY') {
            return transport.send(message)
          }
          sent += 1
          // Later, like a network; the cap keeps a broken build from hanging the test
          if (sent < 100) setTimeout(() => void transport.send(message), 1)
        },
      }
    }
    const tab = <App mode="projector" channelName="tabs" roomId="AB3K" createRoomTransport={factory} />
    render(<>{tab}{tab}</>)
    await advance(1000)
    const settled = sent
    expect(settled).toBeLessThan(10)
    await advance(1000)
    expect(sent).toBe(settled)
  })
})

describe('host started inside a former popup', () => {
  it('never resolves the 主控台 popup name to the host window itself', async () => {
    const user = userEvent.setup()
    window.name = 'party-game-roster'
    const self = fakePopup(window.location.href)
    const popup = fakePopup()
    // Browsers resolve window.open(url, name) to the current window when the name is its own
    vi.spyOn(window, 'open').mockImplementation((_url, name) =>
      name === window.name ? self : popup,
    )
    const hub = createMockRoomHub()
    render(
      <App
        mode="host"
        channelName="former-popup"
        createRoomTransport={(_id: string, role: RoomPeerRole) => hub.connect(role)}
      />,
    )
    await user.click(screen.getByRole('button', { name: '裝置互動' }))
    const dialog = within(screen.getByRole('dialog', { name: '裝置互動房間' }))
    await user.click(dialog.getByRole('button', { name: '建立互動房間' }))
    await user.click(dialog.getByRole('button', { name: '開啟主控台' }))
    expect(self.location.href).toBe(window.location.href)
    expect(popup.location.href).toContain('mode=roster')
  })
})
