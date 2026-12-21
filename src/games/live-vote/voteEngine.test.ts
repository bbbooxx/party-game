import { describe, expect, it } from 'vitest'
import {
  canStartVote,
  recordClientVote,
  sanitizeOptions,
  tallyVotes,
} from './voteEngine'

describe('voteEngine', () => {
  it('validates at least 2 non-empty options and caps at 4', () => {
    expect(canStartVote(['', ''])).toBe(false)
    expect(canStartVote(['拉麵', '   '])).toBe(false)
    expect(canStartVote(['拉麵', '壽司'])).toBe(true)
    expect(sanitizeOptions(['A', 'B', 'C', 'D', 'E'])).toEqual([
      'A',
      'B',
      'C',
      'D',
    ])
  })

  it('deduplicates votes by clientId, allows changing vote before reveal, and ignores out-of-range options', () => {
    let votes: Record<string, number> = {}
    votes = recordClientVote(votes, 'c1', 0, 2)
    votes = recordClientVote(votes, 'c2', 1, 2)
    votes = recordClientVote(votes, 'c1', 1, 2) // c1 changes vote to option 1
    votes = recordClientVote(votes, 'c3', 5, 2) // out of bounds -> ignored

    expect(votes).toEqual({ c1: 1, c2: 1 })
  })

  it('computes majority and minority winners (excluding 0-vote options for minority)', () => {
    const votes = { c1: 0, c2: 0, c3: 0, c4: 1 }

    const maj = tallyVotes(votes, 3, 'majority')
    expect(maj.counts).toEqual([3, 1, 0])
    expect(maj.percentages).toEqual([75, 25, 0])
    expect(maj.totalVotes).toBe(4)
    expect(maj.winnerIndices).toEqual([0])

    const min = tallyVotes(votes, 3, 'minority')
    expect(min.winnerIndices).toEqual([1])
  })

  it('supports tied winners and empty votes cleanly', () => {
    expect(tallyVotes({}, 2, 'majority').winnerIndices).toEqual([])
    expect(tallyVotes({ c1: 0, c2: 1 }, 2, 'minority').winnerIndices).toEqual([
      0, 1,
    ])
  })
})
