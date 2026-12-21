import { Crown, Trophy } from 'lucide-react'
import { buildPodiumRankings, type RosterState } from './roomRoster'
import { StageFrame } from './StageFrame'
import { PAPER_THEME } from './theme'

export interface AwardsPodiumViewProps {
  roster: RosterState
  variant?: 'projector' | 'host'
}

const RANK_LABELS: Record<number, string> = {
  1: '冠軍',
  2: '亞軍',
  3: '季軍',
}

/**
 * Shared awards podium view rendered inside StageFrame when Host toggles 投影頒獎台 ON.
 */
export function AwardsPodiumView({
  roster,
  variant = 'projector',
}: AwardsPodiumViewProps) {
  const effectiveView =
    !roster.teamsEnabled ? 'individuals' : (roster.podiumView ?? 'teams')
  const rankings = buildPodiumRankings(roster, effectiveView)
  const topThree = rankings.slice(0, 3)

  return (
    <div
      className="flex h-full w-full items-center justify-center p-3 sm:p-6"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <StageFrame variant={variant} role="region" ariaLabel="頒獎台排行">
        <div className="flex h-full w-full flex-col items-center justify-between gap-3 py-2 text-center">
          <div className="flex flex-col items-center gap-1">
            <Trophy
              className="h-8 w-8 sm:h-10 sm:w-10"
              style={{ color: '#B7791F' }}
              aria-hidden="true"
            />
            <h1 className="text-xl tracking-[0.25em] sm:text-2xl">
              {effectiveView === 'teams'
                ? '組別戰績排行'
                : roster.teamsEnabled
                  ? '個人貢獻排行'
                  : '個人戰績排行'}
            </h1>
          </div>

          {rankings.length === 0 ? (
            <p className="text-sm" style={{ color: PAPER_THEME.inkMuted }}>
              目前尚無名單與分數紀錄
            </p>
          ) : (
            <>
              <div className="grid w-full grid-cols-3 items-end gap-2 px-1">
                {[topThree[1], topThree[0], topThree[2]].map((entry, slotIdx) => {
                  if (!entry) return <div key={`empty-${slotIdx}`} />
                  const isFirst = entry.rank === 1
                  const heightClass = isFirst
                    ? 'min-h-28 sm:min-h-36'
                    : slotIdx === 0
                      ? 'min-h-22 sm:min-h-28'
                      : 'min-h-18 sm:min-h-24'
                  return (
                    <div
                      key={entry.id}
                      data-testid="podium-card"
                      className={`flex flex-col items-center justify-end gap-1 rounded-2xl border-2 px-2 py-3 shadow-sm ${heightClass}`}
                      style={{
                        backgroundColor: entry.softBg,
                        borderColor: entry.color,
                      }}
                    >
                      {isFirst && (
                        <Crown
                          className="h-4 w-4 shrink-0 sm:h-5 sm:w-5"
                          style={{ color: '#B7791F' }}
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
                        style={{ backgroundColor: entry.color }}
                      >
                        {RANK_LABELS[entry.rank] ?? `第 ${entry.rank} 名`}
                      </span>
                      <span className="max-w-full truncate text-sm font-medium sm:text-base">
                        {entry.name}
                      </span>
                      <span
                        className="text-xl font-semibold tabular-nums sm:text-2xl"
                        style={{ color: entry.color }}
                      >
                        {entry.score}
                      </span>
                    </div>
                  )
                })}
              </div>

              <div className="flex w-full flex-col gap-1.5 overflow-y-auto px-1 text-left">
                {rankings.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-sm"
                    style={{
                      backgroundColor: entry.softBg,
                      borderColor: entry.color,
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-medium text-white tabular-nums"
                        style={{ backgroundColor: entry.color }}
                      >
                        {entry.rank}
                      </span>
                      <span className="truncate font-medium">{entry.name}</span>
                      {entry.subtitle && (
                        <span
                          className="truncate text-xs"
                          style={{ color: PAPER_THEME.inkMuted }}
                        >
                          {entry.subtitle}
                        </span>
                      )}
                    </div>
                    <span
                      className="shrink-0 font-semibold tabular-nums"
                      style={{ color: entry.color }}
                    >
                      {entry.score} 分
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </StageFrame>
    </div>
  )
}
