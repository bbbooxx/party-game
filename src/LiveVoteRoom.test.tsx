import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import type { LiveVoteProjectorState } from './games/live-vote/types'
import { LIVE_VOTE_GAME_ID } from './platform/games'
import { createMockRoomHub, type RoomMessage } from './platform/roomSync'
import { installMockBroadcastChannel } from './test/mockBroadcastChannel'

let restoreBroadcastChannel: (() => void) | null = null

beforeEach(() => {
  restoreBroadcastChannel = installMockBroadcastChannel()
  window.localStorage.clear()
  window.localStorage.setItem(
    'party-game-quiz-bank',
    '# 一\n1. 甲\n2*. 乙\n# 二\n1. 丙\n2*. 丁\n# 三\n1. 戊\n2*. 己',
  )
  window.history.replaceState({}, '', '/?game=live-vote')
})

afterEach(() => {
  restoreBroadcastChannel?.()
  window.localStorage.clear()
  window.history.replaceState({}, '', '/')
})

const RIGHT = 1
const WRONG = 0

/** A host page in a room with the preset names 小明 and 小華; phones are plain hub peers. */
function setup() {
  const hub = createMockRoomHub()
  render(
    <App
      mode="host"
      channelName="vote-room"
      createRoomTransport={(_id, role) => hub.connect(role)}
    />,
  )
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const openRoom = () => {
    click(/裝置互動/)
    const dialog = within(screen.getByRole('dialog', { name: '裝置互動房間' }))
    fireEvent.change(dialog.getAllByRole('textbox')[0], { target: { value: '小明\n小華' } })
    fireEvent.click(dialog.getByRole('button', { name: '建立互動房間' }))
    fireEvent.click(dialog.getByRole('button', { name: '關閉視窗' }))
    send({ kind: 'roster_request' })
  }
  const peer = hub.connect('viewer')
  const received: RoomMessage[] = []
  peer.subscribe((m) => received.push(m))
  const send = (...messages: RoomMessage[]) =>
    act(() => messages.forEach((m) => void peer.send(m)))
  const members = () => received.findLast((m) => m.kind === 'roster_sync')!.roster.members
  const memberOf = (name: string) => members().find((m) => m.name === name)
  openRoom()
  return {
    click,
    openRoom,
    score: (name: string) => memberOf(name)?.score,
    /** Joins as a preset name when there is one, else by typing it */
    join: (clientId: string, name: string) => {
      const preset = memberOf(name)
      send({
        kind: 'claim_member',
        clientId,
        teamId: null,
        ...(preset ? { memberId: preset.id } : { manualName: name }),
      })
    },
    leave: (clientId: string) => send({ kind: 'leave_room', clientId }),
    vote: (clientId: string, roundId: number, optionIndex: number) =>
      send({
        kind: 'phone_action',
        gameId: LIVE_VOTE_GAME_ID,
        clientId,
        action: { roundId, optionIndex },
      }),
    /** What the phones were last told */
    stage: () => {
      const last = received.findLast(
        (m) => m.kind === 'game_sync' && m.message.type === 'SYNC_STATE',
      )
      return last?.kind === 'game_sync' && last.message.type === 'SYNC_STATE'
        ? (last.message.state as LiveVoteProjectorState)
        : null
    },
    memberId: (name: string) => memberOf(name)!.id,
    total: () => screen.getByTestId('live-vote-total'),
  }
}

