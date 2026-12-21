export type StroopColorId =
  | 'red'
  | 'blue'
  | 'green'
  | 'yellow'
  | 'purple'
  | 'orange'
  | 'pink'
  | 'brown'
  | 'gray'
  | 'black'

export type StroopLanguageMode = 'zh' | 'en' | 'mixed'

export type StroopPromptType = 'ink' | 'word'

export type StroopPromptMode = 'ink' | 'word' | 'random'

export interface StroopColorDef {
  id: StroopColorId
  zh: string
  en: string
  hex: string
}

export interface StroopConfig {
  language: StroopLanguageMode
  forceMismatch: boolean
  promptMode: StroopPromptMode
  intervalSeconds: number
}

export interface StroopCard {
  cardId: number
  wordColorId: StroopColorId
  inkColorId: StroopColorId
  displayText: string
  inkHex: string
  prompt: StroopPromptType
  /** Canonical answer (kept host-only; never sent in projector playing payload) */
  answerColorId: StroopColorId
  answerZh: string
  answerEn: string
}

/** Safe projector card without canonical answer fields */
export interface SafeStroopCard {
  cardId: number
  displayText: string
  inkHex: string
  prompt: StroopPromptType
}

export type StroopProjectorState =
  | { mode: 'standby' }
  | {
      mode: 'playing'
      card: SafeStroopCard
      autoPlaying: boolean
    }
