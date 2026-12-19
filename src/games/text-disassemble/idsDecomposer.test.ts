import { describe, expect, it } from 'vitest'
import {
  ATOMIC_COMPONENT_WHITELIST,
  canCollapseCharTree,
  canExpandCharTree,
  collapseCharTreeOneLevel,
  decomposeChar,
  decomposeWord,
  defaultIsSupportedComponent,
  expandCharTreeOneLevel,
  flattenTree,
  isFontSupportedComponent,
  sanitizeInput,
} from './idsDecomposer'
import { hasRadicalSvg } from './data/radicalSvgs'
import { layoutParts } from './layoutEngine'

describe('sanitizeInput', () => {
  it('strips whitespace, punctuation, and non-CJK characters while keeping Chinese characters', () => {
    expect(sanitizeInput(' 「好，　松江南京！」123 abc ')).toBe('好松江南京')
  })

  it('truncates input to at most 6 Chinese characters by default', () => {
    expect(sanitizeInput('台北捷運松江南京站')).toBe('台北捷運松江')
  })

  it('returns an empty string when input contains no Chinese characters', () => {
    expect(sanitizeInput('   ！？,.! abc 123  ')).toBe('')
  })
})

describe('decomposeChar (standard depth & atomic whitelist)', () => {
  it('provides an atomic component whitelist (~400 chars) covering Kangxi radicals and common solo glyphs', () => {
    expect(ATOMIC_COMPONENT_WHITELIST.size).toBeGreaterThanOrEqual(350)
    for (const ch of ['女', '子', '木', '八', '厶', '日', '月', '口', '心', '氵', '工', '十', '冂', '干', '亠', '小']) {
      expect(ATOMIC_COMPONENT_WHITELIST.has(ch)).toBe(true)
    }
    for (const compound of ['公', '六', '共', '光', '全']) {
      expect(ATOMIC_COMPONENT_WHITELIST.has(compound)).toBe(false)
    }
  })

  it('decomposes common characters into standard components and stops at atomic whitelist', () => {
    expect(decomposeChar('好').parts.map((p) => p.text)).toEqual(['女', '子'])
    expect(decomposeChar('松').parts.map((p) => p.text)).toEqual(['木', '公'])
    expect(decomposeChar('江').parts.map((p) => p.text)).toEqual(['氵', '工'])
    expect(decomposeChar('京').parts.map((p) => p.text)).toEqual(['亠', '口', '小'])
  })

  it('keeps atomic whitelist characters intact without decomposing into strokes', () => {
    for (const atomic of ['女', '子', '木', '八', '厶', '日', '月', '口', '心']) {
      for (const depth of ['standard', 'fine'] as const) {
        const tree = decomposeChar(atomic, { depth })
        expect(tree.parts.map((p) => p.text)).toEqual([atomic])
        expect(tree.root.expanded).toBe(false)
      }
    }
  })
})

describe('decomposeWord', () => {
  it('decomposes 松江南京 while preserving charIndex and unique part ids', () => {
    const result = decomposeWord('松江南京')

    expect(result.sanitized).toBe('松江南京')
    expect(result.chars).toHaveLength(4)

    const byChar = result.chars.map((c) => c.parts.map((p) => p.text))
    expect(byChar[0]).toEqual(['木', '公'])
    expect(byChar[1]).toEqual(['氵', '工'])
    expect(byChar[2]).toEqual(['十', '冂', '丷', '干'])
    expect(byChar[3]).toEqual(['亠', '口', '小'])

    // Every part retains its original charIndex (0..3) and unique id
    const ids = new Set(result.parts.map((p) => p.id))
    expect(ids.size).toBe(result.parts.length)
    expect(result.parts.filter((p) => p.charIndex === 0).map((p) => p.text)).toEqual(['木', '公'])
    expect(result.parts.filter((p) => p.charIndex === 3).map((p) => p.text)).toEqual(['亠', '口', '小'])
  })

  it('filters punctuation/whitespace and truncates to 6 chars before decomposing', () => {
    const result = decomposeWord('　台北捷運：松江南京站！')

    expect(result.sanitized).toBe('台北捷運松江')
    expect(result.chars).toHaveLength(6)
    expect(Math.max(...result.parts.map((p) => p.charIndex))).toBe(5)
  })

  it('dynamically lowers base font size via layoutParts as total decomposed part count grows', () => {
    const shortWord = decomposeWord('好')
    const longWord = decomposeWord('松江南京台北')

    const shortLayout = layoutParts(shortWord.parts)
    const longLayout = layoutParts(longWord.parts)

    expect(longWord.parts.length).toBeGreaterThan(shortWord.parts.length)
    expect(longLayout.baseFontSize).toBeLessThan(shortLayout.baseFontSize)
  })
})

