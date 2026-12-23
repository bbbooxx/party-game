import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { racePhone } from '../games/bulls-and-cows/phone'
import { cardPhone } from '../games/card-dealer/phone'
import { votePhone } from '../games/live-vote/phone'
import { undercoverPhone } from '../games/undercover/phone'
import {
  BULLS_AND_COWS_GAME_ID,
  CARD_DEALER_GAME_ID,
  LIVE_VOTE_GAME_ID,
  UNDERCOVER_GAME_ID,
} from './games'
import { registerHostRoom } from './hostRoom'
import { deliverPhoneAction, type PhoneSession } from './phonePlay'
import { claimRosterMember, createInitialRosterState } from './roomRoster'
import { createMockRoomHub, type RoomMessage } from './roomSync'
import { ViewerContext } from './ViewerContext'

const claim = claimRosterMember(createInitialRosterState({ teamsEnabled: false, teamCount: 2 }), {
  clientId: 'c1',
  manualName: '小美',
  teamId: null,
})
if (!claim.ok) throw new Error(claim.reason)
const { state: roster, member } = claim
const draw = { type: 'draw', have: 1, dealId: 7 }
const hand = { dealId: 7, cards: [] }

afterEach(() => registerHostRoom(null))

describe('phone play, host side', () => {
  function receive(gameId: string, clientId: string, action: unknown) {
    const listener = vi.fn()
    const stop = cardPhone.subscribeActions(listener)
    deliverPhoneAction(roster, { gameId, clientId, action })
    stop()
    return listener
  }

  it('passes a valid action on with the member the platform looked up', () => {
    expect(receive(CARD_DEALER_GAME_ID, 'c1', draw)).toHaveBeenCalledExactlyOnceWith({
      member,
      clientId: 'c1',
      action: draw,
    })
  })

  it('drops strangers, other games and malformed actions', () => {
    expect(receive(CARD_DEALER_GAME_ID, 'stranger', draw)).not.toHaveBeenCalled()
    expect(receive(UNDERCOVER_GAME_ID, 'c1', draw)).not.toHaveBeenCalled()
    for (const action of [
      null,
      { type: 'draw', have: 1 },
      { type: 'pick', pile: 'a', dealId: 7 },
      { type: 'reveal', cardIds: [1], dealId: 7 },
    ]) {
      expect(receive(CARD_DEALER_GAME_ID, 'c1', action)).not.toHaveBeenCalled()
    }
  })

  it.each([
    [BULLS_AND_COWS_GAME_ID, racePhone, { guess: '1234' }, { guess: 1234 }],
    [LIVE_VOTE_GAME_ID, votePhone, { roundId: 1, optionIndex: 0 }, { roundId: 1 }],
    [UNDERCOVER_GAME_ID, undercoverPhone, { type: 'ack' }, { type: 'vote', targetId: 'm2' }],
  ])('%s checks its own actions', (gameId, play, valid, malformed) => {
    const listener = vi.fn()
    const stop = play.subscribeActions(listener)
    deliverPhoneAction(roster, { gameId, clientId: 'c1', action: malformed })
    expect(listener).not.toHaveBeenCalled()
    deliverPhoneAction(roster, { gameId, clientId: 'c1', action: valid })
    expect(listener).toHaveBeenCalledOnce()
    stop()
  })

  it('sends private content through the open room', () => {
    const sendPrivate = vi.fn()
    registerHostRoom({ getRoster: () => roster, applyRosterCommands: vi.fn(), sendPrivate })
    const deliveries = [{ memberIds: [member.id], content: hand }]
    cardPhone.sendPrivate(deliveries)
    expect(sendPrivate).toHaveBeenCalledExactlyOnceWith(CARD_DEALER_GAME_ID, deliveries)
  })
})

describe('phone play, phone side', () => {
  function usePhoneWith(phone: Partial<PhoneSession> | null) {
    const value = {
      nickname: '小美',
      setNickname: () => {},
      phone: phone && {
        member,
        teamsEnabled: false,
        received: null,
        sendAction: vi.fn(),
        ...phone,
      },
    }
    const wrapper = ({ children }: { children: ReactNode }) => (
      <ViewerContext.Provider value={value}>{children}</ViewerContext.Provider>
    )
    return renderHook(() => cardPhone.usePhone(), { wrapper }).result.current
  }

  it('gives nothing to a phone that has not joined', () => {
    expect(usePhoneWith(null)).toBeNull()
    expect(renderHook(() => cardPhone.usePhone()).result.current).toBeNull()
  })

  it('shows only valid content of its own game, and sends under its own game id', () => {
    const own = { gameId: CARD_DEALER_GAME_ID, content: hand }
    expect(usePhoneWith({ received: own })?.content).toEqual(hand)
    expect(usePhoneWith({ received: { ...own, gameId: UNDERCOVER_GAME_ID } })?.content).toBeNull()
    expect(usePhoneWith({ received: { ...own, content: { cards: 1 } } })?.content).toBeNull()

    const sendAction = vi.fn()
    usePhoneWith({ sendAction })?.send({ type: 'draw', have: 1, dealId: 7 })
    expect(sendAction).toHaveBeenCalledExactlyOnceWith(CARD_DEALER_GAME_ID, draw)
  })
})

it('the mock room drops malformed messages like the real one', () => {
  const hub = createMockRoomHub()
  const received: unknown[] = []
  hub.connect('host').subscribe((m) => received.push(m))
  const phone = hub.connect('viewer')
  void phone.send({ kind: 'phone_action', gameId: 'x' } as unknown as RoomMessage)
  void phone.send({ kind: 'phone_action', gameId: 'x', clientId: 'c1', action: null })
  expect(received).toHaveLength(1)
})
