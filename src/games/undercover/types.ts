import type { TeamId } from '../../platform/roomRoster'

export type UcRole = 'civilian' | 'undercover' | 'whiteboard'
export type UcWinner = UcRole
export type UcPhase =
  | 'lobby'
  | 'dealing'
  | 'describing'
  | 'voting'
  | 'whiteboard_guess'
  | 'finished'

export type UndercoverCount = 1 | 2 | 3
export type WhiteboardCount = 0 | 1

export interface UcWordPair {
  civilian: string
  undercover: string
}

/** A claimed room member eligible to be dealt into a game. */
export interface UcCandidate {
  /** Roster member id — the player's stable identity for the whole game. */
  id: string
  clientId: string
  name: string
  teamId: TeamId | null
}

export interface UcPlayer extends UcCandidate {
  role: UcRole
  /** Empty string for whiteboard. */
  word: string
  alive: boolean
}

/** 全員上場 | 抽代表 */
export type UcEntryMode = 'all' | 'representatives'

export interface UcRoleConfig {
  undercoverCount: UndercoverCount
  whiteboardCount: WhiteboardCount
}

export type UcRoundResult =
  | {
      type: 'eliminated'
      playerId: string
      manual: boolean
      tally: Record<string, number>
    }
  | { type: 'pk'; candidateIds: string[]; tally: Record<string, number> }
  | { type: 'no_elimination'; tally: Record<string, number> }

/**
 * Host-only authoritative game state.
 * SECURITY: contains every player's word & role — never post this to a sync channel;
 * project it through `toPublicState` instead.
 */
export interface UcGameState {
  phase: UcPhase
  dealId: number
  /** Describe/vote round number (1-based once describing starts). */
  round: number
  /** Increments on every vote opening so late votes from previous ballots are dropped. */
  voteRound: number
  words: UcWordPair | null
  players: UcPlayer[]
  initialTotal: number
  revealRoleOnOut: boolean
  ackedIds: string[]
  speakingOrder: string[]
  /** voterId -> targetId */
  votes: Record<string, string>
  pkCandidateIds: string[] | null
  lastResult: UcRoundResult | null
  whiteboardGuesserId: string | null
  whiteboardGuess: string | null
  winner: UcWinner | null
}

export interface UcPublicPlayer {
  id: string
  name: string
  teamId: TeamId | null
  alive: boolean
  /** Only set for eliminated players when revealRoleOnOut is on, or for everyone once finished. */
  role: UcRole | null
}

/** Public info of a 代表戰 game. */
export interface UcEntryInfo {
  signupIds: string[]
  /** Chosen before dealing; afterwards `players` is the authority */
  lineup: UcPublicPlayer[]
}

/**
 * Projection payload for projectors & audience phones.
 * SECURITY: carries no words until `reveal` is set at `finished`.
 */
export interface UndercoverProjectorState {
  phase: UcPhase
  dealId: number
  round: number
  voteRound: number
  players: UcPublicPlayer[]
  speakingOrder: string[]
  ackedIds: string[]
  /** Who has voted (never whom they voted for). */
  votedIds: string[]
  pkCandidateIds: string[] | null
  lastResult: UcRoundResult | null
  whiteboardGuesserId: string | null
  /** The eliminated whiteboard's guess, shown publicly like a spoken last word. */
  whiteboardGuess: string | null
  winner: UcWinner | null
  reveal: UcWordPair | null
  /** Only in 抽代表 mode; an older host page never sends it */
  entry?: UcEntryInfo
}

/** Phone → host. */
export type UcAction =
  | { type: 'ack' }
  | { type: 'signup'; joined: boolean }
  | { type: 'vote'; targetId: string; voteRound: number }
  | { type: 'guess'; guess: string }

/** Host → one player. */
export type UcSecret = { dealId: number } & UcAssignment

export interface UcAssignment {
  word: string
  isWhiteboard: boolean
}
