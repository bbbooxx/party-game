export type BopomofoMode = 'pair' | 'topic'

export interface BopomofoRound {
  roundId: number
  mode: BopomofoMode
  symbols: [string, string] | [string]
  topic?: string
}

export interface BopomofoProjectorState {
  mode: BopomofoMode
  round: BopomofoRound
}
