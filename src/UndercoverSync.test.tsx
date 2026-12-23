import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import type { UcAction, UcSecret } from './games/undercover/types'
import { UNDERCOVER_GAME_ID } from './platform/games'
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

const phoneAction = (clientId: string, action: UcAction): RoomMessage => ({
  kind: 'phone_action',
  gameId: UNDERCOVER_GAME_ID,
  clientId,
  action,
})

/** The latest private words, by member id */
function assignmentsIn(received: readonly RoomMessage[]): Record<string, UcSecret> {
  const last = received.findLast((m) => m.kind === 'private_content')
  return Object.fromEntries(
    (last?.deliveries ?? []).map((d) => [d.memberIds[0], d.content as UcSecret]),
  )
}

describe('誰是臥底 room flow', () => {
  it('host page starts covered with collapsed spoiler tools and blocks dealing without a room', async () => {
    const user = userEvent.setup()
    render(<App mode="host" channelName="uc-host-only" />)
    await user.click(screen.getByRole('button', { name: '誰是臥底' }))

    expect(screen.getByRole('region', { name: '待機畫面' })).toBeInTheDocument()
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
    const deal = assignmentsIn(fakes[0].received)
    expect(Object.keys(deal)).toHaveLength(4)
    const words = [...new Set(Object.values(deal).map((a) => a.word))].filter(Boolean)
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
    // The phone shows the number its name has on the stage
    const speakers = within(viewer.getByRole('list', { name: '發言順序' })).getAllByRole('listitem')
    const position = speakers.findIndex((li) => li.textContent?.includes('阿明')) + 1
    expect(position).toBeGreaterThan(0)
    expect(within(panel).getByText(`第 ${position} 位發言`)).toBeInTheDocument()
    await user.click(host.getByRole('button', { name: '開始投票' }))
    expect(panel).not.toHaveTextContent('位發言')

    // Phone cannot vote for itself; votes 玩家f1, fakes vote so 玩家f1 is out
    expect(within(panel).queryByRole('button', { name: '阿明' })).not.toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: '玩家f1' }))
    await user.click(within(panel).getByRole('button', { name: '送出投票' }))
    expect(panel).toHaveTextContent('已投票')

    // 同步投影 off takes the panel away; on again, the sent vote is still there
    const sync = host.getByRole('checkbox', { name: '同步投影' })
    const phonePanel = () => viewer.queryByRole('region', { name: '誰是臥底 手機面板' })
    await user.click(sync)
    expect(phonePanel()).not.toBeInTheDocument()
    await user.click(sync)
    expect(phonePanel()).toHaveTextContent('已投票')

    // Resolve member ids from the latest roster broadcast
    const roster = [...fakes[0].received]
      .reverse()
      .find((m): m is Extract<RoomMessage, { kind: 'roster_sync' }> => m.kind === 'roster_sync')!.roster
    const idOf = (name: string) => roster.members.find((m) => m.name === name)!.id
    act(() => {
      fakes[0].t.send(phoneAction('f1', { type: 'vote', targetId: idOf('玩家f2'), voteRound: 1 }))
      fakes[1].t.send(phoneAction('f2', { type: 'vote', targetId: idOf('玩家f1'), voteRound: 1 }))
      // stale ballot from a previous round is ignored
      fakes[2].t.send(phoneAction('f3', { type: 'vote', targetId: idOf('阿明'), voteRound: 0 }))
    })
    expect(host.getByRole('region', { name: '誰是臥底舞台' })).toHaveTextContent('已投票 3 / 4')
    expectNoWordLeak()
    act(() => {
      fakes[2].t.send(phoneAction('f3', { type: 'vote', targetId: idOf('玩家f1'), voteRound: 1 }))
    })

    expect(viewer.getByRole('region', { name: '誰是臥底舞台' })).toHaveTextContent(/玩家f1/)
    const stage = host.getByRole('region', { name: '誰是臥底舞台' })
    expect(stage).toHaveTextContent(/玩家f1 被投票淘汰|平民勝利/)
  })

  it('a returning phone keeps its seat, and a phone that takes another name acts only as that name', async () => {
    const user = userEvent.setup()
    const hub = createMockRoomHub()
    render(
      <App
        mode="host"
        channelName="uc-rejoin"
        createRoomTransport={(_id: string, role: RoomPeerRole) => hub.connect(role)}
      />,
    )
    await user.click(screen.getByRole('button', { name: '裝置互動' }))
    const dialog = screen.getByRole('dialog', { name: '裝置互動房間' })
    fireEvent.change(within(dialog).getAllByRole('textbox')[0], { target: { value: '甲\n乙' } })
    await user.click(within(dialog).getByRole('button', { name: '建立互動房間' }))
    await user.click(within(dialog).getByRole('button', { name: '關閉視窗' }))
    await user.click(screen.getByRole('button', { name: '誰是臥底' }))

    const phone = hub.connect('viewer')
    const received: RoomMessage[] = []
    phone.subscribe((m) => received.push(m))
    const send = (...messages: RoomMessage[]) =>
      act(() => messages.forEach((m) => void phone.send(m)))
    const idOf = (name: string) =>
      received
        .findLast((m) => m.kind === 'roster_sync')!
        .roster.members.find((m) => m.name === name)!.id
    const claim = (clientId: string, who: { memberId: string } | { manualName: string }): RoomMessage => ({
      kind: 'claim_member', clientId, teamId: null, ...who,
    })
    send({ kind: 'roster_request' })
    send(
      claim('c1', { memberId: idOf('甲') }),
      claim('c2', { memberId: idOf('乙') }),
      claim('c3', { manualName: '丙' }),
      claim('c4', { manualName: '丁' }),
    )
    await user.click(screen.getByRole('button', { name: '開始發詞' }))
    const stage = screen.getByRole('region', { name: '誰是臥底舞台' })

    // 丙 leaves and types a name again: same word, and the seat still counts
    const oldId = idOf('丙')
    const { word } = assignmentsIn(received)[oldId]
    send({ kind: 'leave_room', clientId: 'c3' }, claim('c3', { manualName: '丙丙' }), { kind: 'roster_request' })
    expect(idOf('丙丙')).not.toBe(oldId)
    expect(assignmentsIn(received)[idOf('丙丙')].word).toBe(word)
    send(phoneAction('c3', { type: 'ack' }))
    expect(stage).toHaveTextContent('已確認 1 / 4 人')

    // 甲 leaves, 乙 leaves, and 甲's phone takes 乙: it no longer acts for 甲
    send({ kind: 'leave_room', clientId: 'c1' }, { kind: 'leave_room', clientId: 'c2' })
    send(claim('c1', { memberId: idOf('乙') }), phoneAction('c1', { type: 'ack' }))
    await user.click(screen.getByRole('button', { name: '進入描述階段' }))
    await user.click(screen.getByRole('button', { name: '開始投票' }))
    send(phoneAction('c1', { type: 'vote', targetId: idOf('甲'), voteRound: 1 }))
    expect(stage).toHaveTextContent('已投票 1 / 4')
    const { votedIds } = received.flatMap((m) =>
      m.kind === 'game_sync' && m.message.type === 'SYNC_STATE'
        ? [m.message.state as { votedIds: string[] }]
        : [],
    ).at(-1)!
    expect(votedIds).toEqual([idOf('乙')])
  })

  it('a new room starts in the lobby: the words of the last game never reach it', async () => {
    const user = userEvent.setup()
    const hub = createMockRoomHub()
    render(
      <App
        mode="host"
        channelName="uc-new-room"
        createRoomTransport={(_id: string, role: RoomPeerRole) => hub.connect(role)}
      />,
    )
    const click = (name: string | RegExp) => user.click(screen.getByRole('button', { name }))
    const phone = hub.connect('viewer')
    const received: RoomMessage[] = []
    phone.subscribe((m) => received.push(m))
    const joinAll = () =>
      act(() => {
        for (const n of [1, 2, 3, 4]) {
          void phone.send({ kind: 'claim_member', clientId: `c${n}`, manualName: `玩家${n}`, teamId: null })
        }
        void phone.send({ kind: 'roster_request' })
      })
    await click('裝置互動')
    await click('建立互動房間')
    await click('關閉視窗')
    await click('誰是臥底')
    joinAll()
    await click('開始發詞')
    expect(Object.keys(assignmentsIn(received))).toHaveLength(4)

    await click(/· 4 人$/)
    await click('關閉房間')
    await click('確定關閉')
    received.length = 0
    await click(/裝置互動/)
    await click('建立互動房間')
    await click('關閉視窗')
    joinAll()
    expect(assignmentsIn(received)).toEqual({})
    expect(screen.getByRole('button', { name: '開始發詞' })).toBeEnabled()
  })

  it('代表戰: signs up, draws, deals straight over the animation, keeps spectators out, and scores once', async () => {
    const user = userEvent.setup()
    const hub = createMockRoomHub()
    const factory = (_roomId: string, role: RoomPeerRole) => hub.connect(role)
    const tree = (withViewer: boolean) => (
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="uc-rep-host" createRoomTransport={factory} />
        </div>
        {withViewer && (
          <div data-testid="viewer-pane">
            <App mode="projector" channelName="uc-rep-viewer" roomId="ROOM01" createRoomTransport={factory} />
          </div>
        )}
      </div>
    )
    const { rerender } = render(tree(false))
    const host = within(screen.getByTestId('host-pane'))
    await user.click(host.getByRole('button', { name: '裝置互動' }))
    const dialog = screen.getByRole('dialog', { name: '裝置互動房間' })
    await user.click(within(dialog).getByRole('button', { name: '建立互動房間' }))
    await user.click(within(dialog).getByRole('button', { name: '關閉視窗' }))
    await user.click(host.getByRole('button', { name: '誰是臥底' }))
    rerender(tree(true))
    const viewer = within(screen.getByTestId('viewer-pane'))
    await user.type(viewer.getByRole('textbox', { name: /輸入你的名稱/ }), '阿明')
    await user.click(viewer.getByRole('button', { name: '加入房間' }))

    const received: RoomMessage[] = []
    const fake = hub.connect('viewer')
    fake.subscribe((m) => received.push(m))
    act(() => {
      for (const id of ['f1', 'f2', 'f3', 'f4', 'f5']) {
        fake.send({ kind: 'claim_member', clientId: id, manualName: id, teamId: null })
      }
    })
    const latest = <K extends RoomMessage['kind']>(kind: K) =>
      [...received].reverse().find((m) => m.kind === kind) as Extract<RoomMessage, { kind: K }>
    const scores = () =>
      latest('roster_sync').roster.members.map((m) => m.score).sort((a, b) => a - b)

    // 全員上場 shows no sign-up; 抽代表 turns projection on so phones can sign up
    expect(viewer.queryByRole('button', { name: '我要上場' })).not.toBeInTheDocument()
    await user.click(host.getByRole('button', { name: '抽代表' }))
    await user.click(host.getByRole('button', { name: '4' }))
    expect(host.getByRole('note')).toHaveTextContent('請先抽出代表')
    await user.click(viewer.getByRole('button', { name: '我要上場' }))
    expect(viewer.getByRole('button', { name: /已報名/ })).toBeInTheDocument()
    act(() => {
      for (const id of ['f1', 'f2', 'f3']) fake.send(phoneAction(id, { type: 'signup', joined: true }))
    })

    // Exactly the four who signed up are drawn
    await user.click(host.getByRole('button', { name: '抽出代表' }))
    const chosen = () =>
      within(host.getByRole('list', { name: '本局代表' })).getAllByRole('listitem').map((li) => li.textContent)
    expect(chosen().sort()).toEqual(['f1', 'f2', 'f3', '阿明'])
    expect(host.getByRole('button', { name: '結束抽人' })).toBeInTheDocument()

    // A separate draw from 主控台 leaves the lineup alone
    act(() => {
      hub.connect('roster').send({
        kind: 'roster_command',
        command: { action: 'run_draw', scope: 'all', selectedTeams: [], count: 1, onlyClaimed: true },
      })
    })
    expect(chosen()).toHaveLength(4)

    // Dealing closes the animation, so the phone sees its word at once
    await user.click(host.getByRole('button', { name: '開始發詞' }))
    expect(viewer.getByRole('button', { name: /我的詞語/ })).toBeInTheDocument()
    expect(Object.keys(assignmentsIn(received))).toHaveLength(4)

    // 結束揭曉 scores nothing
    await user.click(host.getByRole('button', { name: '結束揭曉' }))
    expect(scores()).toEqual([0, 0, 0, 0, 0, 0])

    // 新局 also takes the podium off the phones so they can sign up
    act(() => {
      hub.connect('roster').send({
        kind: 'roster_command',
        command: { action: 'set_show_podium', showPodium: true },
      })
    })
    expect(viewer.queryByRole('region', { name: '誰是臥底 手機面板' })).not.toBeInTheDocument()

    // Next game: the two who have not played go first when nobody signs up
    await user.click(host.getByRole('button', { name: '新局' }))
    expect(viewer.getByRole('button', { name: '我要上場' })).toBeInTheDocument()
    await user.click(host.getByRole('button', { name: '抽出代表' }))
    expect(chosen()).toEqual(expect.arrayContaining(['f4', 'f5']))
    // Make 阿明 a spectator
    if (chosen().includes('阿明')) {
      await user.click(host.getByRole('button', { name: '移除 阿明' }))
      expect(host.getByRole('button', { name: '開始發詞' })).toBeDisabled()
      await user.click(host.getByRole('button', { name: '補抽' }))
      expect(chosen()).not.toContain('阿明')
    }
    await user.click(host.getByRole('button', { name: '開始發詞' }))
    const panel = viewer.getByRole('region', { name: '誰是臥底 手機面板' })
    expect(panel).toHaveTextContent('本局觀戰中')
    expect(within(panel).queryByRole('button')).not.toBeInTheDocument()

    // Vote the undercover out: three civilians score 1 each
    await user.click(host.getByRole('button', { name: '進入描述階段' }))
    const assignments = assignmentsIn(received)
    const words = Object.values(assignments).map((a) => a.word)
    const spyId = Object.keys(assignments).find(
      (id) => words.filter((w) => w === assignments[id].word).length === 1,
    )
    const spyName = latest('roster_sync').roster.members.find((m) => m.id === spyId)!.name
    const row = within(host.getByRole('list', { name: '玩家列表' }))
      .getAllByRole('listitem')
      .find((li) => li.textContent?.startsWith(spyName))!
    await user.click(within(row).getByRole('button', { name: '手動淘汰' }))
    expect(host.getByRole('region', { name: '誰是臥底舞台' })).toHaveTextContent('平民每人 +1 分')
    expect(scores()).toEqual([0, 0, 0, 1, 1, 1])
  })

  it('代表戰 with teams: needs a team, forgets leavers, follows team changes, and never scores into a new room', async () => {
    const user = userEvent.setup()
    const hub = createMockRoomHub()
    const factory = (_roomId: string, role: RoomPeerRole) => hub.connect(role)
    const tree = (withViewer: boolean) => (
      <div>
        <div data-testid="host-pane">
          <App mode="host" channelName="uc-team-host" createRoomTransport={factory} />
        </div>
        {withViewer && (
          <div data-testid="viewer-pane">
            <App mode="projector" channelName="uc-team-viewer" roomId="ROOM01" createRoomTransport={factory} />
          </div>
        )}
      </div>
    )
    const { rerender } = render(tree(false))
    const host = within(screen.getByTestId('host-pane'))
    const names = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3']
    const openRoom = async () => {
      await user.click(host.getByRole('button', { name: /裝置互動/ }))
      const dialog = within(screen.getByRole('dialog', { name: '裝置互動房間' }))
      const teams = dialog.getByRole('checkbox', { name: '啟用分組' })
      if (!(teams as HTMLInputElement).checked) await user.click(teams)
      fireEvent.change(document.querySelector('[role=dialog] textarea')!, {
        target: { value: names.map((n) => `${n},${n[0].toUpperCase()}`).join('\n') },
      })
      await user.click(dialog.getByRole('button', { name: '建立互動房間' }))
      await user.click(dialog.getByRole('button', { name: '關閉視窗' }))
    }
    await openRoom()
    await user.click(host.getByRole('button', { name: '誰是臥底' }))
    rerender(tree(true))
    const viewer = within(screen.getByTestId('viewer-pane'))

    const received: RoomMessage[] = []
    const fake = hub.connect('viewer')
    fake.subscribe((m) => received.push(m))
    const manager = hub.connect('roster')
    const roster = () =>
      [...received]
        .reverse()
        .find((m): m is Extract<RoomMessage, { kind: 'roster_sync' }> => m.kind === 'roster_sync')!
        .roster
    const idOf = (name: string) => roster().members.find((m) => m.name === name)!.id
    const claimAll = () =>
      act(() => {
        for (const n of names) {
          fake.send({
            kind: 'claim_member',
            clientId: `c-${n}`,
            memberId: `p-${names.indexOf(n) + 1}-${n}`,
            teamId: n.startsWith('a') ? 'A' : 'B',
          })
        }
      })
    const setTeam = (name: string, teamId: 'A' | 'B' | null) =>
      act(() => {
        manager.send({
          kind: 'roster_command',
          command: { action: 'update_member_team', memberId: idOf(name), teamId },
        })
      })
    claimAll()
    expect(roster().members.every((m) => m.claimedByClientId)).toBe(true)
    await user.type(viewer.getByRole('textbox', { name: /臨時名稱/ }), '阿明')
    await user.click(viewer.getByRole('button', { name: /A 組/ }))
    await user.click(viewer.getByRole('button', { name: '加入房間' }))
    await user.click(host.getByRole('button', { name: '抽代表' }))

    // Without a team nobody can sign up
    setTeam('阿明', null)
    expect(viewer.getByText(/請主持人先幫你分組/)).toBeInTheDocument()

    // Leaving drops the sign-up; the next phone on that name starts fresh
    const card = () => within(host.getByRole('region', { name: '出場代表' }))
    act(() => fake.send(phoneAction('c-a1', { type: 'signup', joined: true })))
    expect(card().getByText(/A 組/)).toHaveTextContent('報名 1 / 3 人')
    act(() => {
      fake.send({ kind: 'leave_room', clientId: 'c-a1' })
      fake.send({ kind: 'claim_member', clientId: 'c-new', memberId: idOf('a1'), teamId: 'A' })
    })
    expect(card().getByText(/A 組/)).toHaveTextContent('報名 0 / 3 人')

    // Moving a representative opens a place in the old team only
    await user.click(host.getByRole('button', { name: '抽出代表' }))
    const chosen = () =>
      within(host.getByRole('list', { name: '本局代表' })).getAllByRole('listitem').map((li) => li.textContent!)
    const before = chosen()
    setTeam(before[0], 'B')
    expect(chosen()).toEqual(before.slice(1))
    setTeam(before[0], 'A')

    // Switching games takes the draw off every screen
    expect(roster().draw?.phase).toBe('spinning')
    await user.click(host.getByRole('button', { name: '選我正解' }))
    expect(roster().draw?.phase).toBe('idle')

    // Close mid-game and reopen with the same names: the old game is over and scores nothing
    await user.click(host.getByRole('button', { name: '誰是臥底' }))
    await user.click(host.getByRole('button', { name: '抽代表' }))
    await user.click(host.getByRole('button', { name: '抽出代表' }))
    await user.click(host.getByRole('button', { name: '開始發詞' }))
    await user.click(host.getByRole('button', { name: '進入描述階段' }))
    await user.click(host.getByRole('button', { name: /裝置互動|ROOM|·/ }))
    const dialog = within(screen.getByRole('dialog', { name: '裝置互動房間' }))
    await user.click(dialog.getByRole('button', { name: '關閉房間' }))
    const confirm = dialog.queryByRole('button', { name: /確定關閉/ })
    if (confirm) await user.click(confirm)
    const close = screen.queryByRole('button', { name: '關閉視窗' })
    if (close) await user.click(close)
    await openRoom()
    claimAll()
    expect(host.queryByRole('button', { name: '手動淘汰' })).not.toBeInTheDocument()
    expect(host.getByRole('button', { name: '抽代表' })).toBeInTheDocument()
    expect(roster().members.map((m) => m.score)).toEqual(names.map(() => 0))
  })
})
