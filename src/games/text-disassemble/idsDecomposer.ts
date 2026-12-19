import { ATOMIC_COMPONENT_WHITELIST } from './data/atomicWhitelist'
import { isIansuiSupportedCodePoint } from './data/iansuiCodepoints'
import rawIdsMap from './data/idsMap.json'
import { IDS_OVERRIDES } from './data/idsOverrides'
import { hasRadicalSvg } from './data/radicalSvgs'
import type {
  CharTree,
  DecomposeNode,
  DecomposeOptions,
  PartItem,
  WordDecomposition,
} from './types'

export { ATOMIC_COMPONENT_WHITELIST }

export const MAX_PUZZLE_CHARS = 6

const DEFAULT_IDS_MAP: Readonly<Record<string, string>> = {
  ...rawIdsMap,
  ...IDS_OVERRIDES,
}

const CJK_UNIFIED_REGEX = /\p{Script=Han}/u

const IDC_SET = new Set([
  '\u2FF0', // ⿰
  '\u2FF1', // ⿱
  '\u2FF2', // ⿲
  '\u2FF3', // ⿳
  '\u2FF4', // ⿴
  '\u2FF5', // ⿵
  '\u2FF6', // ⿶
  '\u2FF7', // ⿷
  '\u2FF8', // ⿸
  '\u2FF9', // ⿹
  '\u2FFA', // ⿺
  '\u2FFB', // ⿻
])

/**
 * Font support predicate: checks the actual bundled @fontsource/iansui Han & radical
 * codepoint coverage (excluding CJK punctuation U+3000..U+303F and missing BMP glyphs).
 */
export function isFontSupportedComponent(text: string): boolean {
  const chars = Array.from(text)
  if (chars.length !== 1) return false
  const cp = chars[0].codePointAt(0)
  if (cp === undefined) return false
  return isIansuiSupportedCodePoint(cp)
}

/**
 * Default support predicate: Font support set ∪ Radical SVG vector library.
 * Any component outside both sets is treated as unsupported so decomposition
 * automatically halts that branch and falls back to the parent glyph block.
 */
export function defaultIsSupportedComponent(text: string): boolean {
  if (hasRadicalSvg(text)) return true
  return isFontSupportedComponent(text)
}

/**
 * Strips whitespace, punctuation, and non-Han characters,
 * then truncates to at most `maxLength` characters (default 6).
 */
export function sanitizeInput(
  raw: string,
  maxLength: number = MAX_PUZZLE_CHARS,
): string {
  if (!raw || maxLength <= 0) return ''
  const kept: string[] = []
  for (const ch of Array.from(raw)) {
    if (CJK_UNIFIED_REGEX.test(ch)) {
      kept.push(ch)
      if (kept.length >= maxLength) break
    }
  }
  return kept.join('')
}

/**
 * Extracts direct leaf component characters from an IDS expression
 * (skipping IDC structural operators).
 */
function extractDirectComponents(idsSeq: string): string[] {
  const parts: string[] = []
  for (const symbol of Array.from(idsSeq)) {
    if (!IDC_SET.has(symbol)) {
      parts.push(symbol)
    }
  }
  return parts
}

/**
 * Resolves one safe expansion step for a component.
 * If a direct child is unsupported (e.g. CJK Ext B intermediate glyph like 𢆉),
 * attempts to transparently unwrap that child into supported sub-components.
 * Returns null if any branch cannot be safely represented (missing-glyph fallback).
 */
function resolveSafeChildren(
  text: string,
  idsMap: Readonly<Record<string, string>>,
  isSupported: (text: string) => boolean,
  ancestors: ReadonlySet<string>,
): string[] | null {
  const seq = idsMap[text]
  if (!seq) return null
  const direct = extractDirectComponents(seq)
  if (direct.length < 2) return null

  const resolved: string[] = []
  const nextAncestors = new Set(ancestors)
  nextAncestors.add(text)

  for (const child of direct) {
    if (nextAncestors.has(child)) return null
    if (isSupported(child)) {
      resolved.push(child)
    } else {
      const unwrapped = resolveSafeChildren(child, idsMap, isSupported, nextAncestors)
      if (!unwrapped) {
        return null
      }
      resolved.push(...unwrapped)
    }
  }

  return resolved.length >= 2 ? resolved : null
}

function buildNode(
  text: string,
  id: string,
  level: number,
  options: {
    depth: 'standard' | 'fine'
    idsMap: Readonly<Record<string, string>>
    whitelist: ReadonlySet<string>
    isSupported: (text: string) => boolean
  },
  ancestors: ReadonlySet<string>,
): DecomposeNode {
  const isAtomic = options.whitelist.has(text)
  if (level > 0 && isAtomic) {
    return {
      id,
      text,
      expanded: false,
      canExpand: false,
    }
  }

  const safeChildren = resolveSafeChildren(
    text,
    options.idsMap,
    options.isSupported,
    ancestors,
  )
  const canExpand = safeChildren !== null

  const shouldAutoExpand =
    canExpand &&
    !isAtomic &&
    (options.depth === 'fine' || level === 0)

  if (!canExpand || !safeChildren) {
    return {
      id,
      text,
      expanded: false,
      canExpand: false,
    }
  }

  const nextAncestors = new Set(ancestors)
  nextAncestors.add(text)

  const children = safeChildren.map((childText, idx) =>
    buildNode(
      childText,
      `${id}-${idx}`,
      level + 1,
      {
        ...options,
        // If current node is not auto-expanded, keep its children collapsed
        depth: shouldAutoExpand ? options.depth : 'standard',
      },
      nextAncestors,
    ),
  )

  return {
    id,
    text,
    expanded: shouldAutoExpand,
    canExpand: true,
    children,
  }
}

