import type {
  FlashMathConfig,
  FlashMathOperator,
  FlashMathQuestion,
  FlashMathRound,
  FlashMathStep,
  NumberRange,
  QuestionType,
} from './types'

export const MIN_STEP_COUNT = 3
export const MAX_STEP_COUNT = 15
export const MIN_INTERVAL_SECONDS = 0.3
export const MAX_INTERVAL_SECONDS = 3.0
export const MAX_MUL_RESULT_ABS = 200

export const NUMBER_RANGE_LIMITS: Record<
  NumberRange,
  { min: number; max: number; label: string }
> = {
  '1-9': { min: 1, max: 9, label: '1～9' },
  '1-20': { min: 1, max: 20, label: '1～20' },
  '1-99': { min: 1, max: 99, label: '1～99' },
}

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  sum: '最終答案',
  nth_step: '第 k 張',
  max_value: '最大數字',
  min_value: '最小數字',
  op_count: '運算子次數',
}

export const ALL_QUESTION_TYPES: readonly QuestionType[] = [
  'sum',
  'nth_step',
  'max_value',
  'min_value',
  'op_count',
]

export const DEFAULT_FLASH_MATH_CONFIG: FlashMathConfig = {
  stepCount: 5,
  intervalSeconds: 1.5,
  numberRange: '1-9',
  allowNegative: false,
  allowMulDiv: false,
  allowSquare: false,
  allowSqrt: false,
  questionMode: 'sum',
  manualQuestionType: 'sum',
}

let roundSequence = 0

