import { useEffect, useState } from 'react'
import { FullscreenButton } from '../../platform/FullscreenButton'
import { LIVE_VOTE_GAME_ID } from '../../platform/games'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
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
  /** Null on the big screen and in a window without a room: those only watch */
  const phone = votePhone.usePhone()
  const memberId = phone?.member.id
  const [votedRound, setVotedRound] = useState<{
    memberId: string
    roundId: number
    optionIndex: number
  } | null>(null)
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  useEffect(() => {
    const channel = createSyncChannel<LiveVoteProjectorState>(channelName)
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
    }
  }, [channelName])

  const handleCastVote = (optionIndex: number) => {
    if (!phone || projectorState.mode !== 'voting') return
    const { roundId } = projectorState
    setVotedRound({ memberId: phone.member.id, roundId, optionIndex })
    phone.send({ roundId, optionIndex })
  }

  const selectedOptionIndex =
    projectorState.mode !== 'standby' &&
    votedRound?.roundId === projectorState.roundId &&
    votedRound.memberId === memberId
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
        selectedOptionIndex={selectedOptionIndex}
        memberId={memberId}
        isEliminated={
          memberId !== undefined &&
          projectorState.mode !== 'standby' &&
          (projectorState.eliminatedIds?.includes(memberId) ?? false)
        }
        onCastVote={phone ? handleCastVote : undefined}
      />

      <FullscreenButton
        isFullscreen={isFullscreen}
        onToggle={() => void toggleFullscreen()}
        variant="floating"
      />
    </div>
  )
}
