import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { getCharColor, PAPER_THEME } from '../../../platform/theme'
import {
  buildRevealTimeline,
  computeAnswerTargets,
  computePartRevealTarget,
} from '../revealTimeline'
import type {
  LayoutResult,
  MotionPreference,
  PuzzlePhase,
  SafeProjectorLayoutResult,
} from '../types'
import { RadicalGlyph } from './RadicalGlyph'

export interface PuzzleCanvasProps {
  layout: LayoutResult | SafeProjectorLayoutResult
  answerChars?: string[]
  colorByChar?: boolean
  showCharCount?: boolean
  charCount?: number
  phase?: PuzzlePhase
  revealRunId?: number
  skipColorPhase?: boolean
  motionPreference?: MotionPreference
  frameClassName?: string
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return () => {}
  }
  const mql = window.matchMedia(REDUCED_MOTION_QUERY)
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', onStoreChange)
    return () => mql.removeEventListener('change', onStoreChange)
  }
  return () => {}
}

function getReducedMotionSnapshot(): boolean {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

function usePrefersReducedMotion(): boolean {
  const framerReduced = useReducedMotion()
  const mediaReduced = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  )
  return Boolean(framerReduced || mediaReduced)
}

function formatPartTransform({
  x,
  y,
  rotate,
  scale,
  scaleX,
  scaleY,
}: {
  x?: string | number
  y?: string | number
  rotate?: string | number
  scale?: string | number
  scaleX?: string | number
  scaleY?: string | number
}): string {
  const xNum = typeof x === 'number' ? x : Number.parseFloat(String(x ?? 0)) || 0
  const yNum = typeof y === 'number' ? y : Number.parseFloat(String(y ?? 0)) || 0
  const rotNum =
    typeof rotate === 'number'
      ? rotate
      : Number.parseFloat(String(rotate ?? 0)) || 0
  const fallbackScale =
    typeof scale === 'number'
      ? scale
      : Number.parseFloat(String(scale ?? 1)) || 1
  const sxNum =
    scaleX !== undefined
      ? typeof scaleX === 'number'
        ? scaleX
        : Number.parseFloat(String(scaleX)) || fallbackScale
      : fallbackScale
  const syNum =
    scaleY !== undefined
      ? typeof scaleY === 'number'
        ? scaleY
        : Number.parseFloat(String(scaleY)) || fallbackScale
      : fallbackScale

  const translatePart =
    xNum !== 0 || yNum !== 0
      ? `translate(-50%, -50%) translate3d(${xNum.toFixed(2)}px, ${yNum.toFixed(2)}px, 0)`
      : 'translate(-50%, -50%)'

  return `${translatePart} rotate(${rotNum.toFixed(2)}deg) scaleX(${sxNum.toFixed(3)}) scaleY(${syNum.toFixed(3)})`
}

function formatAnswerTransform({ scale }: { scale?: string | number }): string {
  const scaleNum =
    typeof scale === 'number'
      ? scale
      : Number.parseFloat(String(scale ?? 1)) || 1
  return `translate(-50%, -50%) scale(${scaleNum.toFixed(3)})`
}

