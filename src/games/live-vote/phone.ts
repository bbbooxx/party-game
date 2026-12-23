import { LIVE_VOTE_GAME_ID } from '../../platform/games'
import { definePhonePlay, isRecord } from '../../platform/phonePlay'
import type { VoteAction } from './types'

function isAction(value: unknown): value is VoteAction {
  return (
    isRecord(value) && typeof value.roundId === 'number' && typeof value.optionIndex === 'number'
  )
}

/** Votes happen on the stage, and everything phones show is public: nothing private to receive. */
function isPrivate(_value: unknown): _value is never {
  return false
}

export const votePhone = definePhonePlay({ gameId: LIVE_VOTE_GAME_ID, isAction, isPrivate })
