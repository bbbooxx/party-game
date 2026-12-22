import {
  getActiveTeamIds,
  pickRandomMembers,
  type RosterMember,
  type RosterState,
  TEAM_META,
  type TeamId,
} from '../../platform/roomRoster'
import { MIN_PLAYERS } from './engine'

/** Above this a game drags on: one player leaves per round, and everyone describes each round. */
export const MAX_REPRESENTATIVES = 10
const MAX_PER_TEAM = 3

/** Teams and count are frozen at the draw, so latecomers cannot invalidate it. */
export interface Lineup {
  /** Empty when the room has no teams */
  teams: TeamId[]
  /** Per team, or in total without teams */
  count: number
  /** As they were when chosen: a new phone or team means the place is open again */
  members: RosterMember[]
}

export interface RepGroup {
  teamId: TeamId | null
  /** Joined members, picked ones included */
  pool: RosterMember[]
  picked: RosterMember[]
}

const range = (min: number, max: number) =>
  Array.from({ length: max - min + 1 }, (_, i) => min + i)

function joinedMembers(roster: RosterState): RosterMember[] {
  return roster.members.filter((m) => m.claimedByClientId)
}

/** Teams with at least one joined member; the others sit this game out. */
export function getRepTeams(roster: RosterState): TeamId[] {
  if (!roster.teamsEnabled) return []
  const joined = joinedMembers(roster)
  return getActiveTeamIds(roster.teamCount).filter((t) => joined.some((m) => m.teamId === t))
}

/** Only counts giving `MIN_PLAYERS`–`MAX_REPRESENTATIVES` players in total. */
export function getRepCountOptions(roster: RosterState): number[] {
  if (!roster.teamsEnabled) return range(MIN_PLAYERS, MAX_REPRESENTATIVES)
  const teams = Math.max(2, getRepTeams(roster).length)
  return range(
    Math.ceil(MIN_PLAYERS / teams),
    Math.min(MAX_PER_TEAM, Math.floor(MAX_REPRESENTATIVES / teams)),
  )
}

/** Live view of a lineup: people who left or changed team drop out by themselves. */
export function buildRepGroups(roster: RosterState, lineup: Lineup): RepGroup[] {
  const joined = joinedMembers(roster)
  const groupIds: (TeamId | null)[] = roster.teamsEnabled ? lineup.teams : [null]
  return groupIds.map((teamId) => {
    const pool = teamId ? joined.filter((m) => m.teamId === teamId) : joined
    const picked = lineup.members.flatMap(
      (chosen) =>
        pool.find(
          (m) =>
            m.id === chosen.id &&
            m.claimedByClientId === chosen.claimedByClientId &&
            m.teamId === chosen.teamId,
        ) ?? [],
    )
    return { teamId, pool, picked }
  })
}

const groupLabel = (group: RepGroup) => (group.teamId ? `${TEAM_META[group.teamId].label}` : '')

/** Why a full draw is impossible, or null. */
export function getDrawBlocker(groups: readonly RepGroup[], count: number): string | null {
  const total = groups.reduce((sum, g) => sum + g.pool.length, 0)
  if (total < MIN_PLAYERS) {
    return `至少需要 ${MIN_PLAYERS} 位已加入的玩家（目前 ${total} 位）`
  }
  if (groups[0].teamId && groups.length < 2) return '至少要有 2 組加入玩家'
  const short = groups.find((g) => g.pool.length < count)
  if (!short) return null
  return short.teamId
    ? `${groupLabel(short)}只有 ${short.pool.length} 人，請把每組人數調低，或到主控台調整組別`
    : `只有 ${short.pool.length} 人加入，請把人數調低`
}

/** Why the current lineup cannot start, or null. */
export function getLineupBlocker(groups: readonly RepGroup[], count: number): string | null {
  const short = groups.find((g) => g.picked.length < count)
  if (!short) return null
  if (short.pool.length < count) {
    return short.teamId
      ? `${groupLabel(short)}只剩 ${short.pool.length} 人，請把每組人數調低，或到主控台調整組別`
      : `只剩 ${short.pool.length} 人，請把人數調低`
  }
  return `${groupLabel(short)}還缺 ${count - short.picked.length} 人，請補抽或指定上場`
}

/** 報名 before 沒報名, then 沒上場過 before 上場過. */
export function getDrawOrder(
  roster: RosterState,
  signupIds: readonly string[],
  hasPlayed: (member: RosterMember) => boolean,
): Record<string, number> {
  return Object.fromEntries(
    roster.members.map((m) => [
      m.id,
      (signupIds.includes(m.id) ? 0 : 2) + (hasPlayed(m) ? 1 : 0),
    ]),
  )
}

/** Fills only the open places; returns the whole lineup. */
export function refillLineup(
  groups: readonly RepGroup[],
  count: number,
  excludedIds: readonly string[],
  order: Readonly<Record<string, number>>,
): RosterMember[] {
  return groups.flatMap((g) => [
    ...g.picked,
    ...pickRandomMembers(
      g.pool.filter((m) => !g.picked.includes(m) && !excludedIds.includes(m.id)),
      count - g.picked.length,
      order,
    ),
  ])
}
