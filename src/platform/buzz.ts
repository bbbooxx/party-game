import { findMemberByPhone, type RosterState } from './roomRoster'

export interface BuzzEntry {
  /** The phone: it raises its hand once, even if its player joins again under another name */
  clientId: string
  /** As it was when the hand went up */
  name: string
}

/** Everything about 搶答. Only the host changes it; every page shows the copy it last received. */
export interface BuzzState {
  enabled: boolean
  open: boolean
  /** In the order they reached the host, so clock differences between phones cannot matter */
  entries: readonly BuzzEntry[]
}

export type BuzzCommand =
  | { action: 'set_buzz_enabled'; enabled: boolean }
  | { action: 'set_buzz_open'; open: boolean }
  | { action: 'clear_buzz' }

const BUZZ_ACTIONS: Record<BuzzCommand['action'], true> = {
  set_buzz_enabled: true,
  set_buzz_open: true,
  clear_buzz: true,
}

export function isBuzzCommand(command: { action: string }): command is BuzzCommand {
  return command.action in BUZZ_ACTIONS
}

export const BUZZ_OFF: BuzzState = { enabled: false, open: false, entries: [] }

export function applyBuzzCommand(state: BuzzState, command: BuzzCommand): BuzzState {
  switch (command.action) {
    case 'set_buzz_enabled':
      return command.enabled ? { ...state, enabled: true, open: false } : BUZZ_OFF
    case 'set_buzz_open':
      return { ...state, open: state.enabled && command.open }
    case 'clear_buzz':
      return { ...state, entries: [] }
  }
}

export function hasRaisedHand(state: BuzzState, clientId: string): boolean {
  return state.entries.some((e) => e.clientId === clientId)
}

/** Only while open, once per phone, and only for phones that have joined. */
export function raiseHand(
  state: BuzzState,
  roster: RosterState | null,
  clientId: string,
): BuzzState {
  const member = findMemberByPhone(roster, clientId)
  if (!state.open || !member || hasRaisedHand(state, clientId)) return state
  return { ...state, entries: [...state.entries, { clientId, name: member.name }] }
}

export function isBuzzState(value: unknown): value is BuzzState {
  if (!value || typeof value !== 'object') return false
  const { enabled, open, entries } = value as Record<string, unknown>
  return typeof enabled === 'boolean' && typeof open === 'boolean' && Array.isArray(entries)
}
