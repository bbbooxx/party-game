export type BopomofoMode = 'pair' | 'topic'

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
