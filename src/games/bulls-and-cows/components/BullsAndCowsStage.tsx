import { Clock, Trophy } from 'lucide-react'
import { ReadyCover } from '../../../platform/ReadyCover'
import { StageFrame } from '../../../platform/StageFrame'
import { PAPER_THEME } from '../../../platform/theme'
import { isBetterHint } from '../engine'
import { PLAY_MODE_LABELS, type BullsAndCowsProjectorState } from '../types'

export interface BullsAndCowsStageProps {
  state: BullsAndCowsProjectorState
  variant?: 'host' | 'projector'
  /** Projector has no host state yet, so the mode is unknown */
  awaitingHost?: boolean
}

export function BullsAndCowsStage({
  state,
  variant = 'host',
  awaitingHost = false,
}: BullsAndCowsStageProps) {
  const isProjector = variant === 'projector'
  const latestGuess =
    state.guesses.length > 0 ? state.guesses[state.guesses.length - 1] : null
  const isTimeUp = state.remainingSeconds === 0

  return (
    <StageFrame
      variant={variant}
      role="region"
      ariaLabel={isProjector ? '1A2B 投影舞台' : '1A2B 遊戲舞台'}
    >
      {state.phase === 'standby' ? (
        <ReadyCover
          title="1A2B"
          subtitle={
            awaitingHost
              ? '準備中，請稍候'
              : `${PLAY_MODE_LABELS[state.playMode]}・猜出 ${state.digitLength} 位不重複數字！`
          }
          size={variant}
        />
      ) : (
        <div className="flex h-full w-full flex-col gap-2.5 overflow-y-auto p-3 sm:p-4">
          {/* Header status bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <span
                className="rounded-full border px-2.5 py-0.5 tabular-nums"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkMuted,
                }}
              >
                {state.digitLength} 位數 ·{' '}
                {PLAY_MODE_LABELS[state.playMode]}
              </span>
              {state.maxAttempts > 0 && state.playMode === 'relay' && (
                <span
                  className="rounded-full border px-2.5 py-0.5 tabular-nums"
                  style={{
                    backgroundColor: PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: PAPER_THEME.inkMuted,
                  }}
                >
                  {state.guesses.length} / {state.maxAttempts} 次
                </span>
              )}
            </div>

            {state.remainingSeconds !== null && state.phase === 'playing' && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold tabular-nums ${
                  state.remainingSeconds <= 5 ? 'animate-pulse' : ''
                }`}
                style={{
                  backgroundColor: isTimeUp
                    ? '#FFF5F0'
                    : PAPER_THEME.pageBackground,
                  borderColor:
                    state.remainingSeconds <= 5
                      ? '#C53030'
                      : PAPER_THEME.frameInnerGold,
                  color:
                    state.remainingSeconds <= 5
                      ? '#C53030'
                      : PAPER_THEME.inkDefault,
                }}
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {isTimeUp ? '時間到！換下一組' : `${state.remainingSeconds}s`}
              </span>
            )}
          </div>

          {/* Revealed answer banner */}
          {state.phase === 'revealed' && state.revealedSecret && (
            <div
              className="flex shrink-0 flex-col items-center gap-1 rounded-2xl border-2 px-4 py-3 text-center"
              style={{
                backgroundColor: '#FAF3E6',
                borderColor: '#B7791F',
              }}
            >
              <div className="flex items-center gap-1.5 text-xs tracking-widest text-[#8C5B12]">
                <Trophy className="h-4 w-4" aria-hidden="true" />
                <span>
                  {state.winnerLabel ? `${state.winnerLabel} 猜中！` : '公布謎底'}
                </span>
              </div>
              <div
                className="font-mono text-3xl font-bold tracking-[0.35em] tabular-nums sm:text-4xl"
                style={{ color: PAPER_THEME.frameOuter }}
              >
                {state.revealedSecret}
              </div>
            </div>
          )}

          {/* Mode A: Relay public guess list */}
          {state.playMode === 'relay' ? (
            <>
              {latestGuess && state.phase === 'playing' && (
                <div
                  className="flex shrink-0 items-center justify-between rounded-2xl border-2 px-4 py-2.5"
                  style={{
                    backgroundColor: PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameOuter,
                  }}
                >
                  <span className="font-mono text-2xl font-bold tracking-[0.25em] tabular-nums sm:text-3xl">
                    {latestGuess.guess}
                  </span>
                  <span
                    className="rounded-xl px-3 py-1 text-lg font-bold tracking-wider text-white tabular-nums sm:text-xl"
                    style={{
                      backgroundColor:
                        latestGuess.hint.a === state.digitLength
                          ? '#2F855A'
                          : PAPER_THEME.frameOuter,
                    }}
                  >
                    {latestGuess.hint.label}
                  </span>
                </div>
              )}

              {state.guesses.length === 0 ? (
                <div className="my-auto flex flex-col items-center gap-1 py-6 text-center">
                  <span
                    className="font-mono text-3xl tracking-[0.3em] opacity-40"
                    style={{ color: PAPER_THEME.inkMuted }}
                  >
                    {'?'.repeat(state.digitLength)}
                  </span>
                  <p
                    className="text-xs tracking-wider"
                    style={{ color: PAPER_THEME.inkMuted }}
                  >
                    等待第一組報出數字…
                  </p>
                </div>
              ) : (
                (() => {
                  const total = state.guesses.length
                  const colCount = total <= 9 ? 1 : total <= 18 ? 2 : 3
                  const rowCount =
                    colCount === 1
                      ? total
                      : colCount === 2
                        ? 9
                        : Math.max(9, Math.ceil(total / 3))
                  const isDense = colCount === 3

                  return (
                    <div
                      className={`grid min-h-0 flex-1 content-start gap-1.5 overflow-y-auto pr-0.5 ${
                        colCount === 1
                          ? 'grid-cols-1'
                          : colCount === 2
                            ? 'grid-flow-col grid-cols-2'
                            : 'grid-flow-col grid-cols-3'
                      }`}
                      style={
                        colCount > 1
                          ? {
                              gridTemplateRows: `repeat(${rowCount}, minmax(0, auto))`,
                            }
                          : undefined
                      }
                    >
                      {state.guesses.map((entry, idx) => (
                        <div
                          key={entry.id}
                          className={`flex items-center justify-between gap-1 rounded-xl border ${
                            isDense
                              ? 'px-1.5 py-1 text-[11px]'
                              : 'px-2.5 py-1.5 text-xs sm:text-sm'
                          }`}
                          style={{
                            backgroundColor: PAPER_THEME.pageBackground,
                            borderColor: PAPER_THEME.frameInnerGold,
                          }}
                        >
                          <div className="flex min-w-0 items-center gap-1">
                            <span
                              className={`inline-flex shrink-0 items-center justify-center rounded-full font-medium tabular-nums ${
                                isDense
                                  ? 'h-4 w-4 text-[9px]'
                                  : 'h-4 w-4 text-[10px] sm:h-5 sm:w-5 sm:text-[11px]'
                              }`}
                              style={{
                                backgroundColor: PAPER_THEME.canvasBackground,
                                color: PAPER_THEME.inkMuted,
                              }}
                            >
                              {idx + 1}
                            </span>
                            <span
                              className={`truncate font-mono font-semibold tabular-nums ${
                                isDense
                                  ? 'text-xs tracking-[0.06em]'
                                  : colCount === 2
                                    ? 'text-sm tracking-[0.12em] sm:text-base'
                                    : 'text-base tracking-[0.2em]'
                              }`}
                            >
                              {entry.guess}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 rounded-lg font-bold tabular-nums ${
                              isDense
                                ? 'px-1 py-0.5 text-[10px]'
                                : 'px-1.5 py-0.5 text-[11px] sm:px-2 sm:text-xs'
                            }`}
                            style={{
                              backgroundColor:
                                entry.hint.a === state.digitLength
                                  ? '#ECF7F1'
                                  : '#EDF0F5',
                              color:
                                entry.hint.a === state.digitLength
                                  ? '#166534'
                                  : PAPER_THEME.frameOuter,
                            }}
                          >
                            {entry.hint.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  )
                })()
              )}
            </>
          ) : (
            /* Mode B: Race live progress bars (fills stage cleanly for 2-5 teams) */
            <div className="flex min-h-0 flex-1 flex-col justify-center gap-2.5 overflow-y-auto py-1">
              {state.raceProgress.length === 0 ? (
                <p
                  className="my-auto text-center text-xs leading-relaxed tracking-wider"
                  style={{ color: PAPER_THEME.inkMuted }}
                >
                  競速模式需開啟「裝置互動」房間並啟用分組。
                  <br />
                  由各組隊長在手機代表送出猜測，這裡會即時顯示各組進度！
                </p>
              ) : (
                [...state.raceProgress]
                  .sort((a, b) => {
                    if (a.solved !== b.solved) return a.solved ? -1 : 1
                    if (a.solved && b.solved) {
                      return (a.rank ?? 99) - (b.rank ?? 99)
                    }
                    if (!a.bestHint && !b.bestHint) return 0
                    if (isBetterHint(a.bestHint!, b.bestHint)) return -1
                    if (isBetterHint(b.bestHint!, a.bestHint)) return 1
                    return 0
                  })
                  .map((team) => {
                    const aCount = team.solved
                      ? state.digitLength
                      : (team.bestHint?.a ?? 0)
                    const bCount = team.solved ? 0 : (team.bestHint?.b ?? 0)
                    const slots = Array.from({ length: state.digitLength })
                    const isCompact = state.raceProgress.length >= 4
                    return (
                      <div
                        key={team.teamId}
                        className={`flex flex-col justify-center gap-2 rounded-2xl border-2 shadow-sm ${
                          isCompact ? 'px-3.5 py-2.5' : 'px-4 py-3.5'
                        }`}
                        style={{
                          backgroundColor: PAPER_THEME.pageBackground,
                          borderColor: team.teamColor,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`rounded-full font-medium text-white ${
                                isCompact
                                  ? 'px-2.5 py-0.5 text-xs'
                                  : 'px-3 py-0.5 text-sm'
                              }`}
                              style={{ backgroundColor: team.teamColor }}
                            >
                              {team.teamLabel}
                            </span>
                            <span
                              className={`tabular-nums ${
                                isCompact ? 'text-xs' : 'text-sm'
                              }`}
                              style={{ color: PAPER_THEME.inkMuted }}
                            >
                              已猜 {team.attempts}
                              {state.maxAttempts > 0
                                ? ` / ${state.maxAttempts}`
                                : ''}{' '}
                              次
                            </span>
                          </div>

                          <span
                            className={`shrink-0 font-bold tabular-nums ${
                              isCompact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
                            }`}
                            style={{
                              color: team.solved ? '#166534' : team.teamColor,
                            }}
                          >
                            {team.solved
                              ? `第 ${team.rank ?? 1} 名（${team.attempts} 次 · ${team.elapsedSeconds ?? 0}s）`
                              : team.bestHint
                                ? `最佳 ${team.bestHint.label}`
                                : '推理中…'}
                          </span>
                        </div>

                        {/* Visual A/B hit progress bar */}
                        <div className="flex items-center gap-1.5" aria-hidden="true">
                          {slots.map((_, idx) => {
                            const kind =
                              idx < aCount
                                ? 'a'
                                : idx < aCount + bCount
                                  ? 'b'
                                  : 'none'
                            return (
                              <div
                                key={idx}
                                className={`flex-1 rounded-full transition-all duration-300 ${
                                  isCompact ? 'h-2.5' : 'h-3.5'
                                }`}
                                style={{
                                  backgroundColor:
                                    kind === 'a'
                                      ? '#2F855A'
                                      : kind === 'b'
                                        ? '#B7791F'
                                        : 'rgba(47, 59, 82, 0.12)',
                                }}
                              />
                            )
                          })}
                        </div>
                      </div>
                    )
                  })
              )}
            </div>
          )}
        </div>
      )}
    </StageFrame>
  )
}
