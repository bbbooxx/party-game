import type { TeamId } from '../../platform/roomRoster'

export type DigitLength = 3 | 4 | 5
export type PlayMode = 'relay' | 'race'
export const PLAY_MODE_LABELS: Record<PlayMode, string> = {
  relay: '輪流接力',
  race: '各組競速',
}
export type NoteState = 'none' | 'excluded' | 'confirmed'
export type MaxAttemptsOption = 0 | 7 | 8 | 10
export type TurnSecondsOption = 0 | 15 | 20 | 30 | 45 | 60

export interface GuessHint {
  a: number
  b: number
  label: string
}

export interface GuessEntry {
  id: string
  guess: string
  hint: GuessHint
  timestamp: number
  teamLabel?: string
  teamColor?: string
}

/** Phone → host, from the captain of a team. */
export interface RaceGuess {
  guess: string
}

/** Host → every member of one team. */
export interface RaceHistory {
  teamId: TeamId
  guesses: GuessEntry[]
  /** Only for the member whose guess was just refused */
  rejected?: string
}

export interface RaceTeamProgress {
  teamId: string
  teamLabel: string
  teamColor: string
  attempts: number
  bestHint: GuessHint | null
  solved: boolean
  elapsedSeconds: number | null
  rank: number | null
}

/**
 * Projection payload sent to projectors & audience screens.
 * SECURITY: never include `secret` while phase !== 'revealed'.
 */
export interface BullsAndCowsProjectorState {
  phase: 'standby' | 'playing' | 'revealed'
  playMode: PlayMode
  digitLength: DigitLength
  maxAttempts: MaxAttemptsOption
  turnSeconds: TurnSecondsOption
  allowNotes: boolean
  remainingSeconds: number | null
  guesses: GuessEntry[]
  raceProgress: RaceTeamProgress[]
  revealedSecret: string | null
  winnerLabel: string | null
}
