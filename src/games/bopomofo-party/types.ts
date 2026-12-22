export type BopomofoMode = 'pair' | 'topic'

export const BOPOMOFO_MODE_LABELS: Record<BopomofoMode, string> = {
  pair: '雙注音',
  topic: '主題＋單注音',
}

export interface BopomofoRound {
  roundId: number
  mode: BopomofoMode
  symbols: [string, string] | [string]
  topic?: string
  /** Per-slot animation version so rerolling one side does not flicker the other */
  symbolVersions?: [number, number] | [number]
  /** Topic animation version so rerolling only the symbol does not flicker the topic badge */
  topicVersion?: number
}

export interface BopomofoProjectorState {
  mode: BopomofoMode
  round: BopomofoRound
  /** When true, stage shows the 「準備好了嗎？」 cover instead of symbols */
  covered?: boolean
}

/** Stage label for a round; topic mode without a topic must not claim to have one. */
export function getBopomofoModeLabel(round: BopomofoRound): string {
  return round.mode === 'topic' && !round.topic ? '單注音' : BOPOMOFO_MODE_LABELS[round.mode]
}
