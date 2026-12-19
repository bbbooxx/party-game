import { describe, expect, it } from 'vitest'
import {
  applyCaseMode,
  computeAnswerRowLayout,
  computeFirstLetters,
  computeLetterLayout,
  computeWordLengths,
  createScramblePuzzle,
  MAX_ENGLISH_LETTERS,
  sanitizeEnglishInput,
  SCRAMBLE_CANVAS_SIZE,
} from './englishScrambleEngine'
import {
  ALL_CATEGORIES,
  pickRandomPreset,
  PRESET_CATEGORIES,
  SCRAMBLE_PRESETS,
} from './presets'
import type { PlacedLetter } from './types'

function hasOverlap(a: PlacedLetter, b: PlacedLetter, padding = 0): boolean {
  const halfAW = a.width / 2 + padding
  const halfAH = a.height / 2 + padding
  const halfBW = b.width / 2 + padding
  const halfBH = b.height / 2 + padding

  return (
    Math.abs(a.x - b.x) < halfAW + halfBW &&
    Math.abs(a.y - b.y) < halfAH + halfBH
  )
}

function assertNoOverlapAndInBounds(
  items: PlacedLetter[],
  canvasSize: number,
  tolerance = 0.5,
) {
  for (let i = 0; i < items.length; i++) {
    const a = items[i]
    expect(a.x - a.width / 2).toBeGreaterThanOrEqual(-tolerance)
    expect(a.x + a.width / 2).toBeLessThanOrEqual(canvasSize + tolerance)
    expect(a.y - a.height / 2).toBeGreaterThanOrEqual(-tolerance)
    expect(a.y + a.height / 2).toBeLessThanOrEqual(canvasSize + tolerance)

    for (let j = i + 1; j < items.length; j++) {
      const b = items[j]
      expect(hasOverlap(a, b, -0.5)).toBe(false)
    }
  }
}

