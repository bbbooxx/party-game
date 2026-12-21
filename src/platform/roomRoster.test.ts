import { describe, expect, it } from 'vitest'
import {
  addHostPresetMember,
  adjustMemberScore,
  adjustTeamScore,
  buildPodiumRankings,
  claimRosterMember,
  createInitialRosterState,
  kickRosterMember,
  parsePresetMemberLines,
  releaseClientMember,
  runRosterDraw,
  toggleMemberCaptain,
  updateMemberTeam,
} from './roomRoster'

describe('roomRoster', () => {
  it('parses preset member lines with letter or numeric team codes (a/A/1/１) and deduplicates names', () => {
    const parsed = parsePresetMemberLines(
      `
      王小明,a
      李小華，b
      張三,1
      趙四，２
      孫五,3組
      陳大文
      越界者,4
      王小明,C
      `,
      ['A', 'B', 'C'],
    )
    expect(parsed).toEqual([
      { name: '王小明', teamId: 'A' },
      { name: '李小華', teamId: 'B' },
      { name: '張三', teamId: 'A' },
      { name: '趙四', teamId: 'B' },
      { name: '孫五', teamId: 'C' },
      { name: '陳大文', teamId: null },
      { name: '越界者', teamId: null },
    ])
  })

  it('prevents double-claiming a preset member and flags manual entries', () => {
    let state = createInitialRosterState({
      teamsEnabled: true,
      teamCount: 3,
      rawNamesText: '王小明,A\n李小華',
    })
    const mingId = state.members[0].id

    // Claiming a preset member locks their pre-assigned team (ignores override attempt to B)
    const first = claimRosterMember(state, {
      clientId: 'c1',
      memberId: mingId,
      teamId: 'B',
    })
    expect(first.ok).toBe(true)
    if (!first.ok) return
    state = first.state
    expect(first.member.teamId).toBe('A')
    expect(first.member.isManual).toBe(false)

    // Second client tries to claim the same preset member -> rejected
    const conflict = claimRosterMember(state, {
      clientId: 'c2',
      memberId: mingId,
      teamId: 'A',
    })
    expect(conflict.ok).toBe(false)

    // Manual entry is accepted and marked isManual: true
    const manual = claimRosterMember(state, {
      clientId: 'c2',
      manualName: '臨時客',
      teamId: 'C',
    })
    expect(manual.ok).toBe(true)
    if (!manual.ok) return
    state = manual.state
    expect(manual.member.isManual).toBe(true)
    expect(manual.member.teamId).toBe('C')

    // Leaving releases preset member and removes manual member
    state = releaseClientMember(state, 'c1')
    expect(state.members.find((m) => m.id === mingId)?.claimedByClientId).toBeNull()
    state = releaseClientMember(state, 'c2')
    expect(state.members.find((m) => m.name === '臨時客')).toBeUndefined()
  })

  it('enforces single captain per team, resets captain on team change, and supports kick', () => {
    let state = createInitialRosterState({
      teamsEnabled: true,
      teamCount: 2,
      rawNamesText: 'A1,A\nA2,A',
    })
    const [a1, a2] = state.members
    state = toggleMemberCaptain(state, a1.id)
    expect(state.members.find((m) => m.id === a1.id)?.isCaptain).toBe(true)

    state = toggleMemberCaptain(state, a2.id)
    expect(state.members.find((m) => m.id === a1.id)?.isCaptain).toBe(false)
    expect(state.members.find((m) => m.id === a2.id)?.isCaptain).toBe(true)

    state = updateMemberTeam(state, a2.id, 'B')
    expect(state.members.find((m) => m.id === a2.id)?.teamId).toBe('B')
    expect(state.members.find((m) => m.id === a2.id)?.isCaptain).toBe(false)

    state = addHostPresetMember(state, '新人', 'B')
    const newcomer = state.members.find((m) => m.name === '新人')!
    state = claimRosterMember(state, {
      clientId: 'c3',
      memberId: newcomer.id,
      teamId: 'B',
    }).ok
      ? (
          claimRosterMember(state, {
            clientId: 'c3',
            memberId: newcomer.id,
            teamId: 'B',
          }) as { ok: true; state: typeof state }
        ).state
      : state
    state = kickRosterMember(state, newcomer.id)
    expect(
      state.members.find((m) => m.id === newcomer.id)?.claimedByClientId,
    ).toBeNull()
  })

  it('ranks team and individual scores with tied ranks for awards podium', () => {
    let teamState = createInitialRosterState({
      teamsEnabled: true,
      teamCount: 3,
      rawNamesText: 'A1,A\nB1,B\nC1,C',
    })
    teamState = adjustTeamScore(teamState, 'A', 2)
    teamState = adjustTeamScore(teamState, 'B', 2)
    teamState = adjustTeamScore(teamState, 'C', 1)
    // Add individual contribution score to A1 -> team A total becomes 2 + 1 = 3
    teamState = adjustMemberScore(teamState, teamState.members[0].id, 1)
    expect(buildPodiumRankings(teamState, 'teams').map((r) => [r.id, r.rank, r.score])).toEqual([
      ['A', 1, 3],
      ['B', 2, 2],
      ['C', 3, 1],
    ])
    // Switching podium to individuals ranks only personal contribution scores (excluding team bonus)
    expect(
      buildPodiumRankings(teamState, 'individuals').map((r) => [r.name, r.rank, r.score]),
    ).toEqual([
      ['A1', 1, 1],
      ['B1', 2, 0],
      ['C1', 2, 0],
    ])

    let soloState = createInitialRosterState({
      teamsEnabled: false,
      teamCount: 2,
      rawNamesText: '甲\n乙',
    })
    soloState = adjustMemberScore(soloState, soloState.members[1].id, 2)
    expect(buildPodiumRankings(soloState).map((r) => [r.name, r.rank, r.score])).toEqual([
      ['乙', 1, 2],
      ['甲', 2, 0],
    ])
  })

  it('draws unique winners per selected team or across all members', () => {
    const state = createInitialRosterState({
      teamsEnabled: true,
      teamCount: 3,
      rawNamesText: 'A1,A\nA2,A\nB1,B\nB2,B\nC1,C',
    })
    const byTeam = runRosterDraw(state, {
      scope: 'by_team',
      selectedTeams: ['A', 'C'],
      count: 1,
      onlyClaimed: false,
    })
    expect(byTeam.phase).toBe('spinning')
    expect(byTeam.winners).toHaveLength(2)
    expect(byTeam.winners.map((w) => w.teamId).sort()).toEqual(['A', 'C'])
    expect(byTeam.label).toBe('A 組、C 組 各抽 1 人')

    const allDraw = runRosterDraw(state, {
      scope: 'all',
      selectedTeams: [],
      count: 3,
      onlyClaimed: false,
    })
    expect(allDraw.winners).toHaveLength(3)
    expect(new Set(allDraw.winners.map((w) => w.memberId)).size).toBe(3)
  })
})
