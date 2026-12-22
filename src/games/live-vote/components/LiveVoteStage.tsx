import { Check, CircleCheck } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { ReadyCover } from '../../../platform/ReadyCover'
import { StageFrame } from '../../../platform/StageFrame'
import { PAPER_THEME } from '../../../platform/theme'
import type { LiveVoteProjectorState } from '../types'
import { VOTE_OPTION_LABELS } from '../voteEngine'

/** Phones only: a square cannot show 4 options under a 2-line question while the clock runs. */
const PHONE_FRAME_CLASS = 'max-sm:portrait:aspect-[3/4] max-sm:portrait:max-h-full'

export interface LiveVoteStageProps {
  state: LiveVoteProjectorState
  variant?: 'host' | 'projector'
  /** Shared viewer nickname from ViewerContext / bottom bar */
  voterName?: string
  selectedOptionIndex?: number | null
  /** Shows this viewer what they earned */
  clientId?: string
  /** 淘汰制: this viewer is out and only watches questions that have an answer */
  isEliminated?: boolean
  onCastVote?: (optionIndex: number) => void
}

export function LiveVoteStage({
  state,
  variant = 'host',
  voterName = '',
  selectedOptionIndex = null,
  clientId,
  isEliminated = false,
  onCastVote,
}: LiveVoteStageProps) {
  const isProjector = variant === 'projector'
  const listRef = useRef<HTMLDivElement>(null)

  // On phones the list can be taller than the square stage: bring the answer into view.
  // scrollTop instead of scrollIntoView, which would also move the page.
  useEffect(() => {
    const list = listRef.current
    const answer = list?.querySelector<HTMLElement>('[data-correct="true"]')
    if (!list || !answer) return
    list.scrollTop = answer.offsetTop - (list.clientHeight - answer.offsetHeight) / 2
  }, [state])

  if (state.mode === 'standby') {
    return (
      <StageFrame
        variant={variant}
        className={isProjector ? PHONE_FRAME_CLASS : ''}
        role="region"
        ariaLabel={isProjector ? '選我正解投影待機畫面' : '選我正解舞台'}
        dataAttributes={{ 'data-phase': 'standby' }}
      >
        <ReadyCover
          title="選我正解"
          subtitle="主持人設定題目後開放投票"
          size={variant}
        />
      </StageFrame>
    )
  }

  const isRevealed = state.mode === 'revealed'
  const hasAnswer = isRevealed ? state.correctIndices.length > 0 : state.hasAnswer
  const isWatching = isEliminated && hasAnswer
  const remainingSeconds = state.mode === 'voting' ? state.remainingSeconds : undefined
  const isTimeUp = remainingSeconds === 0
  const canInteract =
    state.mode === 'voting' && Boolean(onCastVote) && !isWatching && !isTimeUp
  const ruleLabel = [
    state.eliminatedIds ? '淘汰制' : '問答題',
    ...(state.points && state.points > 1 ? [`${state.points} 分`] : []),
    ...(state.speedBonus ? ['搶快'] : []),
  ].join('・')
  const awards = isRevealed ? (state.awards ?? []) : []
  const fastest = awards.filter((a) => a.bonus > 0)
  const earned = awards.find((a) => a.clientId === clientId)?.points ?? 0
  const pickedCorrect =
    isRevealed &&
    selectedOptionIndex !== null &&
    state.correctIndices.includes(selectedOptionIndex)
  // The host's record wins: this phone may have reloaded, or its answer arrived too late
  const isCorrect =
    isRevealed && state.correctIds && clientId
      ? state.correctIds.includes(clientId)
      : pickedCorrect
  const isUncounted =
    isRevealed &&
    selectedOptionIndex !== null &&
    Boolean(state.votedIds && clientId && !state.votedIds.includes(clientId))
  // Counted but not correct despite a correct pick: a last-second change arrived too late
  const isTooLate = isUncounted || (pickedCorrect && !isCorrect)
  const elimination = isRevealed ? state.elimination : undefined
  const hasVoterName = voterName.trim().length > 0
  const optionCount = state.options.length

  const getFooterText = (): string => {
    if (isTooLate) {
      return isWatching ? '答案太晚送達，未計入，你已被淘汰' : '答案太晚送達，未計入'
    }
    if (isWatching) return '你已被淘汰，請繼續觀戰'
    if (isRevealed) {
      if (isCorrect) {
        const praise = elimination ? '答對了，晉級！' : '答對了！'
        return earned > 0 ? `${praise}+${earned} 分` : praise
      }
      if (state.totalVotes === 0) return '本輪尚無人投票'
      if (hasAnswer && selectedOptionIndex !== null) return '答錯了，下一題加油'
      return state.votersByOption ? '投票結果與名單已公開' : '投票結果已揭曉（匿名）'
    }
    const picked =
      selectedOptionIndex !== null ? VOTE_OPTION_LABELS[selectedOptionIndex] : null
    if (isTimeUp) {
      return picked ? `已選擇選項 ${picked}，等待主持人揭曉` : '作答已截止，等待主持人揭曉'
    }
    if (!canInteract) return '觀眾請於手機輸入暱稱並點擊選項投票'
    if (!hasVoterName) return '請先在下方輸入暱稱即可點擊投票'
    return picked ? `已選擇選項 ${picked}（截止前可點擊改選）` : '點擊上方選項投票'
  }

  return (
    <StageFrame
      variant={variant}
      className={isProjector ? PHONE_FRAME_CLASS : ''}
      role="region"
      ariaLabel={isProjector ? '選我正解投影舞台' : '選我正解舞台'}
      dataAttributes={{ 'data-phase': state.mode, 'data-round-id': state.roundId }}
    >
      <div className="flex h-full w-full flex-col justify-between gap-2 p-4 select-none sm:gap-2.5 sm:p-5">
        {/* Top bar: type pill + vote count */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="inline-flex items-center rounded-full border px-3 py-0.5 text-xs tracking-wider sm:text-sm"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          >
            {hasAnswer ? ruleLabel : '投票'}
          </span>
          {remainingSeconds !== undefined && (
            <span
              data-testid="live-vote-countdown"
              className="text-lg font-semibold tabular-nums sm:text-2xl"
              style={{
                color: remainingSeconds <= 5 ? PAPER_THEME.danger : PAPER_THEME.frameOuter,
              }}
            >
              {isTimeUp ? '時間到' : `${remainingSeconds} 秒`}
            </span>
          )}
          <span
            data-testid="live-vote-total"
            className="text-xs tracking-wider tabular-nums sm:text-sm"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            {isRevealed
              ? `總票數 ${state.totalVotes} 票`
              : `${isTimeUp ? '已截止' : '投票中'} · 已收 ${state.totalVotes} 票`}
          </span>
        </div>

        {/* Question title (optional) */}
        {state.question && (
          <h2
            data-testid="live-vote-question"
            className={`text-center font-normal leading-snug tracking-wider ${
              isProjector
                ? 'text-base sm:text-2xl landscape:text-base'
                : 'text-base sm:text-xl'
            }`}
            style={{ color: PAPER_THEME.inkDefault }}
          >
            {state.question}
          </h2>
        )}

        {elimination && (
          <p
            data-testid="quiz-elimination"
            className="text-center text-sm font-medium tracking-wider sm:text-base"
            style={{ color: PAPER_THEME.frameOuter }}
          >
            {elimination.winnerName
              ? `最後贏家：${elimination.winnerName}`
              : elimination.allWrong
                ? elimination.aliveCount === 0
                  ? '存活者都已離開，請主持人按「全部復活」'
                  : `存活者都沒答對，這題不淘汰（剩 ${elimination.aliveCount} 人）`
                : `淘汰 ${elimination.outIds.length} 人，剩 ${elimination.aliveCount} 人`}
          </p>
        )}

        {/* Options list / voting buttons / reveal bars */}
        {fastest.length > 0 && (
          <p
            data-testid="quiz-fastest"
            className="text-center text-xs tracking-wider sm:text-sm"
            style={{ color: PAPER_THEME.inkDefault }}
          >
            搶快：{fastest.map((a) => `${a.name} +${a.bonus}`).join('、')}
          </p>
        )}

        {/* my-auto centers short lists; long ones scroll instead of squeezing the rows */}
        <div ref={listRef} className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div
            className={`my-auto flex flex-col ${
              optionCount >= 4 ? 'gap-1.5' : 'gap-2 sm:gap-2.5'
            }`}
          >
            {state.options.map((label, idx) => {
              const letter = VOTE_OPTION_LABELS[idx] ?? String(idx + 1)
              const isSelected = selectedOptionIndex === idx

              if (isRevealed) {
                const count = state.counts[idx] ?? 0
                const pct = state.percentages[idx] ?? 0
                const isAnswer = state.correctIndices.includes(idx)
                const voters = state.votersByOption?.[idx]
                return (
                  <div
                    key={`${letter}-${idx}`}
                    data-testid={`vote-result-${idx}`}
                    data-correct={isAnswer ? 'true' : 'false'}
                    className="relative overflow-hidden rounded-xl border px-3 py-2 sm:px-4 sm:py-2.5"
                    style={{
                      backgroundColor: PAPER_THEME.pageBackground,
                      borderColor: isAnswer
                        ? PAPER_THEME.frameOuter
                        : PAPER_THEME.frameInnerGold,
                    }}
                  >
                    {/* Percentage bar fill */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 transition-all duration-500"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: isAnswer
                          ? 'rgba(47, 59, 82, 0.18)'
                          : 'rgba(214, 194, 143, 0.25)',
                      }}
                    />
                    <div className="relative flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2 text-sm sm:text-base">
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-semibold"
                            style={{
                              backgroundColor: isAnswer
                                ? PAPER_THEME.frameOuter
                                : PAPER_THEME.canvasBackground,
                              color: isAnswer
                                ? PAPER_THEME.canvasBackground
                                : PAPER_THEME.inkDefault,
                            }}
                          >
                            {letter}
                          </span>
                          <span className="truncate tracking-wider">{label}</span>
                          {isAnswer && (
                            <CircleCheck
                              className="h-4 w-4 shrink-0"
                              style={{ color: '#2F6B3A' }}
                              aria-label="正解"
                            />
                          )}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums sm:text-sm">
                          {count} 票 ({pct}%)
                        </span>
                      </div>

                      {voters && voters.length > 0 && (
                        <div
                          data-testid={`vote-voters-${idx}`}
                          className="flex flex-wrap gap-1 pl-8"
                        >
                          {voters.map((name, vIdx) => (
                            <span
                              key={`${name}-${vIdx}`}
                              className="rounded-md px-1.5 py-0.5 text-[11px] leading-tight tracking-wide"
                              style={{
                                backgroundColor: PAPER_THEME.canvasBackground,
                                color: PAPER_THEME.inkMuted,
                              }}
                            >
                              {name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )
              }

              if (canInteract) {
                return (
                  <button
                    key={`${letter}-${idx}`}
                    type="button"
                    data-testid={`vote-option-btn-${idx}`}
                    aria-pressed={isSelected}
                    disabled={!hasVoterName}
                    onClick={() => onCastVote?.(idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-sm tracking-wider shadow-sm transition hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 sm:px-4 sm:py-2.5 sm:text-base"
                    style={{
                      backgroundColor: isSelected
                        ? PAPER_THEME.frameOuter
                        : PAPER_THEME.pageBackground,
                      borderColor: PAPER_THEME.frameInnerGold,
                      color: isSelected
                        ? PAPER_THEME.canvasBackground
                        : PAPER_THEME.inkDefault,
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold"
                        style={{
                          backgroundColor: isSelected
                            ? PAPER_THEME.canvasBackground
                            : PAPER_THEME.frameOuter,
                          color: isSelected
                            ? PAPER_THEME.frameOuter
                            : PAPER_THEME.canvasBackground,
                        }}
                      >
                        {letter}
                      </span>
                      <span className="truncate">{label}</span>
                    </span>
                    {isSelected && (
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                )
              }

              return (
                <div
                  key={`${letter}-${idx}`}
                  className="flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm tracking-wider sm:px-4 sm:py-3 sm:text-base"
                  style={{
                    backgroundColor: PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: PAPER_THEME.inkDefault,
                  }}
                >
                  <span
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold"
                    style={{
                      backgroundColor: PAPER_THEME.frameOuter,
                      color: PAPER_THEME.canvasBackground,
                    }}
                  >
                    {letter}
                  </span>
                  <span className="truncate">{label}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Footer hint */}
        <p
          className="text-center text-xs tracking-wider"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          {getFooterText()}
        </p>
      </div>
    </StageFrame>
  )
}
