import { describe, expect, it } from 'vitest'
import { IDS_OVERRIDES } from './data/idsOverrides'
import {
  CHANG_TOP_RADICAL,
  FEI_WING_RADICAL,
  GU_TOP_RADICAL,
  HEI_TOP_RADICAL,
  JI_TOP_LEFT_RADICAL,
  LIU_TOP_LEFT_RADICAL,
  LONG_RIGHT_RADICAL,
  MA_BODY_RADICAL,
  NIAO_BODY_RADICAL,
  SHU_BOTTOM_RADICAL,
  SU_BOTTOM_RADICAL,
  WEI_TOP_RADICAL,
  WU_BODY_RADICAL,
  ZHUAN_TOP_RADICAL,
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

describe('19 complex pictographs and high-frequency common character overrides', () => {
  it('keeps all 10 newly added SVG radicals atomic in ATOMIC_COMPONENT_WHITELIST', () => {
    for (const radical of [
      '丆',
      '𠃌',
      HEI_TOP_RADICAL,
      GU_TOP_RADICAL,
      SHU_BOTTOM_RADICAL,
      ZHUAN_TOP_RADICAL,
      CHANG_TOP_RADICAL,
      FEI_WING_RADICAL,
      WEI_TOP_RADICAL,
      SU_BOTTOM_RADICAL,
    ]) {
      expect(ATOMIC_COMPONENT_WHITELIST.has(radical), `missing in whitelist: ${radical}`).toBe(true)
    }
  })

  it('decomposes all 19 target character groups (including 懷/壞 via 褱) cleanly with zero placeholders or missing glyphs', () => {
    const expectedMainChars: ReadonlyArray<
      readonly [string, readonly string[], readonly string[]]
    > = [
      ['麻', ['广', '林'], ['广', '木', '木']],
      ['頁', ['丆', '貝'], ['丆', '貝']],
      ['黑', [HEI_TOP_RADICAL, '灬'], [HEI_TOP_RADICAL, '灬']],
      ['骨', [GU_TOP_RADICAL, '月'], [GU_TOP_RADICAL, '月']],
      ['鼠', ['臼', SHU_BOTTOM_RADICAL], ['臼', SHU_BOTTOM_RADICAL]],
      ['懷', ['忄', '十', '罒', '𧘇'], ['忄', '十', '罒', '𧘇']],
      ['壞', ['土', '十', '罒', '𧘇'], ['土', '十', '罒', '𧘇']],
      ['專', [ZHUAN_TOP_RADICAL, '寸'], [ZHUAN_TOP_RADICAL, '寸']],
      ['惠', [ZHUAN_TOP_RADICAL, '心'], [ZHUAN_TOP_RADICAL, '心']],
      ['展', ['尸', '廿', '一', '𧘇'], ['尸', '廿', '一', '𧘇']],
      ['喪', ['十', '吅', '一', '𧘇'], ['十', '口', '口', '一', '𧘇']],
      ['局', ['尸', '𠃌', '口'], ['尸', '𠃌', '口']],
      ['東', ['木', '日'], ['木', '日']],
      ['重', ['千', '里'], ['千', '里']],
      ['憂', ['百', '冖', '心', '夂'], ['百', '冖', '心', '夂']],
      ['長', [CHANG_TOP_RADICAL, '𧘇'], [CHANG_TOP_RADICAL, '𧘇']],
      ['飛', [FEI_WING_RADICAL, '升', FEI_WING_RADICAL], [FEI_WING_RADICAL, '升', FEI_WING_RADICAL]],
      ['垂', ['千', '艹', '土'], ['千', '艹', '土']],
      ['事', ['一', '口', '彐', '亅'], ['一', '口', '彐', '亅']],
      ['為', [WEI_TOP_RADICAL, '灬'], [WEI_TOP_RADICAL, '灬']],
      ['肅', ['聿', SU_BOTTOM_RADICAL], ['聿', SU_BOTTOM_RADICAL]],
    ]

    for (const [char, expectedStandard, expectedFine] of expectedMainChars) {
      const standard = decomposeChar(char, { depth: 'standard' })
      expect(standard.root.expanded, `${char} (standard) should expand`).toBe(true)
      expect(standard.parts.map((p) => p.text), `${char} (standard)`).toEqual(expectedStandard)

      const fine = decomposeChar(char, { depth: 'fine' })
      expect(fine.root.expanded, `${char} (fine) should expand`).toBe(true)
      expect(fine.parts.map((p) => p.text), `${char} (fine)`).toEqual(expectedFine)

      for (const part of [...standard.parts, ...fine.parts]) {
        expect(
          CIRCLED_NUMBER_REGEX.test(part.text),
          `${char} leaked circled placeholder: ${part.text}`,
        ).toBe(false)
        expect(
          defaultIsSupportedComponent(part.text),
          `${char} emitted unsupported component: ${part.text}`,
        ).toBe(true)
      }
    }

    // Verify 飛 symmetric top/middle/bottom spatial targetSlots
    const feiTree = decomposeChar('飛', { depth: 'standard' })
    expect(feiTree.parts).toHaveLength(3)
    const [topWing, sheng, bottomWing] = feiTree.parts
    expect(topWing.targetSlot!.y).toBeLessThan(sheng.targetSlot!.y)
    expect(sheng.targetSlot!.y).toBeLessThan(bottomWing.targetSlot!.y)
  })

  it('unlocks key derivative characters (魔、題、默、滑、傳、慧、優、張、睡、蕭、穗) with zero placeholders or missing glyphs', () => {
    const derivatives = [
      '魔',
      '題',
      '默',
      '滑',
      '傳',
      '慧',
      '優',
      '張',
      '睡',
      '蕭',
      '穗',
    ] as const

    for (const char of derivatives) {
      for (const depth of ['standard', 'fine'] as const) {
        const tree = decomposeChar(char, { depth })
        expect(tree.root.expanded, `${char} (${depth}) should expand`).toBe(true)
        expect(tree.parts.length, `${char} (${depth}) should have >= 2 parts`).toBeGreaterThanOrEqual(2)
        for (const part of tree.parts) {
          expect(
            CIRCLED_NUMBER_REGEX.test(part.text),
            `${char} (${depth}) leaked circled placeholder: ${part.text}`,
          ).toBe(false)
          expect(
            defaultIsSupportedComponent(part.text),
            `${char} (${depth}) emitted unsupported component: ${part.text}`,
          ).toBe(true)
        }
      }
    }

    // Spot-check fine decomposition expands the overridden base characters
    expect(decomposeChar('魔', { depth: 'fine' }).parts.map((p) => p.text)).toEqual([
      '广', '木', '木', '鬼',
    ])
    expect(decomposeChar('題', { depth: 'fine' }).parts.map((p) => p.text)).toContain('丆')
    expect(decomposeChar('題', { depth: 'fine' }).parts.map((p) => p.text)).toContain('貝')
    expect(decomposeChar('默', { depth: 'fine' }).parts.map((p) => p.text)).toEqual([
      HEI_TOP_RADICAL, '灬', '犬',
    ])
    expect(decomposeChar('滑', { depth: 'fine' }).parts.map((p) => p.text)).toEqual([
      '氵', GU_TOP_RADICAL, '月',
    ])
    expect(decomposeChar('傳', { depth: 'fine' }).parts.map((p) => p.text)).toEqual([
      '亻', ZHUAN_TOP_RADICAL, '寸',
    ])
    expect(decomposeChar('優', { depth: 'fine' }).parts.map((p) => p.text)).toEqual([
      '亻', '百', '冖', '心', '夂',
    ])
    expect(decomposeChar('張', { depth: 'fine' }).parts.map((p) => p.text)).toEqual([
      '弓', CHANG_TOP_RADICAL, '𧘇',
    ])
    expect(decomposeChar('睡', { depth: 'fine' }).parts.map((p) => p.text)).toEqual([
      '目', '千', '艹', '土',
    ])
    expect(decomposeChar('蕭', { depth: 'fine' }).parts.map((p) => p.text)).toEqual([
      '艹', '聿', SU_BOTTOM_RADICAL,
    ])
    expect(decomposeChar('穗', { depth: 'fine' }).parts.map((p) => p.text)).toEqual([
      '禾', ZHUAN_TOP_RADICAL, '心',
    ])
  })
})
