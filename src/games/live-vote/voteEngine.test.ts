import { describe, expect, it } from 'vitest'
import type { VoterRecord } from './types'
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

  it('deduplicates votes by clientId, requires non-blank name, allows changing vote, and ignores out-of-range options', () => {
    let votes: Record<string, VoterRecord> = {}
    votes = recordClientVote(votes, 'c1', '阿明', 0, 2)
    votes = recordClientVote(votes, 'c2', '小美', 1, 2)
    votes = recordClientVote(votes, 'c1', '阿明', 1, 2) // c1 changes vote to option 1
    votes = recordClientVote(votes, 'c3', '   ', 0, 2) // blank name -> ignored
    votes = recordClientVote(votes, 'c4', '凱文', 5, 2) // out of bounds -> ignored

    expect(votes).toEqual({
      c1: { optionIndex: 1, name: '阿明' },
      c2: { optionIndex: 1, name: '小美' },
    })
  })

  it('computes none (pure tally), majority, and minority winners with voter names', () => {
    const votes: Record<string, VoterRecord> = {
      c1: { optionIndex: 0, name: '阿明' },
      c2: { optionIndex: 0, name: '小美' },
      c3: { optionIndex: 0, name: '凱文' },
      c4: { optionIndex: 1, name: '小華' },
    }

    const pure = tallyVotes(votes, 3, 'none')
    expect(pure.counts).toEqual([3, 1, 0])
    expect(pure.percentages).toEqual([75, 25, 0])
    expect(pure.totalVotes).toBe(4)
    expect(pure.winnerIndices).toEqual([])
    expect(pure.votersByOption).toEqual([['阿明', '小美', '凱文'], ['小華'], []])

    const maj = tallyVotes(votes, 3, 'majority')
    expect(maj.winnerIndices).toEqual([0])

    const min = tallyVotes(votes, 3, 'minority')
    expect(min.winnerIndices).toEqual([1])
  })

  it('supports tied winners and empty votes cleanly', () => {
    expect(tallyVotes({}, 2, 'majority').winnerIndices).toEqual([])
    expect(
      tallyVotes(
        {
          c1: { optionIndex: 0, name: 'A' },
          c2: { optionIndex: 1, name: 'B' },
        },
        2,
        'minority',
      ).winnerIndices,
    ).toEqual([0, 1])
  })
})
