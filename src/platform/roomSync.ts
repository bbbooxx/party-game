import { createClient, type RealtimeChannel } from '@supabase/supabase-js'
import type { GuessEntry } from '../games/bulls-and-cows/types'
import type { UcAssignment } from '../games/undercover/types'
import type { PrivateDelivery } from './phonePlay'
import type {
  DrawScope,
  PodiumViewMode,
  RosterState,
  TeamId,
} from './roomRoster'
import type { SyncMessage } from './syncChannel'

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CLIENT_ID_STORAGE_KEY = 'party-game-client-id'
const NICKNAME_STORAGE_KEY = 'party-game-nickname'
const VIEWER_SESSION_KEY_PREFIX = 'party-game-viewer-session:'

export type RoomStatus = 'idle' | 'connecting' | 'connected' | 'error'

export type RosterCommand =
  | { action: 'adjust_team_score'; teamId: TeamId; delta: number }
  | { action: 'adjust_member_score'; memberId: string; delta: number }
  | { action: 'update_member_team'; memberId: string; teamId: TeamId | null }
  | { action: 'toggle_captain'; memberId: string }
  | { action: 'kick_member'; memberId: string }
  | { action: 'add_member'; name: string; teamId: TeamId | null }
  | { action: 'set_show_scores'; showScores: boolean }
  | { action: 'set_show_podium'; showPodium: boolean }
  | { action: 'set_podium_view'; podiumView: PodiumViewMode }
  | {
      action: 'prepare_draw'
      scope: DrawScope
      selectedTeams: TeamId[]
      count: number
      onlyClaimed: boolean
    }
  | {
      action: 'run_draw'
      scope: DrawScope
      selectedTeams: TeamId[]
      count: number
      onlyClaimed: boolean
      order?: Readonly<Record<string, number>>
    }
  | { action: 'close_draw' }
  | { action: 'set_buzz_enabled'; enabled: boolean }
  | { action: 'set_buzz_open'; open: boolean }
  | { action: 'clear_buzz' }

export type RoomMessage =
  | {
      kind: 'game_sync'
      hostToken?: string
      message: SyncMessage
    }
  | {
      kind: 'buzz_config'
      hostToken: string
      enabled: boolean
      open?: boolean
      count?: number
    }
  | {
      kind: 'buzz'
      clientId: string
      name: string
    }
  | {
      kind: 'reset_buzz'
      hostToken: string
    }
  | {
      kind: 'room_closed'
      hostToken: string
    }
  | {
      kind: 'vote_cast'
      gameId: string
      clientId: string
      name: string
      roundId: number
      optionIndex: number
    }
  | {
      kind: 'roster_request'
    }
  | {
      kind: 'roster_sync'
      hostToken: string
      roster: RosterState
    }
  | {
      kind: 'claim_member'
      clientId: string
      memberId?: string
      manualName?: string
      teamId: TeamId | null
    }
  | {
      kind: 'claim_ack'
      hostToken: string
      clientId: string
      memberId: string
    }
  | {
      kind: 'claim_rejected'
      hostToken: string
      clientId: string
      reason: string
    }
  | {
      kind: 'leave_room'
      clientId: string
    }
  | {
      kind: 'roster_command'
      command: RosterCommand
    }
  | {
      kind: 'bac_guess'
      clientId: string
      guess: string
    }
  | {
      kind: 'bac_team_sync'
      hostToken: string
      teamId: TeamId
      guesses: GuessEntry[]
      rejected?: { clientId: string; reason: string }
    }
  | {
      kind: 'uc_deal_sync'
      hostToken: string
      dealId: number
      /** Keyed by roster member id; each phone renders only its own entry. */
      assignments: Record<string, UcAssignment>
    }
  | { kind: 'uc_ack_word'; clientId: string }
  | { kind: 'uc_signup'; clientId: string; joined: boolean }
  | { kind: 'uc_vote'; clientId: string; targetId: string; voteRound: number }
  | { kind: 'uc_whiteboard_guess'; clientId: string; guess: string }
  /** The payload belongs to the game, which validates it itself (see `definePhonePlay`). */
  | { kind: 'phone_action'; gameId: string; clientId: string; action: unknown }
  /** Goes to the whole room; each phone keeps only its own entry. */
  | {
      kind: 'private_content'
      hostToken: string
      gameId: string
      deliveries: PrivateDelivery[]
    }

export interface BuzzEntry {
  clientId: string
  name: string
  order: number
}

export interface RoomTransport {
  send: (msg: RoomMessage) => void | Promise<void>
  subscribe: (listener: (msg: RoomMessage) => void) => () => void
  onStatusChange?: (listener: (status: RoomStatus, viewerCount: number) => void) => () => void
  close: () => void
}

