import { useEffect, useState } from 'react'
import { FullscreenButton } from '../../platform/FullscreenButton'
import { TEXT_DISASSEMBLE_GAME_ID } from '../../platform/games'
import { ReadyCover } from '../../platform/ReadyCover'
import { StageFrame } from '../../platform/StageFrame'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
} from '../../platform/syncChannel'
import {
  PAPER_THEME,
  STAGE_PROJECTOR_SIZE_CLASS,
} from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { PuzzleCanvas } from './components/PuzzleCanvas'
import type { TextDisassembleProjectorState } from './types'

export interface TextDisassembleProjectorProps {
  channelName?: string
  initialState?: TextDisassembleProjectorState | null
}

export function TextDisassembleProjector({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  initialState = null,
}: TextDisassembleProjectorProps) {
  const [projectorState, setProjectorState] =
    useState<TextDisassembleProjectorState>(
      () => initialState ?? { mode: 'standby' },
    )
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
      className="relative flex h-full min-h-0 w-full items-center justify-center overflow-hidden p-3 sm:p-6 landscape:p-2"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      {projectorState.mode === 'standby' ? (
        <StageFrame
          variant="projector"
          role="region"
          ariaLabel="投影待機畫面"
        >
          <ReadyCover
            title="文字解體"
            subtitle="準備中，請稍候"
            size="projector"
          />
        </StageFrame>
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
            frameClassName={STAGE_PROJECTOR_SIZE_CLASS}
          />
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
