export type VoteRule = 'none' | 'majority' | 'minority'

export type LiveVotePhase = 'standby' | 'voting' | 'revealed'

export interface VoterRecord {
  optionIndex: number
  name: string
}

export interface VoteTallyResult {
  counts: number[]
  percentages: number[]
  totalVotes: number
  winnerIndices: number[]
  votersByOption: string[][]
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
      /** Present only when host enables 公開投票名單 */
      votersByOption?: string[][]
    }
