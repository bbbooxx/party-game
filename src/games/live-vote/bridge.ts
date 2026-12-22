import type { QuizPlayer } from './types'

/** Lets the host game read and score the room roster owned by App.tsx. */
export interface VoteHostBridge {
  /** +1 to each roster member claimed by one of these clients; others are ignored. */
  awardPoints: (clientIds: readonly string[]) => void
  /** Roster members currently claimed by a phone */
  getPlayers: () => QuizPlayer[]
}

let hostBridge: VoteHostBridge | null = null

export function registerVoteHostBridge(bridge: VoteHostBridge | null): void {
  hostBridge = bridge
}

export function getVoteHostBridge(): VoteHostBridge | null {
  return hostBridge
}
