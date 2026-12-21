import { ReadyCover } from '../../../platform/ReadyCover'
import { StageFrame } from '../../../platform/StageFrame'
import { PAPER_THEME } from '../../../platform/theme'
import type {
  FlashMathOperator,
  FlashMathProjectorState,
  FlashMathStep,
} from '../types'

const OPERATOR_COLORS: Record<FlashMathOperator, string> = {
  start: PAPER_THEME.inkDefault,
  '+': '#2F855A',
  '-': '#C53030',
  '×': '#2B6CB0',
  '÷': '#DD6B20',
  '²': '#805AD5',
  '√': '#805AD5',
}

export interface EquationChipsProps {
  steps: readonly FlashMathStep[]
  finalResult: number
  showRunningTotals?: boolean
  size?: 'xs' | 'sm' | 'md' | 'lg'
  testId?: string
}

export function EquationChips({
  steps,
  finalResult,
  showRunningTotals = false,
  size = 'md',
  testId,
}: EquationChipsProps) {
  const chipTextClass =
    size === 'lg'
      ? 'px-3 py-1 text-lg sm:px-3.5 sm:py-1.5 sm:text-xl'
      : size === 'xs'
        ? 'px-1.5 py-0.5 text-xs sm:px-2 sm:text-sm'
        : size === 'sm'
          ? 'px-2 py-0.5 text-sm'
          : 'px-2.5 py-0.5 text-sm sm:px-3 sm:py-1 sm:text-base'
  const arrowClass =
    size === 'lg'
      ? 'text-xl sm:text-2xl'
      : size === 'xs'
        ? 'text-xs sm:text-sm'
        : 'text-sm sm:text-base'
  const gapClass =
    size === 'xs'
      ? 'gap-x-1 gap-y-1.5'
      : size === 'sm'
        ? 'gap-x-1.5 gap-y-1.5'
        : 'gap-x-1.5 gap-y-2'

  return (
    <div
      data-testid={testId}
      className={`flex flex-wrap items-start justify-center ${gapClass}`}
    >
      {steps.map((step, idx) => {
        const color = OPERATOR_COLORS[step.operator]
        return (
          <div key={step.index} className="inline-flex items-start gap-1">
            <div className="flex flex-col items-center gap-0.5">
              <span
                className={`inline-flex items-center justify-center rounded-lg border font-normal tracking-wide tabular-nums ${chipTextClass}`}
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: `${color}55`,
                  color,
                }}
              >
                {step.displayText}
              </span>
              {showRunningTotals && idx > 0 && (
                <span
                  data-testid="running-total"
                  className={`${size === 'xs' ? 'text-[10px]' : 'text-xs'} leading-none tabular-nums`}
                  style={{ color: PAPER_THEME.inkMuted }}
                >
                  = {step.resultAfter}
                </span>
              )}
            </div>
            {idx < steps.length - 1 && (
              <span
                aria-hidden="true"
                className={`mt-1 leading-none select-none ${arrowClass}`}
                style={{ color: PAPER_THEME.frameInnerGold }}
              >
                →
              </span>
            )}
          </div>
        )
      })}
      <span
        aria-hidden="true"
        className={`mt-1 leading-none select-none ${arrowClass}`}
        style={{ color: PAPER_THEME.inkMuted }}
      >
        =
      </span>
      <span
        className={`inline-flex items-center justify-center rounded-lg font-normal tracking-wide tabular-nums ${
          size === 'lg'
            ? 'px-3 py-1 text-lg sm:px-4 sm:py-1.5 sm:text-xl'
            : size === 'xs'
              ? 'px-2 py-0.5 text-xs sm:text-sm'
              : 'px-2.5 py-0.5 text-sm sm:px-3 sm:py-1 sm:text-base'
        }`}
        style={{
          backgroundColor: PAPER_THEME.frameOuter,
          color: PAPER_THEME.canvasBackground,
        }}
      >
        {finalResult}
      </span>
    </div>
  )
}

export interface FlashMathStageProps {
  state: FlashMathProjectorState
  variant?: 'host' | 'projector'
}

