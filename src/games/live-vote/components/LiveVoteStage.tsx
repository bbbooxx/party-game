import { Check, Trophy } from 'lucide-react'
import { ReadyCover } from '../../../platform/ReadyCover'
import { StageFrame } from '../../../platform/StageFrame'
import { PAPER_THEME } from '../../../platform/theme'
import type { LiveVoteProjectorState } from '../types'
import { VOTE_OPTION_LABELS, VOTE_RULE_LABELS } from '../voteEngine'

export interface LiveVoteStageProps {
  state: LiveVoteProjectorState
  variant?: 'host' | 'projector'
  /** Provided on viewer/projector devices so audience can cast or change their vote */
  voterName?: string
  onVoterNameChange?: (name: string) => void
  selectedOptionIndex?: number | null
  onCastVote?: (optionIndex: number) => void
}

export function LiveVoteStage({
  state,
  variant = 'host',
  voterName = '',
  onVoterNameChange,
  selectedOptionIndex = null,
  onCastVote,
}: LiveVoteStageProps) {
  const isProjector = variant === 'projector'

  if (state.mode === 'standby') {
    return (
      <StageFrame
        variant={variant}
        role="region"
        ariaLabel={isProjector ? '現場投票投影待機畫面' : '現場投票舞台'}
        dataAttributes={{ 'data-phase': 'standby' }}
      >
        <ReadyCover
          title="現場投票"
          subtitle="主持人設定題目後開放投票"
          size={variant}
        />
      </StageFrame>
    )
  }

  const ruleLabel = VOTE_RULE_LABELS[state.rule]
  const isRevealed = state.mode === 'revealed'
  const canInteract = state.mode === 'voting' && Boolean(onCastVote)
  const hasVoterName = voterName.trim().length > 0
  const optionCount = state.options.length

  return (
    <StageFrame
      variant={variant}
      role="region"
      ariaLabel={isProjector ? '現場投票投影舞台' : '現場投票舞台'}
      dataAttributes={{ 'data-phase': state.mode, 'data-round-id': state.roundId }}
    >
      <div className="flex h-full w-full flex-col justify-between gap-2 p-4 select-none sm:gap-2.5 sm:p-5">
        {/* Top bar: rule pill + vote count */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="inline-flex items-center rounded-full border px-3 py-0.5 text-xs tracking-wider sm:text-sm"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          >
            {ruleLabel}
          </span>
          <span
            data-testid="live-vote-total"
            className="text-xs tracking-wider tabular-nums sm:text-sm"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            {isRevealed
              ? `總票數 ${state.totalVotes} 票`
              : `投票中 · 已收 ${state.totalVotes} 票`}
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

        {/* Viewer required nickname input during voting */}
        {canInteract && onVoterNameChange && (
          <div className="flex items-center gap-2">
            <input
              type="text"
              aria-label="投票暱稱"
              value={voterName}
              onChange={(e) => onVoterNameChange(e.target.value)}
              placeholder="請先輸入你的暱稱才能投票"
              maxLength={16}
              className="w-full rounded-xl border px-3 py-1.5 text-sm outline-none"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: hasVoterName
                  ? PAPER_THEME.frameInnerGold
                  : '#C87556',
                color: PAPER_THEME.inkDefault,
              }}
            />
          </div>
        )}

        {/* Options list / voting buttons / reveal bars */}
        <div
          className={`flex min-h-0 flex-1 flex-col justify-center overflow-y-auto ${
            optionCount >= 4 ? 'gap-1.5' : 'gap-2 sm:gap-2.5'
          }`}
        >
          {state.options.map((label, idx) => {
            const letter = VOTE_OPTION_LABELS[idx] ?? String(idx + 1)
            const isSelected = selectedOptionIndex === idx

            if (isRevealed) {
              const count = state.counts[idx] ?? 0
              const pct = state.percentages[idx] ?? 0
              const isWinner = state.winnerIndices.includes(idx)
              const voters = state.votersByOption?.[idx]
              return (
                <div
                  key={`${letter}-${idx}`}
                  data-testid={`vote-result-${idx}`}
                  data-winner={isWinner ? 'true' : 'false'}
                  className="relative overflow-hidden rounded-xl border px-3 py-2 sm:px-4 sm:py-2.5"
                  style={{
                    backgroundColor: PAPER_THEME.pageBackground,
                    borderColor: isWinner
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
                      backgroundColor: isWinner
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
                            backgroundColor: isWinner
                              ? PAPER_THEME.frameOuter
                              : PAPER_THEME.canvasBackground,
                            color: isWinner
                              ? PAPER_THEME.canvasBackground
                              : PAPER_THEME.inkDefault,
                          }}
                        >
                          {letter}
                        </span>
                        <span className="truncate tracking-wider">{label}</span>
                        {isWinner && (
                          <Trophy
                            className="h-4 w-4 shrink-0"
                            style={{ color: '#B45309' }}
                            aria-label="勝出"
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

        {/* Footer hint */}
        <p
          className="text-center text-xs tracking-wider"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          {isRevealed
            ? state.totalVotes === 0
              ? '本輪尚無人投票'
              : state.votersByOption
                ? '投票結果與名單已公開'
                : '投票結果已揭曉（匿名）'
            : canInteract
              ? !hasVoterName
                ? '請先輸入暱稱即可點擊投票'
                : selectedOptionIndex !== null
                  ? `已選擇選項 ${VOTE_OPTION_LABELS[selectedOptionIndex]}（截止前可點擊改選）`
                  : '點擊上方選項投票'
              : '觀眾請於手機輸入暱稱並點擊選項投票'}
        </p>
      </div>
    </StageFrame>
  )
}
