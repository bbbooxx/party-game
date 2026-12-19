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
  TargetSlot,
  WordDecomposition,
} from './types'

export { ATOMIC_COMPONENT_WHITELIST }

export const MAX_PUZZLE_CHARS = 6

const DEFAULT_IDS_MAP: Readonly<Record<string, string>> = {
  ...rawIdsMap,
  ...IDS_OVERRIDES,
}

const CJK_UNIFIED_REGEX = /\p{Script=Han}/u

const ROOT_SLOT: TargetSlot = { x: 0, y: 0, w: 1, h: 1 }

/**
 * Normalized sub-rectangle splits for all 12 Unicode Ideographic Description Characters.
 * Each tuple [rx, ry, rw, rh] subdivides the parent TargetSlot in [0, 1]^2.
 */
const IDC_SPLITS: Readonly<Record<string, readonly (readonly [number, number, number, number])[]>> = {
  '\u2FF0': [
    // ⿰ left-to-right
    [0, 0, 0.5, 1],
    [0.5, 0, 0.5, 1],
  ],
  '\u2FF1': [
    // ⿱ top-to-bottom
    [0, 0, 1, 0.5],
    [0, 0.5, 1, 0.5],
  ],
  '\u2FF2': [
    // ⿲ left-middle-right
    [0, 0, 1 / 3, 1],
    [1 / 3, 0, 1 / 3, 1],
    [2 / 3, 0, 1 / 3, 1],
  ],
  '\u2FF3': [
    // ⿳ top-middle-bottom
    [0, 0, 1, 1 / 3],
    [0, 1 / 3, 1, 1 / 3],
    [0, 2 / 3, 1, 1 / 3],
  ],
  '\u2FF4': [
    // ⿴ full surround (outer frame + inner)
    [0, 0, 1, 1],
    [0.18, 0.18, 0.64, 0.64],
  ],
  '\u2FF5': [
    // ⿵ surround from above (outer + inner lower)
    [0, 0, 1, 1],
    [0.18, 0.25, 0.64, 0.72],
  ],
  '\u2FF6': [
    // ⿶ surround from below (outer + inner upper)
    [0, 0, 1, 1],
    [0.18, 0.03, 0.64, 0.72],
  ],
  '\u2FF7': [
    // ⿷ surround from left (outer + inner right)
    [0, 0, 1, 1],
    [0.25, 0.16, 0.72, 0.68],
  ],
  '\u2FF8': [
    // ⿸ surround from upper-left (outer + inner lower-right)
    [0, 0, 1, 1],
    [0.28, 0.28, 0.7, 0.7],
  ],
  '\u2FF9': [
    // ⿹ surround from upper-right (outer + inner lower-left)
    [0, 0, 1, 1],
    [0.02, 0.28, 0.7, 0.7],
  ],
  '\u2FFA': [
    // ⿺ surround from lower-left (outer + inner upper-right)
    [0, 0, 1, 1],
    [0.28, 0.02, 0.7, 0.7],
  ],
  '\u2FFB': [
    // ⿻ overlaid
    [0, 0, 1, 1],
    [0, 0, 1, 1],
  ],
}

interface SlottedComponent {
  text: string
  slot: TargetSlot
}

function subdivideSlot(
  parent: TargetSlot,
  ratio: readonly [number, number, number, number],
): TargetSlot {
  const [rx, ry, rw, rh] = ratio
  return {
    x: parent.x + rx * parent.w,
    y: parent.y + ry * parent.h,
    w: rw * parent.w,
    h: rh * parent.h,
  }
}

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
 * Parses an IDS prefix expression into leaf components with recursively
 * subdivided spatial TargetSlots relative to `parentSlot`.
 */
function parseIdsWithSlots(
  idsSeq: string,
  parentSlot: TargetSlot,
): SlottedComponent[] {
  const symbols = Array.from(idsSeq)
  const result: SlottedComponent[] = []
  let cursor = 0

  const parseNode = (slot: TargetSlot) => {
    if (cursor >= symbols.length) return
    const sym = symbols[cursor++]
    const splits = IDC_SPLITS[sym]
    if (splits) {
      for (const ratio of splits) {
        parseNode(subdivideSlot(slot, ratio))
      }
    } else {
      result.push({ text: sym, slot })
    }
  }

  parseNode(parentSlot)

  // Defensive fallback: if malformed IDS has trailing tokens, preserve them at parentSlot
  while (cursor < symbols.length) {
    const sym = symbols[cursor++]
    if (!IDC_SPLITS[sym]) {
      result.push({ text: sym, slot: parentSlot })
    }
  }

  return result
}

/**
 * Resolves one safe expansion step for a component while preserving spatial slots.
 * If a direct child is unsupported (e.g. CJK Ext B intermediate glyph like 𢆉 or 𭥴),
 * transparently unwraps that child within its inherited slot into supported sub-components.
 * Returns null if any branch cannot be safely represented (missing-glyph fallback).
 */
function resolveSafeChildren(
  text: string,
  parentSlot: TargetSlot,
  idsMap: Readonly<Record<string, string>>,
  isSupported: (text: string) => boolean,
  ancestors: ReadonlySet<string>,
): SlottedComponent[] | null {
  const seq = idsMap[text]
  if (!seq) return null
  const direct = parseIdsWithSlots(seq, parentSlot)
  if (direct.length < 2) return null

  const resolved: SlottedComponent[] = []
  const nextAncestors = new Set(ancestors)
  nextAncestors.add(text)

  for (const child of direct) {
    if (nextAncestors.has(child.text)) return null
    if (isSupported(child.text)) {
      resolved.push(child)
    } else {
      const unwrapped = resolveSafeChildren(
        child.text,
        child.slot,
        idsMap,
        isSupported,
        nextAncestors,
      )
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
  slot: TargetSlot,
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
      targetSlot: slot,
    }
  }

  const safeChildren = resolveSafeChildren(
    text,
    slot,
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
      targetSlot: slot,
    }
  }

  const nextAncestors = new Set(ancestors)
  nextAncestors.add(text)

  const children = safeChildren.map((child, idx) =>
    buildNode(
      child.text,
      `${id}-${idx}`,
      level + 1,
      child.slot,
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
    targetSlot: slot,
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
        ...(node.targetSlot ? { targetSlot: node.targetSlot } : {}),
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
    ROOT_SLOT,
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
