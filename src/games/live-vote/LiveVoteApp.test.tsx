import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../App'
import { LIVE_VOTE_GAME_ID } from '../../platform/games'
import { createMockRoomHub } from '../../platform/roomSync'
import { LiveVoteApp } from './LiveVoteApp'

class MockBroadcastChannel {
  static channels = new Map<string, Set<MockBroadcastChannel>>()
  readonly name: string
  onmessage: ((event: MessageEvent) => void) | null = null
  private listeners = new Set<(event: MessageEvent) => void>()

  constructor(name: string) {
    this.name = name
    let peers = MockBroadcastChannel.channels.get(name)
    if (!peers) {
      peers = new Set()
      MockBroadcastChannel.channels.set(name, peers)
    }
    peers.add(this)
  }

  postMessage(data: unknown): void {
    const peers = MockBroadcastChannel.channels.get(this.name)
    if (!peers) return
    for (const peer of peers) {
      if (peer === this) continue
      const event = { data } as MessageEvent
      peer.onmessage?.(event)
      for (const listener of peer.listeners) listener(event)
    }
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void): void {
    if (type === 'message') this.listeners.add(listener)
  }

  removeEventListener(
    type: string,
    listener: (event: MessageEvent) => void,
  ): void {
    if (type === 'message') this.listeners.delete(listener)
  }

  close(): void {
    MockBroadcastChannel.channels.get(this.name)?.delete(this)
    this.listeners.clear()
  }
}

