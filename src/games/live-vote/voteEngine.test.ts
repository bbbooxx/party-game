import { describe, expect, it } from 'vitest'
import type { VoterRecord } from './types'
import {
  canStartVote,
  computeAwards,
  getCorrectClientIds,
  getCorrectIndices,
  recordClientVote,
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

  it('deduplicates votes by clientId, requires non-blank name, allows changing vote, and ignores out-of-range options', () => {
    let votes: Record<string, VoterRecord> = {}
    votes = recordClientVote(votes, 'c1', '阿明', 0, 2)
    votes = recordClientVote(votes, 'c2', '小美', 1, 2)
    votes = recordClientVote(votes, 'c1', '阿明', 1, 2) // c1 changes vote to option 1
    votes = recordClientVote(votes, 'c3', '   ', 0, 2) // blank name -> ignored
    votes = recordClientVote(votes, 'c4', '凱文', 5, 2) // out of bounds -> ignored

    expect(votes).toEqual({
      c1: { optionIndex: 1, name: '阿明', seq: 3 }, // changed answer: behind c2
      c2: { optionIndex: 1, name: '小美', seq: 2 },
    })
    // Same option again keeps the place
    expect(recordClientVote(votes, 'c2', '小美', 1, 2).c2.seq).toBe(2)
    expect(getCorrectClientIds(votes, [1])).toEqual(['c2', 'c1'])
  })

  it('tallies votes and picks the clients who chose any correct option', () => {
    const votes: Record<string, VoterRecord> = {
      c1: { optionIndex: 0, name: '阿明', seq: 1 },
      c2: { optionIndex: 0, name: '小美', seq: 2 },
      c3: { optionIndex: 2, name: '凱文', seq: 3 },
      c4: { optionIndex: 1, name: '小華', seq: 4 },
    }
    expect(tallyVotes(votes, 3)).toEqual({
      counts: [2, 1, 1],
      percentages: [50, 25, 25],
      totalVotes: 4,
      votersByOption: [['阿明', '小美'], ['小華'], ['凱文']],
    })
    expect(getCorrectClientIds(votes, [1, 2])).toEqual(['c3', 'c4'])
    expect(getCorrectClientIds(votes, [])).toEqual([])
  })
})

describe('resolveElimination', () => {
  const players = ['a', 'b', 'c'].map((id) => ({ clientId: id, name: id.toUpperCase() }))
  const run = (patch: Partial<Parameters<typeof resolveElimination>[0]>) =>
    resolveElimination({
      players,
      eliminatedIds: new Set(),
      correctClientIds: [],
      lateClientIds: [],
      matchSize: 3,
      ...patch,
    })

  it('drops wrong and silent players, and spares everyone when no survivor is right', () => {
    expect(run({ correctClientIds: ['a', 'b'] })).toEqual({
      outIds: ['c'],
      aliveCount: 2,
      allWrong: false,
      winnerName: null,
    })
    // An eliminated player's correct answer must not count as a survivor
    expect(run({ eliminatedIds: new Set(['c']), correctClientIds: ['c'] })).toEqual({
      outIds: [],
      aliveCount: 2,
      allWrong: true,
      winnerName: null,
    })
  })

  it('keeps late joiners who did not answer, and needs a roster', () => {
    expect(run({ correctClientIds: ['a'], lateClientIds: ['c'] })).toMatchObject({
      outIds: ['b'],
      aliveCount: 2,
      winnerName: null,
    })
    expect(run({ players: [], correctClientIds: ['x'] })).toBeNull()
  })

  it('names the last player standing even when the others simply left', () => {
    expect(run({ correctClientIds: ['a'] })?.winnerName).toBe('A')
    expect(run({ players: [players[0]], correctClientIds: ['a'] })?.winnerName).toBe('A')
    expect(
      run({ players: [players[0]], correctClientIds: ['a'], matchSize: 1 })?.winnerName,
    ).toBeNull()
  })
})

describe('computeAwards', () => {
  it('adds the speed bonus by rank and skips people outside the room', () => {
    const players = ['a', 'b', 'c', 'd'].map((id) => ({ clientId: id, name: id }))
    const order = ['stranger', 'b', 'a', 'd', 'c']
    const pick = (speed: boolean) =>
      computeAwards(players, order, 2, speed).map((x) => [x.clientId, x.points, x.bonus])
    expect(pick(true)).toEqual([
      ['b', 5, 3],
      ['a', 4, 2],
      ['d', 3, 1],
      ['c', 2, 0],
    ])
    expect(pick(false).every(([, points]) => points === 2)).toBe(true)
  })
})
