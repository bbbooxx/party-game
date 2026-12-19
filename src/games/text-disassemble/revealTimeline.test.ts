import { describe, expect, it } from 'vitest'
import {
  buildRevealTimeline,
  computeAnswerTargets,
  REVEAL_EASE,
} from './revealTimeline'

describe('revealTimeline', () => {
  it('computes centered horizontal answer targets inside canvas bounds for 1 to 6 characters', () => {
    const canvasSize = 600

    for (let count = 1; count <= 6; count++) {
      const { targets, fontSize } = computeAnswerTargets(count, canvasSize)

      expect(targets).toHaveLength(count)
      expect(fontSize).toBeGreaterThan(0)

      for (let i = 0; i < count; i++) {
        expect(targets[i].y).toBe(canvasSize / 2)
        expect(targets[i].x).toBeGreaterThan(fontSize / 2)
        expect(targets[i].x).toBeLessThan(canvasSize - fontSize / 2)
        if (i > 0) {
          expect(targets[i].x).toBeGreaterThan(targets[i - 1].x)
        }
      }

      // Symmetric around canvas center
      const firstDist = targets[0].x
      const lastDist = canvasSize - targets[count - 1].x
      expect(firstDist).toBeCloseTo(lastDist, 5)
    }
  })

  it('builds a 1.2s three-stage timeline in monochrome mode (color -> staggered fly -> pop assemble)', () => {
    const timeline = buildRevealTimeline({
      partCount: 4,
      skipColorPhase: false,
      reducedMotion: false,
    })

    expect(timeline.mode).toBe('full')
    expect(timeline.totalDuration).toBeCloseTo(1.2, 5)

    // Stage 1: 0 ~ 300ms color grouping
    expect(timeline.colorStart).toBe(0)
    expect(timeline.colorDuration).toBeCloseTo(0.3, 5)

    // Stage 2: 300 ~ 900ms staggered flight with deceleration ease
    expect(timeline.flyStart).toBeCloseTo(0.3, 5)
    expect(timeline.flyEnd).toBeCloseTo(0.9, 5)
    expect(timeline.flyEase).toEqual(REVEAL_EASE)
    expect(timeline.partFlights).toHaveLength(4)

    for (let i = 0; i < 4; i++) {
      const flight = timeline.partFlights[i]
      expect(flight.delay).toBeGreaterThanOrEqual(0.3)
      expect(flight.delay + flight.duration).toBeCloseTo(0.9, 5)
      if (i > 0) {
        const stagger = flight.delay - timeline.partFlights[i - 1].delay
        expect(stagger).toBeGreaterThanOrEqual(0.04)
        expect(stagger).toBeLessThanOrEqual(0.06)
      }
    }

    // Stage 3: 900 ~ 1200ms part fade-out + full char pop-in (0.92 -> 1.04 -> 1.0)
    expect(timeline.assembleStart).toBeCloseTo(0.9, 5)
    expect(timeline.assembleDuration).toBeCloseTo(0.3, 5)
    expect(timeline.answerScaleKeyframes).toEqual([0.92, 1.04, 1])
  })

  it('skips stage 1 (color grouping) when colorByChar is already enabled', () => {
    const timeline = buildRevealTimeline({
      partCount: 4,
      skipColorPhase: true,
      reducedMotion: false,
    })

    expect(timeline.mode).toBe('full')
    expect(timeline.colorDuration).toBe(0)
    expect(timeline.flyStart).toBe(0)
    expect(timeline.flyEnd).toBeCloseTo(0.6, 5)
    expect(timeline.assembleStart).toBeCloseTo(0.6, 5)
    expect(timeline.totalDuration).toBeCloseTo(0.9, 5)
    expect(timeline.partFlights[0].delay).toBe(0)
  })

  it('keeps all staggered flights finishing cleanly within stage 2 even with many parts', () => {
    const timeline = buildRevealTimeline({
      partCount: 16,
      skipColorPhase: false,
      reducedMotion: false,
    })

    for (const flight of timeline.partFlights) {
      expect(flight.delay).toBeGreaterThanOrEqual(0.3)
      expect(flight.duration).toBeGreaterThanOrEqual(0.3)
      expect(flight.delay + flight.duration).toBeCloseTo(0.9, 5)
    }
  })

  it('degrades to gentle cross-fade without flight or bounce when prefers-reduced-motion is enabled', () => {
    const timeline = buildRevealTimeline({
      partCount: 5,
      skipColorPhase: false,
      reducedMotion: true,
    })

    expect(timeline.mode).toBe('reduced')
    expect(timeline.colorDuration).toBe(0)
    expect(timeline.flyStart).toBe(0)
    expect(timeline.flyEnd).toBe(0)
    expect(timeline.assembleStart).toBe(0)
    expect(timeline.assembleDuration).toBeGreaterThan(0)
    expect(timeline.answerScaleKeyframes).toEqual([1, 1])
    for (const flight of timeline.partFlights) {
      expect(flight.duration).toBe(0)
    }
  })
})