describe('decomposeChar (fine depth, missing-glyph fallback & tree structure)', () => {
  it('supports standard vs fine depth while still stopping at atomic whitelist', () => {
    const standard = decomposeChar('想', { depth: 'standard' })
    const fine = decomposeChar('想', { depth: 'fine' })

    expect(standard.parts.map((p) => p.text)).toEqual(['相', '心'])
    expect(fine.parts.map((p) => p.text)).toEqual(['木', '目', '心'])

    // Compound components like 公 / 全 / 六 must stay grouped in standard mode and expand in fine mode
    expect(decomposeChar('松', { depth: 'standard' }).parts.map((p) => p.text)).toEqual(['木', '公'])
    expect(decomposeChar('松', { depth: 'fine' }).parts.map((p) => p.text)).toEqual(['木', '八', '厶'])
    expect(decomposeChar('詮', { depth: 'standard' }).parts.map((p) => p.text)).toEqual(['言', '全'])
    expect(decomposeChar('詮', { depth: 'fine' }).parts.map((p) => p.text)).toEqual(['言', '入', '王'])
    expect(decomposeChar('六', { depth: 'fine' }).parts.map((p) => p.text)).toEqual(['亠', '八'])
  })

  it('falls back to parent glyph when isSupportedComponent rejects a child branch', () => {
    const rejectZi = decomposeChar('好', {
      isSupportedComponent: (text) => text !== '子',
    })
    expect(rejectZi.parts.map((p) => p.text)).toEqual(['好'])
    expect(rejectZi.root.canExpand).toBe(false)

    const rejectMu = decomposeChar('想', {
      depth: 'fine',
      isSupportedComponent: (text) => text !== '目',
    })
    expect(rejectMu.parts.map((p) => p.text)).toEqual(['相', '心'])
  })

  it('preserves tree expansion metadata so sub-nodes can be expanded and flattened', () => {
    const tree = decomposeChar('想', { depth: 'standard' }, 2)
    const xiangNode = tree.root.children?.find((n) => n.text === '相')

    expect(xiangNode).toBeDefined()
    expect(xiangNode?.expanded).toBe(false)
    expect(xiangNode?.canExpand).toBe(true)

    const expandedRoot = {
      ...tree.root,
      children: tree.root.children?.map((child) =>
        child.text === '相' ? { ...child, expanded: true } : child,
      ),
    }

    const parts = flattenTree(expandedRoot, 2)
    expect(parts.map((p) => p.text)).toEqual(['木', '目', '心'])
    expect(parts.every((p) => p.charIndex === 2)).toBe(true)
  })

  it('supports Iansui font characters unioned with radical SVG library and rejects CJK punctuation and missing BMP glyphs', () => {
    // Iansui-covered common Han characters
    expect(isFontSupportedComponent('工')).toBe(true)
    expect(isFontSupportedComponent('口')).toBe(true)
    expect(defaultIsSupportedComponent('工')).toBe(true)
    expect(defaultIsSupportedComponent('口')).toBe(true)

    // CJK punctuation (U+3000..U+303F) must NEVER be treated as Han components
    for (const punct of ['\u3000', '、', '。', '「', '」', '《', '》']) {
      expect(isFontSupportedComponent(punct)).toBe(false)
      expect(defaultIsSupportedComponent(punct)).toBe(false)
    }

    // BMP codepoints missing from @fontsource/iansui must be rejected so tofu never renders
    for (const missingBmp of ['龷', '卪']) {
      expect(isFontSupportedComponent(missingBmp)).toBe(false)
      expect(defaultIsSupportedComponent(missingBmp)).toBe(false)
    }

    // Supplementary / radical-supplement variants covered by SVG library
    expect(defaultIsSupportedComponent('𠂇')).toBe(true)
    expect(defaultIsSupportedComponent('𧾷')).toBe(true)
    expect(defaultIsSupportedComponent('⻊')).toBe(true)
    expect(defaultIsSupportedComponent('⺡')).toBe(true)
    expect(defaultIsSupportedComponent('⺄')).toBe(true)

    // Unsupported rare / tofu-prone glyphs (neither in Iansui font nor SVG library)
    expect(defaultIsSupportedComponent('④')).toBe(false)
    expect(defaultIsSupportedComponent('\uE000')).toBe(false)
    expect(defaultIsSupportedComponent('⺐')).toBe(false)
    expect(defaultIsSupportedComponent('𠄌')).toBe(false)
  })

  it('unwraps or falls back when IDS hits BMP glyphs missing from Iansui (e.g. 共 never leaks tofu 龷)', () => {
    const gongStandard = decomposeChar('共', { depth: 'standard' })
    expect(gongStandard.parts.map((p) => p.text)).toEqual(['卄', '一', '八'])
    expect(gongStandard.parts.every((p) => defaultIsSupportedComponent(p.text))).toBe(true)

    const gongFine = decomposeChar('共', { depth: 'fine' })
    expect(gongFine.parts.map((p) => p.text)).not.toContain('龷')
    expect(gongFine.parts.every((p) => defaultIsSupportedComponent(p.text))).toBe(true)
  })

  it('decomposes characters with high-frequency SVG radicals (including supplementary-plane radicals)', () => {
    const jiang = decomposeChar('江')
    expect(jiang.parts.map((p) => p.text)).toEqual(['氵', '工'])
    expect(hasRadicalSvg('氵')).toBe(true)

    const you = decomposeChar('有')
    expect(you.parts.map((p) => p.text)).toEqual(['𠂇', '月'])
    expect(hasRadicalSvg('𠂇')).toBe(true)

    const pao = decomposeChar('跑')
    expect(pao.parts.map((p) => p.text)).toEqual(['𧾷', '包'])
    expect(hasRadicalSvg('𧾷')).toBe(true)
  })

  it('automatically falls back to parent block when real IDS decomposition hits unsupported rare sub-components', () => {
    // 「長」(⿳④一⿰𠄌⿺乀丿) and 「免」(⿱𠂊⑤) contain unencoded circled-number placeholders
    for (const ch of ['長', '免']) {
      const tree = decomposeChar(ch, { depth: 'fine' })
      expect(tree.parts.map((p) => p.text)).toEqual([ch])
      expect(tree.root.canExpand).toBe(false)
      expect(tree.parts.every((p) => defaultIsSupportedComponent(p.text))).toBe(true)
    }

    // 「張」(⿰弓長) in fine mode: 弓 is supported, 長 expands to unsupported ④/𠄌
    // -> must stop at 長 and keep ['弓', '長'] with zero missing-glyph parts
    const zhang = decomposeChar('張', { depth: 'fine' })
    expect(zhang.parts.map((p) => p.text)).toEqual(['弓', '長'])
    expect(zhang.parts.every((p) => defaultIsSupportedComponent(p.text))).toBe(true)
  })

  it('unlocks all 12 high-frequency bottleneck representative characters with zero unsupported glyphs', () => {
    const unlockedChars = [
      '周',
      '危',
      '哀',
      '夢',
      '寬',
      '卷',
      '卓',
      '睿',
      '官',
      '責',
      '沈',
      '定',
      '從',
    ]

    for (const ch of unlockedChars) {
      for (const depth of ['standard', 'fine'] as const) {
        const tree = decomposeChar(ch, { depth })
        expect(tree.root.expanded, `${ch} (${depth}) should expand`).toBe(true)
        expect(
          tree.parts.length,
          `${ch} (${depth}) should decompose into >= 2 parts`,
        ).toBeGreaterThanOrEqual(2)
        expect(
          tree.parts.every((p) => defaultIsSupportedComponent(p.text)),
          `${ch} (${depth}) emitted unsupported part: ${tree.parts.map((p) => p.text).join(', ')}`,
        ).toBe(true)
      }
    }
  })
})

