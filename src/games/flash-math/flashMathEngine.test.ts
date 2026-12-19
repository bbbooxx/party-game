import { describe, expect, it } from 'vitest'
import {
  DEFAULT_FLASH_MATH_CONFIG,
  generateFlashMathRound,
  NUMBER_RANGE_LIMITS,
  QUESTION_TYPE_LABELS,
} from './flashMathEngine'
import type { FlashMathConfig, NumberRange, QuestionType } from './types'

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function replayRound(round: ReturnType<typeof generateFlashMathRound>): number {
  let acc = 0
  for (const step of round.steps) {
    switch (step.operator) {
      case 'start':
        acc = step.operand ?? Number.NaN
        break
      case '+':
        acc += step.operand ?? Number.NaN
        break
      case '-':
        acc -= step.operand ?? Number.NaN
        break
      case '×':
        acc *= step.operand ?? Number.NaN
        break
      case '÷':
        acc /= step.operand ?? Number.NaN
        break
      case '²': {
        if (step.operand === null) {
          acc = acc * acc
        } else {
          const sign = step.displayText.startsWith('-') ? -1 : 1
          acc += sign * step.operand
        }
        break
      }
      case '√': {
        if (step.operand === null) {
          acc = Math.sqrt(acc)
        } else {
          const sign = step.displayText.startsWith('-') ? -1 : 1
          acc += sign * step.operand
        }
        break
      }
    }
    expect(Number.isInteger(acc)).toBe(true)
    expect(Number.isFinite(acc)).toBe(true)
    expect(acc).toBe(step.resultAfter)
  }
  return acc
}

