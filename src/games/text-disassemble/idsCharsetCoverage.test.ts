import { describe, expect, it } from 'vitest'
import {
  ATOMIC_COMPONENT_WHITELIST,
  decomposeChar,
  decomposeWord,
  defaultIsSupportedComponent,
} from './idsDecomposer'

const CIRCLED_NUMBER_REGEX = /[\u2460-\u2473]/

describe('IDS charset coverage (Iansui full Han coverage)', () => {
  it('decomposes 瑋 into 王 and 韋 at standard depth with zero unsupported glyphs', () => {
    const standard = decomposeChar('瑋', { depth: 'standard' })

    expect(standard.root.expanded).toBe(true)
    expect(standard.parts.map((p) => p.text)).toEqual(['王', '韋'])
    expect(standard.parts.every((p) => defaultIsSupportedComponent(p.text))).toBe(true)

    const fine = decomposeChar('瑋', { depth: 'fine' })
    expect(fine.parts.length).toBeGreaterThanOrEqual(2)
    expect(fine.parts.every((p) => defaultIsSupportedComponent(p.text))).toBe(true)
  })

  it('decomposes common Taiwan name and secondary characters safely in both standard and fine modes', () => {
    const nameChars = [
      '瑋',
      '萱',
      '宸',
      '翊',
      '鈞',
      '宥',
      '蓁',
      '瑜',
      '楷',
      '駿',
      '穎',
      '霖',
      '茗',
      '昕',
      '妤',
    ]

    for (const ch of nameChars) {
      for (const depth of ['standard', 'fine'] as const) {
        const tree = decomposeChar(ch, { depth })
        expect(tree.parts.length, `${ch} (${depth}) should decompose into >= 2 parts`).toBeGreaterThanOrEqual(2)
        expect(tree.root.expanded, `${ch} (${depth}) should expand`).toBe(true)
        expect(
          tree.parts.every((p) => defaultIsSupportedComponent(p.text)),
          `${ch} (${depth}) produced unsupported part: ${tree.parts.map((p) => p.text).join(', ')}`,
        ).toBe(true)
      }
    }
  })

  it('includes 睿 in the IDS dataset while safely falling back to whole glyph when a sub-radical is unsupported', () => {
    // Verify 睿 has an IDS entry (decomposes when all glyphs are treated as supported)
    const rawTree = decomposeChar('睿', {
      depth: 'standard',
      isSupportedComponent: () => true,
    })
    expect(rawTree.root.expanded).toBe(true)
    expect(rawTree.parts.length).toBeGreaterThanOrEqual(2)

    // With real Iansui ∪ SVG support check, unsupported sub-radical triggers safe fallback (zero tofu)
    const safeTree = decomposeChar('睿', { depth: 'fine' })
    expect(safeTree.parts.every((p) => defaultIsSupportedComponent(p.text))).toBe(true)
  })

  it('decomposes a multi-character word of Taiwan name characters via decomposeWord without unsupported glyphs', () => {
    const word = decomposeWord('瑋萱宸翊鈞宥')

    expect(word.sanitized).toBe('瑋萱宸翊鈞宥')
    expect(word.chars).toHaveLength(6)
    expect(word.parts.length).toBeGreaterThanOrEqual(12)
    expect(word.parts.every((p) => defaultIsSupportedComponent(p.text))).toBe(true)
  })

  it('keeps the 11 newly added high-frequency traditional radicals atomic in ATOMIC_COMPONENT_WHITELIST', () => {
    const atomicRadicals = [
      '𦥑',
      '㐅',
      '𠂆',
      '⺄',
      '兂',
      '𦣞',
      '丩',
      '𧰨',
      '𣥂',
      '龵',
      '乑',
    ]

    for (const radical of atomicRadicals) {
      expect(
        ATOMIC_COMPONENT_WHITELIST.has(radical),
        `expected ${radical} to be in ATOMIC_COMPONENT_WHITELIST`,
      ).toBe(true)
    }
  })

  it('decomposes all 15 representative traditional characters cleanly in both standard and fine modes with zero circled placeholders or unsupported glyphs', () => {
    const representativeChars = [
      '興',
      '覺',
      '學',
      '希',
      '派',
      '贏',
      '潛',
      '姬',
      '叫',
      '收',
      '象',
      '步',
      '歲',
      '看',
      '眾',
    ]

    for (const ch of representativeChars) {
      for (const depth of ['standard', 'fine'] as const) {
        const tree = decomposeChar(ch, { depth })
        const texts = tree.parts.map((p) => p.text)

        expect(tree.root.expanded, `${ch} (${depth}) should expand`).toBe(true)
        expect(
          texts.length,
          `${ch} (${depth}) should decompose into >= 2 parts, got [${texts.join(', ')}]`,
        ).toBeGreaterThanOrEqual(2)
        expect(
          texts,
          `${ch} (${depth}) should not fall back to itself`,
        ).not.toEqual([ch])

        for (const part of texts) {
          expect(
            CIRCLED_NUMBER_REGEX.test(part),
            `${ch} (${depth}) leaked circled placeholder: ${part}`,
          ).toBe(false)
          expect(
            defaultIsSupportedComponent(part),
            `${ch} (${depth}) emitted unsupported component: ${part}`,
          ).toBe(true)
        }
      }
    }
  })
})
