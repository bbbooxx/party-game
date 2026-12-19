export interface TargetSlot {
  /** Normalized left offset in [0, 1] within parent character 1x1 box */
  x: number
  /** Normalized top offset in [0, 1] within parent character 1x1 box */
  y: number
  /** Normalized width in (0, 1] within parent character 1x1 box */
  w: number
  /** Normalized height in (0, 1] within parent character 1x1 box */
  h: number
}

export interface PartItem {
  id: string
  text: string
  charIndex: number
  targetSlot?: TargetSlot
}

export interface BoundingBox {
  left: number
  right: number
  top: number
  bottom: number
  width: number
  height: number
}

export interface PlacedPart extends PartItem {
  /** Center X coordinate in canvas units (0..canvasSize) */
  x: number
  /** Center Y coordinate in canvas units (0..canvasSize) */
  y: number
  fontSize: number
  rotation: number
  scale: number
  box: BoundingBox
}

export interface LayoutOptions {
  canvasSize?: number
  padding?: number
  /** Safe bottom clearance reserved for bottom hint overlays (defaults to max(padding, 64)) */
  bottomPadding?: number
  baseFontSize?: number
  /** Enable hard-mode rotation (±20°~25°) and scale (0.75~1.25) */
  enableTransform?: boolean
  /** Minimum gap between any two part bounding boxes */
  minGap?: number
  /** Max placement retry attempts before shrinking fontSize by 10% */
  maxRetries?: number
  /** Custom deterministic RNG returning [0, 1) */
  rng?: () => number
}

export interface LayoutResult {
  items: PlacedPart[]
  canvasSize: number
  padding: number
  baseFontSize: number
  fontSize: number
  shrinkCount: number
}

export interface PuzzlePreset {
  id: string
  answer: string
  category: string
  parts: PartItem[]
}

export type DecomposeDepth = 'standard' | 'fine'

export interface DecomposeNode {
  id: string
  text: string
  expanded: boolean
  canExpand: boolean
  targetSlot?: TargetSlot
  children?: DecomposeNode[]
}

export interface CharTree {
  char: string
  charIndex: number
  root: DecomposeNode
  parts: PartItem[]
}

export interface DecomposeOptions {
  /** 'standard' expands one level; 'fine' expands recursively until atomic whitelist */
  depth?: DecomposeDepth
  /** Max characters accepted by decomposeWord (default 6) */
  maxLength?: number
  /** Predicate to guard against unsupported/missing-glyph components (injected by Ticket 03) */
  isSupportedComponent?: (text: string) => boolean
  /** Optional custom IDS dictionary override */
  idsMap?: Readonly<Record<string, string>>
  /** Optional custom atomic component whitelist override */
  atomicWhitelist?: ReadonlySet<string>
}

export interface WordDecomposition {
  sanitized: string
  chars: CharTree[]
  parts: PartItem[]
}

export type DifficultyLevel = 'easy' | 'normal' | 'hard'

export type PuzzlePhase = 'scrambled' | 'revealed'

export type MotionPreference = 'auto' | 'full' | 'reduced'

export interface GameSettings {
  difficulty: DifficultyLevel
  colorByChar: boolean
  showCharCount: boolean
  fineDecompose: boolean
  enableTransform: boolean
}

export interface SafePlacedPart
  extends Omit<PlacedPart, 'charIndex' | 'targetSlot'> {
  charIndex?: number
  targetSlot?: TargetSlot
  color?: string
}

export interface SafeProjectorLayoutResult extends Omit<LayoutResult, 'items'> {
  items: SafePlacedPart[]
}

export type TextDisassembleProjectorState =
  | {
      mode: 'standby'
    }
  | {
      mode: 'playing'
      layout: LayoutResult | SafeProjectorLayoutResult
      colorByChar: boolean
      showCharCount: boolean
      charCount: number
      phase: PuzzlePhase
      revealRunId: number
      skipColorPhase: boolean
      motionPreference?: MotionPreference
      /** Only populated when phase === 'revealed' to prevent spoiler leaks */
      answerChars?: string[]
    }
