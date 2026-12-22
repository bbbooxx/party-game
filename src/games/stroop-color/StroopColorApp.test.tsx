import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import { STROOP_COLORS } from './stroopEngine'
import { StroopColorApp } from './StroopColorApp'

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

describe('StroopColorApp', () => {
  const originalBC = globalThis.BroadcastChannel

  beforeEach(() => {
    MockBroadcastChannel.channels.clear()
    ;(
      globalThis as unknown as { BroadcastChannel: typeof MockBroadcastChannel }
    ).BroadcastChannel = MockBroadcastChannel
  })

  afterEach(() => {
    vi.useRealTimers()
    window.history.replaceState({}, '', '/')
    ;(
      globalThis as unknown as { BroadcastChannel: typeof BroadcastChannel }
    ).BroadcastChannel = originalBC
    MockBroadcastChannel.channels.clear()
  })

  it('starts covered with answer collapsed, flips open on 翻開題目, and toggles answer check card', () => {
    render(<StroopColorApp channelName="stroop-solo-test" startCovered />)

    expect(screen.getByRole('region', { name: '準備畫面' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '單機遊玩' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '主持人控制台' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('stroop-host-answer')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /答案核對/ }))
    expect(screen.getByTestId('stroop-host-answer')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /答案核對/ }))
    expect(screen.queryByTestId('stroop-host-answer')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /翻開題目/ }))
    expect(screen.queryByRole('region', { name: '準備畫面' })).not.toBeInTheDocument()
    const stage = screen.getByRole('region', { name: '不可以色色舞台' })
    const firstId = stage.getAttribute('data-card-id')
    expect(screen.getByTestId('stroop-word')).toBeInTheDocument()
    expect(screen.getByTestId('stroop-prompt-badge')).toHaveTextContent('唸顏色')

    fireEvent.click(screen.getByRole('button', { name: /下一題/ }))
    expect(screen.queryByRole('region', { name: '準備畫面' })).not.toBeInTheDocument()
    expect(stage.getAttribute('data-card-id')).not.toBe(firstId)
  })

  it('switches language to 英文 and advances automatically during 自動輪播', () => {
    vi.useFakeTimers()
    render(<StroopColorApp channelName="stroop-auto-test" startCovered />)

    fireEvent.click(screen.getByRole('button', { name: '英文' }))
    fireEvent.click(screen.getByRole('button', { name: /自動輪播/ }))

    const enWords = new Set(STROOP_COLORS.map((c) => c.en))
    const stage = screen.getByRole('region', { name: '不可以色色舞台' })
    const firstCardId = stage.getAttribute('data-card-id')
    expect(enWords.has(screen.getByTestId('stroop-word').textContent ?? '')).toBe(
      true,
    )

    act(() => {
      vi.advanceTimersByTime(1500)
    })
    expect(stage.getAttribute('data-card-id')).not.toBe(firstCardId)

    fireEvent.click(screen.getByRole('button', { name: /暫停輪播/ }))
    const pausedId = stage.getAttribute('data-card-id')
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(stage.getAttribute('data-card-id')).toBe(pausedId)
  })

  it('syncs host 下一題 directly with projector without leaking host answer', () => {
    window.history.replaceState({}, '', '/?game=stroop-color&mode=host')

    render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="stroop-sync-test" />
        </div>
        <div data-testid="projector-pane">
          <App mode="projector" channelName="stroop-sync-test" />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))
    const projector = within(screen.getByTestId('projector-pane'))

    // Prepare privately (同步投影 starts ON)
    fireEvent.click(host.getByRole('checkbox', { name: '同步投影' }))

    // Uncover locally and expand answer check; projector remains standby while 同步投影 is OFF
    fireEvent.click(host.getByRole('button', { name: /翻開題目/ }))
    fireEvent.click(host.getByRole('button', { name: /答案核對/ }))
    expect(host.getByTestId('stroop-word')).toBeInTheDocument()
    expect(host.getByTestId('stroop-host-answer')).toBeInTheDocument()
    expect(
      host.queryByRole('button', { name: /推送/ }),
    ).not.toBeInTheDocument()
    expect(
      projector.getByRole('region', { name: '不可以色色投影待機畫面' }),
    ).toBeInTheDocument()

    // While 同步投影 is OFF, clicking 下一題 keeps projector in standby
    fireEvent.click(host.getByRole('button', { name: /下一題/ }))
    expect(
      projector.getByRole('region', { name: '不可以色色投影待機畫面' }),
    ).toBeInTheDocument()

    // Turning 同步投影 ON immediately mirrors current card without answer text
    fireEvent.click(host.getByRole('checkbox', { name: '同步投影' }))
    expect(projector.getByTestId('stroop-word').textContent).toBe(
      host.getByTestId('stroop-word').textContent,
    )
    expect(
      projector.queryByTestId('stroop-host-answer'),
    ).not.toBeInTheDocument()

    // Clicking 下一題 advances both host and projector in 1 click
    const pushedWordBefore = projector
      .getByRole('region', { name: '不可以色色投影舞台' })
      .getAttribute('data-card-id')
    fireEvent.click(host.getByRole('button', { name: /下一題/ }))
    expect(
      projector
        .getByRole('region', { name: '不可以色色投影舞台' })
        .getAttribute('data-card-id'),
    ).not.toBe(pushedWordBefore)

    // Turning 同步投影 OFF returns projector to standby
    fireEvent.click(host.getByRole('checkbox', { name: '同步投影' }))
    expect(
      projector.getByRole('region', { name: '不可以色色投影待機畫面' }),
    ).toBeInTheDocument()
  })
})
