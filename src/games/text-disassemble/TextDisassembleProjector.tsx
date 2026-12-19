import { Maximize2, Minimize2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { TEXT_DISASSEMBLE_GAME_ID } from '../../platform/games'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { PuzzleCanvas } from './components/PuzzleCanvas'
import type { TextDisassembleProjectorState } from './types'

export interface TextDisassembleProjectorProps {
  channelName?: string
}

export function TextDisassembleProjector({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
}: TextDisassembleProjectorProps) {
  const [projectorState, setProjectorState] =
    useState<TextDisassembleProjectorState>({ mode: 'standby' })
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  useEffect(() => {
    const channel = createSyncChannel<TextDisassembleProjectorState>(channelName)
    const unsubscribe = channel.subscribe((message) => {
      if (message.gameId !== TEXT_DISASSEMBLE_GAME_ID) return
      if (message.type === 'SET_STANDBY') {
        setProjectorState({ mode: 'standby' })
      } else if (message.type === 'SYNC_STATE') {
        setProjectorState(message.state)
      }
    })

    // Announce readiness so host immediately pushes the current snapshot
    channel.postMessage({
      type: 'PROJECTOR_READY',
      gameId: TEXT_DISASSEMBLE_GAME_ID,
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
      {projectorState.mode === 'standby' ? (
        <div
          role="region"
          aria-label="投影待機畫面"
          className="flex aspect-square w-full max-w-[min(88vh,88vw,720px)] items-center justify-center rounded-2xl p-3 shadow-lg"
          style={{
            backgroundColor: PAPER_THEME.frameOuter,
          }}
        >
          <div
            className="flex h-full w-full flex-col items-center justify-center gap-6 rounded-xl border-2 px-8 text-center select-none"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <h1 className="text-5xl font-normal tracking-[0.28em] sm:text-7xl">
              文字解體
            </h1>
            <div
              className="h-0.5 w-24"
              style={{ backgroundColor: PAPER_THEME.frameInnerGold }}
              aria-hidden="true"
            />
            <p
              className="text-base tracking-widest sm:text-xl"
              style={{ color: PAPER_THEME.inkMuted }}
            >
              準備中，請稍候
            </p>
          </div>
        </div>
      ) : (
        <div className="flex w-full items-center justify-center">
          <PuzzleCanvas
            layout={projectorState.layout}
            answerChars={
              projectorState.phase === 'revealed'
                ? projectorState.answerChars
                : undefined
            }
            colorByChar={projectorState.colorByChar}
            showCharCount={projectorState.showCharCount}
            charCount={projectorState.charCount}
            phase={projectorState.phase}
            revealRunId={projectorState.revealRunId}
            skipColorPhase={projectorState.skipColorPhase}
            motionPreference={projectorState.motionPreference}
            frameClassName="max-w-[min(90vh,90vw,780px)]"
          />
        </div>
      )}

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
