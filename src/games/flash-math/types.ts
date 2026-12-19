export type NumberRange = '1-9' | '1-20' | '1-99'

export type FlashMathOperator = 'start' | '+' | '-' | '×' | '÷' | '²' | '√'

export type QuestionMode = 'sum' | 'random' | 'manual'

export type QuestionType =
  | 'sum'
  | 'nth_step'
  | 'max_value'
  | 'min_value'
  | 'op_count'
  | 'second_last'

export type FlashMathStagePhase =
  | 'standby'
  | 'countdown'
  | 'playing'
  | 'question'
  | 'revealed'

export interface FlashMathConfig {
  stepCount: number
  intervalSeconds: number
  numberRange: NumberRange
  allowNegative: boolean
  allowMulDiv: boolean
  allowSquare: boolean
  allowSqrt: boolean
  questionMode: QuestionMode
  manualQuestionType: QuestionType
}

export interface FlashMathStep {
  index: number
  operator: FlashMathOperator
  operand: number | null
  displayText: string
  resultAfter: number
}

export interface FlashMathQuestion {
  type: QuestionType
  promptText: string
  answerText: string
  explanation: string
}

export interface FlashMathRound {
  id: string
  config: FlashMathConfig
  steps: FlashMathStep[]
  finalResult: number
  fullEquation: string
  question: FlashMathQuestion
}

/**
 * Spoiler-free payload sent over BroadcastChannel to the projector window.
 * Before phase === 'revealed', it MUST NEVER contain answerText, fullEquation,
 * or future unplayed steps.
 */
export type FlashMathProjectorState =
  | {
      phase: 'standby'
    }
  | {
      phase: 'countdown'
      countdownValue: 3 | 2 | 1
      stepCount: number
    }
  | {
      phase: 'playing'
      stepCount: number
      currentStepIndex: number
      currentStep: Pick<FlashMathStep, 'index' | 'operator' | 'displayText'>
      playRunId: number
    }
  | {
      phase: 'question'
      stepCount: number
      questionType: QuestionType
      promptText: string
    }
  | {
      phase: 'revealed'
      stepCount: number
      questionType: QuestionType
      promptText: string
      answerText: string
      explanation: string
      fullEquation: string
      steps: FlashMathStep[]
      finalResult: number
    }
