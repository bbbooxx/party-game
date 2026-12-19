import type {
  BoundingBox,
  LayoutOptions,
  LayoutResult,
  PartItem,
  PlacedPart,
} from './types'

const DEFAULT_CANVAS_SIZE = 600
const DEFAULT_PADDING = 36
const DEFAULT_BOTTOM_PADDING = 64
const DEFAULT_MIN_GAP = 8
const DEFAULT_MAX_RETRIES = 40
const SHRINK_FACTOR = 0.9
const MAX_SHRINK_ROUNDS = 30
const GLYPH_MARGIN_FACTOR = 1.05

function computeBaseFontSize(
  count: number,
  canvasSize: number,
  padding: number,
  bottomPadding: number,
): number {
  if (count <= 0) return 0
  const usableWidth = Math.max(1, canvasSize - padding * 2)
  const usableHeight = Math.max(1, canvasSize - padding - bottomPadding)
  const usable = Math.min(usableWidth, usableHeight)
  const gridSide = Math.ceil(Math.sqrt(count))
  const estimated = (usable / gridSide) * 0.62
  const maxFont = usable * 0.24
  const minFont = 16
  return Math.max(minFont, Math.min(maxFont, estimated))
}

function computeBoundingBox(
  x: number,
  y: number,
  fontSize: number,
  scale: number,
  rotationDeg: number,
): BoundingBox {
  const baseSize = fontSize * scale * GLYPH_MARGIN_FACTOR
  const rad = (Math.abs(rotationDeg) * Math.PI) / 180
  const aabbSize = baseSize * (Math.cos(rad) + Math.sin(rad))
  const half = aabbSize / 2
  return {
    left: x - half,
    right: x + half,
    top: y - half,
    bottom: y + half,
    width: aabbSize,
    height: aabbSize,
  }
}

function boxesCollide(a: BoundingBox, b: BoundingBox, gap: number): boolean {
  return (
    a.left < b.right + gap &&
    a.right + gap > b.left &&
    a.top < b.bottom + gap &&
    a.bottom + gap > b.top
  )
}

function shuffleArray<T>(items: T[], rng: () => number): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

function sampleTransform(
  enableTransform: boolean,
  rng: () => number,
): { rotation: number; scale: number } {
  if (!enableTransform) {
    return { rotation: 0, scale: 1 }
  }
  const sign = rng() < 0.5 ? -1 : 1
  const magnitude = 20 + rng() * 5 // [20, 25]
  const rotation = sign * magnitude
  const scale = 0.75 + rng() * 0.5 // [0.75, 1.25]
  return { rotation, scale }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function tryPlaceAll(
  parts: PartItem[],
  fontSize: number,
  canvasSize: number,
  padding: number,
  bottomPadding: number,
  minGap: number,
  maxRetries: number,
  enableTransform: boolean,
  rng: () => number,
): PlacedPart[] | null {
  const count = parts.length
  const usableWidth = canvasSize - padding * 2
  const usableHeight = canvasSize - padding - bottomPadding
  if (usableWidth <= 0 || usableHeight <= 0) {
    return null
  }
  const cols = Math.ceil(Math.sqrt(count))
  const rows = Math.ceil(count / cols)
  const cellWidth = usableWidth / cols
  const cellHeight = usableHeight / rows

  const cellIndices = shuffleArray(
    Array.from({ length: cols * rows }, (_, idx) => idx),
    rng,
  )

  const placed: PlacedPart[] = []

  for (let i = 0; i < count; i++) {
    const part = parts[i]
    const cellIdx = cellIndices[i]
    const col = cellIdx % cols
    const row = Math.floor(cellIdx / cols)

    const cellLeft = padding + col * cellWidth
    const cellTop = padding + row * cellHeight

    let placedItem: PlacedPart | null = null

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const { rotation, scale } = sampleTransform(enableTransform, rng)
      const probeBox = computeBoundingBox(0, 0, fontSize, scale, rotation)
      const half = probeBox.width / 2
      const epsilon = 1e-6

      const minX = padding + half + epsilon
      const maxX = canvasSize - padding - half - epsilon
      const minY = padding + half + epsilon
      const maxY = canvasSize - bottomPadding - half - epsilon
      if (minX > maxX || minY > maxY) {
        return null
      }

      let x: number
      let y: number

      if (attempt < Math.floor(maxRetries * 0.6)) {
        // Grid jitter within assigned cell
        const jitterX = (rng() - 0.5) * cellWidth * 0.85
        const jitterY = (rng() - 0.5) * cellHeight * 0.85
        x = clamp(cellLeft + cellWidth / 2 + jitterX, minX, maxX)
        y = clamp(cellTop + cellHeight / 2 + jitterY, minY, maxY)
      } else {
        // Fallback: sample anywhere inside safe bounds
        x = minX + rng() * (maxX - minX)
        y = minY + rng() * (maxY - minY)
      }

      const box = computeBoundingBox(x, y, fontSize, scale, rotation)
      const hasCollision = placed.some((other) => boxesCollide(box, other.box, minGap))
      if (!hasCollision) {
        placedItem = {
          ...part,
          x,
          y,
          fontSize,
          rotation,
          scale,
          box,
        }
        break
      }
    }

    if (!placedItem) {
      return null
    }
    placed.push(placedItem)
  }

  return placed
}

