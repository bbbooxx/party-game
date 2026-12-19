import { describe, expect, it } from 'vitest'
import { layoutParts } from './layoutEngine'
import type { BoundingBox, PartItem } from './types'

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (1664525 * state + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function overlaps(a: BoundingBox, b: BoundingBox): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

const SAMPLE_PARTS: PartItem[] = [
  { id: '0-0', text: '木', charIndex: 0 },
  { id: '0-1', text: '公', charIndex: 0 },
  { id: '1-0', text: '氵', charIndex: 1 },
  { id: '1-1', text: '工', charIndex: 1 },
  { id: '2-0', text: '十', charIndex: 2 },
  { id: '2-1', text: '冂', charIndex: 2 },
  { id: '2-2', text: '干', charIndex: 2 },
  { id: '3-0', text: '亠', charIndex: 3 },
  { id: '3-1', text: '口', charIndex: 3 },
  { id: '3-2', text: '小', charIndex: 3 },
]

describe('layoutParts', () => {
  it('places all parts within canvas safe bounds without overlapping bounding boxes', () => {
    const canvasSize = 600
    const padding = 36

    const result = layoutParts(SAMPLE_PARTS, {
      canvasSize,
      padding,
      rng: createSeededRng(42),
    })

    expect(result.items).toHaveLength(SAMPLE_PARTS.length)

    for (const item of result.items) {
      expect(item.box.left).toBeGreaterThanOrEqual(padding)
      expect(item.box.right).toBeLessThanOrEqual(canvasSize - padding)
      expect(item.box.top).toBeGreaterThanOrEqual(padding)
      expect(item.box.bottom).toBeLessThanOrEqual(canvasSize - padding)
    }

    for (let i = 0; i < result.items.length; i++) {
      for (let j = i + 1; j < result.items.length; j++) {
        expect(overlaps(result.items[i].box, result.items[j].box)).toBe(false)
      }
    }
  })

  it('shrinks fontSize by 10% per backoff round and converges without overlap under high density', () => {
    const denseParts: PartItem[] = Array.from({ length: 30 }, (_, idx) => ({
      id: `dense-${idx}`,
      text: '木',
      charIndex: idx % 6,
    }))
    const canvasSize = 600
    const padding = 30
    const baseFontSize = 140

    const result = layoutParts(denseParts, {
      canvasSize,
      padding,
      baseFontSize,
      rng: createSeededRng(100),
    })

    expect(result.shrinkCount).toBeGreaterThan(0)
    expect(result.fontSize).toBeCloseTo(baseFontSize * Math.pow(0.9, result.shrinkCount), 4)
    expect(result.items).toHaveLength(denseParts.length)

    for (const item of result.items) {
      expect(item.box.left).toBeGreaterThanOrEqual(padding)
      expect(item.box.right).toBeLessThanOrEqual(canvasSize - padding)
      expect(item.box.top).toBeGreaterThanOrEqual(padding)
      expect(item.box.bottom).toBeLessThanOrEqual(canvasSize - padding)
    }

    for (let i = 0; i < result.items.length; i++) {
      for (let j = i + 1; j < result.items.length; j++) {
        expect(overlaps(result.items[i].box, result.items[j].box)).toBe(false)
      }
    }
  })

  it('enforces hard-mode rotation (±20°~25°) and scale (0.75~1.25) bounds without overlap', () => {
    const canvasSize = 600
    const padding = 32

    const result = layoutParts(SAMPLE_PARTS, {
      canvasSize,
      padding,
      enableTransform: true,
      rng: createSeededRng(777),
    })

    expect(result.items).toHaveLength(SAMPLE_PARTS.length)

    for (const item of result.items) {
      expect(Math.abs(item.rotation)).toBeGreaterThanOrEqual(20)
      expect(Math.abs(item.rotation)).toBeLessThanOrEqual(25)
      expect(item.scale).toBeGreaterThanOrEqual(0.75)
      expect(item.scale).toBeLessThanOrEqual(1.25)
      expect(item.box.left).toBeGreaterThanOrEqual(padding)
      expect(item.box.right).toBeLessThanOrEqual(canvasSize - padding)
      expect(item.box.top).toBeGreaterThanOrEqual(padding)
      expect(item.box.bottom).toBeLessThanOrEqual(canvasSize - padding)
    }

    for (let i = 0; i < result.items.length; i++) {
      for (let j = i + 1; j < result.items.length; j++) {
        expect(overlaps(result.items[i].box, result.items[j].box)).toBe(false)
      }
    }
  })

  it('produces a different non-overlapping scatter when reshuffled', () => {
    const first = layoutParts(SAMPLE_PARTS, { rng: createSeededRng(1) })
    const second = layoutParts(SAMPLE_PARTS, { rng: createSeededRng(2) })

    const movedCount = first.items.filter((item, idx) => {
      const other = second.items[idx]
      return Math.hypot(item.x - other.x, item.y - other.y) > 1
    }).length

    expect(movedCount).toBeGreaterThan(0)
  })

  it('handles empty parts list gracefully', () => {
    const result = layoutParts([])
    expect(result.items).toEqual([])
    expect(result.shrinkCount).toBe(0)
  })

  it('keeps rotation (±20°~25°), scale (0.75~1.25), and non-overlap intact across dense hard-mode seeds', () => {
    const denseParts: PartItem[] = Array.from({ length: 24 }, (_, idx) => ({
      id: `hard-${idx}`,
      text: '木',
      charIndex: idx % 6,
    }))
    const canvasSize = 600
    const padding = 30

    for (const seed of [11, 29, 97, 251]) {
      const result = layoutParts(denseParts, {
        canvasSize,
        padding,
        enableTransform: true,
        rng: createSeededRng(seed),
      })

      expect(result.items).toHaveLength(denseParts.length)
      for (const item of result.items) {
        expect(Math.abs(item.rotation)).toBeGreaterThanOrEqual(20)
        expect(Math.abs(item.rotation)).toBeLessThanOrEqual(25)
        expect(item.scale).toBeGreaterThanOrEqual(0.75)
        expect(item.scale).toBeLessThanOrEqual(1.25)
        expect(item.box.left).toBeGreaterThanOrEqual(padding)
        expect(item.box.right).toBeLessThanOrEqual(canvasSize - padding)
        expect(item.box.top).toBeGreaterThanOrEqual(padding)
        expect(item.box.bottom).toBeLessThanOrEqual(canvasSize - padding)
      }

      for (let i = 0; i < result.items.length; i++) {
        for (let j = i + 1; j < result.items.length; j++) {
          expect(overlaps(result.items[i].box, result.items[j].box)).toBe(false)
        }
      }
    }
  })

  it('reserves safe bottom clearance for the char-count hint circles even under high density', () => {
    const denseParts: PartItem[] = Array.from({ length: 28 }, (_, idx) => ({
      id: `bottom-guard-${idx}`,
      text: '木',
      charIndex: idx % 6,
    }))
    const canvasSize = 600
    const expectedBottomClearance = 64

    const result = layoutParts(denseParts, {
      canvasSize,
      enableTransform: true,
      rng: createSeededRng(2025),
    })

    expect(result.items).toHaveLength(denseParts.length)
    for (const item of result.items) {
      expect(item.box.bottom).toBeLessThanOrEqual(
        canvasSize - expectedBottomClearance,
      )
    }

    // Explicit bottomPadding override is respected
    const customResult = layoutParts(SAMPLE_PARTS, {
      canvasSize,
      padding: 36,
      bottomPadding: 96,
      rng: createSeededRng(99),
    })
    for (const item of customResult.items) {
      expect(item.box.bottom).toBeLessThanOrEqual(canvasSize - 96)
    }
  })
})
