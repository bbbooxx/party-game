import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { CardDealerStage } from './games/card-dealer/components/CardDealerStage'
import { deal, DEFAULT_CARD_CONFIG, pickPile, toPublicState } from './games/card-dealer/engine'
import type { CardAction } from './games/card-dealer/types'
import {
  createMockRoomHub,
  isRoomMessage,
  type RoomMessage,
  type RoomPeerRole,
} from './platform/roomSync'
import { installMockBroadcastChannel } from './test/mockBroadcastChannel'

let restoreBroadcastChannel: (() => void) | null = null

beforeEach(() => {
  // Every look at the clock is a second later, so test clicks never count as a double click
  let now = Date.now()
  vi.spyOn(Date, 'now').mockImplementation(() => (now += 1000))
  restoreBroadcastChannel = installMockBroadcastChannel()
  window.localStorage.clear()
  window.history.replaceState({}, '', '/')
})

afterEach(() => {
  vi.restoreAllMocks()
  restoreBroadcastChannel?.()
  restoreBroadcastChannel = null
  window.localStorage.clear()
})

type HandMessage = Extract<RoomMessage, { kind: 'card_hand_sync' }>

/** One real phone (阿明) plus one driven by raw messages (小美). */
async function setup(presetNames = '') {
  const user = userEvent.setup()
  const hub = createMockRoomHub()
  const factory = (_roomId: string, role: RoomPeerRole) => hub.connect(role)
  const hostPane = (
    <div data-testid="host-pane">
      <App mode="host" channelName="card-host" createRoomTransport={factory} />
    </div>
  )
  const { rerender } = render(<div>{hostPane}</div>)
  const host = within(screen.getByTestId('host-pane'))
  await user.click(host.getByRole('button', { name: '裝置互動' }))
  const dialog = screen.getByRole('dialog', { name: '裝置互動房間' })
  if (presetNames) {
    fireEvent.change(within(dialog).getAllByRole('textbox')[0], {
      target: { value: presetNames },
    })
  }
  await user.click(within(dialog).getByRole('button', { name: '建立互動房間' }))
  await user.click(within(dialog).getByRole('button', { name: '關閉視窗' }))
  await user.click(host.getByRole('button', { name: '發牌員' }))
  rerender(
    <div>
      {hostPane}
      <div data-testid="viewer-pane">
        <App
          mode="projector"
          channelName="card-viewer"
          roomId="ROOM01"
          createRoomTransport={factory}
        />
      </div>
    </div>,
  )
  const viewer = within(screen.getByTestId('viewer-pane'))
  await user.type(viewer.getByRole('textbox', { name: /名稱/ }), '阿明')
  await user.click(viewer.getByRole('button', { name: '加入房間' }))

  const transport = hub.connect('viewer')
  const received: RoomMessage[] = []
  transport.subscribe((m) => received.push(m))
  const send = (message: RoomMessage) => act(() => void transport.send(message))
  const lastHands = () =>
    received.filter((m): m is HandMessage => m.kind === 'card_hand_sync').at(-1)!
  const roster = () =>
    received
      .filter((m): m is Extract<RoomMessage, { kind: 'roster_sync' }> => m.kind === 'roster_sync')
      .at(-1)!.roster
  const publicTraffic = () => JSON.stringify(received.filter((m) => m.kind === 'game_sync'))
  const act2 = (action: CardAction, dealId = lastHands().dealId) =>
    send({ kind: 'card_action', clientId: 'f1', dealId, action })
  return { user, host, viewer, send, received, lastHands, roster, publicTraffic, act2 }
}

const join = (memberId?: string): RoomMessage => ({
  kind: 'claim_member',
  clientId: 'f1',
  memberId,
  manualName: memberId ? undefined : '小美',
  teamId: null,
})

