import { describe, expect, it } from 'vitest'
import {
  CHANG_TOP_RADICAL,
  FEI_WING_RADICAL,
  getRadicalSvg,
  GU_TOP_RADICAL,
  hasRadicalSvg,
  HEI_TOP_RADICAL,
  JI_TOP_LEFT_RADICAL,
  LIU_TOP_LEFT_RADICAL,
  LONG_RIGHT_RADICAL,
  MA_BODY_RADICAL,
  NIAO_BODY_RADICAL,
  RADICAL_SVG_MAP,
  SHU_BOTTOM_RADICAL,
  SU_BOTTOM_RADICAL,
  SUPPORTED_RADICAL_SVGS,
  WEI_TOP_RADICAL,
  WU_BODY_RADICAL,
  ZHUAN_TOP_RADICAL,
} from './data/radicalSvgs'

const REQUIRED_HIGH_FREQ_RADICALS = [
  '氵', '扌', '艹', '辶', '宀', '广', '疒', '衤', '礻', '糹',
  '釒', '飠', '丷', '冂', '亠', '厶', '亻', '彳', '忄', '犭',
  '阝', '⻖', '⻏', '攵', '灬', '爫', '竹', '⺮', '⺼', '刂',
  '卩', '凵', '勹', '匸', '廴', '廾', '弋', '彡', '彐', '⺍',
  '⺌', '𠂇', '龴', '虍', '罒', '⺳', '⻊', '⻌', '⻍', '⺡',
  '⺘', '⺾', '⺿',
]

