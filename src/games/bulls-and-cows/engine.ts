import type { DigitLength, GuessHint, NoteState } from './types'

export const DIGIT_LENGTH_OPTIONS: readonly DigitLength[] = [3, 4, 5]
export const MAX_ATTEMPTS_OPTIONS: readonly { value: 0 | 7 | 8 | 10; label: string }[] = [
  { value: 0, label: '不限' },
  { value: 7, label: '7 次' },
  { value: 8, label: '8 次' },
  { value: 10, label: '10 次' },
]
export const TURN_SECONDS_OPTIONS: readonly { value: 0 | 15 | 20 | 30 | 45 | 60; label: string }[] = [
  { value: 0, label: '不限' },
  { value: 15, label: '15 秒' },
  { value: 20, label: '20 秒' },
  { value: 30, label: '30 秒' },
  { value: 45, label: '45 秒' },
  { value: 60, label: '60 秒' },
]

export const ALL_DIGITS: readonly string[] = [
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
]

/**
 * Generates a unique-digit secret string of length 3/4/5.
 * Leading '0' is allowed (e.g. "0123").
 */
export function generateSecret(length: DigitLength): string {
  const pool = [...ALL_DIGITS]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, length).join('')
}

export function validateGuess(
  rawGuess: string,
  length: DigitLength,
): { ok: true; value: string } | { ok: false; reason: string } {
  const value = rawGuess.trim()
  if (!/^\d+$/.test(value)) {
    return { ok: false, reason: '請輸入純數字（0–9）' }
  }
  if (value.length !== length) {
    return { ok: false, reason: `請輸入 ${length} 位數字` }
  }
  if (new Set(value).size !== length) {
    return { ok: false, reason: '數字不可重複' }
  }
  return { ok: true, value }
}

/**
 * Evaluates a valid guess against the secret using standard Bulls and Cows rules.
 */
export function evaluateGuess(secret: string, guess: string): GuessHint {
  let a = 0
  let b = 0
  for (let i = 0; i < secret.length; i++) {
    if (guess[i] === secret[i]) {
      a += 1
    } else if (secret.includes(guess[i])) {
      b += 1
    }
  }
  return { a, b, label: `${a}A${b}B` }
}

export function isBetterHint(
  candidate: GuessHint | null,
  currentBest: GuessHint | null,
): boolean {
  if (!candidate) return false
  if (!currentBest) return true
  if (candidate.a !== currentBest.a) return candidate.a > currentBest.a
  return candidate.b > currentBest.b
}

export function cycleNoteState(current: NoteState): NoteState {
  if (current === 'none') return 'excluded'
  if (current === 'excluded') return 'confirmed'
  return 'none'
}

export function createEmptyNotes(): Record<string, NoteState> {
  const notes: Record<string, NoteState> = {}
  for (const d of ALL_DIGITS) {
    notes[d] = 'none'
  }
  return notes
}
