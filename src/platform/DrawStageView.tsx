import { Dices, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  type DrawState,
  type DrawWinner,
  getTeamColumnGridClass,
  TEAM_META,
  type TeamId,
} from './roomRoster'
import { StageFrame } from './StageFrame'
import { PAPER_THEME } from './theme'

export interface DrawStageViewProps {
  draw: DrawState
  variant?: 'projector' | 'host'
}

const SPIN_DURATION_MS = 3200

/**
 * Computes progressive tick interval so the slot-machine roll starts fast
 * and slows down dramatically near the end for suspense.
 */
function getSpinIntervalMs(progress: number): number {
  if (progress < 0.35) return 70
  if (progress < 0.6) return 120
  if (progress < 0.78) return 210
  if (progress < 0.9) return 320
  return 440
}

function getWideFrameMaxWidthClass(teamCount: number, winnerCount: number): string {
  if (teamCount === 2) return 'max-w-xl'
  if (teamCount === 3) return 'max-w-3xl'
  if (teamCount === 4) return 'max-w-4xl'
  if (teamCount >= 5 || winnerCount > 8) return 'max-w-6xl'
  return 'max-w-3xl'
}

/**
 * Shared slot-machine style draw stage projected to all viewers & projector windows.
 * - `by_team`: groups winners into one card per team in a wide multi-column layout (up to 5 columns).
 * - `all`: adapts grid columns automatically so large draws fit comfortably on screen.
 */
