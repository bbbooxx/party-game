import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import {
  installMockBroadcastChannel,
  MockBroadcastChannel,
} from './test/mockBroadcastChannel'

let restoreBroadcastChannel: (() => void) | null = null
let postedMessages: Array<{ channel: string; data: unknown }> = []

beforeEach(() => {
  postedMessages = []
  restoreBroadcastChannel = installMockBroadcastChannel()
  const originalPostMessage = MockBroadcastChannel.prototype.postMessage
  vi.spyOn(MockBroadcastChannel.prototype, 'postMessage').mockImplementation(
    function (this: MockBroadcastChannel, data: unknown) {
      postedMessages.push({ channel: this.name, data })
      return originalPostMessage.call(this, data)
    },
  )
  window.history.replaceState({}, '', '/')
})

afterEach(() => {
  restoreBroadcastChannel?.()
  restoreBroadcastChannel = null
  postedMessages = []
  window.history.replaceState({}, '', '/')
  vi.restoreAllMocks()
})

describe('English Scramble switching and spoiler-free dual-window sync', () => {
  it('initializes directly to 瞎拼英文 via ?game=english-scramble and renders pure projector when combined with ?mode=projector', () => {
    window.history.replaceState({}, '', '/?game=english-scramble')
    const { unmount } = render(<App channelName="es-url-host" />)

    const nav = screen.getByRole('navigation', { name: '遊戲選單' })
    expect(
      within(nav).getByRole('button', { name: /瞎拼英文/ }),
    ).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('region', { name: '準備畫面' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /翻開題目/ }))
    expect(
      screen.getByRole('region', { name: '瞎拼英文舞台' }),
    ).toBeInTheDocument()
    unmount()

    window.history.replaceState({}, '', '/?game=english-scramble&mode=projector')
    render(<App channelName="es-url-proj" />)

    expect(
      screen.queryByRole('navigation', { name: '遊戲選單' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /公布解答/ }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: '瞎拼英文投影待機畫面' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /進入全螢幕/ }),
    ).toBeInTheDocument()
  })

  it('broadcasts SWITCH_GAME and fires PROJECTOR_READY handshake when host switches to 瞎拼英文', () => {
    render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="es-switch-channel" />
        </div>
        <div data-testid="projector-pane">
          <App mode="projector" channelName="es-switch-channel" />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))
    const projector = within(screen.getByTestId('projector-pane'))

    expect(
      projector.getByRole('region', { name: '投影待機畫面' }),
    ).toBeInTheDocument()

    fireEvent.click(host.getByRole('button', { name: /瞎拼英文/ }))

    const switchMsg = postedMessages.find(
      (m) =>
        (m.data as { type?: string; gameId?: string })?.type ===
          'SWITCH_GAME' &&
        (m.data as { gameId?: string })?.gameId === 'english-scramble',
    )
    expect(switchMsg).toBeDefined()
    expect(
      projector.getByRole('region', { name: '瞎拼英文投影待機畫面' }),
    ).toBeInTheDocument()

    const readyMsg = postedMessages.find(
      (m) =>
        (m.data as { type?: string; gameId?: string })?.type ===
          'PROJECTOR_READY' &&
        (m.data as { gameId?: string })?.gameId === 'english-scramble',
    )
    expect(readyMsg).toBeDefined()

    fireEvent.click(host.getByRole('button', { name: /文字解體/ }))
    expect(
      projector.getByRole('region', { name: '投影待機畫面' }),
    ).toBeInTheDocument()
  })

  it('isolates draft edits and sends zero spoilers before reveal', () => {
    window.history.replaceState({}, '', '/?game=english-scramble&mode=host')

    render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="es-live-sync" />
        </div>
        <div data-testid="projector-pane">
          <App mode="projector" channelName="es-live-sync" />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))
    const projector = within(screen.getByTestId('projector-pane'))

    // Prepare privately (同步投影 starts ON)
    fireEvent.click(host.getByRole('checkbox', { name: '同步投影' }))

    // Host opens custom input & drafts a custom puzzle while 同步投影 is OFF -> projector remains standby
    fireEvent.click(host.getByRole('button', { name: /自訂出題/ }))
    fireEvent.change(host.getByLabelText('英文題目'), {
      target: { value: 'BANANA' },
    })
    fireEvent.change(host.getByLabelText('中文提示（選填）'), {
      target: { value: '黃色水果' },
    })
    fireEvent.click(host.getByRole('button', { name: '出題' }))

    expect(
      projector.getByRole('region', { name: '瞎拼英文投影待機畫面' }),
    ).toBeInTheDocument()

    // Turn 同步投影 ON -> enters scrambled phase with zero spoilers
    fireEvent.click(host.getByRole('checkbox', { name: '同步投影' }))
    expect(
      projector.getByRole('region', { name: '瞎拼英文舞台' }),
    ).toHaveAttribute('data-phase', 'scrambled')
    expect(projector.getAllByTestId('scramble-letter-card')).toHaveLength(6)
    expect(projector.queryByTestId('hint-text')).not.toBeInTheDocument()
    expect(
      projector.queryByTestId('hint-first-letter-slot'),
    ).not.toBeInTheDocument()

    const scrambledMessages = postedMessages
      .filter((m) => m.channel === 'es-live-sync')
      .map((m) => m.data as { type?: string; state?: Record<string, unknown> })
      .filter((d) => d.type === 'SYNC_STATE' && d.state?.phase === 'scrambled')

    expect(scrambledMessages.length).toBeGreaterThan(0)
    for (const msg of scrambledMessages) {
      expect(msg.state).not.toHaveProperty('answer')
      expect(msg.state).not.toHaveProperty('answerLayout')
      expect(msg.state).not.toHaveProperty('hintText')
      expect(msg.state).not.toHaveProperty('firstLetters')

      const layout = msg.state?.layout as {
        items?: Array<Record<string, unknown>>
      }
      expect(layout?.items).toHaveLength(6)
      layout?.items?.forEach((item, idx) => {
        expect(item).not.toHaveProperty('targetIndex')
        expect(item).not.toHaveProperty('wordIndex')
        expect(item.id).toBe(`tile-${idx}`)
      })
    }

    // Enabling hints syncs only the enabled hint fields
    fireEvent.click(host.getByRole('checkbox', { name: '提示首字母' }))
    expect(projector.getByTestId('hint-first-letter-slot')).toHaveTextContent(
      'B',
    )
    fireEvent.click(host.getByRole('checkbox', { name: '顯示中文提示' }))
    expect(projector.getByTestId('hint-text')).toHaveTextContent('黃色水果')

    // Reveal syncs answer and answerLayout to projector with matching opaque ids
    fireEvent.click(host.getByRole('button', { name: /公布解答/ }))
    expect(
      projector.getByRole('region', { name: '瞎拼英文舞台' }),
    ).toHaveAttribute('data-phase', 'revealed')
    expect(
      projector.getByTestId('scramble-revealed-answer'),
    ).toHaveTextContent('BANANA')

    const revealedMessages = postedMessages
      .filter((m) => m.channel === 'es-live-sync')
      .map((m) => m.data as { type?: string; state?: Record<string, unknown> })
      .filter((d) => d.type === 'SYNC_STATE' && d.state?.phase === 'revealed')
    const latestRevealed = revealedMessages[revealedMessages.length - 1]
    const revLayout = latestRevealed?.state?.layout as {
      items: Array<Record<string, unknown>>
    }
    const revAnswerLayout = latestRevealed?.state?.answerLayout as {
      items: Array<Record<string, unknown>>
    }
    const scrambledIds = new Set(revLayout.items.map((item) => item.id))
    const answerIds = new Set(revAnswerLayout.items.map((item) => item.id))
    expect(answerIds).toEqual(scrambledIds)
    for (const item of [...revLayout.items, ...revAnswerLayout.items]) {
      expect(item).not.toHaveProperty('targetIndex')
      expect(item).not.toHaveProperty('wordIndex')
    }

    // Restore scrambled syncs back
    fireEvent.click(host.getByRole('button', { name: /復原打亂/ }))
    expect(
      projector.getByRole('region', { name: '瞎拼英文舞台' }),
    ).toHaveAttribute('data-phase', 'scrambled')

    // Clicking 下一題 draws a new puzzle and pushes immediately to projector
    fireEvent.click(host.getByRole('button', { name: /下一題/ }))
    expect(
      projector.getByRole('region', { name: '瞎拼英文舞台' }),
    ).toHaveAttribute('data-phase', 'scrambled')

    // Turning 同步投影 OFF returns projector to standby
    fireEvent.click(host.getByRole('checkbox', { name: '同步投影' }))
    expect(
      projector.getByRole('region', { name: '瞎拼英文投影待機畫面' }),
    ).toBeInTheDocument()
  })
})
