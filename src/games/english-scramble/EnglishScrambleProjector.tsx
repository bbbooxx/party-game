import { Maximize2, Minimize2 } from 'lucide-react'
import { useEffect, useState } from 'react'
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
      className="relative flex min-h-screen w-full items-center justify-center p-4 sm:p-8"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <div className="flex w-full items-center justify-center">
        <EnglishScrambleStage state={projectorState} variant="projector" />
      </div>

      <button
        type="button"
        onClick={() => void toggleFullscreen()}
        aria-label={isFullscreen ? '結束全螢幕' : '進入全螢幕'}
        title="切換全螢幕（快捷鍵 F）"
        className="fixed right-4 bottom-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-2 text-xs tracking-wider opacity-40 shadow-sm transition hover:opacity-100 focus-visible:opacity-100"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
          color: PAPER_THEME.inkDefault,
        }}
      >
        {isFullscreen ? (
          <Minimize2 className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{isFullscreen ? '結束全螢幕' : '全螢幕'}</span>
      </button>
    </div>
  )
}
