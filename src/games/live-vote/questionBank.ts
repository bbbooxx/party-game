import type { QuizQuestion } from './types'
import { MAX_VOTE_OPTIONS, MIN_VOTE_OPTIONS } from './voteEngine'

export const MAX_QUESTION_LENGTH = 60
export const MAX_OPTION_LENGTH = 32

const STORAGE_KEY = 'party-game-quiz-bank'

// Full-width markers are accepted because Chinese IMEs produce them by default.
// Only the line prefix is matched, so the same characters inside the text are kept.
const QUESTION_LINE = /^[#＃]+\s*(.*)$/
const OPTION_LINE = /^[0-9０-９]+\s*([*＊]?)\s*[.．、]\s*(.*)$/

export interface ParsedQuestionBank {
  questions: QuizQuestion[]
  errors: string[]
}

/** `# 題目` followed by `1. 選項` lines; `2*. 選項` marks a correct answer. */
export function parseQuestionBank(source: string): ParsedQuestionBank {
  const questions: QuizQuestion[] = []
  const errors: string[] = []

  source.split(/\r\n|\r|\n/).forEach((rawLine, lineIndex) => {
    const line = rawLine.trim() // also strips a leading BOM
    if (!line) return
    const questionMatch = QUESTION_LINE.exec(line)
    if (questionMatch) {
      questions.push({ question: questionMatch[1], options: [] })
      return
    }
    const current = questions.at(-1)
    const where = current ? `第 ${questions.length} 題` : `第 ${lineIndex + 1} 行`
    const optionMatch = OPTION_LINE.exec(line)
    if (!optionMatch) {
      errors.push(`${where}：看不懂「${line.slice(0, 20)}」，題目用 # 開頭、選項用 1. 開頭`)
    } else if (!current) {
      errors.push(`${where}：選項前面要先有 # 題目`)
    } else {
      current.options.push({ text: optionMatch[2], correct: optionMatch[1] !== '' })
    }
  })

  questions.forEach(({ question, options }, index) => {
    const where = `第 ${index + 1} 題`
    if (!question) errors.push(`${where}：缺少題目文字`)
    if (question.length > MAX_QUESTION_LENGTH) {
      errors.push(`${where}：題目超過 ${MAX_QUESTION_LENGTH} 字`)
    }
    if (options.length < MIN_VOTE_OPTIONS || options.length > MAX_VOTE_OPTIONS) {
      errors.push(
        `${where}：要有 ${MIN_VOTE_OPTIONS}～${MAX_VOTE_OPTIONS} 個選項，目前 ${options.length} 個`,
      )
    }
    if (options.some((o) => !o.text)) errors.push(`${where}：有空白的選項`)
    if (options.some((o) => o.text.length > MAX_OPTION_LENGTH)) {
      errors.push(`${where}：選項超過 ${MAX_OPTION_LENGTH} 字`)
    }
  })

  return { questions, errors }
}

export function loadQuestionBankText(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveQuestionBankText(text: string): void {
  try {
    if (text) window.localStorage.setItem(STORAGE_KEY, text)
    else window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}
