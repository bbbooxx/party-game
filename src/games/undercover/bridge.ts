import { createEmitter, subscribeHostRoster } from '../../platform/hostRoom'
import type { RosterMember } from '../../platform/roomRoster'

/** Viewer → Host actions relayed by App.tsx from the room transport. */
export type UcViewerAction =
  | { type: 'ack'; clientId: string }
  | { type: 'signup'; clientId: string; joined: boolean }
  | { type: 'vote'; clientId: string; targetId: string; voteRound: number }
  | { type: 'guess'; clientId: string; guess: string }

export const { emit: emitUcAction, subscribe: subscribeUcAction } =
  createEmitter<UcViewerAction>()

/** Kept here because the host page unmounts when switching games; cleared when the room closes. */
const playedIds = new Set<string>()
subscribeHostRoster((roster) => {
  if (!roster) playedIds.clear()
})

/** Remembers the phone too: someone who types their name again gets a new member id. */
export function markUcPlayed(players: readonly { id: string; clientId: string }[]): void {
  for (const p of players) {
    playedIds.add(p.id)
    playedIds.add(p.clientId)
  }
}

export function hasUcPlayed(member: RosterMember): boolean {
  return playedIds.has(member.id) || playedIds.has(member.claimedByClientId ?? '')
}
