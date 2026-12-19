import { describe, expect, it } from 'vitest'
import {
  decomposeChar,
  decomposeWord,
  defaultIsSupportedComponent,
} from './idsDecomposer'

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
})
