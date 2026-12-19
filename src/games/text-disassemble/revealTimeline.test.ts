import { describe, expect, it } from 'vitest'
import {
  buildRevealTimeline,
  computeAnswerTargets,
  computePartRevealTarget,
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

  it('builds a three-stage timeline with a hold pause before popping the final character in monochrome mode', () => {
    const timeline = buildRevealTimeline({
      partCount: 4,
      skipColorPhase: false,
      reducedMotion: false,
    })

    expect(timeline.mode).toBe('full')
    expect(timeline.totalDuration).toBeCloseTo(2.0, 5)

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

    // Hold pause: 900 ~ 1550ms so players can inspect assembled parts before reveal
    // Stage 3: 1550 ~ 2000ms part fade-out + full char pop-in (0.92 -> 1.04 -> 1.0)
    expect(timeline.assembleStart).toBeCloseTo(1.55, 5)
    expect(timeline.assembleDuration).toBeCloseTo(0.45, 5)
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
    expect(timeline.assembleStart).toBeCloseTo(1.25, 5)
    expect(timeline.totalDuration).toBeCloseTo(1.7, 5)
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

  it('computes distinct spatial reveal targets and aspect-fitted scaleX/scaleY from targetSlot', () => {
    const answerTarget = { charIndex: 0, x: 300, y: 300 }
    const answerFontSize = 200

    const leftPart = computePartRevealTarget(
      { fontSize: 100, targetSlot: { x: 0, y: 0, w: 0.5, h: 1 } },
      answerTarget,
      answerFontSize,
    )
    const rightPart = computePartRevealTarget(
      { fontSize: 100, targetSlot: { x: 0.5, y: 0, w: 0.5, h: 1 } },
      answerTarget,
      answerFontSize,
    )

    // Left and right parts land on opposite sides of the character center (300)
    expect(leftPart.x).toBeCloseTo(250, 5)
    expect(rightPart.x).toBeCloseTo(350, 5)
    expect(leftPart.y).toBeCloseTo(300, 5)
    expect(rightPart.y).toBeCloseTo(300, 5)
    expect(leftPart.x).not.toBe(answerTarget.x)
    expect(rightPart.x).not.toBe(answerTarget.x)

    // Aspect scaling: w=0.5 -> rawScaleX = (200*0.5)/100 = 1.0, h=1 -> rawScaleY = 2.0 -> clamped to 1.35
    expect(leftPart.scaleX).toBeCloseTo(1, 5)
    expect(leftPart.scaleY).toBeCloseTo(1.35, 5)
    expect(leftPart.scaleX).toBeLessThan(leftPart.scaleY)

    // Quadrant slots (e.g. 八 top-right vs 厶 bottom-right in fine 松)
    const topRight = computePartRevealTarget(
      { fontSize: 120, targetSlot: { x: 0.5, y: 0, w: 0.5, h: 0.5 } },
      answerTarget,
      answerFontSize,
    )
    const bottomRight = computePartRevealTarget(
      { fontSize: 120, targetSlot: { x: 0.5, y: 0.5, w: 0.5, h: 0.5 } },
      answerTarget,
      answerFontSize,
    )
    expect(topRight.x).toBeCloseTo(350, 5)
    expect(topRight.y).toBeCloseTo(250, 5)
    expect(bottomRight.x).toBeCloseTo(350, 5)
    expect(bottomRight.y).toBeCloseTo(350, 5)
  })

  it('falls back to character center when targetSlot is omitted and clamps extreme scales to [0.45, 1.35]', () => {
    const answerTarget = { charIndex: 0, x: 240, y: 300 }

    const fallback = computePartRevealTarget(
      { fontSize: 100 },
      answerTarget,
      100,
    )
    expect(fallback).toEqual({ x: 240, y: 300, scaleX: 1, scaleY: 1 })

    const tinySlot = computePartRevealTarget(
      { fontSize: 200, targetSlot: { x: 0, y: 0, w: 0.1, h: 0.1 } },
      answerTarget,
      100,
    )
    expect(tinySlot.scaleX).toBeCloseTo(0.45, 5)
    expect(tinySlot.scaleY).toBeCloseTo(0.45, 5)

    const hugeRatio = computePartRevealTarget(
      { fontSize: 40, targetSlot: { x: 0, y: 0, w: 1, h: 1 } },
      answerTarget,
      200,
    )
    expect(hugeRatio.scaleX).toBeCloseTo(1.35, 5)
    expect(hugeRatio.scaleY).toBeCloseTo(1.35, 5)
  })
})