export function PuzzleCanvas({
  layout,
  answerChars = [],
  colorByChar = false,
  showCharCount = false,
  charCount = 0,
  phase = 'scrambled',
  revealRunId = 0,
  skipColorPhase = false,
  motionPreference = 'auto',
  frameClassName = 'max-w-[min(92vw,560px)] shrink-0 overflow-hidden',
}: PuzzleCanvasProps) {
  const { items, canvasSize } = layout
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const [canvasPx, setCanvasPx] = useState<number>(canvasSize)
  const systemReducedMotion = usePrefersReducedMotion()
  const reducedMotion =
    motionPreference === 'full'
      ? false
      : motionPreference === 'reduced'
        ? true
        : systemReducedMotion

  useEffect(() => {
    const node = canvasRef.current
    if (!node) return

    const updateWidth = () => {
      if (node.clientWidth > 0) {
        setCanvasPx(node.clientWidth)
      }
    }
    updateWidth()

    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      updateWidth()
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [canvasSize])

  const effectiveCharCount =
    answerChars.length > 0 ? answerChars.length : charCount

  const { targets: answerTargets, fontSize: answerFontSize } = useMemo(
    () => computeAnswerTargets(effectiveCharCount, canvasSize),
    [effectiveCharCount, canvasSize],
  )

  const timeline = useMemo(
    () =>
      buildRevealTimeline({
        partCount: items.length,
        skipColorPhase,
        reducedMotion,
      }),
    [items.length, skipColorPhase, reducedMotion],
  )

  const isRevealed = phase === 'revealed'
  const motionMode = reducedMotion ? 'reduced' : 'full'

  return (
    <div
      className={`relative w-full ${frameClassName} aspect-square rounded-2xl shadow-lg`}
      style={{
        backgroundColor: PAPER_THEME.frameOuter,
      }}
    >
      <div
        ref={canvasRef}
        role="region"
        aria-label="文字解體舞台"
        data-phase={phase}
        data-reveal-run={String(revealRunId)}
        data-skip-color-phase={String(skipColorPhase)}
        data-motion-mode={motionMode}
        className="absolute inset-2.5 overflow-hidden rounded-xl border-2 select-none sm:inset-3"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
          containerType: 'inline-size',
        }}
      >
        {items.map((item, idx) => {
          const leftPercent = (item.x / canvasSize) * 100
          const topPercent = (item.y / canvasSize) * 100
          const fontSizeCqw = (item.fontSize / canvasSize) * 100
          const explicitColor = 'color' in item ? item.color : undefined
          const charColor =
            explicitColor ??
            (item.charIndex !== undefined
              ? getCharColor(item.charIndex)
              : PAPER_THEME.inkDefault)
          const scrambledColor = colorByChar
            ? charColor
            : PAPER_THEME.inkDefault

          if (!isRevealed) {
            return (
              <span
                key={item.id}
                data-testid="puzzle-part"
                className="absolute inline-flex items-center justify-center leading-none transition-transform duration-300 ease-out"
                style={{
                  left: `${leftPercent.toFixed(3)}%`,
                  top: `${topPercent.toFixed(3)}%`,
                  fontSize: `${fontSizeCqw.toFixed(3)}cqw`,
                  color: scrambledColor,
                  fontFamily: PAPER_THEME.fontFamily,
                  transform: `translate(-50%, -50%) rotate(${item.rotation.toFixed(2)}deg) scale(${item.scale.toFixed(3)})`,
                }}
              >
                <RadicalGlyph text={item.text} />
              </span>
            )
          }

          const charIndex = item.charIndex ?? 0
          const target = answerTargets[charIndex] ?? {
            charIndex,
            x: canvasSize / 2,
            y: canvasSize / 2,
          }
          const partTarget = computePartRevealTarget(
            item,
            target,
            answerFontSize,
          )
          const dx = reducedMotion
            ? 0
            : ((partTarget.x - item.x) / canvasSize) * canvasPx
          const dy = reducedMotion
            ? 0
            : ((partTarget.y - item.y) / canvasSize) * canvasPx
          const startColor = skipColorPhase
            ? charColor
            : PAPER_THEME.inkDefault
          const flight = timeline.partFlights[idx] ?? {
            delay: timeline.flyStart,
            duration: Math.max(0.3, timeline.flyEnd - timeline.flyStart),
          }

          return (
            <motion.span
              key={`${item.id}-run-${revealRunId}`}
              data-testid="puzzle-part"
              className="pointer-events-none absolute inline-flex items-center justify-center leading-none"
              initial={{
                x: 0,
                y: 0,
                rotate: item.rotation,
                scaleX: item.scale,
                scaleY: item.scale,
                opacity: 1,
                color: startColor,
              }}
              animate={
                reducedMotion
                  ? {
                      x: 0,
                      y: 0,
                      rotate: item.rotation,
                      scaleX: item.scale,
                      scaleY: item.scale,
                      opacity: 0,
                      color: startColor,
                    }
                  : {
                      x: dx,
                      y: dy,
                      rotate: 0,
                      scaleX: partTarget.scaleX,
                      scaleY: partTarget.scaleY,
                      opacity: 0,
                      color: charColor,
                    }
              }
              transition={
                reducedMotion
                  ? {
                      opacity: {
                        delay: 0,
                        duration: timeline.assembleDuration,
                        ease: 'easeOut',
                      },
                    }
                  : {
                      color: {
                        delay: timeline.colorStart,
                        duration: timeline.colorDuration,
                        ease: 'easeOut',
                      },
                      x: {
                        delay: flight.delay,
                        duration: flight.duration,
                        ease: timeline.flyEase,
                      },
                      y: {
                        delay: flight.delay,
                        duration: flight.duration,
                        ease: timeline.flyEase,
                      },
                      rotate: {
                        delay: flight.delay,
                        duration: flight.duration,
                        ease: timeline.flyEase,
                      },
                      scaleX: {
                        delay: flight.delay,
                        duration: flight.duration,
                        ease: timeline.flyEase,
                      },
                      scaleY: {
                        delay: flight.delay,
                        duration: flight.duration,
                        ease: timeline.flyEase,
                      },
                      opacity: {
                        delay: timeline.assembleStart,
                        duration: timeline.assembleDuration * 0.85,
                        ease: 'easeOut',
                      },
                    }
              }
              transformTemplate={formatPartTransform}
              style={{
                left: `${leftPercent.toFixed(3)}%`,
                top: `${topPercent.toFixed(3)}%`,
                fontSize: `${fontSizeCqw.toFixed(3)}cqw`,
                fontFamily: PAPER_THEME.fontFamily,
                willChange: 'transform, opacity',
              }}
            >
              <RadicalGlyph text={item.text} />
            </motion.span>
          )
        })}

        {isRevealed && answerChars.length > 0 && (
          <div
            key={`answer-run-${revealRunId}`}
            role="status"
            aria-label="揭曉答案"
            className="pointer-events-none absolute inset-0"
          >
            {answerChars.map((char, charIndex) => {
              const target = answerTargets[charIndex] ?? {
                charIndex,
                x: canvasSize / 2,
                y: canvasSize / 2,
              }
              const leftPercent = (target.x / canvasSize) * 100
              const topPercent = (target.y / canvasSize) * 100
              const fontSizeCqw = (answerFontSize / canvasSize) * 100

              return (
                <motion.span
                  key={`${charIndex}-${char}-run-${revealRunId}`}
                  data-testid="answer-char"
                  className="absolute inline-flex items-center justify-center leading-none font-normal"
                  initial={
                    reducedMotion
                      ? { opacity: 0, scale: 1 }
                      : { opacity: 0, scale: timeline.answerScaleKeyframes[0] }
                  }
                  animate={
                    reducedMotion
                      ? { opacity: 1, scale: 1 }
                      : {
                          opacity: [0, 1, 1],
                          scale: timeline.answerScaleKeyframes,
                        }
                  }
                  transition={
                    reducedMotion
                      ? {
                          duration: timeline.assembleDuration,
                          ease: 'easeOut',
                        }
                      : {
                          delay: timeline.assembleStart,
                          duration: timeline.assembleDuration,
                          times: [0, 0.6, 1],
                          ease: 'easeOut',
                        }
                  }
                  transformTemplate={formatAnswerTransform}
                  style={{
                    left: `${leftPercent.toFixed(3)}%`,
                    top: `${topPercent.toFixed(3)}%`,
                    fontSize: `${fontSizeCqw.toFixed(3)}cqw`,
                    color: getCharColor(charIndex),
                    fontFamily: PAPER_THEME.fontFamily,
                    willChange: 'transform, opacity',
                  }}
                >
                  {char}
                </motion.span>
              )
            })}
          </div>
        )}

        {showCharCount && charCount > 0 && !isRevealed && (
          <div
            aria-label="字數提示"
            className="pointer-events-none absolute inset-x-0 bottom-3 flex items-center justify-center gap-2.5 text-lg tracking-widest sm:text-xl"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            {Array.from({ length: charCount }, (_, idx) => (
              <span key={idx} aria-hidden="true">
                ○
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
