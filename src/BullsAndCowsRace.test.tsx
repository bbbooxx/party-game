import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import type { BullsAndCowsProjectorState, RaceHistory } from './games/bulls-and-cows/types'
import { BULLS_AND_COWS_GAME_ID } from './platform/games'
import type { TeamId } from './platform/roomRoster'
import { createMockRoomHub, type RoomMessage, type RoomPeerRole } from './platform/roomSync'
import { installMockBroadcastChannel } from './test/mockBroadcastChannel'

let restoreBroadcastChannel: (() => void) | null = null

beforeEach(() => {
  restoreBroadcastChannel = installMockBroadcastChannel()
  window.localStorage.clear()
  window.history.replaceState({}, '', '/?game=bulls-and-cows')
})

afterEach(() => {
  restoreBroadcastChannel?.()
  window.localStorage.clear()
  window.history.replaceState({}, '', '/')
})

const guessMessage = (clientId: string, guess: string): RoomMessage => ({
  kind: 'phone_action',
  gameId: BULLS_AND_COWS_GAME_ID,
  clientId,
  action: { guess },
})

/** What the phone of this member would show of its team's race. */
function raceContent(received: readonly RoomMessage[], memberId: string, teamId: TeamId) {
  const last = received.findLast((m) => m.kind === 'private_content')
  const own = last?.deliveries.find((d) => d.memberIds.includes(memberId))?.content as
    | RaceHistory
    | undefined
  return own?.teamId === teamId ? own : null
}

/** Teams A and B in a race with the secret 1234; `a` and `b` are captains, `a2` is not. */
function setup() {
  const hub = createMockRoomHub()
  const factory = (_id: string, role: RoomPeerRole) => hub.connect(role)
  const host = <App mode="host" channelName="race-host" createRoomTransport={factory} />
  const { rerender } = render(<div data-testid="host-pane">{host}</div>)
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  click('裝置互動')
  const dialog = within(screen.getByRole('dialog', { name: '裝置互動房間' }))
  fireEvent.click(dialog.getByRole('checkbox', { name: '啟用分組' }))
  fireEvent.click(dialog.getByRole('button', { name: '建立互動房間' }))
  fireEvent.click(dialog.getByRole('button', { name: '關閉視窗' }))

  const phone = hub.connect('viewer')
  const received: RoomMessage[] = []
  phone.subscribe((m) => received.push(m))
  const send = (...messages: RoomMessage[]) =>
    act(() => messages.forEach((m) => void phone.send(m)))
  const roster = () => received.findLast((m) => m.kind === 'roster_sync')!.roster
  const idOf = (name: string) => roster().members.find((m) => m.name === name)!.id
  const claim = (clientId: string, teamId: TeamId): RoomMessage => ({
    kind: 'claim_member',
    clientId,
    manualName: clientId,
    teamId,
  })
  send(claim('a', 'A'), claim('a2', 'A'), claim('b', 'B'))
  for (const name of ['a', 'b']) {
    if (!roster().members.find((m) => m.name === name)!.isCaptain) {
      send({ kind: 'roster_command', command: { action: 'toggle_captain', memberId: idOf(name) } })
    }
  }
  click('各組競速')
  click('自訂謎底')
  fireEvent.change(screen.getByRole('textbox', { name: '自訂謎底數字' }), {
    target: { value: '1234' },
  })
  click('設定謎底')
  const lastState = () =>
    received
      .flatMap((m) =>
        m.kind === 'game_sync' && m.message.type === 'SYNC_STATE'
          ? [m.message.state as BullsAndCowsProjectorState]
          : [],
      )
      .at(-1)!
  return {
    rerender,
    host,
    factory,
    received,
    lastState,
    click,
    send,
    idOf,
    guess: (clientId: string, value: string) => send(guessMessage(clientId, value)),
    content: (name: string, teamId: TeamId) => raceContent(received, idOf(name), teamId),
  }
}

