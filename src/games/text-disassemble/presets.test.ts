import { describe, expect, it } from 'vitest'
import { createSettingsForDifficulty, DIFFICULTY_PRESETS } from './difficulty'
import { decomposeWord, MAX_PUZZLE_CHARS, sanitizeInput } from './idsDecomposer'
import {
  ALL_CATEGORIES,
  DEFAULT_PRESET,
  pickRandomPreset,
  PRESET_BANK,
  PRESET_CATEGORIES,
} from './presets'

describe('difficulty presets', () => {
  it('maps easy, normal, and hard to their specified default toggle states', () => {
    expect(createSettingsForDifficulty('easy')).toEqual({
      difficulty: 'easy',
      colorByChar: true,
      showCharCount: true,
      fineDecompose: false,
      enableTransform: false,
    })

    expect(createSettingsForDifficulty('normal')).toEqual({
      difficulty: 'normal',
      colorByChar: false,
      showCharCount: true,
      fineDecompose: false,
      enableTransform: false,
    })

    expect(createSettingsForDifficulty('hard')).toEqual({
      difficulty: 'hard',
      colorByChar: false,
      showCharCount: false,
      fineDecompose: true,
      enableTransform: true,
    })

    expect(Object.keys(DIFFICULTY_PRESETS)).toEqual(['easy', 'normal', 'hard'])
  })
})

describe('PRESET_BANK & pickRandomPreset', () => {
  it('provides at least 15 Taiwan-themed presets across multiple categories', () => {
    expect(PRESET_BANK.length).toBeGreaterThanOrEqual(15)
    expect(PRESET_CATEGORIES.length).toBeGreaterThanOrEqual(3)
    expect(PRESET_BANK[0]).toEqual(DEFAULT_PRESET)

    const ids = new Set(PRESET_BANK.map((p) => p.id))
    expect(ids.size).toBe(PRESET_BANK.length)

    for (const preset of PRESET_BANK) {
      const sanitized = sanitizeInput(preset.answer, MAX_PUZZLE_CHARS)
      expect(sanitized).toBe(preset.answer)
      expect(Array.from(sanitized).length).toBeGreaterThanOrEqual(2)
      expect(Array.from(sanitized).length).toBeLessThanOrEqual(MAX_PUZZLE_CHARS)

      const decomposed = decomposeWord(preset.answer)
      expect(decomposed.parts.length).toBeGreaterThan(Array.from(sanitized).length)
    }
  })

  it('keeps static PRESET_BANK un-decomposed on load and lazily resolves parts in pickRandomPreset', () => {
    expect(DEFAULT_PRESET.parts).toEqual([])
    expect(PRESET_BANK.every((p) => p.parts.length === 0)).toBe(true)

    const picked = pickRandomPreset({
      category: ALL_CATEGORIES,
      excludeId: DEFAULT_PRESET.id,
      rng: () => 0,
    })

    expect(picked.id).not.toBe(DEFAULT_PRESET.id)
    expect(picked.parts.length).toBeGreaterThan(0)
    expect(PRESET_BANK.some((p) => p.id === picked.id && p.answer === picked.answer)).toBe(
      true,
    )
  })

  it('picks a random preset strictly within the requested category', () => {
    for (const category of PRESET_CATEGORIES) {
      const picked = pickRandomPreset({
        category,
        rng: () => 0.42,
      })
      expect(picked.category).toBe(category)
    }
  })
})
