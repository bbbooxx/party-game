import { describe, expect, it } from 'vitest'
import {
  createInitialRosterState,
  type RosterState,
  type TeamCount,
  type TeamId,
} from '../../platform/roomRoster'
import { emitHostRoster } from '../../platform/hostRoom'
import { hasUcPlayed, markUcPlayed } from './playedMembers'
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
      const lineup = { teams: getRepTeams(roster), count, members: [] }
      return getDrawBlocker(buildRepGroups(roster, lineup), count)
    }
    expect(blockerOf({}, 2)).toContain('至少需要 4 位')
    expect(blockerOf({ A: ['1', '2', '3', '4'] }, 2)).toBe('至少要有 2 組加入玩家')
    expect(blockerOf({ A: ['1', '2', '3'], C: ['4'] }, 2)).toContain('C 組只有 1 人')
    expect(blockerOf({ A: ['1', '2'], C: ['3', '4'] }, 2)).toBeNull()
  })

  it('drops people who left, changed team or phone, without touching the others', () => {
    const drawn = makeRoster({ A: ['a1', 'a2'], B: ['b1', 'b2'] })
    const lineup = { teams: ['A', 'B'] as TeamId[], count: 2, members: drawn.members }
    const pickedOf = (roster: RosterState) =>
      buildRepGroups(roster, lineup).map((g) => g.picked.map((m) => m.id))

    const moved = makeRoster({ A: ['a1', 'a3'], B: ['a2', 'b1', 'b2'], C: ['late'] })
    expect(pickedOf(moved)).toEqual([['a1'], ['b1', 'b2']])
    expect(getLineupBlocker(buildRepGroups(moved, lineup), 2)).toBe(
      'A 組還缺 1 人，請補抽或指定上場',
    )

    // Nobody left to fill the gap: do not suggest 補抽
    const left = makeRoster({ A: ['a1'], B: ['b1', 'b2'] })
    expect(getLineupBlocker(buildRepGroups(left, lineup), 2)).toContain('A 組只剩 1 人，請把每組人數調低')

    const newPhone = {
      ...drawn,
      members: drawn.members.map((m) => (m.id === 'b1' ? { ...m, claimedByClientId: 'other' } : m)),
    }
    expect(pickedOf(newPhone)).toEqual([['a1', 'a2'], ['b2']])
  })

  it('refills only the gaps: 報名 first, then 沒上場過, never someone just removed', () => {
    const roster = makeRoster({ A: ['keep', 'removed', 'played', 'fresh', 'idle'], B: ['b1', 'b2'] })
    const members = roster.members.filter((m) => ['keep', 'b1', 'b2'].includes(m.id))
    const lineup = { teams: ['A', 'B'] as TeamId[], count: 2, members }
    const order = getDrawOrder(roster, ['removed', 'played', 'fresh'], (m) => m.id === 'played')
    expect(order).toMatchObject({ fresh: 0, played: 1, idle: 2 })
    const groups = buildRepGroups(roster, lineup)
    for (let i = 0; i < 20; i += 1) {
      expect(refillLineup(groups, 2, ['removed'], order).map((m) => m.id)).toEqual([
        'keep',
        'fresh',
        'b1',
        'b2',
      ])
    }
  })

  it('remembers who played, also after rejoining under a new id, until the room closes', () => {
    const [player, other] = makeRoster({ A: ['a1', 'a2'] }).members
    const rejoined = { ...player, id: 'new-id' }
    markUcPlayed([{ id: 'a1', clientId: 'c-a1' }])
    emitHostRoster(makeRoster({ A: ['a1'] }))
    expect([player, rejoined, other].map(hasUcPlayed)).toEqual([true, true, false])
    emitHostRoster(null)
    expect(hasUcPlayed(player)).toBe(false)
  })
})
