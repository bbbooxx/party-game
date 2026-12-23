import { describe, expect, it } from 'vitest'
import type { VoterRecord } from './types'
import {
  canStartVote,
  computeAwards,
  getCorrectIds,
  getCorrectIndices,
  NOBODY_OUT,
  recordVote,
  resolveElimination,
  sanitizeOptions,
  tallyVotes,
} from './voteEngine'

describe('voteEngine', () => {
  it('validates at least 2 non-empty options and caps at 4', () => {
    const opts = (...texts: string[]) => texts.map((text) => ({ text, correct: false }))
    expect(canStartVote(opts('', ''))).toBe(false)
    expect(canStartVote(opts('拉麵', '   '))).toBe(false)
    expect(canStartVote(opts('拉麵', '壽司'))).toBe(true)
    expect(sanitizeOptions(opts('A', 'B', 'C', 'D', 'E'))).toEqual(opts('A', 'B', 'C', 'D'))
  })

  it('keeps the correct mark on its option when a blank one is dropped', () => {
    const cleaned = sanitizeOptions([
      { text: '雪山', correct: false },
      { text: ' ', correct: false },
      { text: '玉山', correct: true },
    ])
    expect(getCorrectIndices(cleaned)).toEqual([1])
  })

  it('one vote per member and per phone; changing it moves to the back of the queue', () => {
    const ming = { id: 'm1', clientId: 'c1', name: '阿明' }
    const mei = { id: 'm2', clientId: 'c2', name: '小美' }
    const votes = (
      [
        [ming, 0],
        [mei, 1],
        [ming, 1],
        [{ id: 'm4', clientId: 'c4', name: '凱文' }, 5],
      ] as const
    ).reduce<Readonly<Record<string, VoterRecord>>>(
      (all, [who, option]) => recordVote(all, who, option, 2),
      {},
    )
    expect(votes).toEqual({
      m1: { clientId: 'c1', optionIndex: 1, name: '阿明', seq: 3 },
      m2: { clientId: 'c2', optionIndex: 1, name: '小美', seq: 2 },
    })
    // Same option again keeps the place
    expect(recordVote(votes, mei, 1, 2).m2.seq).toBe(2)
    expect(getCorrectIds(votes, [1])).toEqual(['m2', 'm1'])
    // The phone of m1 votes as m3
    const moved = recordVote(votes, { id: 'm3', clientId: 'c1', name: '小華' }, 0, 2)
    expect(Object.keys(moved)).toEqual(['m2', 'm3'])
  })

  it('tallies votes and picks the players who chose any correct option', () => {
    const votes: Record<string, VoterRecord> = {
      c1: { clientId: 'p1', optionIndex: 0, name: '阿明', seq: 1 },
      c2: { clientId: 'p2', optionIndex: 0, name: '小美', seq: 2 },
      c3: { clientId: 'p3', optionIndex: 2, name: '凱文', seq: 3 },
      c4: { clientId: 'p4', optionIndex: 1, name: '小華', seq: 4 },
    }
    expect(tallyVotes(votes, 3)).toEqual({
      counts: [2, 1, 1],
      percentages: [50, 25, 25],
      totalVotes: 4,
      votersByOption: [['阿明', '小美'], ['小華'], ['凱文']],
    })
    expect(getCorrectIds(votes, [1, 2])).toEqual(['c3', 'c4'])
    expect(getCorrectIds(votes, [])).toEqual([])
  })
})

describe('resolveElimination', () => {
  const players = ['a', 'b', 'c'].map((id) => ({
    id,
    clientId: `phone-${id}`,
    name: id.toUpperCase(),
    teamId: null,
  }))
  /** `right` and `wrong` answered; `late` joined after the question opened */
  const run = ({
    right = [],
    wrong = [],
    late = [],
    ...patch
  }: { right?: string[]; wrong?: string[]; late?: string[] } & Partial<
    Parameters<typeof resolveElimination>[0]
  >) =>
    resolveElimination({
      players,
      eliminated: NOBODY_OUT,
      openedWith: new Map(
        players.filter((p) => !late.includes(p.id)).map((p) => [p.clientId, p.id]),
      ),
      answers: new Map(
        [...right, ...wrong].map((id) => [
          `phone-${id}`,
          { id, optionIndex: right.includes(id) ? 1 : 0 },
        ]),
      ),
      correctIndices: [1],
      matchSize: 3,
      ...patch,
    })

  it('drops wrong and silent players, and spares everyone when no survivor is right', () => {
    expect(run({ right: ['a', 'b'] })).toEqual({
      result: { outIds: ['c'], aliveCount: 2, allWrong: false, winnerName: null },
      eliminated: { phones: new Set(['phone-c']), ids: new Set(['c']) },
    })
    // An eliminated player's correct answer must not count as a survivor
    const eliminated = { phones: new Set(['phone-c']), ids: new Set(['c']) }
    expect(run({ eliminated, right: ['c'], wrong: ['a'] })).toEqual({
      result: { outIds: [], aliveCount: 2, allWrong: true, winnerName: null },
      eliminated,
    })
  })

  it('keeps late joiners who did not answer, and needs a roster', () => {
    expect(run({ right: ['a'], late: ['c'] })?.result).toMatchObject({
      outIds: ['b'],
      aliveCount: 2,
      winnerName: null,
    })
    expect(run({ players: [], right: ['a'] })).toBeNull()
  })

  it('names the last player standing even when the others simply left', () => {
    expect(run({ right: ['a'] })?.result.winnerName).toBe('A')
    expect(run({ players: [players[0]], right: ['a'] })?.result.winnerName).toBe('A')
    expect(
      run({ players: [players[0]], right: ['a'], matchSize: 1 })?.result.winnerName,
    ).toBeNull()
  })
})

describe('computeAwards', () => {
  it('adds the speed bonus by rank and skips people outside the room', () => {
    const players = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }))
    const order = ['stranger', 'b', 'a', 'd', 'c']
    const pick = (speed: boolean) =>
      computeAwards(players, order, 2, speed).map((x) => [x.id, x.points, x.bonus])
    expect(pick(true)).toEqual([
      ['b', 5, 3],
      ['a', 4, 2],
      ['d', 3, 1],
      ['c', 2, 0],
    ])
    expect(pick(false).every(([, points]) => points === 2)).toBe(true)
  })
})
