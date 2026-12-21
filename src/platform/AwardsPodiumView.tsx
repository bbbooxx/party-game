import { Crown, Trophy } from 'lucide-react'
import {
  buildPodiumRankings,
  getTeamColumnGridClass,
  type RosterState,
  type TeamId,
} from './roomRoster'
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
 * Shared awards podium view rendered when Host toggles 投影戰績／頒獎台 ON.
 * - `combined` (default in team mode): wide up-to-5-column layout with each team
 *   on top and its top 2+ contributors stacked underneath like a bar chart.
 * - `teams`: wide up-to-5-column team ranking bars.
 * - `individuals`: StageFrame podium (top 3) + full individual list.
 */
export function AwardsPodiumView({
  roster,
  variant = 'projector',
}: AwardsPodiumViewProps) {
  const effectiveView = !roster.teamsEnabled
    ? 'individuals'
    : (roster.podiumView ?? 'combined')

  const showTeams = effectiveView === 'combined' || effectiveView === 'teams'
  const teamRankings = showTeams ? buildPodiumRankings(roster, 'teams') : []
  const individualRankings =
    effectiveView === 'individuals'
      ? buildPodiumRankings(roster, 'individuals')
      : []

  const getTopContributors = (teamId: TeamId) => {
    const sorted = roster.members
      .filter((m) => m.teamId === teamId)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
    let currentRank = 0
    let prevScore: number | null = null
    return sorted.map((member, index) => {
      if (prevScore === null || member.score !== prevScore) {
        currentRank = index + 1
        prevScore = member.score
      }
      return { member, rank: currentRank }
    })
  }

  const maxTeamScore = Math.max(
    1,
    ...teamRankings.map((t) => Math.max(0, t.score)),
  )

  const titleText =
    effectiveView === 'combined'
      ? '組別總排行 ＆ 個人貢獻'
      : effectiveView === 'teams'
        ? '組別戰績排行'
        : roster.teamsEnabled
          ? '個人貢獻排行'
          : '個人戰績排行'

  if (showTeams) {
    const gridClass = getTeamColumnGridClass(teamRankings.length)
    return (
      <div
        className="flex h-full w-full items-center justify-center p-3 sm:p-6"
        style={{
          backgroundColor: PAPER_THEME.pageBackground,
          color: PAPER_THEME.inkDefault,
          fontFamily: PAPER_THEME.fontFamily,
        }}
      >
        <StageFrame
          variant={variant}
          layout="wide"
          wideMaxWidthClass={
            teamRankings.length >= 4 ? 'max-w-6xl' : 'max-w-4xl'
          }
          role="region"
          ariaLabel="頒獎台排行"
          innerClassName="gap-4"
        >
          <div className="flex shrink-0 flex-col items-center gap-1 text-center">
            <Trophy
              className="h-7 w-7 sm:h-9 sm:w-9"
              style={{ color: '#B7791F' }}
              aria-hidden="true"
            />
            <h1 className="text-lg tracking-[0.2em] sm:text-2xl">
              {titleText}
            </h1>
          </div>

          {teamRankings.length === 0 ? (
            <p
              className="py-6 text-center text-sm"
              style={{ color: PAPER_THEME.inkMuted }}
            >
              目前尚無名單與分數紀錄
            </p>
          ) : (
            <div className={`grid w-full items-stretch gap-3 ${gridClass}`}>
              {teamRankings.map((entry) => {
                const isFirst = entry.rank === 1
                const barRatio = Math.max(
                  0.12,
                  Math.min(1, Math.max(0, entry.score) / maxTeamScore),
                )
                const contributors =
                  effectiveView === 'combined'
                    ? getTopContributors(entry.id as TeamId)
                    : []
                const bonus = roster.teamScores[entry.id as TeamId] ?? 0
                const topMemberMax = Math.max(
                  1,
                  ...contributors.map((item) => Math.max(0, item.member.score)),
                )

                return (
                  <div
                    key={entry.id}
                    data-testid="podium-card"
                    className="flex flex-col gap-2.5 rounded-2xl border-2 p-3 shadow-sm"
                    style={{
                      backgroundColor: entry.softBg,
                      borderColor: entry.color,
                    }}
                  >
                    {/* Team header block at the top */}
                    <div className="flex flex-col items-center gap-1 text-center">
                      <div className="flex items-center gap-1">
                        {isFirst && (
                          <Crown
                            className="h-4 w-4 shrink-0"
                            style={{ color: '#B7791F' }}
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-medium text-white"
                          style={{ backgroundColor: entry.color }}
                        >
                          {RANK_LABELS[entry.rank] ?? `第 ${entry.rank} 名`}
                        </span>
                      </div>
                      <span className="text-base font-medium tracking-wider sm:text-lg">
                        {entry.name}
                      </span>
                      <span
                        className="text-2xl font-semibold tabular-nums sm:text-3xl"
                        style={{ color: entry.color }}
                      >
                        {entry.score}
                      </span>
                      <span
                        className="text-[11px] tabular-nums"
                        style={{ color: PAPER_THEME.inkMuted }}
                      >
                        {entry.subtitle}
                        {bonus !== 0 && ` · 整組${bonus > 0 ? `+${bonus}` : bonus}`}
                      </span>

                      {/* Visual score bar */}
                      <div
                        className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-white/80"
                        aria-hidden="true"
                      >
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.round(barRatio * 100)}%`,
                            backgroundColor: entry.color,
                          }}
                        />
                      </div>
                    </div>

                    {/* Stacked top contributors under each team */}
                    {effectiveView === 'combined' && (
                      <div className="flex flex-1 flex-col gap-1.5 border-t border-black/10 pt-2">
                        <span
                          className="text-center text-[10px] tracking-widest"
                          style={{ color: PAPER_THEME.inkMuted }}
                        >
                          組內貢獻 TOP
                        </span>
                        {contributors.length === 0 ? (
                          <p
                            className="py-2 text-center text-[11px]"
                            style={{ color: PAPER_THEME.inkMuted }}
                          >
                            尚無組員
                          </p>
                        ) : (
                          contributors.map(({ member, rank }, idx) => {
                            const contribWidth =
                              member.score > 0
                                ? Math.max(
                                    8,
                                    Math.round(
                                      (member.score / topMemberMax) * 100,
                                    ),
                                  )
                                : 0
                            return (
                              <div
                                key={member.id}
                                className="flex flex-col gap-1 rounded-xl border bg-white/85 px-2 py-1.5"
                                style={{ borderColor: `${entry.color}40` }}
                              >
                                <div className="flex items-center justify-between gap-1.5 text-xs">
                                  <div className="flex min-w-0 items-center gap-1">
                                    <span
                                      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-medium text-white tabular-nums"
                                      style={{ backgroundColor: entry.color }}
                                    >
                                      {rank}
                                    </span>
                                    <span className="truncate font-medium">
                                      {member.name}
                                    </span>
                                    {member.isCaptain && (
                                      <Crown
                                        className="h-3 w-3 shrink-0"
                                        style={{ color: '#B7791F' }}
                                        aria-hidden="true"
                                      />
                                    )}
                                  </div>
                                  <span
                                    className="shrink-0 font-semibold tabular-nums"
                                    style={{ color: entry.color }}
                                  >
                                    {member.score > 0
                                      ? `+${member.score}`
                                      : member.score}
                                  </span>
                                </div>
                                <div
                                  className="h-1.5 w-full overflow-hidden rounded-full bg-black/5"
                                  aria-hidden="true"
                                >
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${contribWidth}%`,
                                      backgroundColor: entry.color,
                                      opacity: idx === 0 ? 0.9 : 0.65,
                                    }}
                                  />
                                </div>
                              </div>
                            )
                          })
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </StageFrame>
      </div>
    )
  }

  const topThree = individualRankings.slice(0, 3)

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
              {titleText}
            </h1>
          </div>

          {individualRankings.length === 0 ? (
            <p className="text-sm" style={{ color: PAPER_THEME.inkMuted }}>
              目前尚無名單與分數紀錄
            </p>
          ) : (
            <>
              <div className="grid w-full shrink-0 grid-cols-3 items-end gap-2 px-1">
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

              <div className="flex w-full flex-col gap-1 px-1 text-left">
                {individualRankings.map((entry) => (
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
            </>
          )}
        </div>
      </StageFrame>
    </div>
  )
}
