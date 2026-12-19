import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { DEFAULT_TOPICS } from './games/english-word-cue/englishWordCueEngine'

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

describe('English Word Cue game switching and dual-window sync', () => {
  it('initializes directly to 頭尾拼字 via ?game=english-word-cue and renders pure projector when combined with ?mode=projector', () => {
    window.history.replaceState({}, '', '/?game=english-word-cue')
    const { unmount } = render(<App channelName="word-cue-url-host" />)

    const nav = screen.getByRole('navigation', { name: '遊戲選單' })
    expect(within(nav).getByRole('button', { name: /頭尾拼字/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(
      screen.getByRole('region', { name: '英文聯想搶答舞台' }),
    ).toBeInTheDocument()
    unmount()

    window.history.replaceState({}, '', '/?game=english-word-cue&mode=projector')
    render(<App channelName="word-cue-url-proj" />)

    expect(
      screen.queryByRole('navigation', { name: '遊戲選單' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /下一題/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: '頭尾拼字投影待機畫面' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /進入全螢幕/ })).toBeInTheDocument()
  })

  it('broadcasts SWITCH_GAME when host switches to 頭尾拼字 and projector switches accordingly', async () => {
    const user = userEvent.setup()

    render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="word-cue-switch-channel" />
        </div>
        <div data-testid="projector-pane">
          <App mode="projector" channelName="word-cue-switch-channel" />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))
    const projector = within(screen.getByTestId('projector-pane'))

    expect(
      projector.getByRole('region', { name: '投影待機畫面' }),
    ).toBeInTheDocument()

    await user.click(host.getByRole('button', { name: /頭尾拼字/ }))

    const switchMsg = MockBroadcastChannel.postedMessages.find(
      (m) =>
        (m.data as { type?: string; gameId?: string })?.type === 'SWITCH_GAME' &&
        (m.data as { gameId?: string })?.gameId === 'english-word-cue',
    )
    expect(switchMsg).toBeDefined()

    const hostStage = host.getByRole('region', { name: '英文聯想搶答舞台' })
    const projectorStage = projector.getByRole('region', {
      name: '英文聯想搶答舞台',
    })
    const hostLetters = within(hostStage)
      .getAllByTestId('word-cue-letter')
      .map((el) => el.textContent)
    const projLetters = within(projectorStage)
      .getAllByTestId('word-cue-letter')
      .map((el) => el.textContent)
    expect(projLetters).toEqual(hostLetters)

    await user.click(host.getByRole('button', { name: /文字解體/ }))
    expect(
      projector.getByRole('region', { name: '投影待機畫面' }),
    ).toBeInTheDocument()
  })

  it('syncs 下一題, 換開頭, 換結尾, case switch, and mode switches to the projector in real time', async () => {
    const user = userEvent.setup()

    window.history.replaceState({}, '', '/?game=english-word-cue')
    render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="word-cue-live-sync" />
        </div>
        <div data-testid="projector-pane">
          <App mode="projector" channelName="word-cue-live-sync" />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))
    const projector = within(screen.getByTestId('projector-pane'))

    const getLetters = (scope: ReturnType<typeof within>) =>
      within(scope.getByRole('region', { name: '英文聯想搶答舞台' }))
        .getAllByTestId('word-cue-letter')
        .map((el) => el.textContent)

    // PROJECTOR_READY handshake delivers initial state
    expect(getLetters(projector)).toEqual(getLetters(host))

    // Next round
    await user.click(host.getByRole('button', { name: /下一題/ }))
    expect(getLetters(projector)).toEqual(getLetters(host))

    // Reroll start
    await user.click(host.getByRole('button', { name: /換開頭/ }))
    expect(getLetters(projector)).toEqual(getLetters(host))

    // Reroll end
    await user.click(host.getByRole('button', { name: /換結尾/ }))
    expect(getLetters(projector)).toEqual(getLetters(host))

    // Switch case to lowercase
    await user.click(host.getByRole('button', { name: '全小寫' }))
    expect(getLetters(projector)).toEqual(getLetters(host))
    expect(getLetters(projector)[0]).toMatch(/^[a-z]$/)

    // Switch to topic mode
    await user.click(host.getByRole('button', { name: /主題＋單字母/ }))
    const projStage = projector.getByRole('region', { name: '英文聯想搶答舞台' })
    expect(projStage).toHaveAttribute('data-mode', 'topic')
    expect(getLetters(projector)).toHaveLength(1)
    expect(getLetters(projector)).toEqual(getLetters(host))
    expect(DEFAULT_TOPICS).toContain(
      within(projStage).getByTestId('word-cue-topic').textContent,
    )
  })
})
