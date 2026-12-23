export interface VoterRecord {
  /** The phone: one vote per question, whatever name it uses */
  clientId: string
  optionIndex: number
  name: string
  /** Arrival order of this choice; changing the answer moves to the back of the queue */
  seq: number
}

/** Phone → host. */
export interface VoteAction {
  roundId: number
  optionIndex: number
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
  /** For a correct answer; omitted = 1 */
  points?: number
}

export type QuizMode = 'score' | 'elimination'

export interface QuizPlayer {
  /** Roster member id, like every other id in this file unless it says phone */
  id: string
  name: string
}

/** What one phone answered on the open question, and the name it used then */
export interface PhoneAnswer {
  id: string
  optionIndex: number
}

/**
 * Who is out in 淘汰制. The phone is what counts, so a new name never revives it. A preset name is
 * out too: the next phone that claims it only watches, until it takes another name.
 */
export interface EliminatedRecord {
  phones: ReadonlySet<string>
  ids: ReadonlySet<string>
}

/** Outcome of one elimination round, frozen at reveal. */
export interface EliminationResult {
  /** Knocked out by this question */
  outIds: string[]
  aliveCount: number
  /** No surviving player got it right, so nobody is out */
  allWrong: boolean
  /** Set when one player is left standing in a match that had more */
  winnerName: string | null
}

/** What one player earned on a question. */
export interface QuizAward {
  /** Null once the room it was earned in is closed: nobody in the next one may see it as theirs */
  id: string | null
  name: string
  /** Total earned, bonus included */
  points: number
  /** 搶快加分 part; 0 when not among the fastest */
  bonus: number
}

/** Rules shown on the stage while a question with an answer is open or revealed. */
interface QuestionRules {
  points?: number
  speedBonus?: boolean
}

export type LiveVoteProjectorState =
  | { mode: 'standby' }
  | (QuestionRules & {
      mode: 'voting'
      roundId: number
      question: string
      options: string[]
      totalVotes: number
      /** Only whether an answer exists; which one stays on the host until reveal. */
      hasAnswer: boolean
      /** Timed questions only, ticked by the host; 0 = answers closed, waiting for the reveal */
      remainingSeconds?: number
      /** 淘汰制 only: players already out, who may just watch */
      eliminatedIds?: string[]
    })
  | (QuestionRules & {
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
      /** Fastest first. Optional: a host page still on an older build does not send it */
      awards?: QuizAward[]
      /** Players whose counted answer is correct; the phone's own memory may differ */
      correctIds?: string[]
      /** Players whose answer was counted (not what they chose) */
      votedIds?: string[]
      /** Present only when host enables 公開投票名單 */
      votersByOption?: string[][]
    })