describe('tree tweaking (expandCharTreeOneLevel & collapseCharTreeOneLevel)', () => {
  it('expands current frontier one level deeper and collapses back symmetrically', () => {
    // 「想」 standard -> ['相', '心']
    const initial = decomposeChar('想', { depth: 'standard' }, 1)
    expect(initial.parts.map((p) => p.text)).toEqual(['相', '心'])
    expect(canExpandCharTree(initial)).toBe(true)
    expect(canCollapseCharTree(initial)).toBe(true)

    // Expand one level -> '相' expands to ['木', '目'], giving ['木', '目', '心']
    const expanded = expandCharTreeOneLevel(initial)
    expect(expanded.parts.map((p) => p.text)).toEqual(['木', '目', '心'])
    expect(expanded.parts.every((p) => p.charIndex === 1)).toBe(true)
    // Original tree must remain immutable
    expect(initial.parts.map((p) => p.text)).toEqual(['相', '心'])

    // Collapse one level -> back to ['相', '心']
    const collapsedOnce = collapseCharTreeOneLevel(expanded)
    expect(collapsedOnce.parts.map((p) => p.text)).toEqual(['相', '心'])
    expect(canCollapseCharTree(collapsedOnce)).toBe(true)

    // Collapse another level -> back to whole char ['想']
    const collapsedToRoot = collapseCharTreeOneLevel(collapsedOnce)
    expect(collapsedToRoot.parts.map((p) => p.text)).toEqual(['想'])
    expect(canCollapseCharTree(collapsedToRoot)).toBe(false)
    expect(canExpandCharTree(collapsedToRoot)).toBe(true)

    // Expanding from whole char restores ['相', '心'] (only one level, not all the way)
    const reExpanded = expandCharTreeOneLevel(collapsedToRoot)
    expect(reExpanded.parts.map((p) => p.text)).toEqual(['相', '心'])
  })

  it('caps atomic non-root components so manual expansion only expands compound parts (e.g. 瑋 expands 韋 but never shatters 王)', () => {
    const standard = decomposeChar('瑋', { depth: 'standard' }, 0)
    expect(standard.parts.map((p) => p.text)).toEqual(['王', '韋'])
    expect(canExpandCharTree(standard)).toBe(true)

    const wangNode = standard.root.children?.find((c) => c.text === '王')
    const weiNode = standard.root.children?.find((c) => c.text === '韋')
    expect(wangNode?.canExpand).toBe(false)
    expect(weiNode?.canExpand).toBe(true)

    // Expanding one level unfolds 韋 -> 𫝀, 口, 㐄 while keeping 王 intact (never 一 + 土)
    const expanded = expandCharTreeOneLevel(standard)
    expect(expanded.parts.map((p) => p.text)).toEqual(['王', '𫝀', '口', '㐄'])
    expect(canExpandCharTree(expanded)).toBe(false)
    expect(expanded.parts.every((p) => defaultIsSupportedComponent(p.text))).toBe(true)

    // Fine depth produces the same clean decomposition without shattering 王
    const fine = decomposeChar('瑋', { depth: 'fine' }, 0)
    expect(fine.parts.map((p) => p.text)).toEqual(['王', '𫝀', '口', '㐄'])
  })

  it('allows manual one-level expansion of non-atomic compound sub-nodes (e.g. 松 -> 木, 八, 厶) while capping atomic siblings', () => {
    const tree = decomposeChar('松', { depth: 'standard' }, 0)
    expect(tree.parts.map((p) => p.text)).toEqual(['木', '公'])
    expect(canExpandCharTree(tree)).toBe(true)

    const deeper = expandCharTreeOneLevel(tree)
    expect(deeper.parts.map((p) => p.text)).toEqual(['木', '八', '厶'])
    expect(canExpandCharTree(deeper)).toBe(false)
  })

  it('returns an unchanged tree when no further expansion or collapse is possible', () => {
    const solo = decomposeChar('一', { depth: 'standard' }, 0)
    expect(canExpandCharTree(solo)).toBe(false)
    expect(canCollapseCharTree(solo)).toBe(false)

    expect(expandCharTreeOneLevel(solo).parts.map((p) => p.text)).toEqual(['一'])
    expect(collapseCharTreeOneLevel(solo).parts.map((p) => p.text)).toEqual(['一'])
  })
})

