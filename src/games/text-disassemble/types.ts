export interface PartItem {
  id: string
  text: string
  charIndex: number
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
