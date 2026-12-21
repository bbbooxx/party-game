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
 * Shared awards podium view rendered inside StageFrame when Host toggles 投影戰績／頒獎台 ON.
 * In team mode, defaults to `combined` (team podium + personal MVP contribution list together).
 */
export function AwardsPodiumView({
  roster,
  variant = 'projector',
}: AwardsPodiumViewProps) {
  const effectiveView = !roster.teamsEnabled
    ? 'individuals'
    : (roster.podiumView ?? 'combined')

  const showTeams = effectiveView === 'combined' || effectiveView === 'teams'
  const showIndividuals =
    effectiveView === 'combined' || effectiveView === 'individuals'

  const teamRankings = showTeams ? buildPodiumRankings(roster, 'teams') : []
  const individualRankings = showIndividuals
    ? buildPodiumRankings(roster, 'individuals')
    : []

  const primaryRankings = showTeams ? teamRankings : individualRankings
  const topThree = primaryRankings.slice(0, 3)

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
        <div className="flex h-full w-full flex-col items-center justify-between gap-2.5 overflow-y-auto py-1 text-center">
          <div className="flex shrink-0 flex-col items-center gap-0.5">
            <Trophy
              className="h-7 w-7 sm:h-9 sm:w-9"
              style={{ color: '#B7791F' }}
              aria-hidden="true"
            />
            <h1 className="text-lg tracking-[0.2em] sm:text-2xl">
              {effectiveView === 'combined'
                ? '組別總排行 ＆ 個人貢獻'
                : effectiveView === 'teams'
                  ? '組別戰績排行'
                  : roster.teamsEnabled
                    ? '個人貢獻排行'
                    : '個人戰績排行'}
            </h1>
          </div>

          {primaryRankings.length === 0 && individualRankings.length === 0 ? (
            <p className="text-sm" style={{ color: PAPER_THEME.inkMuted }}>
              目前尚無名單與分數紀錄
            </p>
          ) : (
            <>
              <div className="grid w-full shrink-0 grid-cols-3 items-end gap-2 px-1">
                {[topThree[1], topThree[0], topThree[2]].map((entry, slotIdx) => {
                  if (!entry) return <div key={`empty-${slotIdx}`} />
                  const isFirst = entry.rank === 1
                  const heightClass =
                    effectiveView === 'combined'
                      ? isFirst
                        ? 'min-h-22 sm:min-h-26'
                        : 'min-h-18 sm:min-h-22'
                      : isFirst
                        ? 'min-h-28 sm:min-h-36'
                        : slotIdx === 0
                          ? 'min-h-22 sm:min-h-28'
                          : 'min-h-18 sm:min-h-24'
                  return (
                    <div
                      key={entry.id}
                      data-testid="podium-card"
                      className={`flex flex-col items-center justify-end gap-0.5 rounded-2xl border-2 px-2 py-2 shadow-sm ${heightClass}`}
                      style={{
                        backgroundColor: entry.softBg,
                        borderColor: entry.color,
                      }}
                    >
                      {isFirst && (
                        <Crown
                          className="h-4 w-4 shrink-0"
                          style={{ color: '#B7791F' }}
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-medium text-white"
                        style={{ backgroundColor: entry.color }}
                      >
                        {RANK_LABELS[entry.rank] ?? `第 ${entry.rank} 名`}
                      </span>
                      <span className="max-w-full truncate text-xs font-medium sm:text-sm">
                        {entry.name}
                      </span>
                      <span
                        className="text-lg font-semibold tabular-nums sm:text-xl"
                        style={{ color: entry.color }}
                      >
                        {entry.score}
                      </span>
                    </div>
                  )
                })}
              </div>

              {showTeams && effectiveView === 'teams' && (
                <div className="flex w-full flex-col gap-1.5 px-1 text-left">
                  {teamRankings.map((entry) => (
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
              )}

              {showIndividuals && (
                <div className="flex w-full flex-col gap-1 px-1 text-left">
                  {effectiveView === 'combined' && (
                    <span
                      className="text-center text-[11px] tracking-widest"
                      style={{ color: PAPER_THEME.inkMuted }}
                    >
                      個人貢獻榜（MVP）
                    </span>
                  )}
                  {(effectiveView === 'combined'
                    ? individualRankings.slice(0, 6)
                    : individualRankings
                  ).map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1 text-xs sm:text-sm"
                      style={{
                        backgroundColor: entry.softBg,
                        borderColor: entry.color,
                      }}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-medium text-white tabular-nums sm:h-5 sm:w-5 sm:text-xs"
                          style={{ backgroundColor: entry.color }}
                        >
                          {entry.rank}
                        </span>
                        <span className="truncate font-medium">{entry.name}</span>
                        {entry.subtitle && (
                          <span
                            className="truncate text-[10px] sm:text-xs"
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
              )}
            </>
          )}
        </div>
      </StageFrame>
    </div>
  )
}
