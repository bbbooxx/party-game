export type CaseMode = 'upper' | 'lower' | 'title' | 'preserve'

export type LayoutMode = 'row' | 'scatter'

export type ScramblePhase = 'scrambled' | 'revealed'

export type MotionPreference = 'full' | 'reduced'

export interface ScrambleLetter {
  /** Stable unique id for Framer Motion tracking across scramble <-> reveal */
  id: string
  /** Original character from the sanitized answer (preserves input casing) */
  char: string
  /** Index of the word this letter belongs to (0-based) */
  wordIndex: number
  /** Character index inside its word (0-based) */
  charIndexInWord: number
  /** Target index among all non-space letters in the answer (0-based) */
  targetIndex: number
  /** Position in the scrambled sequence (0-based) */
  scrambledIndex: number
}

export interface ScramblePuzzle {
  /** Sanitized original answer preserving input casing and single spaces */
  answer: string
  /** Word lengths grouped by space, e.g. "ICE CREAM" -> [3, 5] */
  wordLengths: number[]
  /** Scrambled letters arranged in word-grouped scrambled order */
  letters: ScrambleLetter[]
}

export interface PlacedLetter {
  id: string
  /** Display character after applying CaseMode */
  displayChar: string
  /** Word index this letter belongs to */
  wordIndex: number
  /** Target index in the full answer (without spaces) */
  targetIndex: number
  /** Center X coordinate in normalized canvas space (0..canvasSize) */
  x: number
  /** Center Y coordinate in normalized canvas space (0..canvasSize) */
  y: number
  /** Rendered card width in normalized canvas units */
  width: number
  /** Rendered card height in normalized canvas units */
  height: number
  /** Font size in normalized canvas units */
  fontSize: number
  /** Rotation in degrees (-18..18 in scatter mode, 0 in row mode) */
  rotation: number
}

export interface ScrambleLayout {
  canvasSize: number
  items: PlacedLetter[]
  scaleFactor: number
}

/**
 * Spoiler-safe placed letter sent over BroadcastChannel.
 * Strips `wordIndex` and `targetIndex` and uses an opaque `tile-${scrambledIndex}` id.
 */
export type ProjectedPlacedLetter = Omit<
  PlacedLetter,
  'wordIndex' | 'targetIndex'
>

export interface ProjectedScrambleLayout {
  canvasSize: number
  items: ProjectedPlacedLetter[]
  scaleFactor: number
}

export interface ScramblePreset {
  id: string
  answer: string
  category: string
  hint: string
  /** Direct Chinese meaning shown only after the answer is revealed */
  meaning?: string
}

/**
 * Safe projector payload sent over BroadcastChannel.
 * In `scrambled` phase, `answer` and `answerLayout` are strictly omitted,
 * `layout.items` strip `wordIndex` / `targetIndex` and use opaque ids,
 * `hintText` is omitted unless `showHintText` is true, and
 * `firstLetters` is omitted unless `showFirstLetter` is true.
 */
export type EnglishScrambleProjectorState =
  | { phase: 'standby' }
  | {
      phase: 'scrambled' | 'revealed'
      layoutMode: LayoutMode
      caseMode: CaseMode
      layout: ProjectedScrambleLayout
      showWordLengths: boolean
      wordLengths?: number[]
      showFirstLetter: boolean
      firstLetters?: string[]
      showHintText: boolean
      hintText?: string
      revealRunId: number
      motionPreference: MotionPreference
      /** Only present when phase === 'revealed' */
      answer?: string
      /** Only present when phase === 'revealed' */
      meaning?: string
      /** Only present when phase === 'revealed' */
      answerLayout?: ProjectedScrambleLayout
    }