export function DrawStageView({
  draw,
  variant = 'projector',
}: DrawStageViewProps) {
  const [tick, setTick] = useState(0)
  const [settledRunId, setSettledRunId] = useState<number>(0)

  const isSettled = draw.phase === 'spinning' && settledRunId === draw.runId

  useEffect(() => {
    if (draw.phase !== 'spinning') return
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) {
      const done = window.setTimeout(() => setSettledRunId(draw.runId), 0)
      return () => window.clearTimeout(done)
    }

    const startedAt = Date.now()
    let stepTimer: number | null = null
    let cancelled = false

    const scheduleNext = () => {
      if (cancelled) return
      const elapsed = Date.now() - startedAt
      if (elapsed >= SPIN_DURATION_MS) {
        setSettledRunId(draw.runId)
        return
      }
      const progress = elapsed / SPIN_DURATION_MS
      setTick((prev) => prev + 1)
      stepTimer = window.setTimeout(scheduleNext, getSpinIntervalMs(progress))
    }

    stepTimer = window.setTimeout(scheduleNext, getSpinIntervalMs(0))

    return () => {
      cancelled = true
      if (stepTimer !== null) window.clearTimeout(stepTimer)
    }
  }, [draw.phase, draw.runId])

  const pool = draw.poolNames.length > 0 ? draw.poolNames : ['？']

  const groupedByTeam: Array<{ teamId: TeamId; winners: DrawWinner[] }> = []
  if (draw.scope === 'by_team') {
    const order: TeamId[] =
      draw.selectedTeams.length > 0
        ? draw.selectedTeams
        : Array.from(
            new Set(
              draw.winners
                .map((w) => w.teamId)
                .filter((id): id is TeamId => Boolean(id)),
            ),
          )
    for (const teamId of order) {
      const teamWinners = draw.winners.filter((w) => w.teamId === teamId)
      if (teamWinners.length > 0) {
        groupedByTeam.push({ teamId, winners: teamWinners })
      }
    }
  }

  const isWideFrame =
    draw.phase === 'spinning' &&
    ((draw.scope === 'by_team' && groupedByTeam.length >= 2) ||
      draw.winners.length > 4)

  const renderInner = () => (
    <div className="flex h-full w-full flex-col overflow-y-auto px-2 py-3 text-center">
      <div className="my-auto flex w-full flex-col items-center gap-4">
      <div className="flex shrink-0 flex-col items-center gap-1.5">
        {isSettled ? (
          <Sparkles
            className="h-8 w-8 sm:h-10 sm:w-10"
            style={{ color: '#B7791F' }}
            aria-hidden="true"
          />
        ) : (
          <Dices
            className={`h-8 w-8 sm:h-10 sm:w-10 ${
              draw.phase === 'spinning' ? 'animate-spin' : ''
            }`}
            style={{ color: PAPER_THEME.frameOuter }}
            aria-hidden="true"
          />
        )}
        <span
          className="rounded-full border px-3 py-0.5 text-xs tracking-wider sm:text-sm"
          style={{
            backgroundColor: PAPER_THEME.pageBackground,
            borderColor: PAPER_THEME.frameInnerGold,
            color: PAPER_THEME.inkMuted,
          }}
        >
          {draw.label}
        </span>
      </div>

      {draw.phase === 'ready' ? (
        <div className="flex flex-col items-center gap-2">
          <div
            className="flex h-24 w-48 items-center justify-center rounded-2xl border-2 text-4xl font-semibold shadow-inner sm:h-28 sm:w-56"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.frameOuter,
            }}
          >
            ？
          </div>
          <p
            className="text-xs tracking-widest sm:text-sm"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            等待主持人按下「開始抽人」
          </p>
        </div>
      ) : draw.winners.length === 0 ? (
        <p className="text-sm" style={{ color: PAPER_THEME.inkMuted }}>
          符合條件的名單為空，請調整勾選組別或關閉「只抽在房成員」
        </p>
      ) : draw.scope === 'by_team' && groupedByTeam.length > 0 ? (
        <div
          className={`grid w-full items-stretch gap-3 ${getTeamColumnGridClass(groupedByTeam.length)}`}
        >
          {groupedByTeam.map((group, groupIdx) => {
            const meta = TEAM_META[group.teamId]
            return (
              <div
                key={group.teamId}
                className="flex flex-col gap-2 rounded-2xl border-2 p-3 shadow-sm"
                style={{
                  backgroundColor: meta.softBg,
                  borderColor: meta.color,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="rounded-full px-2.5 py-0.5 text-xs font-medium text-white"
                    style={{ backgroundColor: meta.color }}
                  >
                    {meta.label}
                  </span>
                  <span
                    className="text-[11px] tabular-nums"
                    style={{ color: PAPER_THEME.inkMuted }}
                  >
                    {group.winners.length} 人
                  </span>
                </div>

                <div className="flex flex-col gap-1.5">
                  {group.winners.map((winner, idx) => {
                    const displayText = isSettled
                      ? winner.name
                      : pool[(tick + groupIdx * 5 + idx * 3) % pool.length]
                    return (
                      <div
                        key={`${winner.memberId}-${idx}`}
                        data-testid="draw-winner-card"
                        className={`flex items-center justify-center rounded-xl border bg-white/90 px-2.5 py-2 transition-transform ${
                          isSettled ? 'scale-100' : 'opacity-85'
                        }`}
                        style={{ borderColor: `${meta.color}55` }}
                      >
                        <span
                          className="max-w-full truncate text-base font-semibold tracking-wider sm:text-lg"
                          style={{ color: meta.color }}
                        >
                          {displayText}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div
          className={`grid w-full gap-2.5 ${
            draw.winners.length === 1
              ? 'max-w-xs grid-cols-1'
              : draw.winners.length <= 4
                ? 'grid-cols-2'
                : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
          }`}
        >
          {draw.winners.map((winner, idx) => {
            const meta = winner.teamId ? TEAM_META[winner.teamId] : null
            const displayText = isSettled
              ? winner.name
              : pool[(tick + idx * 3) % pool.length]
            return (
              <div
                key={`${winner.memberId}-${idx}`}
                data-testid="draw-winner-card"
                className={`flex flex-col items-center justify-center gap-1 rounded-2xl border-2 px-3 py-3 shadow-sm transition-transform ${
                  isSettled ? 'scale-100' : 'opacity-85'
                }`}
                style={{
                  backgroundColor: meta?.softBg ?? PAPER_THEME.pageBackground,
                  borderColor: meta?.color ?? PAPER_THEME.frameOuter,
                }}
              >
                {meta && (
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-medium text-white"
                    style={{ backgroundColor: meta.color }}
                  >
                    {meta.label}
                  </span>
                )}
                <span
                  className="max-w-full truncate text-base font-semibold tracking-wider sm:text-xl"
                  style={{ color: meta?.color ?? PAPER_THEME.inkDefault }}
                >
                  {displayText}
                </span>
              </div>
            )
          })}
        </div>
      )}
      </div>
    </div>
  )

  return (
    <div
      className="flex h-full w-full items-center justify-center p-3 sm:p-6"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      {isWideFrame ? (
        <StageFrame
          variant={variant}
          layout="wide"
          wideMaxWidthClass={getWideFrameMaxWidthClass(
            draw.scope === 'by_team' ? groupedByTeam.length : 0,
            draw.winners.length,
          )}
          role="region"
          ariaLabel="隨機抽人舞台"
        >
          {renderInner()}
        </StageFrame>
      ) : (
        <StageFrame variant={variant} role="region" ariaLabel="隨機抽人舞台">
          {renderInner()}
        </StageFrame>
      )}
    </div>
  )
}