export function flattenTree(root: DecomposeNode, charIndex: number): PartItem[] {
  const items: PartItem[] = []

  const visit = (node: DecomposeNode) => {
    if (node.expanded && node.children && node.children.length > 0) {
      for (const child of node.children) {
        visit(child)
      }
    } else {
      items.push({
        id: `${charIndex}-${items.length}`,
        text: node.text,
        charIndex,
      })
    }
  }

  visit(root)
  return items
}

function nodeHasExpandableLeaf(node: DecomposeNode): boolean {
  if (node.expanded && node.children && node.children.length > 0) {
    return node.children.some(nodeHasExpandableLeaf)
  }
  return Boolean(node.canExpand && node.children && node.children.length > 0)
}

function collapseAllDescendants(node: DecomposeNode): DecomposeNode {
  if (!node.children || node.children.length === 0) {
    return node.expanded ? { ...node, expanded: false } : node
  }
  return {
    ...node,
    expanded: false,
    children: node.children.map(collapseAllDescendants),
  }
}

function expandFrontier(node: DecomposeNode): DecomposeNode {
  if (node.expanded && node.children && node.children.length > 0) {
    return {
      ...node,
      children: node.children.map(expandFrontier),
    }
  }
  if (node.canExpand && node.children && node.children.length > 0) {
    return {
      ...node,
      expanded: true,
      children: node.children.map(collapseAllDescendants),
    }
  }
  return node
}

function findMaxExpandedDepth(node: DecomposeNode, depth: number): number {
  if (!node.expanded || !node.children || node.children.length === 0) {
    return -1
  }
  let maxDepth = depth
  for (const child of node.children) {
    const childMax = findMaxExpandedDepth(child, depth + 1)
    if (childMax > maxDepth) {
      maxDepth = childMax
    }
  }
  return maxDepth
}

function collapseAtDepth(
  node: DecomposeNode,
  depth: number,
  targetDepth: number,
): DecomposeNode {
  if (!node.expanded || !node.children || node.children.length === 0) {
    return node
  }
  if (depth === targetDepth) {
    return collapseAllDescendants(node)
  }
  return {
    ...node,
    children: node.children.map((child) =>
      collapseAtDepth(child, depth + 1, targetDepth),
    ),
  }
}

export function canExpandCharTree(tree: CharTree): boolean {
  return nodeHasExpandableLeaf(tree.root)
}

export function canCollapseCharTree(tree: CharTree): boolean {
  return Boolean(
    tree.root.expanded && tree.root.children && tree.root.children.length > 0,
  )
}

export function expandCharTreeOneLevel(tree: CharTree): CharTree {
  if (!canExpandCharTree(tree)) {
    return tree
  }
  const nextRoot = expandFrontier(tree.root)
  return {
    ...tree,
    root: nextRoot,
    parts: flattenTree(nextRoot, tree.charIndex),
  }
}

export function collapseCharTreeOneLevel(tree: CharTree): CharTree {
  const maxDepth = findMaxExpandedDepth(tree.root, 0)
  if (maxDepth < 0) {
    return tree
  }
  const nextRoot = collapseAtDepth(tree.root, 0, maxDepth)
  return {
    ...tree,
    root: nextRoot,
    parts: flattenTree(nextRoot, tree.charIndex),
  }
}

export function decomposeChar(
  char: string,
  options: DecomposeOptions = {},
  charIndex: number = 0,
): CharTree {
  const depth = options.depth ?? 'standard'
  const idsMap = options.idsMap ?? DEFAULT_IDS_MAP
  const whitelist = options.atomicWhitelist ?? ATOMIC_COMPONENT_WHITELIST
  const isSupported = options.isSupportedComponent ?? defaultIsSupportedComponent

  const root = buildNode(
    char,
    String(charIndex),
    0,
    { depth, idsMap, whitelist, isSupported },
    new Set(),
  )

  return {
    char,
    charIndex,
    root,
    parts: flattenTree(root, charIndex),
  }
}

export function decomposeWord(
  rawInput: string,
  options: DecomposeOptions = {},
): WordDecomposition {
  const sanitized = sanitizeInput(rawInput, options.maxLength ?? MAX_PUZZLE_CHARS)
  const chars = Array.from(sanitized).map((ch, idx) =>
    decomposeChar(ch, options, idx),
  )
  const parts = chars.flatMap((c) => c.parts)
  return {
    sanitized,
    chars,
    parts,
  }
}