export type RoomPeerRole = 'host' | 'viewer' | 'roster' | 'screen'

/** Short enough to read out loud: about 1 million codes, and only rooms open right now can clash. */
export const ROOM_CODE_LENGTH = 4

export function generateRoomId(length = ROOM_CODE_LENGTH): string {
  const bytes = new Uint8Array(length)
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256)
    }
  }
  let code = ''
  for (let i = 0; i < length; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length]
  }
  return code
}

export function generateHostToken(): string {
  return generateRoomId(10)
}

export function resolveRoomIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search)
  const room = params.get('room')?.trim().toUpperCase()
  return room && room.length >= 4 && room.length <= 12 ? room : null
}

export function buildRoomProjectorUrl(roomId: string): string {
  if (typeof window === 'undefined') {
    return `?room=${encodeURIComponent(roomId)}&mode=projector`
  }
  const url = new URL(window.location.href)
  url.search = ''
  url.searchParams.set('room', roomId)
  url.searchParams.set('mode', 'projector')
  return url.toString()
}

/**
 * Pure room display screen URL (no identity gate, no buzz panel, not counted as a viewer).
 */
export function buildRoomScreenUrl(roomId: string): string {
  if (typeof window === 'undefined') {
    return `?room=${encodeURIComponent(roomId)}&mode=projector&view=screen`
  }
  const url = new URL(window.location.href)
  url.search = ''
  url.searchParams.set('room', roomId)
  url.searchParams.set('mode', 'projector')
  url.searchParams.set('view', 'screen')
  return url.toString()
}

export function resolveIsScreenView(): boolean {
  if (typeof window === 'undefined') return false
  const params = new URLSearchParams(window.location.search)
  return params.get('view') === 'screen'
}

export function buildRoomQrWindowUrl(roomId: string): string {
  if (typeof window === 'undefined') {
    return `?room=${encodeURIComponent(roomId)}&mode=qr`
  }
  const url = new URL(window.location.href)
  url.search = ''
  url.searchParams.set('room', roomId)
  url.searchParams.set('mode', 'qr')
  return url.toString()
}

export function buildRoomRosterUrl(roomId: string): string {
  if (typeof window === 'undefined') {
    return `?room=${encodeURIComponent(roomId)}&mode=roster`
  }
  const url = new URL(window.location.href)
  url.search = ''
  url.searchParams.set('room', roomId)
  url.searchParams.set('mode', 'roster')
  return url.toString()
}

export interface SavedViewerSession {
  roomId: string
  memberId: string
}

export function loadSavedViewerSession(roomId: string): SavedViewerSession | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(
      `${VIEWER_SESSION_KEY_PREFIX}${roomId}`,
    )
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SavedViewerSession>
    if (parsed.roomId === roomId && typeof parsed.memberId === 'string') {
      return { roomId, memberId: parsed.memberId }
    }
    return null
  } catch {
    return null
  }
}

export function saveViewerSession(session: SavedViewerSession): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      `${VIEWER_SESSION_KEY_PREFIX}${session.roomId}`,
      JSON.stringify(session),
    )
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export function clearViewerSession(roomId: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(`${VIEWER_SESSION_KEY_PREFIX}${roomId}`)
  } catch {
    // Ignore storage errors
  }
}

/** Storage may be blocked; every caller on the page must still get the same id. */
let fallbackClientId: string | null = null

export function getOrCreateClientId(): string {
  if (typeof window === 'undefined') return 'server-client'
  try {
    const existing = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY)
    if (existing) return existing
    const next = `c-${generateRoomId(8)}`
    window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, next)
    return next
  } catch {
    fallbackClientId ??= `c-${generateRoomId(8)}`
    return fallbackClientId
  }
}

