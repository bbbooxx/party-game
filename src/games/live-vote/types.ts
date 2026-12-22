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

export type QuizMode = 'score' | 'elimination'

export interface QuizPlayer {
  clientId: string
  name: string
}

/** Outcome of one elimination round, frozen at reveal. */
export interface EliminationResult {
  /** Clients knocked out by this question */
  outIds: string[]
  aliveCount: number
  /** No surviving player got it right, so nobody is out */
  allWrong: boolean
  /** Set when one player is left standing in a match that had more */
  winnerName: string | null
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
      /** Timed questions only, ticked by the host; 0 = answers closed, waiting for the reveal */
      remainingSeconds?: number
      /** 淘汰制 only: clients already out, who may just watch */
      eliminatedIds?: string[]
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
      /** 淘汰制 only: includes players knocked out by this question */
      eliminatedIds?: string[]
      /** 淘汰制 with an answer only */
      elimination?: EliminationResult
      /** Present only when host enables 公開投票名單 */
      votersByOption?: string[][]
    }
