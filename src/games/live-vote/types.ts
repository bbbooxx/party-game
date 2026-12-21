export type VoteRule = 'majority' | 'minority'

export type LiveVotePhase = 'standby' | 'voting' | 'revealed'

export interface VoteTallyResult {
  counts: number[]
  percentages: number[]
  totalVotes: number
  winnerIndices: number[]
}

export type LiveVoteProjectorState =
  | { mode: 'standby' }
  | {
      mode: 'voting'
      roundId: number
      rule: VoteRule
      question: string
      options: string[]
      totalVotes: number
    }
  | {
      mode: 'revealed'
      roundId: number
      rule: VoteRule
      question: string
      options: string[]
      counts: number[]
      percentages: number[]
      totalVotes: number
      winnerIndices: number[]
    }
