export interface VoterRecord {
  optionIndex: number
  name: string
}

export interface VoteTallyResult {
  counts: number[]
  percentages: number[]
  totalVotes: number
  votersByOption: string[][]
}

export interface QuizOption {
  text: string
  correct: boolean
}

/** Host-private: holds the answers, never broadcast as is. */
export interface QuizQuestion {
  question: string
  options: QuizOption[]
}

export type LiveVoteProjectorState =
  | { mode: 'standby' }
  | {
      mode: 'voting'
      roundId: number
      question: string
      options: string[]
      totalVotes: number
      /** Only whether an answer exists; which one stays on the host until reveal. */
      hasAnswer: boolean
    }
  | {
      mode: 'revealed'
      roundId: number
      question: string
      options: string[]
      counts: number[]
      percentages: number[]
      totalVotes: number
      /** Empty for a plain poll */
      correctIndices: number[]
      /** Present only when host enables 公開投票名單 */
      votersByOption?: string[][]
    }
