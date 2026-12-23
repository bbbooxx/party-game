import { describe, expect, it } from 'vitest'
import {
  cycleNoteState,
  evaluateGuess,
  generateSecret,
  isBetterHint,
  validateGuess,
} from './engine'

describe('bulls-and-cows engine', () => {
  it('generates unique digits of requested length (allowing leading zero)', () => {
    for (const length of [3, 4, 5] as const) {
      for (let i = 0; i < 20; i++) {
        const secret = generateSecret(length)
        expect(secret).toHaveLength(length)
        expect(/^\d+$/.test(secret)).toBe(true)
        expect(new Set(secret).size).toBe(length)
      }
    }
  })

  it('validates digits, length, uniqueness, and leading zeros', () => {
    expect(validateGuess('0123', 4)).toEqual({ ok: true, value: '0123' })
    expect(validateGuess('1123', 4)).toEqual({ ok: false, reason: '數字不可重複' })
    expect(validateGuess('123', 4)).toEqual({ ok: false, reason: '請輸入 4 位數字' })
    expect(validateGuess('12a4', 4)).toEqual({ ok: false, reason: '請輸入純數字（0–9）' })
    expect(validateGuess('098', 3)).toEqual({ ok: true, value: '098' })
    expect(validateGuess('54321', 5)).toEqual({ ok: true, value: '54321' })
  })

  it('evaluates exact spec examples against secret 5028', () => {
    expect(evaluateGuess('5028', '5139')).toEqual({ a: 1, b: 0, label: '1A0B' })
    expect(evaluateGuess('5028', '2850')).toEqual({ a: 0, b: 4, label: '0A4B' })
    expect(evaluateGuess('5028', '5280')).toEqual({ a: 1, b: 3, label: '1A3B' })
    expect(evaluateGuess('5028', '5028')).toEqual({ a: 4, b: 0, label: '4A0B' })
  })

  it('compares best hints by A first then B', () => {
    expect(isBetterHint({ a: 1, b: 0, label: '1A0B' }, null)).toBe(true)
    expect(isBetterHint(null, { a: 1, b: 0, label: '1A0B' })).toBe(false)
    expect(isBetterHint(null, null)).toBe(false)
    expect(isBetterHint({ a: 2, b: 0, label: '2A0B' }, { a: 1, b: 3, label: '1A3B' })).toBe(true)
    expect(isBetterHint({ a: 1, b: 2, label: '1A2B' }, { a: 1, b: 1, label: '1A1B' })).toBe(true)
    expect(isBetterHint({ a: 0, b: 4, label: '0A4B' }, { a: 1, b: 0, label: '1A0B' })).toBe(false)
  })

  it('cycles note states none -> excluded -> confirmed -> none', () => {
    expect(cycleNoteState('none')).toBe('excluded')
    expect(cycleNoteState('excluded')).toBe('confirmed')
    expect(cycleNoteState('confirmed')).toBe('none')
  })
})
