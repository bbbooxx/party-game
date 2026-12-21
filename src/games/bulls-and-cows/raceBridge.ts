import type { RosterState, TeamId } from '../../platform/roomRoster'
import type { GuessEntry } from './types'

export interface BacGuessEvent {
  clientId: string
  guess: string
}

export interface BacTeamSyncPayload {
  teamId: TeamId
  guesses: GuessEntry[]
  rejected?: { clientId: string; reason: string }
}

export interface BacHostBridge {
  getRoster: () => RosterState | null
  sendTeamSync: (payload: BacTeamSyncPayload) => void
}

type GuessListener = (event: BacGuessEvent) => void
type SyncRequestListener = () => void

let hostBridge: BacHostBridge | null = null
const guessListeners = new Set<GuessListener>()
const syncRequestListeners = new Set<SyncRequestListener>()

export function registerBacHostBridge(bridge: BacHostBridge | null): void {
  hostBridge = bridge
}

export function getBacHostBridge(): BacHostBridge | null {
  return hostBridge
}

export function subscribeBacGuess(listener: GuessListener): () => void {
  guessListeners.add(listener)
  return () => {
    guessListeners.delete(listener)
  }
}

export function emitBacGuess(event: BacGuessEvent): void {
  for (const listener of guessListeners) {
    listener(event)
  }
}

export function subscribeBacSyncRequest(
  listener: SyncRequestListener,
): () => void {
  syncRequestListeners.add(listener)
  return () => {
    syncRequestListeners.delete(listener)
  }
}

export function emitBacSyncRequest(): void {
  for (const listener of syncRequestListeners) {
    listener()
  }
}
