import { describe, expect, it } from 'vitest'
import { IDS_OVERRIDES } from './data/idsOverrides'
import {
  JI_TOP_LEFT_RADICAL,
  LIU_TOP_LEFT_RADICAL,
  LONG_RIGHT_RADICAL,
  MA_BODY_RADICAL,
  NIAO_BODY_RADICAL,
  WU_BODY_RADICAL,
} from './data/radicalSvgs'
import {
  ATOMIC_COMPONENT_WHITELIST,
  canExpandCharTree,
  decomposeChar,
  defaultIsSupportedComponent,
  expandCharTreeOneLevel,
} from './idsDecomposer'

const CIRCLED_NUMBER_REGEX = /[\u2460-\u2473]/

const EXPECTED_OVERRIDES: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['祭', [JI_TOP_LEFT_RADICAL, '又', '示']],
  ['帶', ['卅', '冖', '巾']],
  ['典', ['曲', '八']],
  ['班', ['王', '刂', '王']],
  ['辨', ['辛', '刂', '辛']],
  ['壺', ['士', '冖', '亞']],
  ['在', ['𠂇', '丨', '土']],
  ['存', ['𠂇', '丨', '子']],
  ['即', ['艮', '卩']],
  ['既', ['艮', '旡']],
  ['朗', ['良', '月']],
  ['郎', ['良', '阝']],
  ['卿', ['卩', '艮', '卩']],
  ['婁', ['串', '女']],
  ['其', ['甘', '八']],
  ['劉', [LIU_TOP_LEFT_RADICAL, '刀', '金', '刂']],
  ['留', [LIU_TOP_LEFT_RADICAL, '刀', '田']],
  ['貿', [LIU_TOP_LEFT_RADICAL, '刀', '貝']],
]

describe('⺌ radical support for 曾 and its derivatives', () => {
  it('decomposes 曾 cleanly instead of falling back to the whole character', () => {
    const standard = decomposeChar('曾', { depth: 'standard' })
    expect(standard.parts.map((p) => p.text)).toEqual(['丷', '囗', '⺌', '日'])
    expect(standard.parts.every((p) => defaultIsSupportedComponent(p.text))).toBe(true)

    const fine = decomposeChar('曾', { depth: 'fine' })
    expect(fine.parts.map((p) => p.text)).toEqual(['丷', '囗', '⺌', '日'])
    expect(fine.parts.every((p) => defaultIsSupportedComponent(p.text))).toBe(true)
  })

  it('allows 增, 層, 贈, 僧 to expand 曾 in fine mode with zero unsupported glyphs', () => {
    for (const [char, outerRadical] of [
      ['增', '土'],
      ['層', '尸'],
      ['贈', '貝'],
      ['僧', '亻'],
    ] as const) {
      const standard = decomposeChar(char, { depth: 'standard' })
      expect(standard.parts.map((p) => p.text)).toEqual([outerRadical, '曾'])

      const fine = decomposeChar(char, { depth: 'fine' })
      expect(fine.parts.map((p) => p.text)).toEqual([
        outerRadical,
        '丷',
        '囗',
        '⺌',
        '日',
      ])
      expect(fine.parts.every((p) => defaultIsSupportedComponent(p.text))).toBe(true)
    }
  })
})