describe('englishScrambleEngine', () => {
  describe('sanitizeEnglishInput', () => {
    it('keeps only A-Za-z and collapses spaces while trimming ends', () => {
      expect(sanitizeEnglishInput('  ice   cream!! 123 好棒  ')).toBe(
        'ice cream',
      )
      expect(sanitizeEnglishInput('Hello-World_2026')).toBe('HelloWorld')
      expect(sanitizeEnglishInput('!!! 123 中文')).toBe('')
    })

    it('enforces the 16-letter maximum excluding spaces', () => {
      expect(sanitizeEnglishInput('abcdefghijklmnopqrstuvwxyz')).toHaveLength(
        MAX_ENGLISH_LETTERS,
      )
      const phrase = 'abcdefgh ijklmnop qrstuv'
      const sanitized = sanitizeEnglishInput(phrase)
      expect(sanitized).toBe('abcdefgh ijklmnop')
      expect(sanitized.replaceAll(' ', '')).toHaveLength(16)
    })

    it('handles trailing space cleanup when truncated mid-phrase', () => {
      const phrase = 'abcdefghijklmnop qrs'
      expect(sanitizeEnglishInput(phrase)).toBe('abcdefghijklmnop')
    })
  })

  describe('applyCaseMode', () => {
    it('applies upper, lower, title, and preserve modes accurately', () => {
      const sample = 'iCe CrEaM'
      expect(applyCaseMode(sample, 'upper')).toBe('ICE CREAM')
      expect(applyCaseMode(sample, 'lower')).toBe('ice cream')
      expect(applyCaseMode(sample, 'title')).toBe('Ice Cream')
      expect(applyCaseMode(sample, 'preserve')).toBe('iCe CrEaM')
    })
  })

  describe('hints helpers', () => {
    it('computes word lengths and first letters respecting caseMode', () => {
      expect(computeWordLengths('ICE CREAM')).toEqual([3, 5])
      expect(computeWordLengths('APPLE')).toEqual([5])
      expect(computeFirstLetters('ice cream', 'upper')).toEqual(['I', 'C'])
      expect(computeFirstLetters('Ice Cream', 'lower')).toEqual(['i', 'c'])
      expect(computeFirstLetters('ice cream', 'title')).toEqual(['I', 'C'])
      expect(computeFirstLetters('iCe CrEaM', 'preserve')).toEqual(['i', 'C'])
    })
  })

  describe('createScramblePuzzle', () => {
    it('scrambles letters inside each word and guarantees order differs when >= 2 distinct letters exist', () => {
      const words = ['APPLE', 'ICE CREAM', 'BANANA', 'AB']
      for (const word of words) {
        for (let run = 0; run < 20; run++) {
          const puzzle = createScramblePuzzle(word)
          expect(puzzle.answer).toBe(word)
          const answerWords = word.split(' ')
          expect(puzzle.wordLengths).toEqual(answerWords.map((w) => w.length))

          let offset = 0
          for (let wIdx = 0; wIdx < answerWords.length; wIdx++) {
            const orig = answerWords[wIdx]
            const slice = puzzle.letters.slice(offset, offset + orig.length)
            const scrambledWord = slice.map((l) => l.char).join('')
            expect(slice.every((l) => l.wordIndex === wIdx)).toBe(true)
            expect(scrambledWord.split('').sort().join('')).toBe(
              orig.split('').sort().join(''),
            )
            if (new Set(orig.toLowerCase().split('')).size >= 2) {
              expect(scrambledWord).not.toBe(orig)
            }
            offset += orig.length
          }
        }
      }
    })

    it('ignores letter casing when ensuring derangement for mixed-case duplicate letters', () => {
      // Fisher-Yates on indices [0, 1, 2]:
      // i = 2, rng = 0.99 -> j = 2 (swap 2,2) -> [0, 1, 2]
      // i = 1, rng = 0.01 -> j = 0 (swap 1,0) -> [1, 0, 2] => 'aAB' (same case-insensitive as 'AaB')
      const seq = [0.99, 0.01]
      let cursor = 0
      const fixedRng = () => {
        const value = seq[cursor % seq.length]
        cursor += 1
        return value
      }

      const puzzle = createScramblePuzzle('AaB', { rng: fixedRng })
      const scrambled = puzzle.letters.map((l) => l.char).join('')

      expect(applyCaseMode(scrambled, 'upper')).not.toBe(
        applyCaseMode('AaB', 'upper'),
      )
      expect(applyCaseMode(scrambled, 'lower')).not.toBe(
        applyCaseMode('AaB', 'lower'),
      )
    })

    it('does not loop infinitely for single-letter or identical-letter words', () => {
      const single = createScramblePuzzle('A')
      expect(single.letters.map((l) => l.char).join('')).toBe('A')

      const repeated = createScramblePuzzle('AAA')
      expect(repeated.letters.map((l) => l.char).join('')).toBe('AAA')
    })

    it('tracks unique ids and contiguous targetIndex / scrambledIndex', () => {
      const puzzle = createScramblePuzzle('HOT DOG')
      expect(puzzle.letters).toHaveLength(6)
      const ids = new Set(puzzle.letters.map((l) => l.id))
      expect(ids.size).toBe(6)
      expect(puzzle.letters.map((l) => l.scrambledIndex)).toEqual([
        0, 1, 2, 3, 4, 5,
      ])
      expect(
        puzzle.letters.map((l) => l.targetIndex).sort((a, b) => a - b),
      ).toEqual([0, 1, 2, 3, 4, 5])
    })
  })

  describe('computeLetterLayout & computeAnswerRowLayout', () => {
    it('places row layout cards cleanly inside canvas without overlap for short and 16-letter phrases', () => {
      for (const word of ['APPLE', 'ICE CREAM', 'BIRTHDAY PARTY', 'ABCDEFGHIJKLMNOP']) {
        const puzzle = createScramblePuzzle(word)
        const layout = computeLetterLayout(puzzle, 'row', 'upper')
        expect(layout.canvasSize).toBe(SCRAMBLE_CANVAS_SIZE)
        expect(layout.items).toHaveLength(word.replaceAll(' ', '').length)
        expect(layout.items.every((item) => item.rotation === 0)).toBe(true)
        assertNoOverlapAndInBounds(layout.items, layout.canvasSize)
      }
    })

    it('places scatter layout cards inside canvas without overlap and with rotation within [-18, 18]', () => {
      for (const word of ['CAT', 'BANANA', 'ICE CREAM', 'ABCDEFGHIJKLMNOP']) {
        const puzzle = createScramblePuzzle(word)
        const layout = computeLetterLayout(puzzle, 'scatter', 'upper')
        expect(layout.canvasSize).toBe(SCRAMBLE_CANVAS_SIZE)
        expect(layout.items).toHaveLength(word.replaceAll(' ', '').length)
        for (const item of layout.items) {
          expect(item.rotation).toBeGreaterThanOrEqual(-18)
          expect(item.rotation).toBeLessThanOrEqual(18)
        }
        assertNoOverlapAndInBounds(layout.items, layout.canvasSize)
      }
    })

    it('computes answer row layout matching targetIndex order with case mode applied', () => {
      const answerLayout = computeAnswerRowLayout('ice cream', 'title')
      expect(answerLayout.items.map((i) => i.displayChar).join('')).toBe(
        'IceCream',
      )
      expect(answerLayout.items.map((i) => i.targetIndex)).toEqual([
        0, 1, 2, 3, 4, 5, 6, 7,
      ])
      expect(answerLayout.items.every((i) => i.rotation === 0)).toBe(true)
      assertNoOverlapAndInBounds(answerLayout.items, answerLayout.canvasSize)
    })
  })

  describe('presets', () => {
    it('provides 20-24 curated presets covering 4 categories within 16 letters', () => {
      expect(SCRAMBLE_PRESETS.length).toBeGreaterThanOrEqual(20)
      expect(SCRAMBLE_PRESETS.length).toBeLessThanOrEqual(24)
      expect(PRESET_CATEGORIES).toHaveLength(4)
      for (const preset of SCRAMBLE_PRESETS) {
        expect(preset.id.length).toBeGreaterThan(0)
        expect(preset.hint.length).toBeGreaterThan(0)
        const sanitized = sanitizeEnglishInput(preset.answer)
        expect(sanitized.length).toBeGreaterThan(0)
        expect(sanitized.replaceAll(' ', '').length).toBeLessThanOrEqual(
          MAX_ENGLISH_LETTERS,
        )
      }
    })

    it('picks a random preset respecting category and excludeId', () => {
      const first = pickRandomPreset({ category: ALL_CATEGORIES })
      const second = pickRandomPreset({
        category: first.category,
        excludeId: first.id,
      })
      expect(second.category).toBe(first.category)
      expect(second.id).not.toBe(first.id)
    })
  })
})