export function FlashMathStage({
  state,
  variant = 'host',
}: FlashMathStageProps) {
  const isProjector = variant === 'projector'
  const cardWidthClass = isProjector
    ? 'aspect-square shrink-0 overflow-hidden max-w-[min(88vw,78dvh,640px)] landscape:max-w-[min(68dvh,560px)]'
    : 'aspect-square shrink-0 overflow-hidden max-w-[min(92vw,560px)]'

  if (state.phase === 'standby') {
    return (
      <StageFrame
        variant={variant}
        role="region"
        ariaLabel={isProjector ? '算什麼東西投影待機畫面' : '閃卡心算舞台'}
        dataAttributes={{ 'data-phase': 'standby' }}
      >
        <ReadyCover
          title="算什麼東西"
          subtitle="準備開始，請專注螢幕"
          size={variant}
        />
      </StageFrame>
    )
  }

  if (state.phase === 'countdown') {
    // Intentionally NO white card frame so countdown is unmistakable from real math cards
    return (
      <div
        role="region"
        aria-label="準備倒數"
        data-phase="countdown"
        className={`flex w-full ${cardWidthClass} flex-col items-center justify-center gap-6 px-8 py-12 text-center select-none`}
      >
        <p
          className={
            isProjector
              ? 'text-2xl tracking-[0.28em] sm:text-3xl'
              : 'text-lg tracking-[0.25em] sm:text-xl'
          }
          style={{ color: PAPER_THEME.inkMuted }}
        >
          準備開始…
        </p>
        <div
          key={`countdown-${state.countdownValue}`}
          data-testid="countdown-ring"
          className={`flash-math-countdown-enter flex items-center justify-center rounded-full border-4 ${
            isProjector ? 'h-48 w-48 sm:h-60 sm:w-60' : 'h-36 w-36 sm:h-44 sm:w-44'
          }`}
          style={{
            borderColor: PAPER_THEME.frameInnerGold,
            color: PAPER_THEME.frameOuter,
          }}
        >
          <span
            className={
              isProjector
                ? 'text-7xl font-normal sm:text-9xl'
                : 'text-6xl font-normal sm:text-7xl'
            }
          >
            {state.countdownValue}
          </span>
        </div>
      </div>
    )
  }

  if (state.phase === 'playing') {
    const { currentStep, currentStepIndex, stepCount, playRunId } = state
    const displayColor = OPERATOR_COLORS[currentStep.operator]

    return (
      <div
        role="region"
        aria-label="閃卡心算舞台"
        data-phase="playing"
        className={`flex w-full ${cardWidthClass} flex-col items-center justify-between rounded-2xl border-2 px-6 py-8 shadow-md select-none sm:px-10`}
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
        }}
      >
        <div
          className="flex flex-wrap items-center justify-center gap-2"
          aria-label={`第 ${currentStepIndex + 1} 張，共 ${stepCount} 張`}
          data-testid="step-progress-dots"
        >
          {Array.from({ length: stepCount }, (_, idx) => {
            const isFilled = idx <= currentStepIndex
            const isCurrent = idx === currentStepIndex
            return (
              <span
                key={idx}
                aria-hidden="true"
                data-filled={isFilled ? 'true' : 'false'}
                className={`rounded-full transition-all duration-150 ${
                  isCurrent ? 'h-3.5 w-3.5' : 'h-2.5 w-2.5'
                }`}
                style={{
                  backgroundColor: isFilled
                    ? PAPER_THEME.frameOuter
                    : 'transparent',
                  border: `2px solid ${
                    isFilled
                      ? PAPER_THEME.frameOuter
                      : PAPER_THEME.frameInnerGold
                  }`,
                }}
              />
            )
          })}
        </div>

        <div className="flex flex-1 items-center justify-center py-4">
          <span
            key={`${playRunId}-${currentStepIndex}`}
            data-testid="flash-math-card-value"
            data-operator={currentStep.operator}
            className={`flash-math-card-enter leading-none font-normal tracking-wide ${
              isProjector
                ? 'text-[clamp(5.5rem,18vw,13rem)]'
                : 'text-[clamp(4.2rem,12vw,8rem)]'
            }`}
            style={{ color: displayColor }}
          >
            {currentStep.displayText}
          </span>
        </div>

        <p
          className="text-sm tracking-widest"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          {currentStepIndex + 1} / {stepCount}
        </p>
      </div>
    )
  }

  if (state.phase === 'question') {
    const isSum = state.questionType === 'sum'
    return (
      <div
        role="region"
        aria-label="閃卡心算舞台"
        data-phase="question"
        className={`flex w-full ${cardWidthClass} flex-col items-center justify-center gap-6 rounded-2xl border-2 px-8 py-12 text-center shadow-md select-none`}
        style={{
          backgroundColor: PAPER_THEME.frameOuter,
          borderColor: PAPER_THEME.frameInnerGold,
          color: PAPER_THEME.canvasBackground,
        }}
      >
        <span
          className="rounded-full border px-4 py-1 text-xs tracking-[0.22em] sm:text-sm"
          style={{
            borderColor: PAPER_THEME.frameInnerGold,
            color: PAPER_THEME.frameInnerGold,
          }}
        >
          搶答時間
        </span>
        <p
          data-testid="flash-math-question-prompt"
          className={`flash-math-card-enter leading-relaxed font-normal ${
            isSum
              ? isProjector
                ? 'text-[clamp(5rem,16vw,11rem)] tracking-widest'
                : 'text-[clamp(4rem,11vw,7rem)] tracking-widest'
              : isProjector
                ? 'text-4xl tracking-wider sm:text-6xl'
                : 'text-2xl tracking-wider sm:text-4xl'
          }`}
        >
          {state.promptText}
        </p>
      </div>
    )
  }

  // phase === 'revealed'
  const stepCount = state.steps.length
  const chipSize: 'xs' | 'sm' | 'md' =
    stepCount >= 10 ? 'xs' : stepCount >= 6 ? 'sm' : 'md'
  const answerSizeClass =
    stepCount >= 10
      ? 'text-[clamp(2rem,7dvh,3.5rem)]'
      : stepCount >= 6
        ? 'text-[clamp(2.5rem,8.5dvh,4.25rem)]'
        : 'text-[clamp(3rem,10dvh,5rem)]'

  return (
    <div
      role="region"
      aria-label="閃卡心算舞台"
      data-phase="revealed"
      className={`flex w-full ${cardWidthClass} flex-col items-center justify-center rounded-2xl border-2 text-center shadow-md select-none ${
        stepCount >= 10
          ? 'gap-2 px-3.5 py-3.5 sm:gap-2.5 sm:px-5 sm:py-4'
          : 'gap-3 px-4 py-4 sm:gap-3.5 sm:px-6 sm:py-5'
      }`}
      style={{
        backgroundColor: PAPER_THEME.canvasBackground,
        borderColor: PAPER_THEME.frameInnerGold,
        color: PAPER_THEME.inkDefault,
      }}
    >
      <span
        className="shrink-0 text-xs tracking-[0.24em] sm:text-sm"
        style={{ color: PAPER_THEME.inkMuted }}
      >
        {state.promptText}
      </span>
      <div
        data-testid="flash-math-answer"
        className={`flash-math-card-enter shrink-0 leading-none font-normal ${answerSizeClass}`}
        style={{ color: PAPER_THEME.frameOuter }}
      >
        {state.answerText}
      </div>
      <div
        className="h-0.5 w-20 shrink-0 sm:w-24"
        style={{ backgroundColor: PAPER_THEME.frameInnerGold }}
        aria-hidden="true"
      />
      <div aria-label={state.fullEquation} className="w-full px-0.5">
        <EquationChips
          steps={state.steps}
          finalResult={state.finalResult}
          showRunningTotals
          size={chipSize}
          testId="flash-math-equation"
        />
      </div>
      {state.questionType !== 'sum' && state.explanation && (
        <p
          className="max-w-2xl shrink-0 text-xs tracking-wide sm:text-sm"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          {state.explanation}
        </p>
      )}
    </div>
  )
}
