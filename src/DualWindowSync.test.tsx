import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

describe('Dual-window sync and projector mode', () => {
  it('renders game switcher menu on host console and completely hides menus, inputs, and answers on projector mode', () => {
    const { unmount } = render(<App />)

    // Host console has lightweight game menu entry with 文字解體
    const nav = screen.getByRole('navigation', { name: '遊戲選單' })
    expect(nav).toBeInTheDocument()
    expect(within(nav).getByRole('button', { name: /文字解體/ })).toHaveAttribute(
      'aria-current',
      'page',
    )

    unmount()

    // Projector mode (?mode=projector) renders pure standby view without menus, inputs, or answers
    window.history.replaceState({}, '', '/?mode=projector')
    render(<App />)

    expect(
      screen.queryByRole('navigation', { name: '遊戲選單' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /公布解答|推送目前草稿|出題|重新打亂/ }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: '投影待機畫面' }),
    ).toBeInTheDocument()
    // Must not leak default preset answer 「松江南京」
    expect(document.body.textContent).not.toContain('松江南京')
  })

  it('opens a projector window with ?mode=projector when clicking 開啟投影視窗', async () => {
    const user = userEvent.setup()
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null)

    render(<App mode="host" />)
    await user.click(screen.getByRole('button', { name: /主持人控制台/ }))
    await user.click(screen.getByRole('button', { name: /開啟投影視窗/ }))

    expect(openSpy).toHaveBeenCalledTimes(1)
    const openedUrl = String(openSpy.mock.calls[0][0])
    expect(openedUrl).toContain('mode=projector')
    expect(openedUrl).toContain('game=text-disassemble')
  })

  it('keeps draft inputs and tree tweaks hidden until 推送目前草稿 is clicked, prevents spoilers before reveal, and supports 回到待機', async () => {
    const user = userEvent.setup()

    render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="dual-test-push" />
        </div>
        <div data-testid="projector-pane">
          <App mode="projector" channelName="dual-test-push" />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))
    const projector = within(screen.getByTestId('projector-pane'))

    // Initially projector is in standby
    expect(
      projector.getByRole('region', { name: '投影待機畫面' }),
    ).toBeInTheDocument()

    // Host switches to Host Console, types custom word 「想」 and tweaks it (再拆一層 -> 木, 目, 心)
    await user.click(host.getByRole('button', { name: /主持人控制台/ }))
    await user.type(host.getByRole('textbox', { name: /題目詞彙/ }), '想')
    await user.click(host.getByRole('button', { name: /出題/ }))
    await user.click(host.getByRole('button', { name: /再拆一層.*想/ }))

    // Before clicking 推送目前草稿, projector must stay in standby and leak nothing
    expect(
      projector.getByRole('region', { name: '投影待機畫面' }),
    ).toBeInTheDocument()
    expect(projector.queryByRole('region', { name: '題目畫布' })).not.toBeInTheDocument()
    expect(screen.getByTestId('projector-pane').textContent).not.toContain('想')

    // Click 推送目前草稿 -> projector renders 木, 目, 心 without leaking answer 「想」
    await user.click(host.getByRole('button', { name: /推送目前草稿/ }))

    const projectorCanvas = projector.getByRole('region', { name: '題目畫布' })
    expect(
      within(projectorCanvas)
        .getAllByTestId('puzzle-part')
        .map((el) => el.textContent),
    ).toEqual(['木', '目', '心'])
    expect(screen.getByTestId('projector-pane').textContent).not.toContain('想')
    // Ensure BroadcastChannel payload itself didn't leak answerChars, charIndex, targetSlot, or original id before reveal
    const lastSync = [...postedMessages]
      .reverse()
      .find((m) => (m.data as { type?: string })?.type === 'SYNC_STATE')
    const lastState = (
      lastSync?.data as {
        state?: {
          answerChars?: unknown
          layout?: { items: Array<Record<string, unknown>> }
        }
      }
    )?.state
    expect(lastState?.answerChars).toBeUndefined()
    expect(lastState?.layout?.items).toHaveLength(3)
    lastState?.layout?.items.forEach((item, idx) => {
      expect(item.id).toBe(`tile-${idx}`)
      expect('charIndex' in item).toBe(false)
      expect('targetSlot' in item).toBe(false)
      expect('color' in item).toBe(false)
    })

    // Drafting a new word 「好」 without pushing must NOT overwrite projector
    const input = host.getByRole('textbox', { name: /題目詞彙/ })
    await user.clear(input)
    await user.type(input, '好')
    await user.click(host.getByRole('button', { name: /出題/ }))

    expect(
      within(projectorCanvas)
        .getAllByTestId('puzzle-part')
        .map((el) => el.textContent),
    ).toEqual(['木', '目', '心'])
    expect(screen.getByTestId('projector-pane').textContent).not.toContain('好')

    // Clicking 回到待機 returns projector to standby screen
    await user.click(host.getByRole('button', { name: /回到待機/ }))
    expect(
      projector.getByRole('region', { name: '投影待機畫面' }),
    ).toBeInTheDocument()
  })

  it('immediately syncs current projected state when projector opens late or reloads via PROJECTOR_READY handshake', async () => {
    const user = userEvent.setup()

    const { rerender } = render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="dual-test-late-join" />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))

    // Host prepares and pushes 「明」 BEFORE any projector window exists
    await user.click(host.getByRole('button', { name: /主持人控制台/ }))
    await user.type(host.getByRole('textbox', { name: /題目詞彙/ }), '明')
    await user.click(host.getByRole('button', { name: /出題/ }))
    await user.click(host.getByRole('button', { name: /推送目前草稿/ }))

    // Late-joining projector mounts now and sends PROJECTOR_READY
    rerender(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="dual-test-late-join" />
        </div>
        <div data-testid="projector-pane">
          <App mode="projector" channelName="dual-test-late-join" />
        </div>
      </div>,
    )

    const projector = within(screen.getByTestId('projector-pane'))
    const projectorCanvas = projector.getByRole('region', { name: '題目畫布' })
    expect(
      within(projectorCanvas)
        .getAllByTestId('puzzle-part')
        .map((el) => el.textContent),
    ).toEqual(['日', '月'])
    expect(screen.getByTestId('projector-pane').textContent).not.toContain('明')
  })

  it('syncs hints, reshuffle, reveal, replay, and restore-scrambled actions in real time after pushing', async () => {
    const user = userEvent.setup()

    render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="dual-test-live-sync" />
        </div>
        <div data-testid="projector-pane">
          <App mode="projector" channelName="dual-test-live-sync" />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))
    const projector = within(screen.getByTestId('projector-pane'))

    // Push default preset 「松江南京」
    await user.click(host.getByRole('button', { name: /主持人控制台/ }))
    await user.click(host.getByRole('button', { name: /推送目前草稿/ }))

    const projectorCanvas = projector.getByRole('region', { name: '題目畫布' })
    expect(within(projectorCanvas).getByLabelText('字數提示')).toBeInTheDocument()

    // Toggle off 字數提示 -> projector hides char count hint immediately
    await user.click(host.getByRole('checkbox', { name: '字數提示' }))
    expect(
      within(projectorCanvas).queryByLabelText('字數提示'),
    ).not.toBeInTheDocument()

    // Toggle on 同字同色 -> projector parts take multiple distinct colors, still omitting charIndex & targetSlot
    await user.click(host.getByRole('checkbox', { name: '同字同色' }))
    const coloredParts = within(projectorCanvas).getAllByTestId('puzzle-part')
    const uniqueColors = new Set(coloredParts.map((el) => el.style.color))
    expect(uniqueColors.size).toBeGreaterThan(1)

    const colorHintSync = [...postedMessages]
      .reverse()
      .find((m) => (m.data as { type?: string })?.type === 'SYNC_STATE')
    const colorHintItems = (
      colorHintSync?.data as {
        state?: { layout?: { items: Array<Record<string, unknown>> } }
      }
    )?.state?.layout?.items
    colorHintItems?.forEach((item, idx) => {
      expect(item.id).toBe(`tile-${idx}`)
      expect('charIndex' in item).toBe(false)
      expect('targetSlot' in item).toBe(false)
      expect(typeof item.color).toBe('string')
    })

    // 推送目前草稿 already uncovered the host canvas, so reshuffle works immediately without an extra click
    const getProjectorPositions = () =>
      within(projectorCanvas)
        .getAllByTestId('puzzle-part')
        .map((el) => `${el.style.left},${el.style.top}`)
    const beforePositions = getProjectorPositions()
    await user.click(host.getByRole('button', { name: /重新打亂/ }))
    const afterPositions = getProjectorPositions()
    expect(afterPositions).not.toEqual(beforePositions)

    // Before reveal: projector DOM still does not contain answer 「松江南京」
    expect(screen.getByTestId('projector-pane').textContent).not.toContain('松江南京')

    // Reveal -> projector enters revealed phase and displays answer
    await user.click(host.getByRole('button', { name: /公布解答/ }))
    expect(projectorCanvas).toHaveAttribute('data-phase', 'revealed')
    expect(projectorCanvas).toHaveAttribute('data-reveal-run', '1')
    expect(within(projectorCanvas).getByLabelText('揭曉答案')).toHaveTextContent(
      '松江南京',
    )

    // Replay animation -> revealRunId increments on projector
    await user.click(host.getByRole('button', { name: /重播組裝動畫/ }))
    expect(projectorCanvas).toHaveAttribute('data-reveal-run', '2')

    // Restore scrambled -> projector hides answer and returns to scrambled positions
    await user.click(host.getByRole('button', { name: /復原打亂/ }))
    expect(projectorCanvas).toHaveAttribute('data-phase', 'scrambled')
    expect(
      within(projectorCanvas).queryByLabelText('揭曉答案'),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId('projector-pane').textContent).not.toContain('松江南京')
    expect(getProjectorPositions()).toEqual(afterPositions)

    // Clicking 下一題 in host mode draws a new puzzle and pushes immediately to projector
    await user.click(host.getByRole('button', { name: /下一題/ }))
    expect(projectorCanvas).toHaveAttribute('data-phase', 'scrambled')
    expect(
      projector.queryByRole('region', { name: '投影待機畫面' }),
    ).not.toBeInTheDocument()

    // Clicking 回到待機 returns projector to standby
    await user.click(host.getByRole('button', { name: /回到待機/ }))
    expect(
      projector.getByRole('region', { name: '投影待機畫面' }),
    ).toBeInTheDocument()
  })

  it('isolates unsynced draft preview actions (reveal, replay, restore, hints) from projector and pushes revealed draft as scrambled without spoilers', async () => {
    const user = userEvent.setup()

    render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="dual-test-draft-isolation" />
        </div>
        <div data-testid="projector-pane">
          <App mode="projector" channelName="dual-test-draft-isolation" />
        </div>
      </div>,
    )

    const host = within(screen.getByTestId('host-pane'))
    const projector = within(screen.getByTestId('projector-pane'))

    // 1. Push 「明」 to projector (now projector is playing 「明」 with 字數提示 ON, 同字同色 OFF)
    await user.click(host.getByRole('button', { name: /主持人控制台/ }))
    const input = host.getByRole('textbox', { name: /題目詞彙/ })
    await user.type(input, '明')
    await user.click(host.getByRole('button', { name: /出題/ }))
    await user.click(host.getByRole('button', { name: /推送目前草稿/ }))

    const projectorCanvas = projector.getByRole('region', { name: '題目畫布' })
    expect(
      within(projectorCanvas)
        .getAllByTestId('puzzle-part')
        .map((el) => el.textContent),
    ).toEqual(['日', '月'])
    expect(projectorCanvas).toHaveAttribute('data-phase', 'scrambled')
    expect(within(projectorCanvas).getByLabelText('字數提示')).toBeInTheDocument()

    // 2. Host starts drafting next word 「好」 (isDraftSynced === false)
    await user.clear(input)
    await user.type(input, '好')
    await user.click(host.getByRole('button', { name: /出題/ }))

    // 3. Host toggles hints on unsynced draft -> projector must remain unaffected
    await user.click(host.getByRole('checkbox', { name: '字數提示' }))
    expect(within(projectorCanvas).getByLabelText('字數提示')).toBeInTheDocument()

    await user.click(host.getByRole('checkbox', { name: '同字同色' }))
    const projectorColorsBefore = new Set(
      within(projectorCanvas)
        .getAllByTestId('puzzle-part')
        .map((el) => el.style.color),
    )
    expect(projectorColorsBefore.size).toBe(1)

    // 4. Host previews reveal, replay, and restore on unsynced draft -> projector must stay scrambled on 「明」
    await user.click(host.getByRole('button', { name: /公布解答/ }))
    expect(projectorCanvas).toHaveAttribute('data-phase', 'scrambled')
    expect(screen.getByTestId('projector-pane').textContent).not.toContain('明')
    expect(screen.getByTestId('projector-pane').textContent).not.toContain('好')

    await user.click(host.getByRole('button', { name: /重播組裝動畫/ }))
    expect(projectorCanvas).toHaveAttribute('data-phase', 'scrambled')
    expect(projectorCanvas).toHaveAttribute('data-reveal-run', '0')

    await user.click(host.getByRole('button', { name: /復原打亂/ }))
    expect(projectorCanvas).toHaveAttribute('data-phase', 'scrambled')

    // 5. Host previews reveal again on draft 「好」, then clicks 推送目前草稿 -> must force scrambled & no spoiler on both projector and host
    await user.click(host.getByRole('button', { name: /公布解答/ }))
    const hostCanvas = host.getByRole('region', { name: '題目畫布' })
    expect(hostCanvas).toHaveAttribute('data-phase', 'revealed')

    await user.click(host.getByRole('button', { name: /推送目前草稿/ }))

    expect(hostCanvas).toHaveAttribute('data-phase', 'scrambled')
    expect(projectorCanvas).toHaveAttribute('data-phase', 'scrambled')
    expect(
      within(projectorCanvas)
        .getAllByTestId('puzzle-part')
        .map((el) => el.textContent),
    ).toEqual(['女', '子'])
    expect(screen.getByTestId('projector-pane').textContent).not.toContain('好')

    const lastSync = [...postedMessages]
      .reverse()
      .find((m) => (m.data as { type?: string })?.type === 'SYNC_STATE')
    const lastState = (
      lastSync?.data as {
        state?: { phase?: string; answerChars?: unknown }
      }
    )?.state
    expect(lastState?.phase).toBe('scrambled')
    expect(lastState?.answerChars).toBeUndefined()
  })

  it('supports fullscreen toggle button and F keyboard shortcut without interfering with text inputs', async () => {
    const user = userEvent.setup()
    const requestFullscreen = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      writable: true,
      configurable: true,
      value: requestFullscreen,
    })

    const { unmount } = render(<App mode="projector" channelName="fs-test" />)

    // Click fullscreen button on projector
    await user.click(screen.getByRole('button', { name: /進入全螢幕/ }))
    expect(requestFullscreen).toHaveBeenCalledTimes(1)

    // Press F shortcut on projector
    await user.keyboard('f')
    expect(requestFullscreen).toHaveBeenCalledTimes(2)

    unmount()

    // On host console, typing 'f' inside the word input must NOT trigger fullscreen
    render(<App mode="host" channelName="fs-test-host" />)
    await user.click(screen.getByRole('button', { name: /主持人控制台/ }))
    const input = screen.getByRole('textbox', { name: /題目詞彙/ })
    await user.type(input, 'f')
    expect(requestFullscreen).toHaveBeenCalledTimes(2)
  })
})
