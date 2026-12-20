import { useEffect, useState } from 'react'
import { FullscreenButton } from '../../platform/FullscreenButton'
import { BOPOMOFO_PARTY_GAME_ID } from '../../platform/games'
import { ReadyCover } from '../../platform/ReadyCover'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { BopomofoStage } from './components/BopomofoStage'
import type { BopomofoProjectorState } from './types'

export interface BopomofoPartyProjectorProps {
  channelName?: string
  initialState?: BopomofoProjectorState | null
}

export function BopomofoPartyProjector({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  initialState = null,
}: BopomofoPartyProjectorProps) {
  const [projectorState, setProjectorState] =
    useState<BopomofoProjectorState | null>(initialState)
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  useEffect(() => {
    const channel = createSyncChannel<BopomofoProjectorState>(channelName)
    const unsubscribe = channel.subscribe((message) => {
      if (message.gameId !== BOPOMOFO_PARTY_GAME_ID) return
      if (message.type === 'SYNC_STATE') {
        setProjectorState(message.state)
      }
    })

    // Announce readiness so host immediately pushes the current round
    channel.postMessage({
      type: 'PROJECTOR_READY',
      gameId: BOPOMOFO_PARTY_GAME_ID,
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
      {projectorState ? (
        <div className="flex w-full items-center justify-center">
          <BopomofoStage
            round={projectorState.round}
            variant="projector"
            covered={projectorState.covered ?? false}
          />
        </div>
      ) : (
        <div
          role="region"
          aria-label="詞擅團體投影待機畫面"
          className="relative aspect-square w-full max-w-[min(88vw,78dvh,640px)] overflow-hidden rounded-2xl shadow-lg landscape:max-w-[min(68dvh,560px)]"
          style={{ backgroundColor: PAPER_THEME.frameOuter }}
        >
          <div
            className="absolute inset-2.5 overflow-hidden rounded-xl border-2 sm:inset-3"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <ReadyCover
              title="詞擅團體"
              subtitle="準備中，請稍候"
              size="projector"
            />
          </div>
        </div>
      )}

      <FullscreenButton
        isFullscreen={isFullscreen}
        onToggle={() => void toggleFullscreen()}
        variant="floating"
      />
    </div>
  )
}
