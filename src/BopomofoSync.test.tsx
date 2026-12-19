import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { DEFAULT_TOPICS } from './games/bopomofo-party/bopomofoEngine'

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
  vi.restoreAllMocks()
})

describe('Bopomofo party game switching and dual-window sync', () => {
  it('initializes directly to 詞擅團體 via ?game=bopomofo-party and renders pure projector when combined with ?mode=projector', () => {
    window.history.replaceState({}, '', '/?game=bopomofo-party')
    const { unmount } = render(<App channelName="bopomofo-url-host" />)

    const nav = screen.getByRole('navigation', { name: '遊戲選單' })
    expect(within(nav).getByRole('button', { name: /詞擅團體/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('region', { name: '注音搶答舞台' })).toBeInTheDocument()
    unmount()

    window.history.replaceState({}, '', '/?game=bopomofo-party&mode=projector')
    render(<App channelName="bopomofo-url-proj" />)

    expect(
      screen.queryByRole('navigation', { name: '遊戲選單' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /下一題/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: '詞擅團體投影待機畫面' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /進入全螢幕/ })).toBeInTheDocument()
  })

  it('falls back to text-disassemble when ?game= is unknown', () => {
    window.history.replaceState({}, '', '/?game=nonexistent-game')
    render(<App channelName="bopomofo-invalid-param" />)

    const nav = screen.getByRole('navigation', { name: '遊戲選單' })
    expect(within(nav).getByRole('button', { name: /文字解體/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('broadcasts SWITCH_GAME when host switches games and projector switches accordingly', async () => {
    const user = userEvent.setup()

    render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="bopomofo-switch-channel" />
        </div>
        <div data-testid="projector-pane">
          <App mode="projector" channelName="bopomofo-switch-channel" />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))
    const projector = within(screen.getByTestId('projector-pane'))

    // Initially projector shows TextDisassemble standby
    expect(
      projector.getByRole('region', { name: '投影待機畫面' }),
    ).toBeInTheDocument()

    // Host switches to 詞擅團體
    await user.click(host.getByRole('button', { name: /詞擅團體/ }))

    // SWITCH_GAME message must have been posted
    const switchMsg = MockBroadcastChannel.postedMessages.find(
      (m) =>
        (m.data as { type?: string; gameId?: string })?.type === 'SWITCH_GAME' &&
        (m.data as { gameId?: string })?.gameId === 'bopomofo-party',
    )
    expect(switchMsg).toBeDefined()

    // Projector automatically switches and displays the host's current symbols
    const hostStage = host.getByRole('region', { name: '注音搶答舞台' })
    const projectorStage = projector.getByRole('region', { name: '注音搶答舞台' })
    const hostSymbols = within(hostStage)
      .getAllByTestId('bopomofo-symbol')
      .map((el) => el.textContent)
    const projSymbols = within(projectorStage)
      .getAllByTestId('bopomofo-symbol')
      .map((el) => el.textContent)
    expect(projSymbols).toEqual(hostSymbols)

    // Host switches back to 文字解體 -> projector switches back to 文字解體
    await user.click(host.getByRole('button', { name: /文字解體/ }))
    expect(
      projector.getByRole('region', { name: '投影待機畫面' }),
    ).toBeInTheDocument()
  })

  it('syncs 下一題, 換左邊, 換右邊, and mode switches to the projector in real time', async () => {
    const user = userEvent.setup()

    window.history.replaceState({}, '', '/?game=bopomofo-party')
    render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="bopomofo-live-sync" />
        </div>
        <div data-testid="projector-pane">
          <App mode="projector" channelName="bopomofo-live-sync" />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))
    const projector = within(screen.getByTestId('projector-pane'))

    const getSymbols = (scope: ReturnType<typeof within>) =>
      within(scope.getByRole('region', { name: '注音搶答舞台' }))
        .getAllByTestId('bopomofo-symbol')
        .map((el) => el.textContent)

    // Projector joins late or already open receives initial round via PROJECTOR_READY
    expect(getSymbols(projector)).toEqual(getSymbols(host))

    // Next round
    await user.click(host.getByRole('button', { name: /下一題/ }))
    expect(getSymbols(projector)).toEqual(getSymbols(host))

    // Reroll left
    await user.click(host.getByRole('button', { name: /換左邊/ }))
    expect(getSymbols(projector)).toEqual(getSymbols(host))

    // Reroll right
    await user.click(host.getByRole('button', { name: /換右邊/ }))
    expect(getSymbols(projector)).toEqual(getSymbols(host))

    // Switch to topic mode
    await user.click(host.getByRole('button', { name: /主題＋單注音/ }))
    const projStage = projector.getByRole('region', { name: '注音搶答舞台' })
    expect(projStage).toHaveAttribute('data-mode', 'topic')
    expect(getSymbols(projector)).toHaveLength(1)
    expect(getSymbols(projector)).toEqual(getSymbols(host))
    expect(DEFAULT_TOPICS).toContain(
      within(projStage).getByTestId('bopomofo-topic').textContent,
    )
  })
})