describe('蔡 / 祭 decomposition with faithful top-left SVG radical', () => {
  it('decomposes 蔡 to 艹 + 祭 in standard mode and expands 祭 in fine mode or manual one-level expansion', () => {
    const standard = decomposeChar('蔡', { depth: 'standard' })
    expect(standard.parts.map((p) => p.text)).toEqual(['艹', '祭'])
    expect(canExpandCharTree(standard)).toBe(true)

    const expandedOnce = expandCharTreeOneLevel(standard)
    const expandedTexts = expandedOnce.parts.map((p) => p.text)
    expect(expandedTexts).not.toContain('祭')
    expect(expandedTexts.slice(-3)).toEqual([JI_TOP_LEFT_RADICAL, '又', '示'])
    expect(
      expandedOnce.parts.every((p) => defaultIsSupportedComponent(p.text)),
    ).toBe(true)

    const fine = decomposeChar('蔡', { depth: 'fine' })
    expect(fine.parts.map((p) => p.text)).toEqual([
      '艹',
      JI_TOP_LEFT_RADICAL,
      '又',
      '示',
    ])
    expect(fine.parts.every((p) => defaultIsSupportedComponent(p.text))).toBe(true)
  })

  it('expands 祭 inside derivative characters (察, 際, 擦) without distortion or fallback', () => {
    expect(decomposeChar('察', { depth: 'fine' }).parts.map((p) => p.text)).toEqual([
      '宀',
      JI_TOP_LEFT_RADICAL,
      '又',
      '示',
    ])
    expect(decomposeChar('際', { depth: 'fine' }).parts.map((p) => p.text)).toEqual([
      '阝',
      JI_TOP_LEFT_RADICAL,
      '又',
      '示',
    ])
    expect(decomposeChar('擦', { depth: 'fine' }).parts.map((p) => p.text)).toEqual([
      '扌',
      '宀',
      JI_TOP_LEFT_RADICAL,
      '又',
      '示',
    ])
  })
})

describe('IDS_OVERRIDES 15 high-priority common characters', () => {
  it('defines all 15 high-priority override characters in the standalone override table', () => {
    for (const [char] of EXPECTED_OVERRIDES) {
      expect(IDS_OVERRIDES[char], `missing override for ${char}`).toBeDefined()
    }
    expect(Object.keys(IDS_OVERRIDES).length).toBeGreaterThanOrEqual(15)
  })

  it('decomposes all 15 override characters cleanly with zero circled placeholders or missing glyphs', () => {
    for (const [char, expectedParts] of EXPECTED_OVERRIDES) {
      for (const depth of ['standard', 'fine'] as const) {
        const tree = decomposeChar(char, { depth })
        const texts = tree.parts.map((p) => p.text)

        expect(texts, `${char} (${depth})`).toEqual(expectedParts)
        expect(texts, `${char} (${depth}) should not fall back to itself`).not.toEqual([
          char,
        ])
        for (const part of texts) {
          expect(
            CIRCLED_NUMBER_REGEX.test(part),
            `${char} (${depth}) leaked circled placeholder: ${part}`,
          ).toBe(false)
          expect(
            defaultIsSupportedComponent(part),
            `${char} (${depth}) emitted unsupported component: ${part}`,
          ).toBe(true)
        }
      }
    }
  })

  it('enables fine decomposition for derivative characters using the overrides (期, 樓, 節, 概, 滯)', () => {
    const derivatives: ReadonlyArray<readonly [string, readonly string[]]> = [
      ['期', ['甘', '八', '月']],
      ['樓', ['木', '串', '女']],
      ['節', ['竹', '艮', '卩']],
      ['概', ['木', '艮', '旡']],
      ['滯', ['氵', '卅', '冖', '巾']],
      ['溜', ['氵', LIU_TOP_LEFT_RADICAL, '刀', '田']],
      ['榴', ['木', LIU_TOP_LEFT_RADICAL, '刀', '田']],
    ]

    for (const [char, expectedFine] of derivatives) {
      const fine = decomposeChar(char, { depth: 'fine' })
      const texts = fine.parts.map((p) => p.text)
      expect(texts, `${char} (fine)`).toEqual(expectedFine)
      for (const part of texts) {
        expect(CIRCLED_NUMBER_REGEX.test(part)).toBe(false)
        expect(defaultIsSupportedComponent(part)).toBe(true)
      }
    }
  })
})

