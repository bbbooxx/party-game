import { motion, useReducedMotion } from 'framer-motion'
import { ReadyCover } from '../../../platform/ReadyCover'
import { StageFrame } from '../../../platform/StageFrame'
import { PAPER_THEME } from '../../../platform/theme'
import type {
  EnglishScrambleProjectorState,
  ProjectedPlacedLetter,
  ProjectedScrambleLayout,
} from '../types'

export interface EnglishScrambleStageProps {
  state: EnglishScrambleProjectorState
  variant?: 'host' | 'projector'
}

const MAX_DISPLAY_WIDTH_CLASS = {
  host: 'w-full max-w-[min(92vw,560px)]',
  projector: 'w-full max-w-[min(88vw,78dvh,640px)] landscape:max-w-[min(68dvh,560px)]',
} as const

function buildRenderItems(
  phase: 'scrambled' | 'revealed',
  scrambledLayout: ProjectedScrambleLayout,
  answerLayout?: ProjectedScrambleLayout,
): {
  items: ProjectedPlacedLetter[]
  originById: Map<string, ProjectedPlacedLetter>
  canvasSize: number
} {
  const originById = new Map<string, ProjectedPlacedLetter>()
  for (const item of scrambledLayout.items) {
    originById.set(item.id, item)
  }
  if (phase === 'revealed' && answerLayout && answerLayout.items.length > 0) {
    return {
      items: answerLayout.items,
      originById,
      canvasSize: answerLayout.canvasSize,
    }
  }
  return {
    items: scrambledLayout.items,
    originById,
    canvasSize: scrambledLayout.canvasSize,
  }
}

