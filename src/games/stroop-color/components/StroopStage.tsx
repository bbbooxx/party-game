import { ReadyCover } from '../../../platform/ReadyCover'
import { StageFrame } from '../../../platform/StageFrame'
import { PAPER_THEME } from '../../../platform/theme'
import { STROOP_PROMPT_LABELS } from '../stroopEngine'
import type { SafeStroopCard } from '../types'

export interface StroopStageProps {
  card: SafeStroopCard | null
  covered?: boolean
  autoPlaying?: boolean
  variant?: 'host' | 'projector'
}

export function StroopStage({
  card,
  covered = false,
  autoPlaying = false,
  variant = 'host',
}: StroopStageProps) {
  const isProjector = variant === 'projector'
  const showCover = covered || !card

  if (showCover) {
    return (
      <StageFrame
        variant={variant}
        role="region"
        ariaLabel={isProjector ? '不可以色色投影待機畫面' : '不可以色色舞台'}
        dataAttributes={{ 'data-phase': 'standby' }}
      >
        <ReadyCover
          title="不可以色色"
          subtitle="看清楚指令，別被顏色騙了！"
          size={variant}
        />
      </StageFrame>
    )
  }

  const isEnglishWord = /^[A-Z]+$/.test(card.displayText)
  const promptLabel = STROOP_PROMPT_LABELS[card.prompt]
  const isInkPrompt = card.prompt === 'ink'

  const wordSizeClass = isEnglishWord
    ? isProjector
      ? 'text-[clamp(2.75rem,12vw,6.25rem)] landscape:text-[clamp(2.5rem,14dvh,5.25rem)]'
      : 'text-[clamp(2.5rem,11vw,4.75rem)]'
    : isProjector
      ? 'text-[clamp(5.5rem,24vw,12rem)] landscape:text-[clamp(4.5rem,28dvh,9.5rem)]'
      : 'text-[clamp(5rem,22vw,9.5rem)]'

  return (
    <StageFrame
      variant={variant}
      role="region"
      ariaLabel={isProjector ? '不可以色色投影舞台' : '不可以色色舞台'}
      dataAttributes={{
        'data-phase': 'playing',
        'data-prompt': card.prompt,
        'data-card-id': card.cardId,
      }}
    >
      <div className="relative flex h-full w-full flex-col items-center justify-center px-4 select-none">
        {/* Top prompt instruction pill */}
        <div className="absolute top-4 inset-x-0 flex items-center justify-center sm:top-6">
          <span
            data-testid="stroop-prompt-badge"
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1 tracking-[0.2em] shadow-sm ${
              isProjector
                ? 'text-base sm:text-xl landscape:text-sm'
                : 'text-sm sm:text-base'
            }`}
            style={{
              backgroundColor: isInkPrompt
                ? PAPER_THEME.frameOuter
                : PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: isInkPrompt
                ? PAPER_THEME.canvasBackground
                : PAPER_THEME.inkDefault,
            }}
          >
            {promptLabel}
          </span>
        </div>

        {/* Central high-contrast colored word */}
        <div
          key={card.cardId}
          data-testid="stroop-word"
          className={`leading-none font-bold tracking-wider ${wordSizeClass}`}
          style={{ color: card.inkHex }}
        >
          {card.displayText}
        </div>

        {/* Subtle auto-play indicator at bottom */}
        {autoPlaying && (
          <div className="absolute bottom-3 inset-x-0 flex justify-center sm:bottom-4">
            <span
              className="rounded-full px-3 py-0.5 text-xs tracking-widest"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                color: PAPER_THEME.inkMuted,
              }}
            >
              自動輪播中
            </span>
          </div>
        )}
      </div>
    </StageFrame>
  )
}
