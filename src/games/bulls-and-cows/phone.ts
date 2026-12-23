import { BULLS_AND_COWS_GAME_ID } from '../../platform/games'
import { definePhonePlay, isRecord } from '../../platform/phonePlay'
import type { RaceGuess, RaceHistory } from './types'

function isAction(value: unknown): value is RaceGuess {
  return isRecord(value) && typeof value.guess === 'string'
}

function isPrivate(value: unknown): value is RaceHistory {
  return isRecord(value) && typeof value.teamId === 'string' && Array.isArray(value.guesses)
}

export const racePhone = definePhonePlay({ gameId: BULLS_AND_COWS_GAME_ID, isAction, isPrivate })