function randomInt(min: number, max: number, rng: () => number): number {
  const low = Math.ceil(min)
  const high = Math.floor(max)
  if (high <= low) return low
  return low + Math.floor(rng() * (high - low + 1))
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function getDivisors(value: number): number[] {
  const abs = Math.abs(value)
  if (abs < 2) return []
  const divisors: number[] = []
  for (let d = 2; d <= 9; d++) {
    if (abs % d === 0) divisors.push(d)
  }
  return divisors
}

function getMulFactors(value: number): number[] {
  const abs = Math.abs(value)
  if (abs === 0) return []
  const factors: number[] = []
  for (let f = 2; f <= 5; f++) {
    if (abs * f <= MAX_MUL_RESULT_ABS) factors.push(f)
  }
  return factors
}

function isInterestingPerfectSquare(value: number): boolean {
  if (value < 4) return false
  const root = Math.sqrt(value)
  return Number.isInteger(root)
}

function canSquare(value: number): boolean {
  const abs = Math.abs(value)
  return abs >= 2 && abs <= 12
}

function operatorSymbolForPrompt(op: FlashMathOperator): string {
  return op === '-' ? '−' : op
}

function isInlinePowerOrRootStep(step: FlashMathStep): boolean {
  return (step.operator === '²' || step.operator === '√') && step.operand !== null
}

function formatOperandLabel(step: FlashMathStep): string {
  if (isInlinePowerOrRootStep(step)) {
    const expr = step.displayText.replace(/^[+-]/, '')
    return `${expr}(=${step.operand})`
  }
  return String(step.operand)
}

export function normalizeConfig(config: FlashMathConfig): FlashMathConfig {
  const stepCount = Math.round(
    clamp(config.stepCount, MIN_STEP_COUNT, MAX_STEP_COUNT),
  )
  const intervalSeconds = Math.round(
    clamp(config.intervalSeconds, MIN_INTERVAL_SECONDS, MAX_INTERVAL_SECONDS) *
      10,
  ) / 10

  return {
    ...config,
    stepCount,
    intervalSeconds,
  }
}

export function formatStepDisplay(
  operator: FlashMathOperator,
  operand: number | null,
): string {
  switch (operator) {
    case 'start':
      return String(operand ?? 0)
    case '+':
      return `+${operand ?? 0}`
    case '-':
      return `-${operand ?? 0}`
    case '×':
      return `×${operand ?? 1}`
    case '÷':
      return `÷${operand ?? 1}`
    case '²':
      return 'x²'
    case '√':
      return '√'
  }
}

export function formatEquationText(
  steps: readonly FlashMathStep[],
  finalResult: number,
): string {
  return `${steps.map((s) => s.displayText).join(' → ')} = ${finalResult}`
}

function buildAddSubStep(
  index: number,
  current: number,
  config: FlashMathConfig,
  rng: () => number,
  preferNegative: boolean,
): FlashMathStep {
  const { max } = NUMBER_RANGE_LIMITS[config.numberRange]
  const canSubWithoutGoingNegative = current >= 1
  const allowSub = config.allowNegative || canSubWithoutGoingNegative

  let operator: '+' | '-' = '+'
  if (allowSub) {
    if (preferNegative) {
      operator = '-'
    } else {
      operator = rng() < 0.45 ? '-' : '+'
    }
  }

  let operand: number
  if (operator === '-') {
    const subMax = config.allowNegative ? max : Math.min(max, current)
    operand = randomInt(1, Math.max(1, subMax), rng)
    const resultAfter = current - operand
    return {
      index,
      operator: '-',
      operand,
      displayText: formatStepDisplay('-', operand),
      resultAfter,
    }
  }

  operand = randomInt(1, max, rng)
  const resultAfter = current + operand
  return {
    index,
    operator: '+',
    operand,
    displayText: formatStepDisplay('+', operand),
    resultAfter,
  }
}

function buildNextStep(
  index: number,
  current: number,
  config: FlashMathConfig,
  rng: () => number,
): FlashMathStep {
  const candidates: Array<{ op: FlashMathOperator; weight: number }> = []

  candidates.push({ op: '+', weight: 4 })
  if (config.allowNegative || current >= 1) {
    candidates.push({ op: '-', weight: 4 })
  }

  if (config.allowMulDiv) {
    if (getMulFactors(current).length > 0) {
      candidates.push({ op: '×', weight: 2.5 })
    }
    if (getDivisors(current).length > 0) {
      candidates.push({ op: '÷', weight: 2.5 })
    }
  }

  if (config.allowSquare) {
    candidates.push({ op: '²', weight: 2.5 })
  }

  if (config.allowSqrt) {
    candidates.push({ op: '√', weight: 2.5 })
  }

  const totalWeight = candidates.reduce((sum, item) => sum + item.weight, 0)
  let pick = rng() * totalWeight
  let chosenOp: FlashMathOperator = '+'

  for (const candidate of candidates) {
    pick -= candidate.weight
    if (pick <= 0) {
      chosenOp = candidate.op
      break
    }
  }

  if (chosenOp === '×') {
    const factors = getMulFactors(current)
    if (factors.length > 0) {
      const operand = factors[randomInt(0, factors.length - 1, rng)]
      return {
        index,
        operator: '×',
        operand,
        displayText: formatStepDisplay('×', operand),
        resultAfter: current * operand,
      }
    }
  }

  if (chosenOp === '÷') {
    const divisors = getDivisors(current)
    if (divisors.length > 0) {
      const operand = divisors[randomInt(0, divisors.length - 1, rng)]
      return {
        index,
        operator: '÷',
        operand,
        displayText: formatStepDisplay('÷', operand),
        resultAfter: current / operand,
      }
    }
  }

  if (chosenOp === '²') {
    // Allow either unary squaring of the current value (when small enough) or inline +/- base² term
    if (canSquare(current) && rng() < 0.4) {
      return {
        index,
        operator: '²',
        operand: null,
        displayText: formatStepDisplay('²', null),
        resultAfter: current * current,
      }
    }
    const base = randomInt(2, 5, rng)
    const value = base * base
    const canSub = config.allowNegative || current >= value
    const sign: '+' | '-' = canSub && rng() < 0.45 ? '-' : '+'
    const resultAfter = sign === '+' ? current + value : current - value
    return {
      index,
      operator: '²',
      operand: value,
      displayText: `${sign}${base}²`,
      resultAfter,
    }
  }

  if (chosenOp === '√') {
    // Allow either unary sqrt of the current perfect square or inline +/- √n term
    if (isInterestingPerfectSquare(current) && rng() < 0.5) {
      return {
        index,
        operator: '√',
        operand: null,
        displayText: formatStepDisplay('√', null),
        resultAfter: Math.sqrt(current),
      }
    }
    const root = randomInt(2, 9, rng)
    const radicand = root * root
    const canSub = config.allowNegative || current >= root
    const sign: '+' | '-' = canSub && rng() < 0.45 ? '-' : '+'
    const resultAfter = sign === '+' ? current + root : current - root
    return {
      index,
      operator: '√',
      operand: root,
      displayText: `${sign}√${radicand}`,
      resultAfter,
    }
  }

  return buildAddSubStep(index, current, config, rng, chosenOp === '-')
}

function buildQuestion(
  steps: readonly FlashMathStep[],
  finalResult: number,
  config: FlashMathConfig,
  rng: () => number,
): FlashMathQuestion {
  let type: QuestionType
  if (config.questionMode === 'sum') {
    type = 'sum'
  } else if (config.questionMode === 'manual') {
    type = config.manualQuestionType
  } else {
    // Random surprise question: keep 'sum' possible alongside surprise twists
    type = ALL_QUESTION_TYPES[randomInt(0, ALL_QUESTION_TYPES.length - 1, rng)]
  }

  switch (type) {
    case 'sum':
      return {
        type: 'sum',
        promptText: '= ?',
        answerText: String(finalResult),
        explanation: formatEquationText(steps, finalResult),
      }
    case 'nth_step': {
      // Pick k from first 3 or last 3 steps when stepCount > 3 (easier to recall in party play)
      const len = steps.length
      const indexSet = new Set<number>()
      if (len > 3) {
        for (let i = 0; i < 3; i++) indexSet.add(i)
        for (let i = len - 3; i < len; i++) indexSet.add(i)
      } else {
        for (let i = 0; i < len; i++) indexSet.add(i)
      }
      const candidates = Array.from(indexSet).sort((a, b) => a - b)
      const idx = candidates[randomInt(0, candidates.length - 1, rng)]
      const target = steps[idx]
      const isFromEnd = len > 3 && idx >= len - 3 && idx >= 3
      const promptText = isFromEnd
        ? `倒數第 ${len - idx} 個出現的是什麼？`
        : `第 ${idx + 1} 個出現的是什麼？`
      return {
        type: 'nth_step',
        promptText,
        answerText: target.displayText,
        explanation: `完整序列：${steps.map((s) => s.displayText).join(' → ')}`,
      }
    }
    case 'max_value': {
      const numericSteps = steps.filter((s) => s.operand !== null)
      const hasInline = numericSteps.some(isInlinePowerOrRootStep)
      const maxVal = Math.max(...numericSteps.map((s) => s.operand as number))
      return {
        type: 'max_value',
        promptText: hasInline
          ? '剛剛出現過最大的計算數值是什麼？'
          : '剛剛出現過最大的單張數字是什麼？',
        answerText: String(maxVal),
        explanation: `出現過的數字：${numericSteps.map(formatOperandLabel).join('、')}`,
      }
    }
    case 'min_value': {
      const numericSteps = steps.filter((s) => s.operand !== null)
      const hasInline = numericSteps.some(isInlinePowerOrRootStep)
      const minVal = Math.min(...numericSteps.map((s) => s.operand as number))
      return {
        type: 'min_value',
        promptText: hasInline
          ? '剛剛出現過最小的計算數值是什麼？'
          : '剛剛出現過最小的單張數字是什麼？',
        answerText: String(minVal),
        explanation: `出現過的數字：${numericSteps.map(formatOperandLabel).join('、')}`,
      }
    }
    case 'op_count': {
      const activeOpSet = new Set<FlashMathOperator>()
      for (const s of steps) {
        if (s.operator === 'start') continue
        activeOpSet.add(s.operator)
        if (s.displayText.startsWith('+')) {
          activeOpSet.add('+')
        } else if (s.displayText.startsWith('-')) {
          activeOpSet.add('-')
        }
      }
      const activeOps = Array.from(activeOpSet)
      const targetOp =
        activeOps.length > 0
          ? activeOps[randomInt(0, activeOps.length - 1, rng)]
          : '+'
      const count = steps.filter(
        (s) => s.operator === targetOp || s.displayText.startsWith(targetOp),
      ).length
      const displayOp = operatorSymbolForPrompt(targetOp)
      return {
        type: 'op_count',
        promptText: `剛剛總共出現幾次「${displayOp}」？`,
        answerText: `${count} 次`,
        explanation: `完整序列：${steps.map((s) => s.displayText).join(' → ')}`,
      }
    }
  }
}

export function generateFlashMathRound(
  rawConfig: FlashMathConfig,
  rng: () => number = Math.random,
): FlashMathRound {
  const config = normalizeConfig(rawConfig)
  const { min, max } = NUMBER_RANGE_LIMITS[config.numberRange]

  const startValue = randomInt(min, max, rng)
  const steps: FlashMathStep[] = [
    {
      index: 0,
      operator: 'start',
      operand: startValue,
      displayText: formatStepDisplay('start', startValue),
      resultAfter: startValue,
    },
  ]

  let current = startValue
  for (let i = 1; i < config.stepCount; i++) {
    const step = buildNextStep(i, current, config, rng)
    steps.push(step)
    current = step.resultAfter
  }

  const finalResult = current
  const fullEquation = formatEquationText(steps, finalResult)
  const question = buildQuestion(steps, finalResult, config, rng)

  roundSequence += 1
  return {
    id: `fm-${roundSequence}`,
    config,
    steps,
    finalResult,
    fullEquation,
    question,
  }
}