describe('LiveVoteApp & remote room voting', () => {
  const originalBC = globalThis.BroadcastChannel

  beforeEach(() => {
    window.localStorage.clear()
    MockBroadcastChannel.channels.clear()
    ;(
      globalThis as unknown as { BroadcastChannel: typeof MockBroadcastChannel }
    ).BroadcastChannel = MockBroadcastChannel
  })

  afterEach(() => {
    window.history.replaceState({}, '', '/')
    ;(
      globalThis as unknown as { BroadcastChannel: typeof BroadcastChannel }
    ).BroadcastChannel = originalBC
    MockBroadcastChannel.channels.clear()
  })

  it('defaults to 純統計 with 2 custom options, allows adding up to 4 and removing back to 2', () => {
    render(<LiveVoteApp channelName="live-vote-options-test" />)

    expect(screen.getByRole('button', { name: '純統計' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: /開放投票/ })).toBeDisabled()
    expect(screen.getByLabelText('選項 A')).toBeInTheDocument()
    expect(screen.getByLabelText('選項 B')).toBeInTheDocument()
    expect(screen.queryByLabelText('選項 C')).not.toBeInTheDocument()

    // Add options C and D -> button disappears at 4
    fireEvent.click(screen.getByRole('button', { name: /新增選項/ }))
    fireEvent.click(screen.getByRole('button', { name: /新增選項/ }))
    expect(screen.getByLabelText('選項 C')).toBeInTheDocument()
    expect(screen.getByLabelText('選項 D')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /新增選項/ }),
    ).not.toBeInTheDocument()

    // Remove D -> back to 3, 新增選項 reappears
    fireEvent.click(screen.getByRole('button', { name: '移除選項 D' }))
    expect(screen.queryByLabelText('選項 D')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /新增選項/ })).toBeInTheDocument()

    // Fill 2 options -> 開放投票 becomes enabled
    fireEvent.change(screen.getByLabelText('選項 A'), {
      target: { value: '拉麵' },
    })
    fireEvent.change(screen.getByLabelText('選項 B'), {
      target: { value: '壽司' },
    })
    expect(screen.getByRole('button', { name: /開放投票/ })).toBeEnabled()
  })

  it('requires a room identity to vote, reveals anonymous by default, and toggles public voter names live', () => {
    window.history.replaceState({}, '', '/?game=live-vote')
    const hub = createMockRoomHub()

    const { rerender } = render(
      <div>
        <div data-testid="host-pane">
          <App
            mode="host"
            channelName="live-vote-host-ch"
            createRoomTransport={(_roomId, role) => hub.connect(role)}
          />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))

    // Open remote room on host
    fireEvent.click(host.getByRole('button', { name: /裝置互動/ }))
    const dialog = screen.getByRole('dialog', { name: '裝置互動房間' })
    fireEvent.click(within(dialog).getByRole('button', { name: /建立互動房間/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: '關閉視窗' }))

    // Select 少數派勝出 in settings card and configure 2 options
    fireEvent.click(host.getByRole('button', { name: '少數派勝出' }))
    fireEvent.change(host.getByLabelText('投票題目'), {
      target: { value: '宵夜吃什麼？' },
    })
    fireEvent.change(host.getByLabelText('選項 A'), {
      target: { value: '鹽酥雞' },
    })
    fireEvent.change(host.getByLabelText('選項 B'), {
      target: { value: '豆花' },
    })
    fireEvent.click(host.getByRole('button', { name: /開放投票/ }))

    // Viewer scans in after the room opens and must join via the identity gate;
    // the claimed name becomes the voter name (no separate nickname field)
    rerender(
      <div>
        <div data-testid="host-pane">
          <App
            mode="host"
            channelName="live-vote-host-ch"
            createRoomTransport={(_roomId, role) => hub.connect(role)}
          />
        </div>
        <div data-testid="viewer-pane">
          <App
            mode="projector"
            roomId="ROOM01"
            channelName="live-vote-viewer-ch"
            createRoomTransport={(_roomId, role) => hub.connect(role)}
          />
        </div>
      </div>,
    )
    const viewer = within(screen.getByTestId('viewer-pane'))
    expect(viewer.queryByTestId('vote-option-btn-1')).not.toBeInTheDocument()
    fireEvent.change(viewer.getByRole('textbox', { name: /輸入你的名稱/ }), {
      target: { value: '小華' },
    })
    fireEvent.click(viewer.getByRole('button', { name: '加入房間' }))
    expect(viewer.getByTestId('vote-option-btn-1')).toBeEnabled()

    // Viewer casts vote for option B (index 1)
    fireEvent.click(viewer.getByTestId('vote-option-btn-1'))
    expect(host.getByTestId('live-vote-total')).toHaveTextContent('已收 1 票')

    // Two extra remote voters vote for option A (index 0)
    const extraVoter1 = hub.connect('viewer')
    const extraVoter2 = hub.connect('viewer')
    act(() => {
      extraVoter1.send({
        kind: 'vote_cast',
        gameId: LIVE_VOTE_GAME_ID,
        clientId: 'voter-1',
        name: '阿明',
        roundId: 1,
        optionIndex: 0,
      })
      extraVoter2.send({
        kind: 'vote_cast',
        gameId: LIVE_VOTE_GAME_ID,
        clientId: 'voter-2',
        name: '小美',
        roundId: 1,
        optionIndex: 0,
      })
    })
    expect(host.getByTestId('live-vote-total')).toHaveTextContent('已收 3 票')

    // Host reveals -> anonymous by default (no voter names shown)
    fireEvent.click(host.getByRole('button', { name: /截止並揭曉/ }))
    expect(viewer.getByTestId('vote-result-0')).toHaveTextContent('2 票 (67%)')
    expect(viewer.getByTestId('vote-result-1')).toHaveTextContent('1 票 (33%)')
    expect(viewer.getByTestId('vote-result-1')).toHaveAttribute(
      'data-winner',
      'true',
    )
    expect(viewer.queryByTestId('vote-voters-0')).not.toBeInTheDocument()
    expect(host.queryByTestId('vote-voters-0')).not.toBeInTheDocument()

    // Toggle on 揭曉時公開誰投什麼 -> voter names immediately appear on both host and viewer
    fireEvent.click(host.getByRole('checkbox', { name: '揭曉時公開誰投什麼' }))
    expect(viewer.getByTestId('vote-voters-0')).toHaveTextContent('阿明')
    expect(viewer.getByTestId('vote-voters-0')).toHaveTextContent('小美')
    expect(viewer.getByTestId('vote-voters-1')).toHaveTextContent('小華')
    expect(host.getByTestId('vote-voters-1')).toHaveTextContent('小華')

    // Switch rule to 純統計 live -> winner highlights disappear
    fireEvent.click(host.getByRole('button', { name: '純統計' }))
    expect(viewer.getByTestId('vote-result-1')).toHaveAttribute(
      'data-winner',
      'false',
    )

    // Clicking 下一題 returns both host and viewer to standby
    fireEvent.click(host.getByRole('button', { name: /下一題/ }))
    expect(
      viewer.getByRole('region', { name: '現場投票投影待機畫面' }),
    ).toBeInTheDocument()
  })
})
