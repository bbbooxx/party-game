import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import { LIVE_VOTE_GAME_ID } from '../../platform/games'
import {
  claimRosterMember,
  createInitialRosterState,
  getTeamTotalScore,
  type RosterState,
} from '../../platform/roomRoster'
import {
  createMockRoomHub,
  type RoomMessage,
} from '../../platform/roomSync'
import { PhoneContext } from '../../platform/PhoneContext'
import { deliverPhoneAction, type PhoneSession } from '../../platform/phonePlay'
import { LiveVoteStage, type LiveVoteStageProps } from './components/LiveVoteStage'
import { LiveVoteApp } from './LiveVoteApp'
import { LiveVoteProjector } from './LiveVoteProjector'
import type { LiveVoteProjectorState } from './types'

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

/** Members joined from phones whose client id is their name. */
function rosterWith(...names: string[]): RosterState {
  return names.reduce((roster, name) => {
    const result = claimRosterMember(roster, { clientId: name, manualName: name, teamId: null })
    if (!result.ok) throw new Error(result.reason)
    return result.state
  }, createInitialRosterState({ teamsEnabled: false, teamCount: 2 }))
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

  it('starts with collapsed answer cards and 2 custom options, allows adding up to 4 and removing back to 2', () => {
    render(<LiveVoteApp channelName="live-vote-options-test" />)

    expect(screen.queryByLabelText('選項 A')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('題庫內容')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '自訂出題（含正解）' }))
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

    // Write a question with option B as the answer
    fireEvent.click(host.getByRole('button', { name: '自訂出題（含正解）' }))
    fireEvent.change(host.getByLabelText('投票題目'), {
      target: { value: '宵夜吃什麼？' },
    })
    fireEvent.change(host.getByLabelText('選項 A'), {
      target: { value: '鹽酥雞' },
    })
    fireEvent.change(host.getByLabelText('選項 B'), {
      target: { value: '豆花' },
    })
    fireEvent.click(host.getByRole('button', { name: '選項 B 為正解' }))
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
      void extraVoter1.send({ kind: 'claim_member', clientId: 'voter-1', manualName: '阿明', teamId: null })
      void extraVoter2.send({ kind: 'claim_member', clientId: 'voter-2', manualName: '小美', teamId: null })
      extraVoter1.send({
        kind: 'phone_action',
        gameId: LIVE_VOTE_GAME_ID,
        clientId: 'voter-1',
        action: { roundId: 1, optionIndex: 0 },
      })
      extraVoter2.send({
        kind: 'phone_action',
        gameId: LIVE_VOTE_GAME_ID,
        clientId: 'voter-2',
        action: { roundId: 1, optionIndex: 0 },
      })
    })
    expect(host.getByTestId('live-vote-total')).toHaveTextContent('已收 3 票')

    // Host reveals -> anonymous by default (no voter names shown)
    fireEvent.click(host.getByRole('button', { name: /截止並揭曉/ }))
    expect(viewer.getByTestId('vote-result-0')).toHaveTextContent('2 票 (67%)')
    expect(viewer.getByTestId('vote-result-1')).toHaveTextContent('1 票 (33%)')
    expect(viewer.getByTestId('vote-result-1')).toHaveAttribute(
      'data-correct',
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

    expect(viewer.getByText('答對了！+1 分')).toBeInTheDocument()

    // A revealed question cannot be opened (and scored) again
    expect(host.queryByRole('button', { name: /開放投票/ })).not.toBeInTheDocument()

    // Clicking 下一題 returns both host and viewer to standby
    fireEvent.click(host.getByRole('button', { name: /下一題/ }))
    expect(
      viewer.getByRole('region', { name: '選我正解投影待機畫面' }),
    ).toBeInTheDocument()
  })

  it('offers a bank template that is itself valid, even without clipboard access', async () => {
    render(<LiveVoteApp channelName="quiz-template" />)
    fireEvent.click(screen.getByRole('button', { name: '題庫（含正解）' }))
    fireEvent.click(screen.getByRole('button', { name: '複製範本' }))
    const template = (await screen.findByLabelText('題庫範本')) as HTMLTextAreaElement
    fireEvent.change(screen.getByLabelText('題庫內容'), { target: { value: template.value } })
    expect(screen.getByRole('button', { name: '套用題庫（2 題）' })).toBeEnabled()
  })

  it('runs an imported bank, survives a remount, and clears the editor after the last question', async () => {
    const { unmount } = render(<LiveVoteApp channelName="quiz-bank" />)
    fireEvent.click(screen.getByRole('button', { name: '題庫（含正解）' }))
    const field = screen.getByLabelText('題庫內容')
    fireEvent.change(field, { target: { value: '# 只有一個選項\n1. 甲' } })
    expect(screen.getByRole('alert')).toHaveTextContent('第 1 題')
    expect(screen.getByRole('button', { name: /套用題庫/ })).toBeDisabled()

    const file = new File(['# 一\n1. 甲\n2*. 乙\n\n# 二\n1. 丙\n2. 丁'], 'bank.md')
    fireEvent.change(screen.getByLabelText('選擇題庫檔案'), { target: { files: [file] } })
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: '套用題庫（2 題）' }))
    unmount()

    render(<LiveVoteApp channelName="quiz-bank" />)
    expect(screen.getByTestId('quiz-progress')).toHaveTextContent('第 1 / 共 2 題')
    for (const title of ['一', '二']) {
      fireEvent.click(screen.getByRole('button', { name: /開放投票/ }))
      expect(screen.getByTestId('live-vote-question')).toHaveTextContent(title)
      fireEvent.click(screen.getByRole('button', { name: /截止並揭曉/ }))
      fireEvent.click(screen.getByRole('button', { name: /下一題/ }))
    }
    expect(screen.getByTestId('quiz-progress')).toHaveTextContent('全部出完')
    expect(screen.getByRole('button', { name: /開放投票/ })).toBeDisabled()
  })

  it('marks used questions and scrolls a long bank to the current one', () => {
    window.localStorage.setItem(
      'party-game-quiz-bank',
      Array.from({ length: 30 }, (_, i) => `# 題${i + 1}\n1. 甲\n2. 乙`).join('\n'),
    )
    // jsdom has no layout: pretend every row is 40px tall
    const offsetTop = vi
      .spyOn(HTMLElement.prototype, 'offsetTop', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return Array.from(this.parentElement?.children ?? []).indexOf(this) * 40
      })
    render(<LiveVoteApp channelName="quiz-long" />)
    fireEvent.click(screen.getByRole('button', { name: '題庫（含正解）' }))
    const list = screen.getByRole('list', { name: '題庫列表' })
    fireEvent.click(within(list).getByRole('button', { name: '20. 題20' }))
    fireEvent.click(screen.getByRole('button', { name: /開放投票/ }))
    fireEvent.click(screen.getByRole('button', { name: /截止並揭曉/ }))

    expect(within(list).getAllByRole('img', { name: '已出過' })).toHaveLength(1)
    expect(within(list).getByRole('button', { name: /20\. 題20/ })).toHaveAccessibleName(/已出過/)
    expect(within(list).getByRole('button', { name: '21. 題21' })).toHaveAttribute('aria-current', 'true')
    expect(list.scrollTop).toBe(20 * 40)
    offsetTop.mockRestore()
  })

  it('scores claimed correct voters once, updates the team, and never sends the answer early', () => {
    window.localStorage.setItem('party-game-quiz-bank', '# 最高的山 [3分]\n1. 雪山\n2*. 玉山')
    window.history.replaceState({}, '', '/?game=live-vote')
    const hub = createMockRoomHub()
    render(
      <App
        mode="host"
        channelName="quiz-score"
        createRoomTransport={(_roomId, role) => hub.connect(role)}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /裝置互動/ }))
    const dialog = within(screen.getByRole('dialog', { name: '裝置互動房間' }))
    fireEvent.click(dialog.getByRole('checkbox', { name: '啟用分組' }))
    fireEvent.click(dialog.getByRole('button', { name: /建立互動房間/ }))
    fireEvent.click(dialog.getByRole('button', { name: '關閉視窗' }))

    const peer = hub.connect('viewer')
    const traffic: RoomMessage[] = []
    peer.subscribe((msg) => traffic.push(msg))
    const lastRoster = () => {
      const sync = traffic.filter((m) => m.kind === 'roster_sync').at(-1)
      if (!sync) throw new Error('no roster')
      return sync.roster
    }
    const scoreOf = (name: string) => lastRoster().members.find((m) => m.name === name)?.score
    const vote = (clientId: string, optionIndex: number) =>
      peer.send({
        kind: 'phone_action',
        gameId: LIVE_VOTE_GAME_ID,
        clientId,
        action: { roundId: 1, optionIndex },
      })

    act(() => {
      void peer.send({ kind: 'claim_member', clientId: 'c1', manualName: '對的', teamId: 'A' })
      void peer.send({ kind: 'claim_member', clientId: 'c2', manualName: '錯的', teamId: 'A' })
    })
    fireEvent.click(screen.getByRole('checkbox', { name: /搶快加分/ }))
    fireEvent.click(screen.getByRole('button', { name: /開放投票/ }))
    act(() => {
      // Not in the roster: the vote does not count at all
      void vote('stranger', 1)
      void vote('c1', 1)
      void vote('c2', 0)
    })

    // The answer's text is public, so check the exact shape instead of searching for it
    const states = traffic.flatMap((m) =>
      m.kind === 'game_sync' && m.message.type === 'SYNC_STATE' ? [m.message.state] : [],
    )
    expect(states.at(-1)).toEqual({
      mode: 'voting',
      roundId: 1,
      question: '最高的山',
      options: ['雪山', '玉山'],
      totalVotes: 2,
      hasAnswer: true,
      points: 3,
      speedBonus: true,
    })
    expect(JSON.stringify(traffic)).not.toContain('correct')

    fireEvent.click(screen.getByRole('button', { name: /截止並揭曉/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: '揭曉時公開誰投什麼' }))
    expect(screen.getByTestId('quiz-fastest')).toHaveTextContent('搶快：對的 +3')
    expect(scoreOf('對的')).toBe(6)
    expect(scoreOf('錯的')).toBe(0)
    expect(getTeamTotalScore(lastRoster(), 'A')).toBe(6)
  })

  it('elimination: wrong players only watch, polls stay open to them, and 全部復活 brings them back', () => {
    window.localStorage.setItem(
      'party-game-quiz-bank',
      '# 一\n1. 甲\n2*. 乙\n# 二\n1. 丙\n2. 丁\n# 三\n1. 戊\n2*. 己\n# 四\n1. 庚\n2*. 辛',
    )
    window.history.replaceState({}, '', '/?game=live-vote')
    const hub = createMockRoomHub()
    const hostApp = (
      <App
        mode="host"
        channelName="quiz-out"
        createRoomTransport={(_roomId, role) => hub.connect(role)}
      />
    )
    const { rerender } = render(<div data-testid="host-pane">{hostApp}</div>)
    const host = within(screen.getByTestId('host-pane'))
    fireEvent.click(host.getByRole('button', { name: /裝置互動/ }))
    const dialog = within(screen.getByRole('dialog', { name: '裝置互動房間' }))
    fireEvent.click(dialog.getByRole('button', { name: /建立互動房間/ }))
    fireEvent.click(dialog.getByRole('button', { name: '關閉視窗' }))
    fireEvent.click(host.getByRole('button', { name: '淘汰制' }))

    rerender(
      <>
        <div data-testid="host-pane">{hostApp}</div>
        <div data-testid="viewer-pane">
          <App
            mode="projector"
            roomId="ROOM01"
            channelName="quiz-out-viewer"
            createRoomTransport={(_roomId, role) => hub.connect(role)}
          />
        </div>
      </>,
    )
    const viewer = within(screen.getByTestId('viewer-pane'))
    fireEvent.change(viewer.getByRole('textbox', { name: /輸入你的名稱/ }), {
      target: { value: '小華' },
    })
    fireEvent.click(viewer.getByRole('button', { name: '加入房間' }))
    const peer = hub.connect('viewer')
    act(() => {
      void peer.send({ kind: 'claim_member', clientId: 'c1', manualName: '阿明', teamId: null })
      void peer.send({ kind: 'claim_member', clientId: 'c2', manualName: '小美', teamId: null })
    })
    const vote = (clientId: string, roundId: number, optionIndex: number) =>
      act(() => {
        void peer.send({
          kind: 'phone_action',
          gameId: LIVE_VOTE_GAME_ID,
          clientId,
          action: { roundId, optionIndex },
        })
      })
    const open = () => fireEvent.click(host.getByRole('button', { name: /開放投票/ }))
    const reveal = () => fireEvent.click(host.getByRole('button', { name: /截止並揭曉/ }))
    const next = () => fireEvent.click(host.getByRole('button', { name: /下一題/ }))

    // Round 1: 小華 answers wrong and is out
    open()
    expect(host.getByRole('button', { name: '計分制' })).toBeDisabled()
    fireEvent.click(viewer.getByTestId('vote-option-btn-0'))
    vote('c1', 1, 1)
    vote('c2', 1, 1)
    reveal()
    expect(viewer.getByTestId('quiz-elimination')).toHaveTextContent('淘汰 1 人，剩 2 人')
    expect(viewer.getByText('你已被淘汰，請繼續觀戰')).toBeInTheDocument()
    // Rebuilding the revealed state must not eliminate again or drop the banner
    fireEvent.click(host.getByRole('checkbox', { name: '揭曉時公開誰投什麼' }))
    expect(viewer.getByTestId('quiz-elimination')).toHaveTextContent('淘汰 1 人，剩 2 人')
    next()

    // Round 2 is a plain poll: open to everyone, nobody is out
    open()
    fireEvent.click(viewer.getByTestId('vote-option-btn-0'))
    expect(host.getByTestId('live-vote-total')).toHaveTextContent('已收 1 票')
    reveal()
    expect(host.queryByTestId('quiz-elimination')).not.toBeInTheDocument()
    // Clicking the mode that is already on must not revive anyone
    fireEvent.click(host.getByRole('button', { name: '淘汰制' }))
    expect(host.getByTestId('quiz-eliminated-count')).toHaveTextContent('已淘汰 1 人')
    next()

    // Round 3: 小華 can only watch, a forged vote is ignored, 小美 stays silent and is out
    open()
    expect(viewer.queryByTestId('vote-option-btn-0')).not.toBeInTheDocument()
    vote(window.localStorage.getItem('party-game-client-id') ?? '', 3, 1)
    expect(host.getByTestId('live-vote-total')).toHaveTextContent('已收 0 票')
    vote('c1', 3, 1)
    reveal()
    expect(viewer.getByTestId('quiz-elimination')).toHaveTextContent('最後贏家：阿明')
    next()

    // Round 4: revived, so 小華 can answer again
    fireEvent.click(host.getByRole('button', { name: '全部復活' }))
    open()
    expect(viewer.getByTestId('vote-option-btn-1')).toBeEnabled()

    // Joining mid-question and staying silent is not a wrong answer
    act(() => {
      void peer.send({ kind: 'claim_member', clientId: 'c3', manualName: '晚到', teamId: null })
    })
    vote('c1', 4, 1)
    reveal()
    expect(host.getByTestId('quiz-elimination')).toHaveTextContent('淘汰 2 人，剩 2 人')

    // A new room starts clean
    fireEvent.click(host.getByRole('button', { name: /ROOM01|裝置互動|·/ }))
    const roomDialog = within(screen.getByRole('dialog', { name: '裝置互動房間' }))
    fireEvent.click(roomDialog.getByRole('button', { name: /關閉房間/ }))
    fireEvent.click(roomDialog.getByRole('button', { name: '確定關閉' }))
    expect(host.getByTestId('quiz-eliminated-count')).toHaveTextContent('已淘汰 2 人')
    if (!screen.queryByRole('dialog', { name: '裝置互動房間' })) {
      fireEvent.click(host.getByRole('button', { name: /裝置互動/ }))
    }
    fireEvent.click(screen.getByRole('button', { name: /建立互動房間/ }))
    expect(host.getByTestId('quiz-eliminated-count')).toHaveTextContent('已淘汰 0 人')
  })

  it('counts down, closes answers at 0 with a short grace, and waits for the host to reveal', () => {
    window.localStorage.setItem('party-game-quiz-bank', '# 一\n1. 甲\n2*. 乙')
    vi.useFakeTimers()
    try {
      render(<LiveVoteApp channelName="quiz-timer" />)
      const roster = rosterWith('early', 'in-flight', 'too-late')
      const vote = (clientId: string) =>
        act(() =>
          deliverPhoneAction(roster, {
            gameId: LIVE_VOTE_GAME_ID,
            clientId,
            action: { roundId: 1, optionIndex: 1 },
          }),
        )
      fireEvent.click(screen.getByRole('button', { name: '10 秒' }))
      fireEvent.click(screen.getByRole('button', { name: /開放投票/ }))
      expect(screen.getByTestId('live-vote-countdown')).toHaveTextContent('10 秒')
      act(() => vi.advanceTimersByTime(4000))
      expect(screen.getByTestId('live-vote-countdown')).toHaveTextContent('6 秒')
      vote('early')
      // A vote update must not disturb the clock
      expect(screen.getByTestId('live-vote-countdown')).toHaveTextContent('6 秒')

      act(() => vi.advanceTimersByTime(6000))
      expect(screen.getByTestId('live-vote-countdown')).toHaveTextContent('時間到')
      // An answer is still on its way, so the host cannot reveal over it
      expect(screen.getByRole('button', { name: '收票中…' })).toBeDisabled()
      vote('in-flight')
      expect(screen.getByTestId('live-vote-total')).toHaveTextContent('已截止 · 已收 2 票')
      act(() => vi.advanceTimersByTime(2000))
      vote('too-late')
      expect(screen.getByTestId('live-vote-total')).toHaveTextContent('已收 2 票')

      expect(screen.queryByTestId('vote-result-0')).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /截止並揭曉/ }))
      expect(screen.getByTestId('vote-result-1')).toHaveTextContent('2 票')
    } finally {
      vi.useRealTimers()
    }
  })

  it('stops the clock while 同步投影 is off, including when opened that way', () => {
    window.localStorage.setItem('party-game-quiz-bank', '# 一\n1. 甲\n2*. 乙')
    vi.useFakeTimers()
    try {
      render(<LiveVoteApp channelName="quiz-pause" />)
      const toggle = () => fireEvent.click(screen.getByRole('checkbox', { name: '同步投影' }))
      const clock = () => screen.getByTestId('live-vote-countdown')
      fireEvent.click(screen.getByRole('button', { name: '10 秒' }))
      toggle()
      fireEvent.click(screen.getByRole('button', { name: /開放投票/ }))
      act(() => vi.advanceTimersByTime(20_000))
      expect(clock()).toHaveTextContent('10 秒')
      expect(screen.getByRole('note')).toHaveTextContent('倒數暫停中')
      toggle()
      act(() => vi.advanceTimersByTime(3000))
      expect(clock()).toHaveTextContent('7 秒')
      toggle()
      act(() => vi.advanceTimersByTime(20_000))
      expect(clock()).toHaveTextContent('7 秒')
      toggle()
      act(() => vi.advanceTimersByTime(7000))
      expect(clock()).toHaveTextContent('時間到')
      act(() => vi.advanceTimersByTime(2000))
      expect(screen.getByRole('button', { name: /截止並揭曉/ })).toBeEnabled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('phone result follows the host record, and survives a host on an older build', () => {
    const revealed: LiveVoteProjectorState = {
      mode: 'revealed',
      roundId: 1,
      question: '一',
      options: ['甲', '乙'],
      counts: [0, 1],
      percentages: [0, 100],
      totalVotes: 1,
      correctIndices: [1],
    }
    const award = { id: 'me', name: '我', points: 6, bonus: 3 }
    const show = (props: Partial<LiveVoteStageProps>) =>
      render(<LiveVoteStage state={revealed} variant="projector" memberId="me" {...props} />)

    // Older host: no awards or correctIds
    const old = show({ selectedOptionIndex: 1 })
    expect(screen.getByText('答對了！')).toBeInTheDocument()
    old.unmount()
    // Reloaded phone forgot its choice
    const reloaded = show({ state: { ...revealed, awards: [award], correctIds: ['me'] } })
    expect(screen.getByText('答對了！+6 分')).toBeInTheDocument()
    reloaded.unmount()
    // A poll answer that never got counted
    const poll = show({
      state: { ...revealed, correctIndices: [], awards: [], correctIds: [], votedIds: ['x'] },
      selectedOptionIndex: 0,
    })
    expect(screen.getByText('答案太晚送達，未計入')).toBeInTheDocument()
    poll.unmount()
    // Tapped the answer, but it reached the host after the deadline
    show({ state: { ...revealed, awards: [], correctIds: ['x'] }, selectedOptionIndex: 1 })
    expect(screen.getByText('答案太晚送達，未計入')).toBeInTheDocument()
  })

  it('keeps a phone choice across a 同步投影 pause, and the big screen never acts as a player', () => {
    const channel = new MockBroadcastChannel('quiz-phone')
    const send = (message: object) =>
      act(() => channel.postMessage({ gameId: LIVE_VOTE_GAME_ID, ...message }))
    const voting: LiveVoteProjectorState = {
      mode: 'voting',
      roundId: 1,
      question: '一',
      options: ['甲', '乙'],
      totalVotes: 0,
      hasAnswer: true,
    }
    const [member] = rosterWith('我').members
    const me = member.id
    const session: PhoneSession = {
      member,
      teamsEnabled: false,
      received: null,
      sendAction: () => {},
    }
    const renderAs = (isScreen: boolean) =>
      render(
        <PhoneContext.Provider value={isScreen ? null : session}>
          <LiveVoteProjector channelName="quiz-phone" />
        </PhoneContext.Provider>,
      )
    const phone = renderAs(false)
    send({ type: 'SYNC_STATE', state: voting })
    fireEvent.click(screen.getByTestId('vote-option-btn-1'))
    send({ type: 'SET_STANDBY' })
    send({ type: 'SYNC_STATE', state: voting })
    expect(screen.getByTestId('vote-option-btn-1')).toHaveAttribute('aria-pressed', 'true')
    send({ type: 'SYNC_STATE', state: { ...voting, roundId: 2 } })
    expect(screen.getByTestId('vote-option-btn-1')).toHaveAttribute('aria-pressed', 'false')
    phone.unmount()

    renderAs(true)
    send({ type: 'SYNC_STATE', state: voting })
    expect(screen.queryByTestId('vote-option-btn-1')).not.toBeInTheDocument()
    send({
      type: 'SYNC_STATE',
      state: {
        mode: 'revealed',
        roundId: 1,
        question: '一',
        options: ['甲', '乙'],
        counts: [0, 1],
        percentages: [0, 100],
        totalVotes: 1,
        correctIndices: [1],
        correctIds: [me],
        votedIds: [me],
        awards: [{ id: me, name: '我', points: 6, bonus: 3 }],
      },
    })
    expect(screen.queryByText(/答對了/)).not.toBeInTheDocument()
    expect(screen.getByText('投票結果已揭曉（匿名）')).toBeInTheDocument()
  })
})