describe('選我正解 in a room', () => {
  it('points go to the name that voted, not to the name the phone took afterwards', () => {
    const { click, join, leave, vote, score, total } = setup()
    join('c1', '小明')
    click(/開放投票/)
    vote('c1', 1, RIGHT)
    leave('c1')
    join('c1', '小華')
    click(/截止並揭曉/)
    expect(total()).toHaveTextContent('1 票')
    expect(score('小明')).toBe(1)
    expect(score('小華')).toBe(0)
  })

  it('one phone has one vote per question, whatever name it uses', () => {
    const { click, join, leave, vote, score, total } = setup()
    join('c1', '小明')
    click(/開放投票/)
    vote('c1', 1, RIGHT)
    leave('c1')
    join('c1', '小華')
    vote('c1', 1, RIGHT)
    expect(total()).toHaveTextContent('已收 1 票')
    // Someone else on the first name has a vote of their own
    join('c2', '小明')
    vote('c2', 1, WRONG)
    expect(total()).toHaveTextContent('已收 2 票')
    click(/截止並揭曉/)
    expect(score('小明')).toBe(0)
    expect(score('小華')).toBe(1)
  })

  it('a vote follows a phone that typed its name again', () => {
    const { click, join, leave, vote, score } = setup()
    join('c1', '阿美')
    click(/開放投票/)
    vote('c1', 1, RIGHT)
    leave('c1')
    join('c1', '阿美美')
    click(/截止並揭曉/)
    expect(score('阿美美')).toBe(1)
  })

  it('淘汰制: a new name does not revive a phone, but the next phone on an old name starts as that name', () => {
    const { click, join, leave, vote, total } = setup()
    click('淘汰制')
    join('c1', '阿美')
    join('c2', '小明')
    join('c3', '小華')
    click(/開放投票/)
    vote('c1', 1, WRONG)
    vote('c2', 1, WRONG)
    vote('c3', 1, RIGHT)
    click(/截止並揭曉/)
    click(/下一題/)

    leave('c1')
    join('c1', '新名字')
    expect(screen.getByTestId('quiz-eliminated-count')).toHaveTextContent('已淘汰 2 人')
    leave('c2')
    join('c2', '另一個')
    leave('c3')
    join('c4', '小華')
    click(/開放投票/)
    vote('c1', 2, RIGHT)
    vote('c2', 2, RIGHT)
    expect(total()).toHaveTextContent('已收 0 票')
    vote('c4', 2, RIGHT)
    expect(total()).toHaveTextContent('已收 1 票')
  })

  it.each([
    ['wrong', WRONG, false],
    ['silent', null, false],
    ['right', RIGHT, true],
  ])('淘汰制: changing names before the reveal does not change the outcome (%s)', (_, answer, isIn) => {
    const { click, join, leave, vote, total, score } = setup()
    click('淘汰制')
    join('c1', '小明')
    join('c2', '阿美')
    click(/開放投票/)
    if (answer !== null) vote('c1', 1, answer)
    vote('c2', 1, RIGHT)
    leave('c1')
    join('c1', '小華')
    click(/截止並揭曉/)
    expect(score('小明')).toBe(isIn ? 1 : 0)
    click(/下一題/)
    click(/開放投票/)
    vote('c1', 2, RIGHT)
    expect(total()).toHaveTextContent(`已收 ${isIn ? 1 : 0} 票`)
    // Going back to the first name changes nothing either
    leave('c1')
    join('c1', '小明')
    vote('c1', 2, RIGHT)
    expect(total()).toHaveTextContent(`已收 ${isIn ? 1 : 0} 票`)
  })

  it('淘汰制: a phone stays out when another phone takes its old name', () => {
    const { click, join, leave, vote, total, stage, memberId } = setup()
    click('淘汰制')
    join('c1', '小明')
    join('c3', '阿美')
    click(/開放投票/)
    vote('c1', 1, WRONG)
    vote('c3', 1, RIGHT)
    click(/截止並揭曉/)
    click(/下一題/)
    leave('c1')
    join('c2', '小明')
    click(/開放投票/)
    join('c1', '小華')
    vote('c1', 2, RIGHT)
    // The name is out as well, for whoever claims it
    vote('c2', 2, RIGHT)
    expect(total()).toHaveTextContent('已收 0 票')
    expect(stage()).toMatchObject({ eliminatedIds: [memberId('小明'), memberId('小華')] })
    expect(screen.getByTestId('quiz-eliminated-count')).toHaveTextContent('已淘汰 1 人')
    // 小華 itself never lost: another phone can play as that name
    leave('c1')
    join('c5', '小華')
    vote('c5', 2, RIGHT)
    expect(total()).toHaveTextContent('已收 1 票')
  })

  it('淘汰制: a right answer counts for the phone even when another phone votes on its old name', () => {
    const { click, join, leave, vote, total } = setup()
    click('淘汰制')
    join('c1', '小明')
    join('c3', '阿美')
    click(/開放投票/)
    vote('c1', 1, RIGHT)
    vote('c3', 1, RIGHT)
    leave('c1')
    join('c1', '小華')
    join('c2', '小明')
    vote('c2', 1, WRONG)
    click(/截止並揭曉/)
    click(/下一題/)
    click(/開放投票/)
    vote('c2', 2, RIGHT)
    expect(total()).toHaveTextContent('已收 0 票')
    vote('c1', 2, RIGHT)
    expect(total()).toHaveTextContent('已收 1 票')
  })

  it.each([
    ['wrong', WRONG],
    ['silent', null],
  ])('淘汰制: being away during the reveal does not save a phone (%s)', (_, answer) => {
    const { click, join, leave, vote, total } = setup()
    click('淘汰制')
    join('c1', '小明')
    join('c3', '阿美')
    click(/開放投票/)
    if (answer !== null) vote('c1', 1, answer)
    vote('c3', 1, RIGHT)
    leave('c1')
    click(/截止並揭曉/)
    join('c1', '小華')
    click(/下一題/)
    click(/開放投票/)
    vote('c1', 2, RIGHT)
    expect(total()).toHaveTextContent('已收 0 票')
  })

  it('淘汰制: a phone that takes a name over before the reveal does not lose with its last player', () => {
    const { click, join, leave, vote, total } = setup()
    click('淘汰制')
    join('c1', '小明')
    join('c3', '阿美')
    click(/開放投票/)
    vote('c1', 1, WRONG)
    vote('c3', 1, RIGHT)
    leave('c1')
    join('c2', '小明')
    click(/截止並揭曉/)
    click(/下一題/)
    click(/開放投票/)
    join('c1', '小華')
    vote('c1', 2, RIGHT)
    expect(total()).toHaveTextContent('已收 0 票')
    vote('c2', 2, RIGHT)
    expect(total()).toHaveTextContent('已收 1 票')
  })

  it('淘汰制: a name taken over and answered right stays in, even when that phone is away at the reveal', () => {
    const { click, join, leave, vote, total } = setup()
    click('淘汰制')
    join('c1', '小明')
    join('c3', '阿美')
    click(/開放投票/)
    vote('c1', 1, WRONG)
    vote('c3', 1, RIGHT)
    leave('c1')
    join('c2', '小明')
    vote('c2', 1, RIGHT)
    leave('c2')
    click(/截止並揭曉/)
    click(/下一題/)
    join('c2', '小明')
    click(/開放投票/)
    vote('c2', 2, RIGHT)
    expect(total()).toHaveTextContent('已收 1 票')
  })

  it('淘汰制: a phone that only claimed an eliminated name plays on under another name', () => {
    const { click, join, leave, vote, total } = setup()
    click('淘汰制')
    join('c1', '小明')
    join('c3', '阿美')
    click(/開放投票/)
    vote('c1', 1, WRONG)
    vote('c3', 1, RIGHT)
    click(/截止並揭曉/)
    click(/下一題/)
    leave('c1')
    join('c2', '小明')
    click(/開放投票/)
    vote('c2', 2, RIGHT)
    expect(total()).toHaveTextContent('已收 0 票')
    leave('c2')
    join('c2', '小華')
    vote('c2', 2, RIGHT)
    expect(total()).toHaveTextContent('已收 1 票')
  })

  it('a new room does not take over the votes of the last one', () => {
    const { click, join, vote, total, openRoom, score } = setup()
    join('c1', '小明')
    click(/開放投票/)
    vote('c1', 1, RIGHT)
    click(/· 1 人$/)
    click('關閉房間')
    click('確定關閉')
    openRoom()
    join('c9', '小明')
    expect(total()).toHaveTextContent('已收 0 票')
    click(/截止並揭曉/)
    expect(score('小明')).toBe(0)
  })

  it('a revealed result stays on the stage when a new room opens, but is nobody’s own', () => {
    const { click, join, leave, vote, total, openRoom, stage, memberId } = setup()
    click('淘汰制')
    join('c1', '小明')
    join('c2', '小華')
    click(/開放投票/)
    vote('c1', 1, RIGHT)
    vote('c2', 1, WRONG)
    click(/截止並揭曉/)
    expect(stage()).toMatchObject({
      correctIds: [memberId('小明')],
      eliminatedIds: [memberId('小華')],
    })
    leave('c2')
    click(/· 1 人$/)
    click('關閉房間')
    click('確定關閉')
    openRoom()
    join('c8', '小明')
    join('c9', '小華')
    fireEvent.click(screen.getByRole('checkbox', { name: '揭曉時公開誰投什麼' }))
    expect(total()).toHaveTextContent('總票數 2 票')
    expect(stage()).toMatchObject({
      mode: 'revealed',
      eliminatedIds: [],
      awards: [{ id: null, name: '小明' }],
      correctIds: undefined,
      votedIds: undefined,
    })
    expect(screen.getByTestId('vote-voters-1')).toHaveTextContent('小明')
  })
})
