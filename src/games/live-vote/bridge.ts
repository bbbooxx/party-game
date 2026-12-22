import type { QuizAward, QuizPlayer } from './types'

/** Lets the host game read and score the room roster owned by App.tsx. */
export interface VoteHostBridge {
  /** Adds each award to the roster member claimed by that client; others are ignored. */
  awardPoints: (awards: readonly QuizAward[]) => void
  /** Roster members currently claimed by a phone */
  getPlayers: () => QuizPlayer[]
}

const roomOpenedListeners = new Set<() => void>()

/** A new room is a new match: nobody carries an elimination into it. */
export function subscribeVoteRoomOpened(listener: () => void): () => void {
  roomOpenedListeners.add(listener)
  return () => {
    roomOpenedListeners.delete(listener)
  }
}

export function emitVoteRoomOpened(): void {
  for (const listener of roomOpenedListeners) listener()
}

let hostBridge: VoteHostBridge | null = null

export function registerVoteHostBridge(bridge: VoteHostBridge | null): void {
  hostBridge = bridge
}

export function getVoteHostBridge(): VoteHostBridge | null {
  return hostBridge
}
