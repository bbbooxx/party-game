import { Dices, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { type DrawState, TEAM_META } from './roomRoster'
import { StageFrame } from './StageFrame'
import { PAPER_THEME } from './theme'

export interface DrawStageViewProps {
  draw: DrawState
  variant?: 'projector' | 'host'
}

const SPIN_DURATION_MS = 1600
const SPIN_TICK_MS = 85

/**
 * Shared slot-machine style draw stage projected to all viewers & projector windows.
 * Shows the draw rule while `phase === 'ready'`, then rolls and settles on Host-selected winners.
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

    const interval = window.setInterval(() => {
      setTick((prev) => prev + 1)
    }, SPIN_TICK_MS)

    const timeout = window.setTimeout(() => {
      window.clearInterval(interval)
      setSettledRunId(draw.runId)
    }, SPIN_DURATION_MS)

    return () => {
      window.clearInterval(interval)
      window.clearTimeout(timeout)
    }
  }, [draw.phase, draw.runId])

  const pool = draw.poolNames.length > 0 ? draw.poolNames : ['？']

  return (
    <div
      className="flex h-full w-full items-center justify-center p-3 sm:p-6"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <StageFrame variant={variant} role="region" ariaLabel="隨機抽人舞台">
        <div className="flex h-full w-full flex-col items-center justify-center gap-4 px-2 py-4 text-center">
          <div className="flex flex-col items-center gap-1.5">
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
          ) : (
            <div
              className={`grid w-full gap-2.5 ${
                draw.winners.length === 1
                  ? 'max-w-xs grid-cols-1'
                  : draw.winners.length <= 4
                    ? 'grid-cols-2'
                    : 'grid-cols-2 sm:grid-cols-3'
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
                    className={`flex flex-col items-center justify-center gap-1 rounded-2xl border-2 px-3 py-4 shadow-sm transition-transform ${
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
                      className="max-w-full truncate text-lg font-semibold tracking-wider sm:text-2xl"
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
      </StageFrame>
    </div>
  )
}