describe('flashMathEngine', () => {
  it('provides expected default configuration', () => {
    expect(DEFAULT_FLASH_MATH_CONFIG).toMatchObject({
      stepCount: 5,
      intervalSeconds: 1.5,
      numberRange: '1-9',
      allowNegative: false,
      allowMulDiv: false,
      allowSquare: false,
      allowSqrt: false,
      questionMode: 'sum',
      manualQuestionType: 'sum',
    })
  })

  it('respects stepCount boundaries (3..15) and clamps out-of-range inputs', () => {
    const rng = createSeededRng(42)

    const tooLow = generateFlashMathRound(
      { ...DEFAULT_FLASH_MATH_CONFIG, stepCount: 1 },
      rng,
    )
    expect(tooLow.steps).toHaveLength(3)

    const tooHigh = generateFlashMathRound(
      { ...DEFAULT_FLASH_MATH_CONFIG, stepCount: 99 },
      rng,
    )
    expect(tooHigh.steps).toHaveLength(15)

    for (let n = 3; n <= 15; n++) {
      const round = generateFlashMathRound(
        { ...DEFAULT_FLASH_MATH_CONFIG, stepCount: n },
        rng,
      )
      expect(round.steps).toHaveLength(n)
      expect(round.steps[0].operator).toBe('start')
      expect(round.steps[0].index).toBe(0)
      expect(round.steps[n - 1].index).toBe(n - 1)
    }
  })

  it('guarantees integer results, no double negatives, and non-negative running totals across 300 rounds when allowNegative is false', () => {
    const rng = createSeededRng(2026)
    const ranges: NumberRange[] = ['1-9', '1-20', '1-99']

    for (let i = 0; i < 300; i++) {
      const config: FlashMathConfig = {
        ...DEFAULT_FLASH_MATH_CONFIG,
        stepCount: 3 + (i % 13),
        numberRange: ranges[i % ranges.length],
        allowNegative: false,
        allowMulDiv: i % 2 === 0,
        allowSquare: i % 3 === 0,
        allowSqrt: i % 4 === 0,
        questionMode: 'sum',
      }
      const round = generateFlashMathRound(config, rng)
      const replayed = replayRound(round)

      expect(replayed).toBe(round.finalResult)
      expect(round.finalResult).toBeGreaterThanOrEqual(0)

      for (const step of round.steps) {
        expect(step.resultAfter).toBeGreaterThanOrEqual(0)
        expect(step.displayText).not.toMatch(/-\(-/)
        expect(step.displayText).not.toContain('--')
        expect(step.displayText).not.toContain('+-')
        if (step.operand === null) {
          expect(step.operator === '²' || step.operator === '√').toBe(true)
          if (step.operator === '√') {
            expect(round.steps[step.index - 1].resultAfter).toBeGreaterThanOrEqual(0)
          } else {
            expect(Math.abs(round.steps[step.index - 1].resultAfter)).toBeLessThanOrEqual(12)
          }
        } else {
          expect(Number.isInteger(step.operand)).toBe(true)
          expect(step.operand).toBeGreaterThanOrEqual(0)
          if (step.operator !== 'start') {
            expect(step.operand).toBeGreaterThan(0)
          }
        }
      }
    }
  })

  it('supports negative running results while keeping binary operands strictly positive when allowNegative is true', () => {
    const rng = createSeededRng(777)
    let sawNegativeResult = false

    for (let i = 0; i < 300; i++) {
      const config: FlashMathConfig = {
        ...DEFAULT_FLASH_MATH_CONFIG,
        stepCount: 6 + (i % 8),
        numberRange: i % 2 === 0 ? '1-20' : '1-99',
        allowNegative: true,
        allowMulDiv: true,
        allowSquare: true,
        allowSqrt: true,
        questionMode: 'sum',
      }
      const round = generateFlashMathRound(config, rng)
      const replayed = replayRound(round)
      expect(replayed).toBe(round.finalResult)

      for (const step of round.steps) {
        if (step.resultAfter < 0) sawNegativeResult = true
        expect(step.displayText).not.toMatch(/-\(-/)
        expect(step.displayText).not.toContain('--')
        expect(step.displayText).not.toContain('+-')
        if (step.operator === '√') {
          if (step.operand === null) {
            expect(step.displayText).toBe('√')
            expect(round.steps[step.index - 1].resultAfter).toBeGreaterThanOrEqual(4)
          } else {
            expect(step.displayText).toMatch(/^[+-]√(4|9|16|25|36|49|64|81)$/)
            expect(step.operand).toBeGreaterThanOrEqual(2)
            expect(step.operand).toBeLessThanOrEqual(9)
          }
        }
        if (step.operator === '²') {
          if (step.operand === null) {
            expect(step.displayText).toBe('x²')
            const prev = round.steps[step.index - 1].resultAfter
            expect(Math.abs(prev)).toBeGreaterThanOrEqual(2)
            expect(Math.abs(prev)).toBeLessThanOrEqual(12)
          } else {
            expect(step.displayText).toMatch(/^[+-][2-5]²$/)
            expect([4, 9, 16, 25]).toContain(step.operand)
          }
        }
        if (step.operator === '×') {
          expect(step.operand).toBeGreaterThanOrEqual(2)
          expect(step.operand).toBeLessThanOrEqual(5)
          expect(Math.abs(step.resultAfter)).toBeLessThanOrEqual(200)
        }
        if (step.operator === '÷') {
          const prev = round.steps[step.index - 1].resultAfter
          expect(prev).not.toBe(0)
          expect(step.operand).toBeGreaterThanOrEqual(2)
          expect(step.operand).toBeLessThanOrEqual(9)
          expect(Math.abs(prev % (step.operand as number))).toBe(0)
        }
      }
    }

    expect(sawNegativeResult).toBe(true)
  })

  it('respects numberRange upper bounds for start and add/sub operands', () => {
    const rng = createSeededRng(1001)
    for (const range of ['1-9', '1-20', '1-99'] as NumberRange[]) {
      const { max } = NUMBER_RANGE_LIMITS[range]
      for (let i = 0; i < 40; i++) {
        const round = generateFlashMathRound(
          {
            ...DEFAULT_FLASH_MATH_CONFIG,
            numberRange: range,
            allowNegative: true,
          },
          rng,
        )
        for (const step of round.steps) {
          expect(step.operand).toBeGreaterThanOrEqual(1)
          expect(step.operand).toBeLessThanOrEqual(max)
        }
      }
    }
  })

  it('generates exact prompts and answers for every supported question type', () => {
    const rng = createSeededRng(999)
    const types: QuestionType[] = [
      'sum',
      'nth_step',
      'max_value',
      'min_value',
      'op_count',
      'second_last',
    ]

    for (const type of types) {
      expect(QUESTION_TYPE_LABELS[type]).toBeTruthy()
      for (let i = 0; i < 20; i++) {
        const round = generateFlashMathRound(
          {
            ...DEFAULT_FLASH_MATH_CONFIG,
            stepCount: 5,
            numberRange: '1-20',
            allowMulDiv: true,
            allowSquare: true,
            allowSqrt: true,
            questionMode: 'manual',
            manualQuestionType: type,
          },
          rng,
        )
        expect(round.question.type).toBe(type)
        expect(round.question.promptText.length).toBeGreaterThan(0)
        expect(round.question.answerText.length).toBeGreaterThan(0)
        expect(round.fullEquation).toContain(`= ${round.finalResult}`)

        if (type === 'sum') {
          expect(round.question.promptText).toBe('= ?')
          expect(round.question.answerText).toBe(String(round.finalResult))
        } else if (type === 'second_last') {
          const secondLast = round.steps[round.steps.length - 2]
          expect(round.question.answerText).toBe(secondLast.displayText)
        } else if (type === 'nth_step') {
          const forwardMatch = round.question.promptText.match(/^第 (\d+) 個出現的是什麼？$/)
          const reverseMatch = round.question.promptText.match(/^倒數第 (\d+) 個出現的是什麼？$/)
          expect(forwardMatch || reverseMatch).not.toBeNull()
          const targetIdx = forwardMatch
            ? Number(forwardMatch[1]) - 1
            : round.steps.length - Number(reverseMatch![1])
          expect(targetIdx).toBeGreaterThanOrEqual(0)
          expect(targetIdx).toBeLessThan(round.steps.length)
          expect(round.question.answerText).toBe(
            round.steps[targetIdx].displayText,
          )
        } else if (type === 'max_value') {
          const numericOperands = round.steps
            .map((s) => s.operand)
            .filter((n): n is number => n !== null)
          expect(round.question.answerText).toBe(
            String(Math.max(...numericOperands)),
          )
        } else if (type === 'min_value') {
          const numericOperands = round.steps
            .map((s) => s.operand)
            .filter((n): n is number => n !== null)
          expect(round.question.answerText).toBe(
            String(Math.min(...numericOperands)),
          )
        } else if (type === 'op_count') {
          const opMatch = round.question.promptText.match(
            /「([+−×÷²√-])」/,
          )
          expect(opMatch).not.toBeNull()
          const symbol = opMatch![1] === '−' ? '-' : opMatch![1]
          const expectedCount = round.steps.filter(
            (s) => s.operator === symbol,
          ).length
          expect(round.question.answerText).toBe(`${expectedCount} 次`)
        }
      }
    }
  })

  it('produces varied question types in random mode', () => {
    const rng = createSeededRng(31415)
    const seen = new Set<QuestionType>()
    for (let i = 0; i < 80; i++) {
      const round = generateFlashMathRound(
        {
          ...DEFAULT_FLASH_MATH_CONFIG,
          stepCount: 5,
          questionMode: 'random',
        },
        rng,
      )
      seen.add(round.question.type)
    }
    expect(seen.size).toBeGreaterThanOrEqual(4)
  })
})