export function layoutParts(
  parts: PartItem[],
  options: LayoutOptions = {},
): LayoutResult {
  const canvasSize = options.canvasSize ?? DEFAULT_CANVAS_SIZE
  const padding = options.padding ?? DEFAULT_PADDING
  const bottomPadding =
    options.bottomPadding ?? Math.max(padding, DEFAULT_BOTTOM_PADDING)
  const minGap = options.minGap ?? DEFAULT_MIN_GAP
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES
  const enableTransform = options.enableTransform ?? false
  const rng = options.rng ?? Math.random

  if (parts.length === 0) {
    return {
      items: [],
      canvasSize,
      padding,
      baseFontSize: 0,
      fontSize: 0,
      shrinkCount: 0,
    }
  }

  const baseFontSize =
    options.baseFontSize ??
    computeBaseFontSize(parts.length, canvasSize, padding, bottomPadding)

  let fontSize = baseFontSize
  let shrinkCount = 0

  for (let round = 0; round <= MAX_SHRINK_ROUNDS; round++) {
    const placed = tryPlaceAll(
      parts,
      fontSize,
      canvasSize,
      padding,
      bottomPadding,
      minGap,
      maxRetries,
      enableTransform,
      rng,
    )
    if (placed) {
      return {
        items: placed,
        canvasSize,
        padding,
        baseFontSize,
        fontSize,
        shrinkCount,
      }
    }
    shrinkCount += 1
    fontSize *= SHRINK_FACTOR
  }

  // Deterministic non-overlapping grid fallback to guarantee 100% convergence
  const usableWidth = Math.max(1, canvasSize - padding * 2)
  const usableHeight = Math.max(1, canvasSize - padding - bottomPadding)
  const cols = Math.ceil(Math.sqrt(parts.length))
  const rows = Math.ceil(parts.length / cols)
  const cellWidth = usableWidth / cols
  const cellHeight = usableHeight / rows
  const maxAabb = Math.max(1, Math.min(cellWidth, cellHeight) - minGap)
  const worstRotationFactor = enableTransform
    ? Math.cos((25 * Math.PI) / 180) + Math.sin((25 * Math.PI) / 180)
    : 1
  const worstScale = enableTransform ? 1.25 : 1
  const safeFontSize = Math.min(
    fontSize,
    maxAabb / (GLYPH_MARGIN_FACTOR * worstRotationFactor * worstScale),
  )

  const fallbackItems: PlacedPart[] = parts.map((part, idx) => {
    const col = idx % cols
    const row = Math.floor(idx / cols)
    const x = padding + (col + 0.5) * cellWidth
    const y = padding + (row + 0.5) * cellHeight
    const { rotation, scale } = sampleTransform(enableTransform, rng)
    const box = computeBoundingBox(x, y, safeFontSize, scale, rotation)
    return {
      ...part,
      x,
      y,
      fontSize: safeFontSize,
      rotation,
      scale,
      box,
    }
  })

  return {
    items: fallbackItems,
    canvasSize,
    padding,
    baseFontSize,
    fontSize: safeFontSize,
    shrinkCount,
  }
}
