import { describe, expect, it } from 'vitest'
import {
  DEFAULT_STROOP_CONFIG,
  drawStroopCard,
  STROOP_COLORS,
  toSafeStroopCard,
} from './stroopEngine'

describe('stroopEngine', () => {
  it('provides 10 distinct high-contrast colors including brown, gray, and pink', () => {
    expect(STROOP_COLORS).toHaveLength(10)
    const ids = new Set(STROOP_COLORS.map((c) => c.id))
    expect(ids.size).toBe(10)
    expect(ids.has('brown')).toBe(true)
    expect(ids.has('gray')).toBe(true)
    expect(ids.has('pink')).toBe(true)
  })

  it('enforces word !== ink when forceMismatch is true and sets canonical answer to ink for 唸顏色', () => {
    for (let i = 0; i < 60; i++) {
      const card = drawStroopCard({
        ...DEFAULT_STROOP_CONFIG,
        forceMismatch: true,
        promptMode: 'ink',
      })
      expect(card.wordColorId).not.toBe(card.inkColorId)
      expect(card.prompt).toBe('ink')
      expect(card.answerColorId).toBe(card.inkColorId)
    }
  })

  it('supports zh, en, and mixed language modes', () => {
    const zhWords = new Set(STROOP_COLORS.map((c) => c.zh))
    const enWords = new Set(STROOP_COLORS.map((c) => c.en))

    for (let i = 0; i < 20; i++) {
      expect(
        zhWords.has(
          drawStroopCard({ ...DEFAULT_STROOP_CONFIG, language: 'zh' })
            .displayText,
        ),
      ).toBe(true)
      expect(
        enWords.has(
          drawStroopCard({ ...DEFAULT_STROOP_CONFIG, language: 'en' })
            .displayText,
        ),
      ).toBe(true)
    }

    const mixedSeen = new Set<'zh' | 'en'>()
    for (let i = 0; i < 40; i++) {
      const text = drawStroopCard({
        ...DEFAULT_STROOP_CONFIG,
        language: 'mixed',
      }).displayText
      mixedSeen.add(zhWords.has(text) ? 'zh' : 'en')
    }
    expect(mixedSeen.has('zh')).toBe(true)
    expect(mixedSeen.has('en')).toBe(true)
  })

  it('supports fixed word prompt and random prompt modes with matching canonical answers', () => {
    for (let i = 0; i < 20; i++) {
      const card = drawStroopCard({
        ...DEFAULT_STROOP_CONFIG,
        promptMode: 'word',
      })
      expect(card.prompt).toBe('word')
      expect(card.answerColorId).toBe(card.wordColorId)
    }

    const prompts = new Set<string>()
    for (let i = 0; i < 50; i++) {
      const card = drawStroopCard({
        ...DEFAULT_STROOP_CONFIG,
        promptMode: 'random',
      })
      prompts.add(card.prompt)
      expect(card.answerColorId).toBe(
        card.prompt === 'ink' ? card.inkColorId : card.wordColorId,
      )
    }
    expect(prompts.has('ink')).toBe(true)
    expect(prompts.has('word')).toBe(true)
  })

  it('strips canonical answer fields in toSafeStroopCard', () => {
    const card = drawStroopCard(DEFAULT_STROOP_CONFIG)
    const safe = toSafeStroopCard(card)
    expect(safe).toEqual({
      cardId: card.cardId,
      displayText: card.displayText,
      inkHex: card.inkHex,
      prompt: card.prompt,
    })
    expect(safe).not.toHaveProperty('answerColorId')
    expect(safe).not.toHaveProperty('answerZh')
    expect(safe).not.toHaveProperty('answerEn')
  })
})
