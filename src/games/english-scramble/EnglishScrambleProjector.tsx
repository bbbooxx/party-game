import { useEffect, useState } from 'react'
import { FullscreenButton } from '../../platform/FullscreenButton'
import { ENGLISH_SCRAMBLE_GAME_ID } from '../../platform/games'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { EnglishScrambleStage } from './components/EnglishScrambleStage'
import type { EnglishScrambleProjectorState } from './types'

export interface EnglishScrambleProjectorProps {
  channelName?: string
  initialState?: EnglishScrambleProjectorState | null
}

const STANDBY_STATE: EnglishScrambleProjectorState = { phase: 'standby' }

export function EnglishScrambleProjector({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  initialState = null,
}: EnglishScrambleProjectorProps) {
  const [projectorState, setProjectorState] =
    useState<EnglishScrambleProjectorState>(initialState ?? STANDBY_STATE)
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  useEffect(() => {
    const channel = createSyncChannel<EnglishScrambleProjectorState>(channelName)
    const unsubscribe = channel.subscribe((message) => {
      if (message.gameId !== ENGLISH_SCRAMBLE_GAME_ID) return
      if (message.type === 'SYNC_STATE') {
        setProjectorState(message.state)
      } else if (message.type === 'SET_STANDBY') {
        setProjectorState(STANDBY_STATE)
      }
    })

    // Announce readiness so host immediately pushes the current safe state
    channel.postMessage({
      type: 'PROJECTOR_READY',
      gameId: ENGLISH_SCRAMBLE_GAME_ID,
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
      <div className="flex w-full items-center justify-center">
        <EnglishScrambleStage state={projectorState} variant="projector" />
      </div>

      <FullscreenButton
        isFullscreen={isFullscreen}
        onToggle={() => void toggleFullscreen()}
        variant="floating"
      />
    </div>
  )
}