describe('radicalSvgs library', () => {
  it('provides at least 50 high-frequency variant radicals including all required radicals', () => {
    expect(SUPPORTED_RADICAL_SVGS.size).toBeGreaterThanOrEqual(50)
    expect(Object.keys(RADICAL_SVG_MAP).length).toBe(SUPPORTED_RADICAL_SVGS.size)

    for (const radical of REQUIRED_HIGH_FREQ_RADICALS) {
      expect(hasRadicalSvg(radical), `missing SVG for radical ${radical}`).toBe(true)
      const spec = getRadicalSvg(radical)
      expect(spec).toBeDefined()
      expect(spec?.viewBox).toBe('0 0 100 100')
      expect(spec?.paths.length).toBeGreaterThan(0)
    }
  })

  it('provides faithful SVG specs for ⺌ (U+2E8C) and the dedicated Ji top-left radical (with two inner dots)', () => {
    expect(hasRadicalSvg('⺌')).toBe(true)
    const xiaoStandardTop = getRadicalSvg('⺌')
    expect(xiaoStandardTop).toBeDefined()
    expect(xiaoStandardTop?.viewBox).toBe('0 0 100 100')
    expect(xiaoStandardTop?.paths).toHaveLength(3)

    expect(Array.from(JI_TOP_LEFT_RADICAL)).toHaveLength(1)
    expect(hasRadicalSvg(JI_TOP_LEFT_RADICAL)).toBe(true)
    const jiTopLeft = getRadicalSvg(JI_TOP_LEFT_RADICAL)
    expect(jiTopLeft).toBeDefined()
    expect(jiTopLeft?.viewBox).toBe('0 0 100 100')
    // Outer frame (2 strokes) + faithful 2 inner dots = 4 strokes
    expect(jiTopLeft?.paths.length).toBeGreaterThanOrEqual(4)
    expect(jiTopLeft?.ariaLabel).toBe('祭字頭左上部件')
  })

  it('provides SVG specs with accessible labels for the 12 high-frequency bottleneck radicals, U+FA5D 艹, and LIU_TOP_LEFT_RADICAL', () => {
    const bottleneckRadicals = [
      '⺆',
      '𠂊',
      '𧘇',
      '㔾',
      '⺊',
      '㠯',
      '龶',
      '冘',
      '𫝀',
      '㐄',
      '龰',
    ]

    for (const radical of bottleneckRadicals) {
      expect(hasRadicalSvg(radical), `missing SVG for bottleneck radical ${radical}`).toBe(true)
      const spec = getRadicalSvg(radical)
      expect(spec).toBeDefined()
      expect(spec?.viewBox).toBe('0 0 100 100')
      expect(spec?.paths.length).toBeGreaterThan(0)
      expect(spec?.ariaLabel?.trim().length).toBeGreaterThan(0)
    }

    // Compatibility ideograph 艹 (U+FA5D) shares the exact 艹 vector definition
    expect(hasRadicalSvg('艹')).toBe(true)
    expect(getRadicalSvg('艹')).toBe(getRadicalSvg('艹'))

    // Dedicated Liu/Liu/Mao top-left 3-stroke radical
    expect(Array.from(LIU_TOP_LEFT_RADICAL)).toHaveLength(1)
    expect(hasRadicalSvg(LIU_TOP_LEFT_RADICAL)).toBe(true)
    const liuTopLeft = getRadicalSvg(LIU_TOP_LEFT_RADICAL)
    expect(liuTopLeft).toBeDefined()
    expect(liuTopLeft?.viewBox).toBe('0 0 100 100')
    expect(liuTopLeft?.paths).toHaveLength(3)
    expect(liuTopLeft?.ariaLabel).toBe('留字頭左上部件')
  })

  it('provides SVG specs with accessible labels for the final 11 high-frequency traditional radicals', () => {
    const remainingRadicals = [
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

    for (const radical of remainingRadicals) {
      expect(hasRadicalSvg(radical), `missing SVG for radical ${radical}`).toBe(true)
      expect(SUPPORTED_RADICAL_SVGS.has(radical), `missing in SUPPORTED_RADICAL_SVGS: ${radical}`).toBe(true)
      const spec = getRadicalSvg(radical)
      expect(spec).toBeDefined()
      expect(spec?.viewBox).toBe('0 0 100 100')
      expect(spec?.paths.length).toBeGreaterThan(0)
      expect(spec?.ariaLabel?.trim().length).toBeGreaterThan(0)
    }
  })

  it('provides dedicated PUA SVG specs with accessible labels for 龍、鳥、烏、馬 pictograph components', () => {
    const pictographRadicals: ReadonlyArray<readonly [string, string, string, number]> = [
      [LONG_RIGHT_RADICAL, '\uE003', '龍字右半部件', 7],
      [NIAO_BODY_RADICAL, '\uE004', '鳥字上半部件', 7],
      [WU_BODY_RADICAL, '\uE005', '烏字上半部件', 6],
      [MA_BODY_RADICAL, '\uE006', '馬字上半部件', 6],
    ]

    const seenCodepoints = new Set<string>([JI_TOP_LEFT_RADICAL, LIU_TOP_LEFT_RADICAL])
    for (const [constant, expectedCodepoint, expectedLabel, expectedStrokes] of pictographRadicals) {
      expect(constant).toBe(expectedCodepoint)
      expect(Array.from(constant)).toHaveLength(1)
      expect(seenCodepoints.has(constant)).toBe(false)
      seenCodepoints.add(constant)

      expect(hasRadicalSvg(constant)).toBe(true)
      expect(SUPPORTED_RADICAL_SVGS.has(constant)).toBe(true)
      const spec = getRadicalSvg(constant)
      expect(spec).toBeDefined()
      expect(spec?.viewBox).toBe('0 0 100 100')
      expect(spec?.paths).toHaveLength(expectedStrokes)
      expect(spec?.ariaLabel).toBe(expectedLabel)
    }
  })

  it('provides dedicated SVG specs with accessible labels for the 10 complex pictograph and common-char radicals', () => {
    const unicodeRadicals: ReadonlyArray<readonly [string, string]> = [
      ['丆', '頁字頭部件'],
      ['𠃌', '橫折鉤部件'],
    ]

    for (const [radical, expectedLabel] of unicodeRadicals) {
      expect(hasRadicalSvg(radical), `missing SVG for ${radical}`).toBe(true)
      expect(SUPPORTED_RADICAL_SVGS.has(radical)).toBe(true)
      const spec = getRadicalSvg(radical)
      expect(spec).toBeDefined()
      expect(spec?.viewBox).toBe('0 0 100 100')
      expect(spec?.paths.length).toBeGreaterThan(0)
      expect(spec?.ariaLabel).toBe(expectedLabel)
    }

    const puaRadicals: ReadonlyArray<readonly [string, string, string]> = [
      [HEI_TOP_RADICAL, '\uE007', '黑字上半部件'],
      [GU_TOP_RADICAL, '\uE008', '骨字上半部件'],
      [SHU_BOTTOM_RADICAL, '\uE009', '鼠字下半部件'],
      [ZHUAN_TOP_RADICAL, '\uE00A', '專字上半部件'],
      [CHANG_TOP_RADICAL, '\uE00B', '長字上半部件'],
      [FEI_WING_RADICAL, '\uE00C', '飛翼部件'],
      [WEI_TOP_RADICAL, '\uE00D', '為字上半部件'],
      [SU_BOTTOM_RADICAL, '\uE00E', '肅字下半部件'],
    ]

    const seenCodepoints = new Set<string>([
      JI_TOP_LEFT_RADICAL,
      LIU_TOP_LEFT_RADICAL,
      LONG_RIGHT_RADICAL,
      NIAO_BODY_RADICAL,
      WU_BODY_RADICAL,
      MA_BODY_RADICAL,
    ])

    for (const [constant, expectedCodepoint, expectedLabel] of puaRadicals) {
      expect(constant).toBe(expectedCodepoint)
      expect(Array.from(constant)).toHaveLength(1)
      expect(seenCodepoints.has(constant)).toBe(false)
      seenCodepoints.add(constant)

      expect(hasRadicalSvg(constant)).toBe(true)
      expect(SUPPORTED_RADICAL_SVGS.has(constant)).toBe(true)
      const spec = getRadicalSvg(constant)
      expect(spec).toBeDefined()
      expect(spec?.viewBox).toBe('0 0 100 100')
      expect(spec?.paths.length).toBeGreaterThan(0)
      expect(spec?.ariaLabel).toBe(expectedLabel)
    }
  })

  it('returns false / undefined for regular characters and unsupported glyphs', () => {
    expect(hasRadicalSvg('工')).toBe(false)
    expect(hasRadicalSvg('口')).toBe(false)
    expect(hasRadicalSvg('⺐')).toBe(false)
    expect(getRadicalSvg('工')).toBeUndefined()
  })
})
