import { useCallback, useEffect, useRef } from 'react'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
  type SyncChannel,
} from './syncChannel'

export interface UseSyncChannelHostOptions<TState> {
  gameId: string
  channelName?: string
  state: TState
  enabled?: boolean
}

export interface SyncChannelHostHandle<TState> {
  broadcastState: (nextState: TState) => void
  channelRef: React.MutableRefObject<SyncChannel<TState> | null>
}

export function useSyncChannelHost<TState>({
  gameId,
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  state,
  enabled = true,
}: UseSyncChannelHostOptions<TState>): SyncChannelHostHandle<TState> {
  const channelRef = useRef<SyncChannel<TState> | null>(null)
  const stateRef = useRef<TState>(state)

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    if (!enabled) return
    const channel = createSyncChannel<TState>(channelName)
    channelRef.current = channel

    const unsubscribe = channel.subscribe((message) => {
      if (message.type === 'PROJECTOR_READY' && message.gameId === gameId) {
        channel.postMessage({
          type: 'SYNC_STATE',
          gameId,
          state: stateRef.current,
        })
      }
    })

    return () => {
      unsubscribe()
      channel.close()
      if (channelRef.current === channel) {
        channelRef.current = null
      }
    }
  }, [channelName, enabled, gameId])

  const broadcastState = useCallback(
    (nextState: TState) => {
      channelRef.current?.postMessage({
        type: 'SYNC_STATE',
        gameId,
        state: nextState,
      })
    },
    [gameId],
  )

  return { broadcastState, channelRef }
}