describe('1A2B 各組競速', () => {
  it('phone: only the captain types, sees refusals, and 同步投影 off takes the panel away', () => {
    const { rerender, host, factory, click, send, idOf, guess } = setup()
    rerender(
      <>
        <div data-testid="host-pane">{host}</div>
        <div data-testid="viewer-pane">
          <App mode="projector" channelName="race-phone" roomId="AB3K" createRoomTransport={factory} />
        </div>
      </>,
    )
    const viewer = within(screen.getByTestId('viewer-pane'))
    fireEvent.change(viewer.getByRole('textbox', { name: /名稱/ }), { target: { value: '小華' } })
    fireEvent.click(viewer.getByRole('button', { name: /A 組/ }))
    fireEvent.click(viewer.getByRole('button', { name: '加入房間' }))
    const panel = () => viewer.queryByRole('region', { name: '1A2B 本組競速面板' })
    expect(panel()).not.toBeInTheDocument()
    click('翻開題目')
    guess('a', '1243')
    expect(panel()).toHaveTextContent('2A2B')
    expect(viewer.queryByRole('textbox')).not.toBeInTheDocument()

    send({ kind: 'roster_command', command: { action: 'toggle_captain', memberId: idOf('小華') } })
    const type = (value: string) => {
      fireEvent.change(viewer.getByRole('textbox'), { target: { value } })
      fireEvent.click(viewer.getByRole('button', { name: '送出' }))
    }
    type('1123')
    expect(viewer.getByRole('alert')).toHaveTextContent('數字不可重複')
    type('1235')
    expect(viewer.queryByRole('alert')).not.toBeInTheDocument()
    expect(panel()).toHaveTextContent('已猜 2 次')

    const sync = screen.getByRole('checkbox', { name: '同步投影' })
    fireEvent.click(sync)
    expect(panel()).not.toBeInTheDocument()
    fireEvent.click(sync)
    expect(panel()).toHaveTextContent('已猜 2 次')

    // Moving to the other team shows that team's history at once
    guess('b', '5678')
    send({
      kind: 'roster_command',
      command: { action: 'update_member_team', memberId: idOf('小華'), teamId: 'B' },
    })
    expect(panel()).toHaveTextContent('5678')
    expect(panel()).not.toHaveTextContent('1243')
  })

  it('scores captain guesses, keeps each history inside its team, ranks, and reveals at the end', () => {
    const { click, guess, content, lastState, received } = setup()
    click('翻開題目')
    guess('a', '1243')
    expect(content('a2', 'A')?.guesses.map((g) => [g.guess, g.hint.label])).toEqual([
      ['1243', '2A2B'],
    ])
    expect(content('b', 'B')?.guesses).toEqual([])
    // Other teams see progress, never the numbers
    const publicTraffic = () => JSON.stringify(received.filter((m) => m.kind === 'game_sync'))
    expect(publicTraffic()).not.toContain('1243')

    guess('a', '1234')
    expect(lastState().phase).toBe('playing')
    expect(publicTraffic()).not.toContain('1234')
    guess('b', '1234')
    const { phase, raceProgress, winnerLabel, revealedSecret } = lastState()
    expect(phase).toBe('revealed')
    expect(revealedSecret).toBe('1234')
    expect(raceProgress.map((p) => [p.teamId, p.attempts, p.rank])).toEqual([
      ['A', 2, 2],
      ['B', 1, 1],
    ])
    expect(winnerLabel).toContain('B 組')
  })

  it('tells the captain why a guess was refused, and refused guesses do not count', () => {
    const { click, guess, content, lastState, send } = setup()
    click('翻開題目')
    guess('a', '1123')
    expect(content('a', 'A')).toMatchObject({ guesses: [], rejected: '數字不可重複' })
    // Neither another team's guess nor a joining phone wipes the reason
    guess('b', '5678')
    send({ kind: 'roster_request' })
    expect(content('a', 'A')?.rejected).toBe('數字不可重複')
    guess('a2', '1243')
    expect(content('a2', 'A')).toMatchObject({ guesses: [], rejected: '只有本組隊長可以送出猜測' })
    guess('stranger', '1243')
    expect(lastState().raceProgress.map((p) => p.attempts)).toEqual([0, 1])
    guess('a', '1243')
    expect(content('a', 'A')?.guesses.map((g) => g.guess)).toEqual(['1243'])
    expect(content('a', 'A')?.rejected).toBeUndefined()
  })

  /** Closes the room and opens a new one, which x joins as captain of team A. */
  function reopenRoom({ click, send, received, idOf }: ReturnType<typeof setup>) {
    click(/· 3 人$/)
    click('關閉房間')
    click('確定關閉')
    click('裝置互動')
    const dialog = within(screen.getByRole('dialog', { name: '裝置互動房間' }))
    const teams = dialog.getByRole<HTMLInputElement>('checkbox', { name: '啟用分組' })
    if (!teams.checked) fireEvent.click(teams)
    received.length = 0
    fireEvent.click(dialog.getByRole('button', { name: '建立互動房間' }))
    fireEvent.click(dialog.getByRole('button', { name: '關閉視窗' }))
    send({ kind: 'claim_member', clientId: 'x', manualName: 'x', teamId: 'A' })
    const { members } = received.findLast((m) => m.kind === 'roster_sync')!.roster
    if (!members[0].isCaptain) {
      send({ kind: 'roster_command', command: { action: 'toggle_captain', memberId: idOf('x') } })
    }
    send({ kind: 'roster_request' })
  }

  it('a new room starts a new race: no old guesses, back to the cover', () => {
    const page = setup()
    page.click('翻開題目')
    page.guess('a', '1243')
    reopenRoom(page)
    expect(page.content('x', 'A')).toEqual({ teamId: 'A', guesses: [] })
    expect(page.lastState()).toMatchObject({ phase: 'standby', raceProgress: [] })
  })

  it('a secret set on the cover survives opening a new room', () => {
    const page = setup()
    reopenRoom(page)
    page.click('翻開題目')
    page.guess('x', '1234')
    expect(page.lastState().raceProgress[0]).toMatchObject({ teamId: 'A', solved: true })
  })

  it('sends the history again when a phone joins mid-race', () => {
    const { click, guess, content, received, send } = setup()
    click('翻開題目')
    guess('a', '1243')
    received.splice(0, received.length, received.findLast((m) => m.kind === 'roster_sync')!)
    send({ kind: 'roster_request' })
    expect(content('a2', 'A')?.guesses).toHaveLength(1)
  })
})