export function loadSavedNickname(): string {
  if (typeof window === 'undefined') return ''
  try {
    return window.localStorage.getItem(NICKNAME_STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveNickname(name: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(NICKNAME_STORAGE_KEY, name)
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export function readSupabaseEnv(): { url: string; anonKey: string } | null {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!url || !anonKey) return null
  return { url, anonKey }
}

export function hasSupabaseConfig(): boolean {
  return readSupabaseEnv() !== null
}

function isPrivateDelivery(value: unknown): value is PrivateDelivery {
  if (!value || typeof value !== 'object') return false
  const { memberIds } = value as Record<string, unknown>
  return Array.isArray(memberIds) && 'content' in value
}

export function isRoomMessage(value: unknown): value is RoomMessage {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  if (record.kind === 'game_sync') {
    return Boolean(record.message && typeof record.message === 'object')
  }
  if (record.kind === 'buzz_config') {
    return typeof record.hostToken === 'string' && typeof record.enabled === 'boolean'
  }
  if (record.kind === 'buzz') {
    return typeof record.clientId === 'string' && typeof record.name === 'string'
  }
  if (record.kind === 'reset_buzz' || record.kind === 'room_closed') {
    return typeof record.hostToken === 'string'
  }
  if (record.kind === 'vote_cast') {
    return (
      typeof record.gameId === 'string' &&
      typeof record.clientId === 'string' &&
      typeof record.name === 'string' &&
      typeof record.roundId === 'number' &&
      typeof record.optionIndex === 'number'
    )
  }
  if (record.kind === 'roster_request') {
    return true
  }
  if (record.kind === 'roster_sync') {
    return (
      typeof record.hostToken === 'string' &&
      Boolean(record.roster && typeof record.roster === 'object')
    )
  }
  if (record.kind === 'claim_member') {
    return typeof record.clientId === 'string'
  }
  if (record.kind === 'claim_ack') {
    return (
      typeof record.hostToken === 'string' &&
      typeof record.clientId === 'string' &&
      typeof record.memberId === 'string'
    )
  }
  if (record.kind === 'claim_rejected') {
    return (
      typeof record.hostToken === 'string' &&
      typeof record.clientId === 'string' &&
      typeof record.reason === 'string'
    )
  }
  if (record.kind === 'leave_room') {
    return typeof record.clientId === 'string'
  }
  if (record.kind === 'roster_command') {
    return Boolean(record.command && typeof record.command === 'object')
  }
  if (record.kind === 'bac_guess') {
    return typeof record.clientId === 'string' && typeof record.guess === 'string'
  }
  if (record.kind === 'bac_team_sync') {
    return (
      typeof record.hostToken === 'string' &&
      typeof record.teamId === 'string' &&
      Array.isArray(record.guesses)
    )
  }
  if (record.kind === 'uc_deal_sync') {
    return (
      typeof record.hostToken === 'string' &&
      typeof record.dealId === 'number' &&
      Boolean(record.assignments && typeof record.assignments === 'object')
    )
  }
  if (record.kind === 'uc_ack_word') {
    return typeof record.clientId === 'string'
  }
  if (record.kind === 'uc_signup') {
    return typeof record.clientId === 'string' && typeof record.joined === 'boolean'
  }
  if (record.kind === 'uc_vote') {
    return (
      typeof record.clientId === 'string' &&
      typeof record.targetId === 'string' &&
      typeof record.voteRound === 'number'
    )
  }
  if (record.kind === 'uc_whiteboard_guess') {
    return typeof record.clientId === 'string' && typeof record.guess === 'string'
  }
  if (record.kind === 'phone_action') {
    return (
      typeof record.gameId === 'string' &&
      typeof record.clientId === 'string' &&
      'action' in record
    )
  }
  if (record.kind === 'private_content') {
    return (
      typeof record.hostToken === 'string' &&
      typeof record.gameId === 'string' &&
      Array.isArray(record.deliveries) &&
      record.deliveries.every(isPrivateDelivery)
    )
  }
  return false
}

/**
 * Deduplicate and append a buzz entry strictly by host arrival order
 * so device clock skew cannot affect rankings. Rejects blank nicknames.
 */
export function appendBuzzEntry(
  entries: readonly BuzzEntry[],
  clientId: string,
  name: string,
): BuzzEntry[] {
  const cleanName = name.trim()
  if (!cleanName) return [...entries]
  if (entries.some((e) => e.clientId === clientId)) return [...entries]
  return [
    ...entries,
    {
      clientId,
      name: cleanName.slice(0, 16),
      order: entries.length + 1,
    },
  ]
}

export function createSupabaseRoomTransport(
  roomId: string,
  role: RoomPeerRole,
  presenceKey: string,
): RoomTransport | null {
  const env = readSupabaseEnv()
  if (!env) return null

  // Disable auth session persistence/locks so multiple same-origin tabs (host, roster, screen)
  // never contend on the same auth storage lock or prematurely tear down each other's socket.
  const client = createClient(env.url, env.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    realtime: {
      params: {
        eventsPerSecond: 20,
      },
    },
  })

  const listeners = new Set<(msg: RoomMessage) => void>()
  const statusListeners = new Set<(status: RoomStatus, viewerCount: number) => void>()
  let closed = false
  let currentStatus: RoomStatus = 'connecting'
  let viewerCount = 0
  let reconnectTimer: number | null = null
  let reconnectAttempts = 0

  const emitStatus = () => {
    if (closed) return
    for (const listener of statusListeners) {
      listener(currentStatus, viewerCount)
    }
  }

  const clearReconnectTimer = () => {
    if (reconnectTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
  }

  const channel: RealtimeChannel = client.channel(`party-room:${roomId}`, {
    config: {
      broadcast: { self: false },
      presence: { key: presenceKey },
    },
  })

  channel.on('broadcast', { event: 'room_msg' }, ({ payload }) => {
    if (closed || !isRoomMessage(payload)) return
    for (const listener of listeners) {
      listener(payload)
    }
  })

  channel.on('presence', { event: 'sync' }, () => {
    if (closed) return
    const state = channel.presenceState<{ role?: string }>()
    let count = 0
    for (const entries of Object.values(state)) {
      for (const item of entries) {
        if (item.role === 'viewer') count += 1
      }
    }
    viewerCount = count
    emitStatus()
  })

  const handleSubscribeStatus = (status: string) => {
    if (closed) return
    if (status === 'SUBSCRIBED') {
      clearReconnectTimer()
      reconnectAttempts = 0
      currentStatus = 'connected'
      emitStatus()
      void channel.track({ role })
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
      currentStatus = status === 'CLOSED' ? 'idle' : 'error'
      emitStatus()
      // Auto-reconnect with capped exponential backoff on unexpected drop
      if (reconnectTimer === null && typeof window !== 'undefined') {
        const delayMs = Math.min(10000, 1500 * 2 ** reconnectAttempts)
        reconnectAttempts = Math.min(reconnectAttempts + 1, 4)
        reconnectTimer = window.setTimeout(() => {
          reconnectTimer = null
          if (closed) return
          currentStatus = 'connecting'
          emitStatus()
          channel.subscribe(handleSubscribeStatus)
        }, delayMs)
      }
    }
  }

  channel.subscribe(handleSubscribeStatus)

  const handleVisibilityChange = () => {
    if (closed || typeof document === 'undefined') return
    if (document.visibilityState === 'visible' && currentStatus !== 'connected') {
      clearReconnectTimer()
      currentStatus = 'connecting'
      emitStatus()
      channel.subscribe(handleSubscribeStatus)
    }
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange)
  }

  return {
    send(msg) {
      if (closed) return
      return channel
        .send({
          type: 'broadcast',
          event: 'room_msg',
          payload: msg,
        })
        .then(
          (status) => {
            if (status !== 'ok') {
              console.warn('[roomSync] broadcast status:', status, msg.kind)
            }
          },
          (err) => {
            console.warn('[roomSync] broadcast error:', err, msg.kind)
          },
        )
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    onStatusChange(listener) {
      statusListeners.add(listener)
      listener(currentStatus, viewerCount)
      return () => {
        statusListeners.delete(listener)
      }
    },
    close() {
      if (closed) return
      closed = true
      clearReconnectTimer()
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      }
      listeners.clear()
      statusListeners.clear()
      void client.removeChannel(channel)
    },
  }
}

/**
 * In-memory hub factory for unit/integration tests and mock preview without Supabase.
 */
export function createMockRoomHub(): {
  connect: (role: RoomPeerRole) => RoomTransport
} {
  const peers = new Set<{
    role: RoomPeerRole
    deliver: (msg: RoomMessage) => void
    notifyStatus: () => void
  }>()

  const broadcastStatus = () => {
    for (const peer of peers) {
      peer.notifyStatus()
    }
  }

  return {
    connect(role) {
      const listeners = new Set<(msg: RoomMessage) => void>()
      const statusListeners = new Set<(status: RoomStatus, viewerCount: number) => void>()
      let closed = false

      const getViewerCount = () => {
        let count = 0
        for (const p of peers) {
          if (p.role === 'viewer') count += 1
        }
        return count
      }

      const peer = {
        role,
        deliver(msg: RoomMessage) {
          // Same check as the real transport, so a kind missing from isRoomMessage fails tests too
          if (closed || !isRoomMessage(msg)) return
          for (const listener of listeners) {
            listener(msg)
          }
        },
        notifyStatus() {
          if (closed) return
          const vc = getViewerCount()
          for (const listener of statusListeners) {
            listener('connected', vc)
          }
        },
      }

      peers.add(peer)
      queueMicrotask(broadcastStatus)

      return {
        send(msg) {
          if (closed) return
          for (const target of peers) {
            if (target !== peer) {
              target.deliver(msg)
            }
          }
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
        onStatusChange(listener) {
          statusListeners.add(listener)
          listener('connected', getViewerCount())
          return () => {
            statusListeners.delete(listener)
          }
        },
        close() {
          if (closed) return
          closed = true
          peers.delete(peer)
          listeners.clear()
          statusListeners.clear()
          broadcastStatus()
        },
      }
    },
  }
}
