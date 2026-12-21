import { useEffect, useState } from 'react'
import { FullscreenButton } from '../../platform/FullscreenButton'
import { UNDERCOVER_GAME_ID } from '../../platform/games'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { UndercoverStage } from './components/UndercoverStage'
import { createLobbyState, toPublicState } from './engine'
import type { UndercoverProjectorState } from './types'

export interface UndercoverProjectorProps {
  channelName?: string
  initialState?: UndercoverProjectorState | null
}

const STANDBY_STATE = toPublicState(createLobbyState())

export function UndercoverProjector({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  initialState = null,
}: UndercoverProjectorProps) {
  const [state, setState] = useState<UndercoverProjectorState>(
    () => initialState ?? STANDBY_STATE,
  )
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  useEffect(() => {
    const channel = createSyncChannel<UndercoverProjectorState>(channelName)
    const unsubscribe = channel.subscribe((message) => {
      if (message.gameId !== UNDERCOVER_GAME_ID) return
      if (message.type === 'SET_STANDBY') setState(STANDBY_STATE)
      else if (message.type === 'SYNC_STATE') setState(message.state)
    })
    channel.postMessage({ type: 'PROJECTOR_READY', gameId: UNDERCOVER_GAME_ID })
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
      <UndercoverStage state={state} variant="projector" />
      <FullscreenButton
        isFullscreen={isFullscreen}
        onToggle={() => void toggleFullscreen()}
        variant="floating"
      />
    </div>
  )
}