describe('IDS spatial targetSlot calculation', () => {
  const centerOf = (slot: { x: number; y: number; w: number; h: number }) => ({
    cx: slot.x + slot.w / 2,
    cy: slot.y + slot.h / 2,
  })

  it('assigns full 1x1 root slot to atomic / unexpanded characters', () => {
    const tree = decomposeChar('木')
    expect(tree.parts).toHaveLength(1)
    expect(tree.parts[0].targetSlot).toEqual({ x: 0, y: 0, w: 1, h: 1 })
  })

  it('splits ⿰ (left-right), ⿱ (top-bottom), and ⿳ (top-mid-bottom) into accurate relative slots', () => {
    // ⿰ 松 = 木(左) + 公(右)
    const song = decomposeChar('松', { depth: 'standard' })
    const mu = song.parts.find((p) => p.text === '木')!
    const gong = song.parts.find((p) => p.text === '公')!
    expect(mu.targetSlot).toBeDefined()
    expect(gong.targetSlot).toBeDefined()
    expect(centerOf(mu.targetSlot!).cx).toBeLessThan(centerOf(gong.targetSlot!).cx)
    expect(centerOf(mu.targetSlot!).cy).toBeCloseTo(centerOf(gong.targetSlot!).cy, 5)
    expect(mu.targetSlot!.w).toBeCloseTo(0.5, 5)
    expect(gong.targetSlot!.w).toBeCloseTo(0.5, 5)

    // ⿱ 蔡 = 艹(上) + 祭(下)
    const cai = decomposeChar('蔡', { depth: 'standard' })
    const cao = cai.parts.find((p) => p.text === '艹')!
    const ji = cai.parts.find((p) => p.text === '祭')!
    expect(cao.targetSlot).toBeDefined()
    expect(ji.targetSlot).toBeDefined()
    expect(centerOf(cao.targetSlot!).cy).toBeLessThan(centerOf(ji.targetSlot!).cy)
    expect(centerOf(cao.targetSlot!).cx).toBeCloseTo(centerOf(ji.targetSlot!).cx, 5)

    // ⿳ 京 = 亠(上) + 口(中) + 小(下)
    const jing = decomposeChar('京', { depth: 'standard' })
    const tou = jing.parts.find((p) => p.text === '亠')!
    const kou = jing.parts.find((p) => p.text === '口')!
    const xiao = jing.parts.find((p) => p.text === '小')!
    expect(centerOf(tou.targetSlot!).cy).toBeLessThan(centerOf(kou.targetSlot!).cy)
    expect(centerOf(kou.targetSlot!).cy).toBeLessThan(centerOf(xiao.targetSlot!).cy)
    expect(tou.targetSlot!.h).toBeCloseTo(1 / 3, 5)
    expect(kou.targetSlot!.h).toBeCloseTo(1 / 3, 5)
    expect(xiao.targetSlot!.h).toBeCloseTo(1 / 3, 5)
  })

  it('recursively subdivides slots in fine mode and preserves them across manual expand/collapse', () => {
    const standard = decomposeChar('松', { depth: 'standard' })
    const fine = decomposeChar('松', { depth: 'fine' })

    const mu = fine.parts.find((p) => p.text === '木')!
    const ba = fine.parts.find((p) => p.text === '八')!
    const si = fine.parts.find((p) => p.text === '厶')!

    // 木 stays on left half; 八 is top-right; 厶 is bottom-right
    expect(centerOf(mu.targetSlot!).cx).toBeLessThan(0.5)
    expect(centerOf(ba.targetSlot!).cx).toBeGreaterThan(0.5)
    expect(centerOf(si.targetSlot!).cx).toBeGreaterThan(0.5)
    expect(centerOf(ba.targetSlot!).cy).toBeLessThan(0.5)
    expect(centerOf(si.targetSlot!).cy).toBeGreaterThan(0.5)

    // Manual expand produces identical slots; collapse restores standard slots
    const expanded = expandCharTreeOneLevel(standard)
    expect(expanded.parts.map((p) => p.targetSlot)).toEqual(
      fine.parts.map((p) => p.targetSlot),
    )

    const collapsed = collapseCharTreeOneLevel(expanded)
    expect(collapsed.parts.map((p) => p.targetSlot)).toEqual(
      standard.parts.map((p) => p.targetSlot),
    )
  })

  it('handles nested surround IDS (興 = ⿶⿳𦥑一八同) and transparent proxy unwrapping (曾 = ⿱丷𭥴)', () => {
    // 興 = ⿶⿳𦥑一八同 -> outer ⿳𦥑一八 + inner 同
    const xing = decomposeChar('興', { depth: 'standard' })
    const jiu = xing.parts.find((p) => p.text === '𦥑')!
    const yi = xing.parts.find((p) => p.text === '一')!
    const ba = xing.parts.find((p) => p.text === '八')!
    const tong = xing.parts.find((p) => p.text === '同')!

    expect(centerOf(jiu.targetSlot!).cy).toBeLessThan(centerOf(yi.targetSlot!).cy)
    expect(centerOf(yi.targetSlot!).cy).toBeLessThan(centerOf(ba.targetSlot!).cy)
    expect(tong.targetSlot!.w).toBeLessThan(1)
    expect(centerOf(tong.targetSlot!).cy).toBeLessThan(centerOf(ba.targetSlot!).cy)

    // 曾 = ⿱丷𭥴, where unsupported 𭥴 unwraps to ⿱⿴囗⺌日
    const zeng = decomposeChar('曾', { depth: 'standard' })
    const topDots = zeng.parts.find((p) => p.text === '丷')!
    const box = zeng.parts.find((p) => p.text === '囗')!
    const inner = zeng.parts.find((p) => p.text === '⺌')!
    const ri = zeng.parts.find((p) => p.text === '日')!

    // 丷 at top, 囗 & ⺌ in middle (⺌ nested inside 囗), 日 at bottom
    expect(centerOf(topDots.targetSlot!).cy).toBeLessThan(centerOf(box.targetSlot!).cy)
    expect(centerOf(box.targetSlot!).cy).toBeLessThan(centerOf(ri.targetSlot!).cy)
    expect(inner.targetSlot!.x).toBeGreaterThan(box.targetSlot!.x)
    expect(inner.targetSlot!.w).toBeLessThan(box.targetSlot!.w)
    expect(inner.targetSlot!.y).toBeGreaterThan(box.targetSlot!.y)
    expect(inner.targetSlot!.h).toBeLessThan(box.targetSlot!.h)
  })

  it('produces valid normalized [0, 1] slots across all 12 IDC operators', () => {
    const samples = ['松', '蔡', '班', '京', '國', '問', '凶', '區', '病', '句', '這', '巫']
    for (const ch of samples) {
      const tree = decomposeChar(ch, { depth: 'standard' })
      expect(tree.parts.length, `${ch} should decompose`).toBeGreaterThanOrEqual(2)
      for (const part of tree.parts) {
        const slot = part.targetSlot
        expect(slot, `${ch}/${part.text} missing targetSlot`).toBeDefined()
        expect(slot!.x).toBeGreaterThanOrEqual(0)
        expect(slot!.y).toBeGreaterThanOrEqual(0)
        expect(slot!.w).toBeGreaterThan(0)
        expect(slot!.h).toBeGreaterThan(0)
        expect(slot!.x + slot!.w).toBeLessThanOrEqual(1 + 1e-6)
        expect(slot!.y + slot!.h).toBeLessThanOrEqual(1 + 1e-6)
      }
    }
  })
})
