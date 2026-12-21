import type { RosterState } from '../../platform/roomRoster'
import type { UcAssignment } from './types'

/** Viewer → Host actions relayed by App.tsx from the room transport. */
export type UcViewerAction =
  | { type: 'ack'; clientId: string }
  | { type: 'vote'; clientId: string; targetId: string; voteRound: number }
  | { type: 'guess'; clientId: string; guess: string }

export interface UcHostBridge {
  getRoster: () => RosterState | null
  sendDealSync: (dealId: number, assignments: Record<string, UcAssignment>) => void
}

type Listener<T> = (value: T) => void

let hostBridge: UcHostBridge | null = null
const actionListeners = new Set<Listener<UcViewerAction>>()
const syncRequestListeners = new Set<Listener<void>>()
const rosterListeners = new Set<Listener<RosterState | null>>()

function subscribe<T>(set: Set<Listener<T>>, listener: Listener<T>): () => void {
  set.add(listener)
  return () => {
    set.delete(listener)
  }
}

export function registerUcHostBridge(bridge: UcHostBridge | null): void {
  hostBridge = bridge
}

export function getUcHostBridge(): UcHostBridge | null {
  return hostBridge
}

export const subscribeUcAction = (l: Listener<UcViewerAction>) => subscribe(actionListeners, l)
export const subscribeUcSyncRequest = (l: Listener<void>) => subscribe(syncRequestListeners, l)
export const subscribeUcRoster = (l: Listener<RosterState | null>) => subscribe(rosterListeners, l)

export function emitUcAction(action: UcViewerAction): void {
  for (const l of actionListeners) l(action)
}

export function emitUcSyncRequest(): void {
  for (const l of syncRequestListeners) l()
}

/** Host roster changed (room opened / claims / kicks / room closed → null). */
export function emitUcRoster(roster: RosterState | null): void {
  for (const l of rosterListeners) l(roster)
}
