export type WordCueMode = 'bookend' | 'topic'
export type WordCueCase = 'upper' | 'lower'

export interface WordCueRound {
  roundId: number
  mode: WordCueMode
  letters: [string, string] | [string]
  topic?: string
  /** Per-slot animation version so rerolling one side does not flicker the other */
  letterVersions: [number, number] | [number]
  /** Topic animation version so rerolling only the letter does not flicker the topic badge */
  topicVersion?: number
}

export interface WordCueProjectorState {
  mode: WordCueMode
  letterCase: WordCueCase
  round: WordCueRound
}
