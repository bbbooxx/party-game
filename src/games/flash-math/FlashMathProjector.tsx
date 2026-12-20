import { useEffect, useState } from 'react'
import { FullscreenButton } from '../../platform/FullscreenButton'
import { FLASH_MATH_GAME_ID } from '../../platform/games'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { FlashMathStage } from './components/FlashMathStage'
import type { FlashMathProjectorState } from './types'

export interface FlashMathProjectorProps {
  channelName?: string
  initialState?: FlashMathProjectorState | null
}

const STANDBY_STATE: FlashMathProjectorState = { phase: 'standby' }

export function FlashMathProjector({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  initialState = null,
}: FlashMathProjectorProps) {
  const [projectorState, setProjectorState] = useState<FlashMathProjectorState>(
    initialState ?? STANDBY_STATE,
  )
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  useEffect(() => {
    const channel = createSyncChannel<FlashMathProjectorState>(channelName)
    const unsubscribe = channel.subscribe((message) => {
      if (message.gameId !== FLASH_MATH_GAME_ID) return
      if (message.type === 'SYNC_STATE') {
        setProjectorState(message.state)
      } else if (message.type === 'SET_STANDBY') {
        setProjectorState(STANDBY_STATE)
      }
    })

    // Announce readiness so host immediately pushes the current safe state
    channel.postMessage({
      type: 'PROJECTOR_READY',
      gameId: FLASH_MATH_GAME_ID,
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
        <FlashMathStage state={projectorState} variant="projector" />
      </div>

      <FullscreenButton
        isFullscreen={isFullscreen}
        onToggle={() => void toggleFullscreen()}
        variant="floating"
      />
    </div>
  )
}
