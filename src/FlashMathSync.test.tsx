import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

class MockBroadcastChannel {
  static channels = new Map<string, Set<MockBroadcastChannel>>()
  static postedMessages: Array<{ channel: string; data: unknown }> = []
  readonly name: string
  onmessage: ((event: MessageEvent) => void) | null = null
  private listeners = new Set<(event: MessageEvent) => void>()

  constructor(name: string) {
    this.name = name
    let set = MockBroadcastChannel.channels.get(name)
    if (!set) {
      set = new Set()
      MockBroadcastChannel.channels.set(name, set)
    }
    set.add(this)
  }

  postMessage(data: unknown) {
    MockBroadcastChannel.postedMessages.push({ channel: this.name, data })
    const peers = MockBroadcastChannel.channels.get(this.name)
    if (!peers) return
    for (const peer of peers) {
      if (peer === this) continue
      const event = new MessageEvent('message', { data })
      peer.onmessage?.(event)
      for (const listener of peer.listeners) {
        listener(event)
      }
    }
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void) {
    if (type === 'message') {
      this.listeners.add(listener)
    }
  }

  removeEventListener(type: string, listener: (event: MessageEvent) => void) {
    if (type === 'message') {
      this.listeners.delete(listener)
    }
  }

  close() {
    MockBroadcastChannel.channels.get(this.name)?.delete(this)
    this.listeners.clear()
    this.onmessage = null
  }

  static reset() {
    MockBroadcastChannel.channels.clear()
    MockBroadcastChannel.postedMessages = []
  }
}

const originalBroadcastChannel = globalThis.BroadcastChannel

beforeEach(() => {
  MockBroadcastChannel.reset()
  Object.defineProperty(globalThis, 'BroadcastChannel', {
    writable: true,
    configurable: true,
    value: MockBroadcastChannel,
  })
  window.history.replaceState({}, '', '/')
})