export function EnglishScrambleStage({
  state,
  variant = 'host',
}: EnglishScrambleStageProps) {
  const prefersReducedMotion = useReducedMotion()

  if (state.phase === 'standby') {
    return (
      <StageFrame
        variant={variant}
        role="region"
        ariaLabel="瞎拼英文投影待機畫面"
        className="mx-auto"
        dataAttributes={{ 'data-phase': 'standby' }}
      >
        <ReadyCover
          title="瞎拼英文"
          subtitle="準備好重組字母了嗎？"
          size={variant}
        />
      </StageFrame>
    )
  }

  const isRevealed = state.phase === 'revealed'
  const shouldReduceMotion =
    state.motionPreference === 'full'
      ? false
      : state.motionPreference === 'reduced'
        ? true
        : prefersReducedMotion === true
  const { items, originById, canvasSize } = buildRenderItems(
    state.phase,
    state.layout,
    state.answerLayout,
  )

  const hasWordHint =
    state.showWordLengths && state.wordLengths && state.wordLengths.length > 0
  const hasFirstLetterOnly =
    !hasWordHint &&
    state.showFirstLetter &&
    state.firstLetters &&
    state.firstLetters.length > 0
  const hasTextHint =
    state.showHintText && Boolean(state.hintText && state.hintText.trim())

  return (
    <section
      aria-label="瞎拼英文舞台"
      data-phase={state.phase}
      data-layout={state.layoutMode}
      data-motion-mode={shouldReduceMotion ? 'reduced' : 'full'}
      className={`mx-auto flex flex-col items-center gap-4 ${MAX_DISPLAY_WIDTH_CLASS[variant]}`}
    >
      <div
        className="relative aspect-square w-full overflow-hidden rounded-3xl border-[10px] shadow-md"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameOuter,
          boxShadow: `inset 0 0 0 3px ${PAPER_THEME.frameInnerGold}`,
        }}
      >
        {/* Subtle inner dashed corner border for warm paper feel */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-2xl border border-dashed opacity-45"
          style={{ borderColor: PAPER_THEME.frameInnerGold }}
        />

        {items.map((item) => {
          const origin = originById.get(item.id)
          const leftPct = (item.x / canvasSize) * 100
          const topPct = (item.y / canvasSize) * 100
          const widthPct = (item.width / canvasSize) * 100
          const heightPct = (item.height / canvasSize) * 100
          const fontCqw = (item.fontSize / canvasSize) * 100

          const initialDeltaX =
            isRevealed && origin && !shouldReduceMotion
              ? `${((origin.x - item.x) / item.width) * 100}%`
              : 0
          const initialDeltaY =
            isRevealed && origin && !shouldReduceMotion
              ? `${((origin.y - item.y) / item.height) * 100}%`
              : 0
          const initialRotate =
            isRevealed && origin && !shouldReduceMotion ? origin.rotation : item.rotation

          return (
            <motion.div
              key={`${item.id}-${isRevealed ? `rev-${state.revealRunId}` : 'scr'}`}
              data-testid="scramble-letter-card"
              data-char={item.displayChar}
              className="absolute flex items-center justify-center rounded-xl border-2 shadow-sm select-none"
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                width: `${widthPct}%`,
                height: `${heightPct}%`,
                marginLeft: `-${widthPct / 2}%`,
                marginTop: `-${heightPct / 2}%`,
                backgroundColor: isRevealed
                  ? '#FFFDF7'
                  : PAPER_THEME.pageBackground,
                borderColor: isRevealed
                  ? PAPER_THEME.frameOuter
                  : PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.inkDefault,
                fontFamily: PAPER_THEME.fontFamily,
                fontSize: `${Math.max(12, item.fontSize * 0.62)}px`,
              }}
              initial={
                isRevealed
                  ? shouldReduceMotion
                    ? { opacity: 0, x: 0, y: 0, rotate: 0 }
                    : {
                        opacity: 0.9,
                        x: initialDeltaX,
                        y: initialDeltaY,
                        rotate: initialRotate,
                        scale: 0.96,
                      }
                  : {
                      opacity: 1,
                      x: 0,
                      y: 0,
                      rotate: item.rotation,
                      scale: 1,
                    }
              }
              animate={{
                opacity: 1,
                x: 0,
                y: 0,
                rotate: isRevealed ? 0 : item.rotation,
                scale: 1,
              }}
              transition={
                shouldReduceMotion
                  ? { duration: 0.25, ease: 'easeOut' }
                  : isRevealed
                    ? {
                        type: 'spring',
                        stiffness: 180,
                        damping: 22,
                        mass: 0.8,
                      }
                    : { duration: 0.28, ease: 'easeOut' }
              }
            >
              <span
                className="leading-none font-normal"
                style={{
                  fontSize: `clamp(1.1rem, ${Math.max(3.2, fontCqw * 0.72)}vw, ${
                    variant === 'projector' ? '4.2rem' : '2.8rem'
                  })`,
                }}
              >
                {item.displayChar}
              </span>
            </motion.div>
          )
        })}

        {isRevealed && state.answer && (
          <div
            data-testid="scramble-revealed-answer"
            className="absolute right-0 bottom-3 left-0 flex justify-center px-3"
          >
            <span
              className="rounded-full border px-4 py-1 text-sm tracking-widest shadow-sm sm:text-base"
              style={{
                backgroundColor: PAPER_THEME.frameOuter,
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.canvasBackground,
              }}
            >
              解答：{state.answer}
            </span>
          </div>
        )}
      </div>

      {/* Progressive hints area */}
      {(hasWordHint ||
        hasFirstLetterOnly ||
        hasTextHint ||
        (isRevealed && Boolean(state.meaning))) && (
        <div
          aria-label="解題提示區"
          className="flex w-full flex-col items-center gap-2 rounded-2xl border p-4 text-center shadow-sm"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
          }}
        >
          {hasWordHint && state.wordLengths && (
            <div
              data-testid="hint-word-lengths"
              aria-label={`字數提示：${state.wordLengths.join('、')}`}
              className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2"
            >
              {state.wordLengths.map((len, wIdx) => {
                const revealedWord =
                  isRevealed && state.answer
                    ? state.answer.trim().split(/\s+/)[wIdx]
                    : undefined
                const firstChar =
                  state.showFirstLetter && state.firstLetters
                    ? state.firstLetters[wIdx]
                    : undefined
                return (
                  <div
                    key={`word-${wIdx}`}
                    className="inline-flex items-end gap-1.5"
                  >
                    {Array.from({ length: len }).map((_, cIdx) => {
                      const revealedChar = revealedWord?.[cIdx]
                      const displayChar =
                        revealedChar ??
                        (cIdx === 0 && firstChar ? firstChar : '')
                      return (
                        <span
                          key={`slot-${wIdx}-${cIdx}`}
                          data-testid={
                            cIdx === 0 && firstChar
                              ? 'hint-first-letter-slot'
                              : 'hint-underline-slot'
                          }
                          className="inline-flex h-8 w-6 items-end justify-center border-b-2 text-lg leading-tight font-normal"
                          style={{
                            borderColor: PAPER_THEME.frameOuter,
                            color: PAPER_THEME.inkDefault,
                          }}
                        >
                          {displayChar}
                        </span>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          )}

          {hasFirstLetterOnly && state.firstLetters && (
            <div
              data-testid="hint-first-letters"
              className="flex flex-wrap items-center justify-center gap-2 text-sm tracking-wider sm:text-base"
              style={{ color: PAPER_THEME.inkDefault }}
            >
              <span style={{ color: PAPER_THEME.inkMuted }}>首字母：</span>
              {state.firstLetters.map((letter, idx) => (
                <span
                  key={`first-${idx}`}
                  data-testid="hint-first-letter-badge"
                  className="inline-flex min-w-7 items-center justify-center rounded-lg border px-2 py-0.5 text-base font-normal"
                  style={{
                    backgroundColor: PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                  }}
                >
                  {letter}
                </span>
              ))}
            </div>
          )}

          {isRevealed && state.meaning && (
            <p
              data-testid="revealed-meaning"
              className="rounded-full border px-4 py-1 text-base tracking-widest sm:text-lg"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.frameOuter,
              }}
            >
              {state.meaning}
            </p>
          )}

          {hasTextHint && state.hintText && (
            <p
              data-testid="hint-text"
              className="text-sm tracking-wide sm:text-base"
              style={{ color: PAPER_THEME.inkDefault }}
            >
              <span style={{ color: PAPER_THEME.inkMuted }}>提示：</span>
              {state.hintText}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