describe('龍、鳥、烏、馬 pictograph overrides and derivative fine decomposition', () => {
  it('keeps the 4 dedicated pictograph SVG radicals atomic in ATOMIC_COMPONENT_WHITELIST', () => {
    for (const radical of [
      LONG_RIGHT_RADICAL,
      NIAO_BODY_RADICAL,
      WU_BODY_RADICAL,
      MA_BODY_RADICAL,
    ]) {
      expect(ATOMIC_COMPONENT_WHITELIST.has(radical)).toBe(true)
    }
  })

  it('decomposes 龍、鳥、烏、馬 cleanly with zero circled placeholders or missing glyphs and accurate spatial slots', () => {
    const expectedPictographs: ReadonlyArray<readonly [string, readonly string[]]> = [
      ['龍', ['立', '月', LONG_RIGHT_RADICAL]],
      ['鳥', [NIAO_BODY_RADICAL, '灬']],
      ['烏', [WU_BODY_RADICAL, '灬']],
      ['馬', [MA_BODY_RADICAL, '灬']],
    ]

    for (const [char, expectedParts] of expectedPictographs) {
      expect(IDS_OVERRIDES[char], `missing override for ${char}`).toBeDefined()
      for (const depth of ['standard', 'fine'] as const) {
        const tree = decomposeChar(char, { depth })
        const texts = tree.parts.map((p) => p.text)
        expect(texts, `${char} (${depth})`).toEqual(expectedParts)
        expect(tree.root.expanded, `${char} (${depth}) should expand`).toBe(true)
        for (const part of texts) {
          expect(CIRCLED_NUMBER_REGEX.test(part)).toBe(false)
          expect(defaultIsSupportedComponent(part)).toBe(true)
        }
      }
    }

    // Verify 龍 spatial targetSlot: 立 top-left, 月 bottom-left, LONG_RIGHT_RADICAL right half
    const longTree = decomposeChar('龍', { depth: 'standard' })
    const li = longTree.parts.find((p) => p.text === '立')!
    const yue = longTree.parts.find((p) => p.text === '月')!
    const right = longTree.parts.find((p) => p.text === LONG_RIGHT_RADICAL)!
    expect(li.targetSlot!.x + li.targetSlot!.w / 2).toBeLessThan(0.5)
    expect(yue.targetSlot!.x + yue.targetSlot!.w / 2).toBeLessThan(0.5)
    expect(li.targetSlot!.y).toBeLessThan(yue.targetSlot!.y)
    expect(right.targetSlot!.x + right.targetSlot!.w / 2).toBeGreaterThan(0.5)
  })

  it('keeps 龍、鳥、馬 grouped in standard mode for compound characters and expands them in fine mode (籠、寵、鳴、媽)', () => {
    const compounds: ReadonlyArray<
      readonly [string, readonly string[], readonly string[]]
    > = [
      ['籠', ['竹', '龍'], ['竹', '立', '月', LONG_RIGHT_RADICAL]],
      ['寵', ['宀', '龍'], ['宀', '立', '月', LONG_RIGHT_RADICAL]],
      ['鳴', ['口', '鳥'], ['口', NIAO_BODY_RADICAL, '灬']],
      ['媽', ['女', '馬'], ['女', MA_BODY_RADICAL, '灬']],
    ]

    for (const [char, expectedStandard, expectedFine] of compounds) {
      const standard = decomposeChar(char, { depth: 'standard' })
      expect(standard.parts.map((p) => p.text), `${char} (standard)`).toEqual(
        expectedStandard,
      )
      expect(canExpandCharTree(standard), `${char} should be expandable`).toBe(true)

      const fine = decomposeChar(char, { depth: 'fine' })
      expect(fine.parts.map((p) => p.text), `${char} (fine)`).toEqual(expectedFine)
      for (const part of fine.parts) {
        expect(CIRCLED_NUMBER_REGEX.test(part.text)).toBe(false)
        expect(defaultIsSupportedComponent(part.text)).toBe(true)
      }
    }
  })
})
