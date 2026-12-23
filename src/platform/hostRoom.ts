import type { RosterState } from './roomRoster'
import type { PrivateDelivery } from './phonePlay'
import type { RosterCommand } from './roomSync'

/** What a game page may do with the room that App.tsx owns. */
export interface HostRoom {
  getRoster: () => RosterState | null
  /** Applies the commands in order and broadcasts the roster once. */
  applyRosterCommands: (commands: readonly RosterCommand[]) => void
  /** Games use the typed `sendPrivate` of their phone play instead */
  sendPrivate: (gameId: string, deliveries: PrivateDelivery[]) => void
}

type Listener<T> = (value: T) => void

export function createEmitter<T>(): {
  emit: (value: T) => void
  subscribe: (listener: Listener<T>) => () => void
} {
  const listeners = new Set<Listener<T>>()
  return {
    emit(value) {
      for (const listener of listeners) listener(value)
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

let hostRoom: HostRoom | null = null

export function registerHostRoom(room: HostRoom | null): void {
  hostRoom = room
}

export function getHostRoom(): HostRoom | null {
  return hostRoom
}

/** Host roster changed (room opened / claims / kicks / room closed → null). */
export const { emit: emitHostRoster, subscribe: subscribeHostRoster } =
  createEmitter<RosterState | null>()

/** A new room is a new match: games drop what belongs to the players of the last one. */
export function subscribeRoomOpened(listener: () => void): () => void {
  let hasRoom = Boolean(hostRoom?.getRoster())
  return subscribeHostRoster((roster) => {
    const isOpened = roster !== null && !hasRoom
    hasRoom = roster !== null
    if (isOpened) listener()
  })
}

/** A phone (re)joined, so private content has to be sent again. */
export const { emit: emitRoomSyncRequest, subscribe: subscribeRoomSyncRequest } =
  createEmitter<void>()

/** The draw animation and the podium cover the phone panel, so steps that need phones close them. */
export function closeRoomOverlays(): void {
  const roster = hostRoom?.getRoster()
  if (!roster) return
  const commands: RosterCommand[] = []
  if (roster.draw && roster.draw.phase !== 'idle') commands.push({ action: 'close_draw' })
  if (roster.showPodium) commands.push({ action: 'set_show_podium', showPodium: false })
  hostRoom?.applyRosterCommands(commands)
}
