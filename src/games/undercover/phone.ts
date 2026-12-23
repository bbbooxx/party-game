import { UNDERCOVER_GAME_ID } from '../../platform/games'
import { definePhonePlay, isRecord } from '../../platform/phonePlay'
import type { UcAction, UcSecret } from './types'

function isAction(value: unknown): value is UcAction {
  if (!isRecord(value)) return false
  if (value.type === 'ack') return true
  if (value.type === 'signup') return typeof value.joined === 'boolean'
  if (value.type === 'vote') {
    return typeof value.targetId === 'string' && typeof value.voteRound === 'number'
  }
  return value.type === 'guess' && typeof value.guess === 'string'
}

function isPrivate(value: unknown): value is UcSecret {
  return (
    isRecord(value) &&
    typeof value.dealId === 'number' &&
    typeof value.word === 'string' &&
    typeof value.isWhiteboard === 'boolean'
  )
}

export const undercoverPhone = definePhonePlay({ gameId: UNDERCOVER_GAME_ID, isAction, isPrivate })