describe('發牌員 room flow', () => {
  it('without a room only community cards can be flipped', async () => {
    const user = userEvent.setup()
    render(<App mode="host" channelName="card-alone" />)
    await user.click(screen.getByRole('button', { name: '發牌員' }))
    expect(screen.getByRole('button', { name: '發牌' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '翻一張公牌' }))
    expect(screen.getByRole('region', { name: '發牌員舞台' })).toHaveTextContent('剩 51 張')
    await user.click(screen.getByRole('button', { name: '重新洗牌' }))
    expect(screen.getByRole('region', { name: '準備畫面' })).toBeInTheDocument()
  })

  it('deals private hands, draws, reveals, and never leaks a face-down card', async () => {
    const { user, host, viewer, send, lastHands, publicTraffic, act2 } = await setup()
    send(join())
    fireEvent.click(
      within(host.getByRole('group', { name: '每人張數' })).getByRole('button', { name: '2 張' }),
    )
    fireEvent.click(
      within(host.getByRole('group', { name: '最多補幾張' })).getByRole('button', { name: '1 張' }),
    )
    await user.click(host.getByRole('button', { name: '發牌' }))

    for (const name of ['發牌方式', '每人張數', '牌組', '最多補幾張']) {
      for (const option of within(host.getByRole('group', { name })).getAllByRole('button')) {
        expect(option).toBeDisabled()
      }
    }
    const { hands } = lastHands()
    expect(Object.values(hands).map((h) => h.length)).toEqual([2, 2])
    expect(publicTraffic()).not.toMatch(/suit|joker/)

    const panel = within(viewer.getByRole('region', { name: '發牌員 手機面板' }))
    expect(panel.getAllByRole('button', { name: /蓋著/ })).toHaveLength(2)
    await user.click(panel.getByRole('button', { name: '第 1 張：蓋著' }))
    expect(panel.getAllByRole('button', { name: /蓋著/ })).toHaveLength(1)

    await user.click(panel.getByRole('button', { name: '補一張（剩 1 次）' }))
    expect(panel.getAllByRole('button', { name: /^第/ })).toHaveLength(3)
    expect(panel.getByRole('button', { name: '補一張（剩 0 次）' })).toBeDisabled()
    expect(publicTraffic()).not.toMatch(/suit|joker/)

    // Only the chosen card becomes public
    await user.click(panel.getByRole('button', { name: '攤牌' }))
    await user.click(panel.getByRole('button', { name: /^第 1 張/ }))
    await user.click(panel.getByRole('button', { name: '攤開（1）' }))
    const shown = within(host.getByRole('list', { name: '玩家的牌' })).getAllByRole('img')
    expect(shown).toHaveLength(1)

    // Old deal numbers are ignored
    act2({ type: 'reveal', cardIds: hands[Object.keys(hands)[1]].map((c) => c.id) }, 1)
    expect(within(host.getByRole('list', { name: '玩家的牌' })).getAllByRole('img')).toHaveLength(1)

    await user.click(host.getByRole('button', { name: '全部攤牌' }))
    expect(within(host.getByRole('list', { name: '玩家的牌' })).getAllByRole('img')).toHaveLength(5)
  })

  it('looking off sends no faces, and turning sync off puts phones back in standby', async () => {
    const { user, host, viewer, send, lastHands } = await setup()
    send(join())
    await user.click(host.getByRole('checkbox', { name: '可以看自己的牌' }))
    await user.click(host.getByRole('checkbox', { name: '同步投影' }))
    await user.click(host.getByRole('button', { name: '發牌' }))
    expect(host.getByRole('checkbox', { name: '同步投影' })).toBeChecked()
    expect(JSON.stringify(lastHands().hands)).not.toMatch(/suit|joker/)
    const panel = () => viewer.queryByRole('region', { name: '發牌員 手機面板' })
    expect(within(panel()!).getByRole('button', { name: '第 1 張：蓋著' })).toBeDisabled()

    await user.click(host.getByRole('checkbox', { name: '可以看自己的牌' }))
    await user.click(within(panel()!).getByRole('button', { name: '第 1 張：蓋著' }))
    expect(within(panel()!).queryByRole('button', { name: /蓋著/ })).not.toBeInTheDocument()

    await user.click(host.getByRole('checkbox', { name: '同步投影' }))
    expect(panel()).not.toBeInTheDocument()
    expect(viewer.getByRole('region', { name: '準備畫面' })).toBeInTheDocument()
    await user.click(host.getByRole('checkbox', { name: '同步投影' }))
    expect(within(panel()!).getAllByRole('button', { name: /^第/ })).toHaveLength(1)
  })

  it('自己選牌: taken piles are locked and the host fills the rest', async () => {
    const { user, host, viewer, send, act2, publicTraffic } = await setup()
    send(join())
    await user.click(host.getByRole('button', { name: '自己選牌' }))
    await user.click(host.getByRole('button', { name: '發牌' }))
    const stage = within(viewer.getByRole('region', { name: '發牌員舞台' }))
    const panel = () => viewer.queryByRole('region', { name: '發牌員 手機面板' })
    expect(stage.getAllByRole('button', { name: /組$/ })).toHaveLength(4)
    expect(stage.getByRole('status')).toHaveTextContent('從裝置選一組牌・每組 1 張')
    expect(panel()).not.toBeInTheDocument()
    // The host page and other viewers only look
    expect(host.getByRole('button', { name: '第 1 組' })).toBeDisabled()
    act2({ type: 'pick', pile: 2 })
    expect(stage.getByRole('button', { name: '第 3 組' })).toBeDisabled()
    expect(host.getByRole('region', { name: '發牌員舞台' })).toHaveTextContent('已選 1 / 2')
    expect(publicTraffic()).not.toMatch(/suit|joker/)
    await user.click(host.getByRole('button', { name: '剩下的自動分配' }))
    expect(within(panel()!).getAllByRole('button', { name: /^第/ })).toHaveLength(1)
  })

  it('自己選牌: tapping a card on the phone stage takes that pile', async () => {
    const { user, host, viewer, send } = await setup()
    send(join())
    await user.click(host.getByRole('button', { name: '自己選牌' }))
    await user.click(host.getByRole('button', { name: '發牌' }))
    const stage = within(viewer.getByRole('region', { name: '發牌員舞台' }))
    await user.click(stage.getByRole('button', { name: '第 2 組' }))
    expect(within(host.getByRole('list', { name: '蓋著的牌' })).getByText('阿明')).toBeInTheDocument()
    // Picked: the hand shows, and the stage is no longer tappable
    expect(viewer.getByRole('list', { name: '我的手牌' }).children).toHaveLength(1)
    expect(stage.getByRole('button', { name: '第 1 組' })).toBeDisabled()
  })

  it('leaving takes the hand away; coming back needs the host to deal in', async () => {
    const { user, host, send, lastHands, roster } = await setup('小美')
    const presetId = roster()?.members.find((m) => m.name === '小美')!.id
    send(join(presetId))
    await user.click(host.getByRole('button', { name: '發牌' }))
    expect(lastHands().hands[presetId]).toHaveLength(1)
    send({ kind: 'leave_room', clientId: 'f1' })
    expect(lastHands().hands[presetId]).toBeUndefined()
    send(join(presetId))
    expect(lastHands().hands[presetId]).toBeUndefined()
    await user.click(host.getByRole('button', { name: '補發給 小美' }))
    expect(lastHands().hands[presetId]).toHaveLength(1)
  })

  it('a member can sit out, a reloading phone gets the same hand, and a new deal never reuses a number', async () => {
    const { user, host, viewer, send, received, lastHands } = await setup()
    send(join())
    await user.click(host.getByRole('button', { name: '阿明' }))
    await user.click(host.getByRole('button', { name: '發牌' }))
    const first = lastHands()
    expect(Object.keys(first.hands)).toHaveLength(1)
    expect(viewer.getByRole('region', { name: '發牌員 手機面板' })).toHaveTextContent('觀戰中')

    received.length = 0
    send({ kind: 'roster_request' })
    expect(lastHands()).toEqual(first)

    // Leaving the game page ends the round
    await user.click(host.getByRole('button', { name: '1A2B' }))
    await user.click(host.getByRole('button', { name: '發牌員' }))
    expect(viewer.queryByRole('region', { name: '發牌員 手機面板' })).not.toBeInTheDocument()
    await user.click(host.getByRole('button', { name: '發牌' }))
    expect(lastHands().dealId).toBeGreaterThan(first.dealId)
  })

  it('tells the slower phone that the pile is gone', () => {
    const people = ['a', 'b'].map((id) => ({ id, clientId: id, name: id, teamId: null }))
    const game = deal(people, { ...DEFAULT_CARD_CONFIG, mode: 'pick' }, 1)
    const stage = (state = game) => (
      <CardDealerStage
        state={toPublicState(state, 0, true)}
        variant="projector"
        onPickPile={() => {}}
      />
    )
    const { rerender } = render(stage())
    fireEvent.click(screen.getByRole('button', { name: '第 1 組' }))
    rerender(stage(pickPile(game, 'a', 0)))
    expect(screen.getByRole('status')).toHaveTextContent('這組被選走了，請選別組')
  })

  it('a double click on 發牌 or 攤牌 never reveals a hand', async () => {
    const { user, host, viewer, publicTraffic } = await setup()
    const frozen = Date.now()
    vi.spyOn(Date, 'now').mockImplementation(() => frozen)
    await user.click(host.getByRole('button', { name: '發牌' }))
    await user.click(host.getByRole('button', { name: '全部攤牌' }))
    expect(publicTraffic()).not.toMatch(/suit|joker/)

    const panel = within(viewer.getByRole('region', { name: '發牌員 手機面板' }))
    const reveal = panel.getByRole('button', { name: '攤牌' })
    await user.click(reveal)
    expect(reveal).not.toBeInTheDocument() // focus must not carry over to 全部攤開
    const labels = panel.getAllByRole('button').map((b) => b.textContent)
    expect(labels.slice(-3)).toEqual(['全部攤開', '攤開（0）', '取消'])
    expect(panel.getByRole('button', { name: '攤開（0）' })).toBeDisabled()

    vi.spyOn(Date, 'now').mockImplementation(() => frozen + 1000)
    await user.click(host.getByRole('button', { name: '全部攤牌' }))
    expect(publicTraffic()).toMatch(/suit/)
  })

  it('a double click never hands out or flips a second card', async () => {
    const { user, host, viewer, send, lastHands, roster } = await setup()
    fireEvent.click(
      within(host.getByRole('group', { name: '最多補幾張' })).getByRole('button', { name: '3 張' }),
    )
    await user.click(host.getByRole('button', { name: '發牌' }))
    send(join())
    let now = Date.now() + 1000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    const id = (name: string) => roster().members.find((m) => m.name === name)!.id
    const stage = host.getByRole('region', { name: '發牌員舞台' })

    await user.click(host.getByRole('button', { name: '補發給 小美' }))
    await user.click(host.getByRole('button', { name: '幫 小美 補一張' }))
    expect(lastHands().hands[id('小美')]).toHaveLength(1)

    now += 1000
    await user.dblClick(host.getByRole('button', { name: '翻一張公牌' }))
    expect(within(stage).getByRole('list', { name: '公牌' }).children).toHaveLength(1)

    now += 1000
    await user.dblClick(host.getByRole('button', { name: '幫 小美 補一張' }))
    await user.click(host.getByRole('button', { name: '幫 阿明 補一張' })) // another player is fine
    expect(lastHands().hands[id('小美')]).toHaveLength(2)
    expect(lastHands().hands[id('阿明')]).toHaveLength(2)

    now += 1000
    const panel = within(viewer.getByRole('region', { name: '發牌員 手機面板' }))
    await user.dblClick(panel.getByRole('button', { name: /^補一張/ }))
    expect(lastHands().hands[id('阿明')]).toHaveLength(3)

    now += 1000
    await user.click(panel.getByRole('button', { name: '攤牌' }))
    await user.click(panel.getByRole('button', { name: /^第 1 張/ }))
    await user.click(panel.getByRole('button', { name: '攤開（1）' }))
    await user.click(panel.getByRole('button', { name: /^補一張/ }))
    expect(lastHands().hands[id('阿明')]).toHaveLength(3)
  })

  it('最多補幾張 only offers what still fits in a five-card hand', async () => {
    const { user, host } = await setup()
    const options = (name: string) => within(host.getByRole('group', { name }))
    const draws = () => options('最多補幾張').getAllByRole('button').map((b) => b.textContent)
    expect(draws()).toEqual(['不開放', '1 張', '2 張', '3 張', '4 張'])
    await user.click(options('最多補幾張').getByRole('button', { name: '4 張' }))
    await user.click(options('每人張數').getByRole('button', { name: '3 張' }))
    expect(draws()).toEqual(['不開放', '1 張', '2 張'])
    expect(options('最多補幾張').getByRole('button', { name: '2 張' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(options('每人張數').getByRole('button', { name: '5 張' }))
    expect(draws()).toEqual(['不開放'])
    await user.click(host.getByRole('button', { name: '發牌' }))
    expect(host.getByRole('button', { name: '幫 阿明 補一張' })).toBeDisabled()
  })

  it('全部攤牌 by the host ends selecting on the phone', async () => {
    const { user, host, viewer } = await setup()
    await user.click(host.getByRole('button', { name: '發牌' }))
    const panel = within(viewer.getByRole('region', { name: '發牌員 手機面板' }))
    await user.click(panel.getByRole('button', { name: '攤牌' }))
    await user.click(panel.getByRole('button', { name: /^第 1 張/ }))
    await user.click(host.getByRole('button', { name: '全部攤牌' }))
    expect(panel.getByText('手牌已全部攤開')).toBeInTheDocument()
    await user.click(host.getByRole('button', { name: '幫 阿明 補一張' }))
    expect(panel.getByRole('button', { name: '攤牌' })).toBeInTheDocument()
    expect(panel.queryByRole('button', { name: /^攤開/ })).not.toBeInTheDocument()
  })

  it('a kicked player loses the hand', async () => {
    const { user, host, send, lastHands, roster } = await setup()
    send(join())
    await user.click(host.getByRole('button', { name: '發牌' }))
    const memberId = roster().members.find((m) => m.name === '小美')!.id
    expect(lastHands().hands[memberId]).toHaveLength(1)
    send({ kind: 'roster_command', command: { action: 'kick_member', memberId } })
    expect(lastHands().hands[memberId]).toBeUndefined()
  })

  it('opening a room clears community cards flipped before it', async () => {
    const user = userEvent.setup()
    const hub = createMockRoomHub()
    render(<App mode="host" channelName="card-new" createRoomTransport={(_, role) => hub.connect(role)} />)
    await user.click(screen.getByRole('button', { name: '發牌員' }))
    await user.click(screen.getByRole('button', { name: '翻一張公牌' }))
    await user.click(screen.getByRole('button', { name: '裝置互動' }))
    await user.click(screen.getByRole('button', { name: '建立互動房間' }))
    expect(screen.getByRole('region', { name: '準備畫面' })).toBeInTheDocument()
  })

  it('closing the room ends the game', async () => {
    const { user, host, send } = await setup()
    send(join())
    await user.click(host.getByRole('button', { name: '發牌' }))
    await user.click(host.getByRole('button', { name: /人$/ }))
    const dialog = within(screen.getByRole('dialog', { name: '裝置互動房間' }))
    await user.click(dialog.getByRole('button', { name: '關閉房間' }))
    await user.click(dialog.getByRole('button', { name: '確定關閉' }))
    expect(host.getByRole('region', { name: '準備畫面' })).toBeInTheDocument()
  })

  it('rejects malformed phone messages', () => {
    const message = (action: unknown) => ({ kind: 'card_action', clientId: 'x', dealId: 1, action })
    expect(isRoomMessage(message({ type: 'pick', pile: 0 }))).toBe(true)
    expect(isRoomMessage(message({ type: 'pick', pile: 'a' }))).toBe(false)
    expect(isRoomMessage(message({ type: 'reveal', cardIds: [1] }))).toBe(false)
    expect(isRoomMessage(message(null))).toBe(false)
  })
})
