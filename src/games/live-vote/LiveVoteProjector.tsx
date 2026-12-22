import { useCallback, useEffect, useRef, useState } from 'react'
import { FullscreenButton } from '../../platform/FullscreenButton'
import { LIVE_VOTE_GAME_ID } from '../../platform/games'
import {
  getOrCreateClientId,
  loadSavedNickname,
} from '../../platform/roomSync'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
  type SyncChannel,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { useViewerContext } from '../../platform/ViewerContext'
import { LiveVoteStage } from './components/LiveVoteStage'
import type { LiveVoteProjectorState } from './types'

export interface LiveVoteProjectorProps {
  channelName?: string
  initialState?: LiveVoteProjectorState | null
}

export function LiveVoteProjector({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  initialState = null,
}: LiveVoteProjectorProps) {
  const [projectorState, setProjectorState] = useState<LiveVoteProjectorState>(
    () => initialState ?? { mode: 'standby' },
  )
  const viewerCtx = useViewerContext()
  const [fallbackName] = useState<string>(loadSavedNickname)
  const voterName = viewerCtx ? viewerCtx.nickname : fallbackName
  const [votedRound, setVotedRound] = useState<{
    roundId: number
    optionIndex: number
  } | null>(null)
  const channelRef = useRef<SyncChannel<LiveVoteProjectorState> | null>(null)
  const [clientId] = useState<string>(getOrCreateClientId)
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  useEffect(() => {
    const channel = createSyncChannel<LiveVoteProjectorState>(channelName)
    channelRef.current = channel
    const unsubscribe = channel.subscribe((message) => {
      if (message.gameId !== LIVE_VOTE_GAME_ID) return
      if (message.type === 'SET_STANDBY') {
        setProjectorState({ mode: 'standby' })
        setVotedRound(null)
      } else if (message.type === 'SYNC_STATE') {
        setProjectorState(message.state)
      }
    })

    channel.postMessage({
      type: 'PROJECTOR_READY',
      gameId: LIVE_VOTE_GAME_ID,
    })

    return () => {
      unsubscribe()
      channel.close()
      if (channelRef.current === channel) {
        channelRef.current = null
      }
    }
  }, [channelName])

  const handleCastVote = useCallback(
    (optionIndex: number) => {
      if (projectorState.mode !== 'voting') return
      const cleanName = voterName.trim()
      if (!cleanName) return
      setVotedRound({ roundId: projectorState.roundId, optionIndex })
      channelRef.current?.postMessage({
        type: 'VOTE_CAST',
        gameId: LIVE_VOTE_GAME_ID,
        clientId,
        name: cleanName,
        roundId: projectorState.roundId,
        optionIndex,
      })
    },
    [clientId, projectorState, voterName],
  )

  const selectedOptionIndex =
    projectorState.mode !== 'standby' &&
    votedRound?.roundId === projectorState.roundId
      ? votedRound.optionIndex
      : null

  return (
    <div
      className="relative flex h-full min-h-0 w-full items-center justify-center overflow-hidden p-3 sm:p-6 landscape:p-2"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <LiveVoteStage
        state={projectorState}
        variant="projector"
        voterName={voterName}
        selectedOptionIndex={selectedOptionIndex}
        clientId={clientId}
        isEliminated={
          projectorState.mode !== 'standby' &&
          (projectorState.eliminatedIds?.includes(clientId) ?? false)
        }
        onCastVote={handleCastVote}
      />

      <FullscreenButton
        isFullscreen={isFullscreen}
        onToggle={() => void toggleFullscreen()}
        variant="floating"
      />
    </div>
  )
}
