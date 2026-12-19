export const REVEAL_EASE = [0.22, 1, 0.36, 1] as const

export interface AnswerTarget {
  charIndex: number
  x: number
  y: number
}

export interface AnswerTargetsResult {
  targets: AnswerTarget[]
  fontSize: number
}

export interface PartFlightTiming {
  delay: number
  duration: number
}

export interface RevealTimeline {
  mode: 'full' | 'reduced'
  totalDuration: number
  colorStart: number
  colorDuration: number
  flyStart: number
  flyEnd: number
  flyEase: readonly [number, number, number, number]
  partFlights: PartFlightTiming[]
  assembleStart: number
  assembleDuration: number
  answerScaleKeyframes: number[]
}

export interface BuildRevealTimelineOptions {
  partCount: number
  skipColorPhase: boolean
  reducedMotion: boolean
}

const ANSWER_FONT_RATIO_BY_COUNT: Record<number, number> = {
  1: 0.34,
  2: 0.28,
  3: 0.22,
  4: 0.18,
  5: 0.145,
  6: 0.125,
}

const STAGE_COLOR_DURATION = 0.3
const STAGE_FLY_WINDOW = 0.6
const STAGE_ASSEMBLE_DURATION = 0.3
const REDUCED_FADE_DURATION = 0.28
const BASE_STAGGER_SECONDS = 0.05
const MAX_STAGGER_SPREAD = 0.24

export function computeAnswerTargets(
  charCount: number,
  canvasSize: number,
): AnswerTargetsResult {
  if (charCount <= 0) {
    return { targets: [], fontSize: 0 }
  }

  const padding = canvasSize * 0.08
  const usableWidth = canvasSize - padding * 2
  const preferredRatio =
    ANSWER_FONT_RATIO_BY_COUNT[charCount] ??
    Math.min(0.125, 0.72 / Math.max(charCount, 1))

  let fontSize = canvasSize * preferredRatio
  let gap = fontSize * 0.18
  const totalWidth = charCount * fontSize + (charCount - 1) * gap

  if (totalWidth > usableWidth) {
    const scale = usableWidth / totalWidth
    fontSize *= scale
    gap *= scale
  }

  const finalWidth = charCount * fontSize + (charCount - 1) * gap
  const startX = (canvasSize - finalWidth) / 2 + fontSize / 2
  const centerY = canvasSize / 2

  const targets: AnswerTarget[] = Array.from({ length: charCount }, (_, idx) => ({
    charIndex: idx,
    x: startX + idx * (fontSize + gap),
    y: centerY,
  }))

  return { targets, fontSize }
}

export function buildRevealTimeline({
  partCount,
  skipColorPhase,
  reducedMotion,
}: BuildRevealTimelineOptions): RevealTimeline {
  const safeCount = Math.max(0, partCount)

  if (reducedMotion) {
    return {
      mode: 'reduced',
      totalDuration: REDUCED_FADE_DURATION,
      colorStart: 0,
      colorDuration: 0,
      flyStart: 0,
      flyEnd: 0,
      flyEase: REVEAL_EASE,
      partFlights: Array.from({ length: safeCount }, () => ({
        delay: 0,
        duration: 0,
      })),
      assembleStart: 0,
      assembleDuration: REDUCED_FADE_DURATION,
      answerScaleKeyframes: [1, 1],
    }
  }

  const colorDuration = skipColorPhase ? 0 : STAGE_COLOR_DURATION
  const flyStart = colorDuration
  const flyEnd = flyStart + STAGE_FLY_WINDOW
  const assembleStart = flyEnd
  const assembleDuration = STAGE_ASSEMBLE_DURATION
  const totalDuration = assembleStart + assembleDuration

  const step =
    safeCount <= 1
      ? 0
      : Math.min(BASE_STAGGER_SECONDS, MAX_STAGGER_SPREAD / (safeCount - 1))

  const partFlights: PartFlightTiming[] = Array.from(
    { length: safeCount },
    (_, idx) => {
      const offset = idx * step
      const delay = flyStart + offset
      const duration = Math.max(0.3, flyEnd - delay)
      return { delay, duration }
    },
  )

  return {
    mode: 'full',
    totalDuration,
    colorStart: 0,
    colorDuration,
    flyStart,
    flyEnd,
    flyEase: REVEAL_EASE,
    partFlights,
    assembleStart,
    assembleDuration,
    answerScaleKeyframes: [0.92, 1.04, 1],
  }
}
