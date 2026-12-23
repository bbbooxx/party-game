import { CARD_DEALER_GAME_ID } from '../../platform/games'
import { definePhonePlay, isRecord } from '../../platform/phonePlay'
import type { CardAction, CardHand } from './types'

function isAction(value: unknown): value is CardAction {
  if (!isRecord(value) || typeof value.dealId !== 'number') return false
  if (value.type === 'pick') return Number.isInteger(value.pile)
  if (value.type === 'draw') return Number.isInteger(value.have)
  return (
    value.type === 'reveal' &&
    Array.isArray(value.cardIds) &&
    value.cardIds.every((id) => typeof id === 'string')
  )
}

function isPrivate(value: unknown): value is CardHand {
  return isRecord(value) && typeof value.dealId === 'number' && Array.isArray(value.cards)
}

export const cardPhone = definePhonePlay({ gameId: CARD_DEALER_GAME_ID, isAction, isPrivate })
