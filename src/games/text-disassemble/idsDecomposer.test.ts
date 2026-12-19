import { describe, expect, it } from 'vitest'
import {
  ATOMIC_COMPONENT_WHITELIST,
  canCollapseCharTree,
  canExpandCharTree,
  collapseCharTreeOneLevel,
  decomposeChar,
  decomposeWord,
  expandCharTreeOneLevel,
  flattenTree,
  sanitizeInput,
} from './idsDecomposer'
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
    for (const ch of ['女', '子', '木', '公', '日', '月', '口', '心', '氵', '工', '十', '冂', '干', '亠', '小']) {
      expect(ATOMIC_COMPONENT_WHITELIST.has(ch)).toBe(true)
    }
  })

  it('decomposes common characters into standard components and stops at atomic whitelist', () => {
    expect(decomposeChar('好').parts.map((p) => p.text)).toEqual(['女', '子'])
    expect(decomposeChar('松').parts.map((p) => p.text)).toEqual(['木', '公'])
    expect(decomposeChar('江').parts.map((p) => p.text)).toEqual(['氵', '工'])
    expect(decomposeChar('京').parts.map((p) => p.text)).toEqual(['亠', '口', '小'])
  })

  it('keeps atomic whitelist characters intact without decomposing into strokes', () => {
    for (const atomic of ['女', '子', '木', '公', '日', '月', '口', '心']) {
      const tree = decomposeChar(atomic)
      expect(tree.parts.map((p) => p.text)).toEqual([atomic])
      expect(tree.root.expanded).toBe(false)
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

  it('allows manual one-level expansion past atomic whitelist when IDS children exist (e.g. 松 -> 木, 八, 厶)', () => {
    const tree = decomposeChar('松', { depth: 'standard' }, 0)
    expect(tree.parts.map((p) => p.text)).toEqual(['木', '公'])
    expect(canExpandCharTree(tree)).toBe(true)

    const deeper = expandCharTreeOneLevel(tree)
    expect(deeper.parts.map((p) => p.text)).toEqual(['木', '八', '厶'])
  })

  it('returns an unchanged tree when no further expansion or collapse is possible', () => {
    const solo = decomposeChar('一', { depth: 'standard' }, 0)
    expect(canExpandCharTree(solo)).toBe(false)
    expect(canCollapseCharTree(solo)).toBe(false)

    expect(expandCharTreeOneLevel(solo).parts.map((p) => p.text)).toEqual(['一'])
    expect(collapseCharTreeOneLevel(solo).parts.map((p) => p.text)).toEqual(['一'])
  })
})
