export const DEFAULT_SYNC_CHANNEL_NAME = 'party-game-sync'

export type SyncMessage<TState = unknown> =
  | {
      type: 'PROJECTOR_READY'
      gameId: string
    }
  | {
      type: 'SYNC_STATE'
      gameId: string
      state: TState
    }
  | {
      type: 'SET_STANDBY'
      gameId: string
    }
  | {
      type: 'SWITCH_GAME'
      gameId: string
    }

export interface SyncChannel<TState = unknown> {
  postMessage: (message: SyncMessage<TState>) => void
  subscribe: (listener: (message: SyncMessage<TState>) => void) => () => void
  close: () => void
}

interface StorageEnvelope<TState> {
  nonce: string
  message: SyncMessage<TState>
}

function isSyncMessage<TState>(value: unknown): value is SyncMessage<TState> {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return (
    typeof record.type === 'string' &&
    (record.type === 'PROJECTOR_READY' ||
      record.type === 'SYNC_STATE' ||
      record.type === 'SET_STANDBY' ||
      record.type === 'SWITCH_GAME')
  )
}

export function createSyncChannel<TState = unknown>(
  channelName: string = DEFAULT_SYNC_CHANNEL_NAME,
): SyncChannel<TState> {
  const listeners = new Set<(message: SyncMessage<TState>) => void>()
  let closed = false

  const emit = (message: SyncMessage<TState>) => {
    if (closed) return
    for (const listener of listeners) {
      listener(message)
    }
  }

  if (typeof globalThis.BroadcastChannel === 'function') {
    const channel = new globalThis.BroadcastChannel(channelName)
    const handleMessage = (event: MessageEvent) => {
      if (isSyncMessage<TState>(event.data)) {
        emit(event.data)
      }
    }
    channel.addEventListener('message', handleMessage)

    return {
      postMessage(message) {
        if (closed) return
        channel.postMessage(message)
      },
      subscribe(listener) {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
      close() {
        if (closed) return
        closed = true
        channel.removeEventListener('message', handleMessage)
        channel.close()
        listeners.clear()
      },
    }
  }

  const storageKey = `party-game-sync:${channelName}`
  const handleStorage = (event: StorageEvent) => {
    if (event.key !== storageKey || !event.newValue) return
    try {
      const parsed = JSON.parse(event.newValue) as StorageEnvelope<TState>
      if (parsed && isSyncMessage<TState>(parsed.message)) {
        emit(parsed.message)
      }
    } catch {
      // Ignore malformed storage payloads from unrelated writers
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage)
  }

  return {
    postMessage(message) {
      if (closed || typeof window === 'undefined') return
      try {
        const envelope: StorageEnvelope<TState> = {
          nonce: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          message,
        }
        window.localStorage.setItem(storageKey, JSON.stringify(envelope))
      } catch {
        // Ignore storage quota or private mode restrictions
      }
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    close() {
      if (closed) return
      closed = true
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorage)
      }
      listeners.clear()
    },
  }
}