afterEach(() => {
  MockBroadcastChannel.reset()
  Object.defineProperty(globalThis, 'BroadcastChannel', {
    writable: true,
    configurable: true,
    value: originalBroadcastChannel,
  })
  window.history.replaceState({}, '', '/')
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('Flash Math game switching and spoiler-free dual-window sync', () => {
  it('initializes directly to 算什麼東西 via ?game=flash-math and renders pure projector when combined with ?mode=projector', () => {
    window.history.replaceState({}, '', '/?game=flash-math')
    const { unmount } = render(<App channelName="fm-url-host" />)

    const nav = screen.getByRole('navigation', { name: '遊戲選單' })
    expect(within(nav).getByRole('button', { name: /算什麼東西/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('region', { name: '閃卡心算舞台' })).toHaveAttribute(
      'data-phase',
      'standby',
    )
    unmount()

    window.history.replaceState({}, '', '/?game=flash-math&mode=projector')
    render(<App channelName="fm-url-proj" />)

    expect(
      screen.queryByRole('navigation', { name: '遊戲選單' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /開始播放/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: '算什麼東西投影待機畫面' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /進入全螢幕/ })).toBeInTheDocument()
  })

  it('broadcasts SWITCH_GAME when host switches to 算什麼東西 and back', () => {
    render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="fm-switch-channel" />
        </div>
        <div data-testid="projector-pane">
          <App mode="projector" channelName="fm-switch-channel" />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))
    const projector = within(screen.getByTestId('projector-pane'))

    expect(
      projector.getByRole('region', { name: '投影待機畫面' }),
    ).toBeInTheDocument()

    fireEvent.click(host.getByRole('button', { name: /算什麼東西/ }))

    const switchMsg = MockBroadcastChannel.postedMessages.find(
      (m) =>
        (m.data as { type?: string; gameId?: string })?.type === 'SWITCH_GAME' &&
        (m.data as { gameId?: string })?.gameId === 'flash-math',
    )
    expect(switchMsg).toBeDefined()
    expect(
      projector.getByRole('region', { name: '算什麼東西投影待機畫面' }),
    ).toBeInTheDocument()

    // Verify PROJECTOR_READY handshake was fired
    const readyMsg = MockBroadcastChannel.postedMessages.find(
      (m) =>
        (m.data as { type?: string; gameId?: string })?.type ===
          'PROJECTOR_READY' &&
        (m.data as { gameId?: string })?.gameId === 'flash-math',
    )
    expect(readyMsg).toBeDefined()

    fireEvent.click(host.getByRole('button', { name: /文字解體/ }))
    expect(
      projector.getByRole('region', { name: '投影待機畫面' }),
    ).toBeInTheDocument()
  })

  it('syncs countdown -> cards -> question -> reveal with zero spoilers before reveal', () => {
    vi.useFakeTimers()
    window.history.replaceState({}, '', '/?game=flash-math&mode=host')

    render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="fm-live-sync" />
        </div>
        <div data-testid="projector-pane">
          <App mode="projector" channelName="fm-live-sync" />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))
    const projector = within(screen.getByTestId('projector-pane'))

    const expectedEquation = host
      .getByTestId('host-equation-preview')
      .getAttribute('aria-label')!
    const expectedAnswer = host
      .getByTestId('host-answer-preview')
      .textContent!.replace('正解：', '')

    const assertNoSpoilerPayloadBeforeReveal = () => {
      const syncMessages = MockBroadcastChannel.postedMessages
        .filter((m) => m.channel === 'fm-live-sync')
        .map((m) => m.data as { type?: string; state?: Record<string, unknown> })
        .filter((d) => d.type === 'SYNC_STATE' && d.state?.phase !== 'revealed')

      for (const msg of syncMessages) {
        expect(msg.state).not.toHaveProperty('answerText')
        expect(msg.state).not.toHaveProperty('fullEquation')
        expect(msg.state).not.toHaveProperty('steps')
        expect(msg.state).not.toHaveProperty('explanation')
      }
    }

    // Start playback
    fireEvent.click(host.getByRole('button', { name: /開始播放/ }))

    // Countdown 3 -> 2 -> 1
    expect(projector.getByTestId('countdown-ring')).toHaveTextContent('3')
    expect(projector.queryByText(expectedEquation)).not.toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(projector.getByTestId('countdown-ring')).toHaveTextContent('2')
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(projector.getByTestId('countdown-ring')).toHaveTextContent('1')
    act(() => {
      vi.advanceTimersByTime(1000)
    })

    // Walk through all 5 default cards (1.2s each)
    for (let idx = 0; idx < 5; idx++) {
      expect(projector.getByTestId('flash-math-card-value').textContent).toBe(
        host.getByTestId('flash-math-card-value').textContent,
      )
      expect(projector.getByText(`${idx + 1} / 5`)).toBeInTheDocument()
      expect(projector.queryByText(expectedEquation)).not.toBeInTheDocument()
      assertNoSpoilerPayloadBeforeReveal()

      act(() => {
        vi.advanceTimersByTime(1500)
      })
    }

    // Question phase: projector shows = ? without answer or full equation
    expect(
      projector.getByTestId('flash-math-question-prompt'),
    ).toHaveTextContent('= ?')
    expect(projector.queryByTestId('flash-math-answer')).not.toBeInTheDocument()
    expect(projector.queryByText(expectedEquation)).not.toBeInTheDocument()
    assertNoSpoilerPayloadBeforeReveal()

    // Reveal phase: answer and full equation chips now appear on projector
    fireEvent.click(host.getByRole('button', { name: /公布解答/ }))
    expect(projector.getByTestId('flash-math-answer')).toHaveTextContent(
      expectedAnswer,
    )
    expect(
      projector.getByTestId('flash-math-equation').parentElement,
    ).toHaveAttribute('aria-label', expectedEquation)
  })
})
