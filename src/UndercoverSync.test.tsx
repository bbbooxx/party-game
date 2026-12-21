import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import {
  createMockRoomHub,
  type RoomMessage,
  type RoomPeerRole,
} from './platform/roomSync'
import { installMockBroadcastChannel } from './test/mockBroadcastChannel'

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
})

describe('誰是臥底 room flow', () => {
  it('host page starts covered with collapsed spoiler tools and blocks dealing without a room', async () => {
    const user = userEvent.setup()
    render(<App mode="host" channelName="uc-host-only" />)
    await user.click(screen.getByRole('button', { name: '誰是臥底' }))

    expect(screen.getByRole('region', { name: '準備畫面' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /上帝視角/ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: '自訂詞組' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: '開始發詞' })).toBeDisabled()
    expect(screen.getByRole('note')).toHaveTextContent('請先開啟「裝置互動」房間')
  })

  it('deals private words to phones, collects acks and votes, and eliminates the top-voted player', async () => {
    const user = userEvent.setup()
    const hub = createMockRoomHub()
    const factory = (_roomId: string, role: RoomPeerRole) => hub.connect(role)

    const { rerender } = render(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="uc-host" createRoomTransport={factory} />
        </div>
      </div>,
    )
    const host = within(screen.getByTestId('host-pane'))

    await user.click(host.getByRole('button', { name: '裝置互動' }))
    const dialog = screen.getByRole('dialog', { name: '裝置互動房間' })
    await user.click(within(dialog).getByRole('button', { name: '建立互動房間' }))
    await user.click(within(dialog).getByRole('button', { name: '關閉視窗' }))
    await user.click(host.getByRole('button', { name: '誰是臥底' }))

    rerender(
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="uc-host" createRoomTransport={factory} />
        </div>
        <div data-testid="viewer-pane">
          <App mode="projector" channelName="uc-viewer" roomId="ROOM01" createRoomTransport={factory} />
        </div>
      </div>,
    )
    const viewer = within(screen.getByTestId('viewer-pane'))
    await user.type(viewer.getByRole('textbox', { name: /輸入你的名稱/ }), '阿明')
    await user.click(viewer.getByRole('button', { name: '加入房間' }))

    // Three more raw phones (jsdom shares one localStorage clientId, so drive them by transport)
    expect(host.getByRole('button', { name: '開始發詞' })).toBeDisabled()
    const fakes = ['f1', 'f2', 'f3'].map((clientId) => {
      const t = hub.connect('viewer')
      const received: RoomMessage[] = []
      t.subscribe((m) => received.push(m))
      return { clientId, t, received }
    })
    act(() => {
      for (const f of fakes) {
        f.t.send({ kind: 'claim_member', clientId: f.clientId, manualName: `玩家${f.clientId}`, teamId: null })
      }
    })

    await user.click(host.getByRole('button', { name: '開始發詞' }))
    expect(host.getByRole('checkbox', { name: '同步投影' })).toBeChecked()

    // Every phone received the deal
    const deal = fakes[0].received.find(
      (m): m is Extract<RoomMessage, { kind: 'uc_deal_sync' }> => m.kind === 'uc_deal_sync',
    )
    expect(deal && Object.keys(deal.assignments)).toHaveLength(4)
    const words = [...new Set(Object.values(deal!.assignments).map((a) => a.word))].filter(Boolean)
    expect(words).toHaveLength(2)
    // Public game_sync traffic must never carry either word before the game finishes
    const expectNoWordLeak = () => {
      const publicTraffic = JSON.stringify(
        fakes[0].received.filter((m) => m.kind === 'game_sync'),
      )
      for (const word of words) expect(publicTraffic).not.toContain(word)
    }
    expectNoWordLeak()

    // Phone: word hidden until tapped, then ack
    const panel = viewer.getByRole('region', { name: '誰是臥底 手機面板' })
    expect(panel).toHaveTextContent('點我查看')
    await user.click(within(panel).getByRole('button', { name: /我的詞語/ }))
    const myWord = within(panel).getByRole('button', { name: /我的詞語/ }).textContent ?? ''
    expect([...words].some((w) => myWord.includes(w))).toBe(true)
    await user.click(within(panel).getByRole('button', { name: '我記好了' }))
    expect(host.getByRole('region', { name: '誰是臥底舞台' })).toHaveTextContent('已確認 1 / 4 人')

    await user.click(host.getByRole('button', { name: '進入描述階段' }))
    await user.click(host.getByRole('button', { name: '開始投票' }))

    // Phone cannot vote for itself; votes 玩家f1, fakes vote so 玩家f1 is out
    expect(within(panel).queryByRole('button', { name: '阿明' })).not.toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: '玩家f1' }))
    await user.click(within(panel).getByRole('button', { name: '送出投票' }))
    expect(panel).toHaveTextContent('已投票')

    // Resolve member ids from the latest roster broadcast
    const roster = [...fakes[0].received]
      .reverse()
      .find((m): m is Extract<RoomMessage, { kind: 'roster_sync' }> => m.kind === 'roster_sync')!.roster
    const idOf = (name: string) => roster.members.find((m) => m.name === name)!.id
    act(() => {
      fakes[0].t.send({ kind: 'uc_vote', clientId: 'f1', targetId: idOf('玩家f2'), voteRound: 1 })
      fakes[1].t.send({ kind: 'uc_vote', clientId: 'f2', targetId: idOf('玩家f1'), voteRound: 1 })
      // stale ballot from a previous round is ignored
      fakes[2].t.send({ kind: 'uc_vote', clientId: 'f3', targetId: idOf('阿明'), voteRound: 0 })
    })
    expect(host.getByRole('region', { name: '誰是臥底舞台' })).toHaveTextContent('已投票 3 / 4')
    expectNoWordLeak()
    act(() => {
      fakes[2].t.send({ kind: 'uc_vote', clientId: 'f3', targetId: idOf('玩家f1'), voteRound: 1 })
    })

    expect(viewer.getByRole('region', { name: '誰是臥底舞台' })).toHaveTextContent(/玩家f1/)
    const stage = host.getByRole('region', { name: '誰是臥底舞台' })
    expect(stage).toHaveTextContent(/玩家f1 被投票淘汰|平民勝利/)
  })
})
