import { useEffect, useState } from 'react'
import { FullscreenButton } from '../../platform/FullscreenButton'
import { BULLS_AND_COWS_GAME_ID } from '../../platform/games'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { BullsAndCowsStage } from './components/BullsAndCowsStage'
import type { BullsAndCowsProjectorState } from './types'

export interface BullsAndCowsProjectorProps {
  channelName?: string
  initialState?: BullsAndCowsProjectorState | null
}

const DEFAULT_STANDBY_STATE: BullsAndCowsProjectorState = {
  phase: 'standby',
  playMode: 'relay',
  digitLength: 4,
  maxAttempts: 0,
  turnSeconds: 0,
  allowNotes: true,
  remainingSeconds: null,
  guesses: [],
  raceProgress: [],
  revealedSecret: null,
  winnerLabel: null,
}

export function BullsAndCowsProjector({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  initialState = null,
}: BullsAndCowsProjectorProps) {
  const [projectorState, setProjectorState] =
    useState<BullsAndCowsProjectorState>(
      () => initialState ?? DEFAULT_STANDBY_STATE,
    )
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  useEffect(() => {
    const channel = createSyncChannel<BullsAndCowsProjectorState>(channelName)
    const unsubscribe = channel.subscribe((message) => {
      if (message.gameId !== BULLS_AND_COWS_GAME_ID) return
      if (message.type === 'SET_STANDBY') {
        setProjectorState(DEFAULT_STANDBY_STATE)
      } else if (message.type === 'SYNC_STATE') {
        setProjectorState(message.state)
      }
    })

    channel.postMessage({
      type: 'PROJECTOR_READY',
      gameId: BULLS_AND_COWS_GAME_ID,
    })

    return () => {
      unsubscribe()
      channel.close()
    }
  }, [channelName])

  return (
    <div
      className="relative flex h-full min-h-0 w-full items-center justify-center overflow-hidden p-3 sm:p-6 landscape:p-2"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <BullsAndCowsStage
        state={projectorState}
        variant="projector"
        awaitingHost={projectorState === DEFAULT_STANDBY_STATE}
      />

      <FullscreenButton
        isFullscreen={isFullscreen}
        onToggle={() => void toggleFullscreen()}
        variant="floating"
      />
    </div>
  )
}
