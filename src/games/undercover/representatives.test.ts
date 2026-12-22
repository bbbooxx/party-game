import { describe, expect, it } from 'vitest'
import {
  createInitialRosterState,
  type RosterState,
  type TeamCount,
  type TeamId,
} from '../../platform/roomRoster'
import { emitUcRoster, hasUcPlayed, markUcPlayed } from './bridge'
import {
  buildRepGroups,
  getDrawBlocker,
  getDrawOrder,
  getLineupBlocker,
  getRepCountOptions,
  getRepTeams,
  refillLineup,
} from './representatives'

/** Joined members named by id, e.g. { A: ['a1', 'a2'] }. */
function makeRoster(teams: Partial<Record<TeamId, string[]>>, teamCount: TeamCount = 5): RosterState {
  return {
    ...createInitialRosterState({ teamsEnabled: true, teamCount }),
    members: Object.entries(teams).flatMap(([teamId, ids]) =>
      ids.map((id) => ({
        id,
        name: id,
        teamId: teamId as TeamId,
        isCaptain: false,
        isManual: true,
        claimedByClientId: `c-${id}`,
        score: 0,
      })),
    ),
  }
}

describe('representatives', () => {
  it('offers only counts that give 4 to 10 players', () => {
    const teams = { A: ['a'], B: ['b'], C: ['c'], D: ['d'], E: ['e'] }
    const optionsFor = (n: number) =>
      getRepCountOptions(makeRoster(Object.fromEntries(Object.entries(teams).slice(0, n))))
    expect([2, 3, 4, 5].map(optionsFor)).toEqual([[2, 3], [2, 3], [1, 2], [1, 2]])
    const noTeams = createInitialRosterState({ teamsEnabled: false, teamCount: 2 })
    expect(getRepCountOptions(noTeams)).toEqual([4, 5, 6, 7, 8, 9, 10])
  })

  it('skips empty teams and explains why a draw is impossible', () => {
    const blockerOf = (teams: Partial<Record<TeamId, string[]>>, count: number) => {
      const roster = makeRoster(teams)
      const lineup = { teams: getRepTeams(roster), count, memberIds: [] }
      return getDrawBlocker(buildRepGroups(roster, lineup), count)
    }
    expect(blockerOf({}, 2)).toContain('至少需要 4 位')
    expect(blockerOf({ A: ['1', '2', '3', '4'] }, 2)).toBe('至少要有 2 組加入玩家')
    expect(blockerOf({ A: ['1', '2', '3'], C: ['4'] }, 2)).toContain('C 組只有 1 人')
    expect(blockerOf({ A: ['1', '2'], C: ['3', '4'] }, 2)).toBeNull()
  })

  it('drops people who left or changed team, and ignores teams that joined later', () => {
    const roster = makeRoster({ A: ['a1'], B: ['b1', 'b2', 'a2'], C: ['late'] })
    const lineup = { teams: ['A', 'B'] as TeamId[], count: 2, memberIds: ['a1', 'a2', 'b1', 'b2', 'gone'] }
    const groups = buildRepGroups(roster, lineup)
    expect(groups.map((g) => g.picked.map((m) => m.id))).toEqual([['a1'], ['a2', 'b1']])
    expect(getLineupBlocker(groups, 2)).toBe('A 組還缺 1 人，請補抽或指定上場')
  })

  it('refills only the gaps: 報名 first, then 沒上場過, never someone just removed', () => {
    const roster = makeRoster({ A: ['keep', 'removed', 'played', 'fresh', 'idle'], B: ['b1', 'b2'] })
    const lineup = { teams: ['A', 'B'] as TeamId[], count: 2, memberIds: ['keep', 'b1', 'b2'] }
    const order = getDrawOrder(roster, ['removed', 'played', 'fresh'], (id) => id === 'played')
    expect(order).toMatchObject({ fresh: 0, played: 1, idle: 2 })
    const groups = buildRepGroups(roster, lineup)
    for (let i = 0; i < 20; i += 1) {
      expect(refillLineup(groups, 2, ['removed'], order)).toEqual(['keep', 'fresh', 'b1', 'b2'])
    }
  })

  it('remembers who played until the room closes', () => {
    markUcPlayed(['a1'])
    emitUcRoster(makeRoster({ A: ['a1'] }))
    expect(hasUcPlayed('a1')).toBe(true)
    emitUcRoster(null)
    expect(hasUcPlayed('a1')).toBe(false)
  })
})
