import { useEffect, useState } from 'react'
import { FullscreenButton } from '../../platform/FullscreenButton'
import { STROOP_COLOR_GAME_ID } from '../../platform/games'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { StroopStage } from './components/StroopStage'
import type { StroopProjectorState } from './types'

export interface StroopColorProjectorProps {
  channelName?: string
  initialState?: StroopProjectorState | null
}

export function StroopColorProjector({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  initialState = null,
}: StroopColorProjectorProps) {
  const [projectorState, setProjectorState] = useState<StroopProjectorState>(
    () => initialState ?? { mode: 'standby' },
  )
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  useEffect(() => {
    const channel = createSyncChannel<StroopProjectorState>(channelName)
    const unsubscribe = channel.subscribe((message) => {
      if (message.gameId !== STROOP_COLOR_GAME_ID) return
      if (message.type === 'SET_STANDBY') {
        setProjectorState({ mode: 'standby' })
      } else if (message.type === 'SYNC_STATE') {
        setProjectorState(message.state)
      }
    })

    channel.postMessage({
      type: 'PROJECTOR_READY',
      gameId: STROOP_COLOR_GAME_ID,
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
      <StroopStage
        card={projectorState.mode === 'playing' ? projectorState.card : null}
        covered={projectorState.mode === 'standby'}
        autoPlaying={
          projectorState.mode === 'playing' ? projectorState.autoPlaying : false
        }
        variant="projector"
      />

      <FullscreenButton
        isFullscreen={isFullscreen}
        onToggle={() => void toggleFullscreen()}
        variant="floating"
      />
    </div>
  )
}
