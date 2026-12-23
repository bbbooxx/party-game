import { useEffect, useRef, useState } from 'react'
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
import { votePhone } from './phone'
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
  const phone = votePhone.usePhone()
  // The big screen shares this browser's client id with a player tab, so it must stay neutral
  const isScreen = viewerCtx?.isScreen ?? false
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
        // Keep votedRound: 同步投影 off and on resumes the same round, and a new one has a new id
        setProjectorState({ mode: 'standby' })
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

  const handleCastVote = (optionIndex: number) => {
    if (projectorState.mode !== 'voting') return
    const cleanName = voterName.trim()
    if (!cleanName) return
    setVotedRound({ roundId: projectorState.roundId, optionIndex })
    if (phone) {
      phone.send({ roundId: projectorState.roundId, optionIndex })
      return
    }
    // Without a room, this window votes straight to the host page of the same browser
    channelRef.current?.postMessage({
      type: 'VOTE_CAST',
      gameId: LIVE_VOTE_GAME_ID,
      clientId,
      name: cleanName,
      roundId: projectorState.roundId,
      optionIndex,
    })
  }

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
        clientId={isScreen ? undefined : clientId}
        isEliminated={
          !isScreen &&
          projectorState.mode !== 'standby' &&
          (projectorState.eliminatedIds?.includes(clientId) ?? false)
        }
        onCastVote={isScreen ? undefined : handleCastVote}
      />

      <FullscreenButton
        isFullscreen={isFullscreen}
        onToggle={() => void toggleFullscreen()}
        variant="floating"
      />
    </div>
  )
}
