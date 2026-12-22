export type WordCueMode = 'bookend' | 'topic'

export const WORD_CUE_MODE_LABELS: Record<WordCueMode, string> = {
  bookend: '開頭＋結尾',
  topic: '主題＋單字母',
}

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
  round: WordCueRound
  /** When true, stage shows the 「準備好了嗎？」 cover instead of letters */
  covered?: boolean
}
