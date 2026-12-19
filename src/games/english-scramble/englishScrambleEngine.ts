import type {
  CaseMode,
  LayoutMode,
  PlacedLetter,
  ScrambleLayout,
  ScrambleLetter,
  ScramblePuzzle,
} from './types'

export const MAX_ENGLISH_LETTERS = 16
export const SCRAMBLE_CANVAS_SIZE = 500
const CANVAS_MARGIN = 22
const MAX_SCATTER_ROTATION = 18
const MIN_SCALE_FACTOR = 0.45

/**
 * Keeps only ASCII English letters (A-Za-z) and single spaces between words.
 * Collapses consecutive spaces, trims leading/trailing spaces, and enforces
 * a maximum count of English letters (excluding spaces).
 */
export function sanitizeEnglishInput(
  raw: string,
  maxLetters: number = MAX_ENGLISH_LETTERS,
): string {
  const cleaned = raw
    .replace(/[^A-Za-z\s]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()

  if (!cleaned) return ''

  let letterCount = 0
  let result = ''
  for (const ch of cleaned) {
    if (ch === ' ') {
      if (result.length > 0 && !result.endsWith(' ')) {
        result += ' '
      }
      continue
    }
    if (letterCount >= maxLetters) break
    result += ch
    letterCount += 1
  }

  return result.trim()
}

export function applyCaseMode(text: string, mode: CaseMode): string {
  switch (mode) {
    case 'upper':
      return text.toUpperCase()
    case 'lower':
      return text.toLowerCase()
    case 'title':
      return text
        .split(' ')
        .map((word) =>
          word.length === 0
            ? ''
            : word[0].toUpperCase() + word.slice(1).toLowerCase(),
        )
        .join(' ')
    case 'preserve':
      return text
  }
}

export function computeWordLengths(answer: string): number[] {
  const sanitized = sanitizeEnglishInput(answer)
  if (!sanitized) return []
  return sanitized.split(' ').map((word) => word.length)
}

export function computeFirstLetters(
  answer: string,
  caseMode: CaseMode,
): string[] {
  const sanitized = sanitizeEnglishInput(answer)
  if (!sanitized) return []
  return sanitized.split(' ').map((word) => applyCaseMode(word, caseMode)[0])
}

function hasDistinctLetters(chars: string[]): boolean {
  return new Set(chars.map((c) => c.toLowerCase())).size >= 2
}

function shuffleArray<T>(items: T[], rng: () => number): T[] {
  const next = items.slice()
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = next[i]
    next[i] = next[j]
    next[j] = tmp
  }
  return next
}

function derangeWordIndices(
  chars: string[],
  rng: () => number,
): number[] {
  const indices = chars.map((_, idx) => idx)
  if (!hasDistinctLetters(chars)) {
    return indices
  }

  const original = chars.join('')
  for (let attempt = 0; attempt < 24; attempt++) {
    const candidate = shuffleArray(indices, rng)
    const candidateWord = candidate.map((idx) => chars[idx]).join('')
    if (candidateWord.toLowerCase() !== original.toLowerCase()) {
      return candidate
    }
  }

  // Deterministic guarantee: swap first two distinct characters
  const fallback = indices.slice()
  for (let i = 1; i < chars.length; i++) {
    if (chars[i].toLowerCase() !== chars[0].toLowerCase()) {
      const tmp = fallback[0]
      fallback[0] = fallback[i]
      fallback[i] = tmp
      return fallback
    }
  }
  return fallback
}

export interface CreateScramblePuzzleOptions {
  rng?: () => number
  puzzleKey?: string
}

export function createScramblePuzzle(
  rawAnswer: string,
  options: CreateScramblePuzzleOptions = {},
): ScramblePuzzle {
  const { rng = Math.random, puzzleKey = 'p' } = options
  const answer = sanitizeEnglishInput(rawAnswer)
  if (!answer) {
    return { answer: '', wordLengths: [], letters: [] }
  }

  const words = answer.split(' ')
  const wordLengths = words.map((w) => w.length)
  const letters: ScrambleLetter[] = []
  let globalTargetOffset = 0
  let scrambledIndex = 0

  words.forEach((word, wordIndex) => {
    const chars = Array.from(word)
    const order = derangeWordIndices(chars, rng)

    for (const charIndexInWord of order) {
      const targetIndex = globalTargetOffset + charIndexInWord
      letters.push({
        id: `${puzzleKey}-${wordIndex}-${charIndexInWord}`,
        char: chars[charIndexInWord],
        wordIndex,
        charIndexInWord,
        targetIndex,
        scrambledIndex,
      })
      scrambledIndex += 1
    }
    globalTargetOffset += chars.length
  })

  return { answer, wordLengths, letters }
}

function getDisplayCharsForPuzzle(
  answer: string,
  caseMode: CaseMode,
): string[] {
  return applyCaseMode(answer, caseMode)
    .replaceAll(' ', '')
    .split('')
}

function computeRowItems(
  entries: Array<{
    id: string
    displayChar: string
    wordIndex: number
    targetIndex: number
  }>,
  wordLengths: number[],
  canvasSize: number,
): ScrambleLayout {
  const count = entries.length
  if (count === 0) {
    return { canvasSize, items: [], scaleFactor: 1 }
  }

  // Group entries by wordIndex so we can wrap cleanly at word boundaries
  const words: Array<typeof entries> = []
  let cursor = 0
  for (const len of wordLengths) {
    if (len <= 0) continue
    words.push(entries.slice(cursor, cursor + len))
    cursor += len
  }
  if (cursor < entries.length) {
    words.push(entries.slice(cursor))
  }

  const usableWidth = canvasSize - CANVAS_MARGIN * 2
  const usableHeight = canvasSize - CANVAS_MARGIN * 2

  // Pick optimal card size for single row vs multi-line wrapping
  const totalSlots = count + Math.max(0, words.length - 1) * 0.55
  const singleRowGap = count <= 8 ? 10 : 7
  const rawSingleCardWidth =
    (usableWidth - singleRowGap * Math.max(0, count - 1)) / Math.max(1, totalSlots)

  // Wrap into lines when single-row card would get too narrow (< 46 units)
  const needsWrap = words.length > 1 && rawSingleCardWidth < 46
  const lines: Array<Array<typeof entries>> = []

  if (!needsWrap) {
    lines.push(words)
  } else {
    const maxLineUnits = Math.max(6, Math.ceil(totalSlots / 2) + 1)
    let currentLine: Array<typeof entries> = []
    let currentUnits = 0
    for (const word of words) {
      const wordUnits = word.length + (currentLine.length > 0 ? 0.55 : 0)
      if (currentLine.length > 0 && currentUnits + wordUnits > maxLineUnits) {
        lines.push(currentLine)
        currentLine = [word]
        currentUnits = word.length
      } else {
        currentLine.push(word)
        currentUnits += wordUnits
      }
    }
    if (currentLine.length > 0) lines.push(currentLine)
  }

  // Also split any single very long word (> 8 letters) into 2 balanced rows if needed
  const expandedLines: Array<Array<typeof entries>> = []
  for (const line of lines) {
    const lineLetterCount = line.reduce((sum, w) => sum + w.length, 0)
    if (line.length === 1 && lineLetterCount > 8) {
      const word = line[0]
      const splitAt = Math.ceil(word.length / 2)
      expandedLines.push([word.slice(0, splitAt)])
      expandedLines.push([word.slice(splitAt)])
    } else {
      expandedLines.push(line)
    }
  }

  const gap = count <= 6 ? 12 : count <= 10 ? 9 : 7
  const wordGapMultiplier = 0.55
  const rowGap = 18

  let maxLineUnits = 1
  for (const line of expandedLines) {
    const lineLetters = line.reduce((sum, w) => sum + w.length, 0)
    const lineWordGaps = Math.max(0, line.length - 1) * wordGapMultiplier
    maxLineUnits = Math.max(maxLineUnits, lineLetters + lineWordGaps)
  }

  const maxCardWByWidth =
    (usableWidth - gap * Math.max(0, Math.ceil(maxLineUnits) - 1)) /
    Math.max(1, maxLineUnits)
  const maxCardHByHeight =
    (usableHeight - rowGap * Math.max(0, expandedLines.length - 1)) /
    expandedLines.length

  const cardWidth = Math.min(82, maxCardWByWidth, maxCardHByHeight / 1.18)
  const cardHeight = Math.min(98, cardWidth * 1.18)
  const fontSize = Math.round(cardWidth * 0.62)
  const wordExtraGap = cardWidth * wordGapMultiplier

  const totalHeight =
    expandedLines.length * cardHeight +
    Math.max(0, expandedLines.length - 1) * rowGap
  const startY = (canvasSize - totalHeight) / 2 + cardHeight / 2

  const items: PlacedLetter[] = []
  expandedLines.forEach((line, lineIdx) => {
    const lineLetters = line.reduce((sum, w) => sum + w.length, 0)
    const lineGaps =
      Math.max(0, lineLetters - line.length) * gap +
      Math.max(0, line.length - 1) * (wordExtraGap + gap)
    const lineWidth = lineLetters * cardWidth + lineGaps

    let x = (canvasSize - lineWidth) / 2 + cardWidth / 2
    const y = startY + lineIdx * (cardHeight + rowGap)

    line.forEach((word, wIdx) => {
      word.forEach((entry, cIdx) => {
        items.push({
          id: entry.id,
          displayChar: entry.displayChar,
          wordIndex: entry.wordIndex,
          targetIndex: entry.targetIndex,
          x,
          y,
          width: cardWidth,
          height: cardHeight,
          fontSize,
          rotation: 0,
        })
        x += cardWidth + (cIdx < word.length - 1 ? gap : 0)
      })
      if (wIdx < line.length - 1) {
        x += wordExtraGap + gap
      }
    })
  })

  return {
    canvasSize,
    items,
    scaleFactor: 1,
  }
}

function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
  padding = 6,
): boolean {
  return (
    Math.abs(a.x - b.x) < (a.width + b.width) / 2 + padding &&
    Math.abs(a.y - b.y) < (a.height + b.height) / 2 + padding
  )
}

function computeScatterItems(
  entries: Array<{
    id: string
    displayChar: string
    wordIndex: number
    targetIndex: number
  }>,
  canvasSize: number,
  rng: () => number,
): ScrambleLayout {
  const count = entries.length
  if (count === 0) {
    return { canvasSize, items: [], scaleFactor: 1 }
  }

  const cols = Math.ceil(Math.sqrt(count))
  const rows = Math.ceil(count / cols)
  const usable = canvasSize - CANVAS_MARGIN * 2
  const cellW = usable / cols
  const cellH = usable / rows

  const baseCardW = Math.min(82, cellW * 0.72, (cellH * 0.72) / 1.12)
  const baseCardH = baseCardW * 1.12
  let scaleFactor = 1

  while (scaleFactor >= MIN_SCALE_FACTOR) {
    const cardW = baseCardW * scaleFactor
    const cardH = baseCardH * scaleFactor
    const fontSize = Math.round(cardW * 0.62)

    const placed: PlacedLetter[] = []
    let allPlaced = true

    // Build shuffled grid slot assignments
    const totalSlots = cols * rows
    const slotIndices = shuffleArray(
      Array.from({ length: totalSlots }, (_, idx) => idx),
      rng,
    )

    for (let i = 0; i < count; i++) {
      const slot = slotIndices[i]
      const col = slot % cols
      const row = Math.floor(slot / cols)
      const centerX = CANVAS_MARGIN + cellW * (col + 0.5)
      const centerY = CANVAS_MARGIN + cellH * (row + 0.5)
      const jitterX = Math.max(0, (cellW - cardW) * 0.36)
      const jitterY = Math.max(0, (cellH - cardH) * 0.36)

      const minX = CANVAS_MARGIN + cardW / 2
      const maxX = canvasSize - CANVAS_MARGIN - cardW / 2
      const minY = CANVAS_MARGIN + cardH / 2
      const maxY = canvasSize - CANVAS_MARGIN - cardH / 2

      let candidate: PlacedLetter | null = null
      for (let attempt = 0; attempt < 24; attempt++) {
        const x = Math.min(
          maxX,
          Math.max(minX, centerX + (rng() * 2 - 1) * jitterX),
        )
        const y = Math.min(
          maxY,
          Math.max(minY, centerY + (rng() * 2 - 1) * jitterY),
        )
        const rotation = Number(
          ((rng() * 2 - 1) * MAX_SCATTER_ROTATION).toFixed(1),
        )
        const testBox = { x, y, width: cardW, height: cardH }
        const collides = placed.some((p) => boxesOverlap(testBox, p, 4))
        if (!collides) {
          candidate = {
            id: entries[i].id,
            displayChar: entries[i].displayChar,
            wordIndex: entries[i].wordIndex,
            targetIndex: entries[i].targetIndex,
            x,
            y,
            width: cardW,
            height: cardH,
            fontSize,
            rotation,
          }
          break
        }
      }

      if (!candidate) {
        allPlaced = false
        break
      }
      placed.push(candidate)
    }

    if (allPlaced) {
      return {
        canvasSize,
        items: placed,
        scaleFactor: Number(scaleFactor.toFixed(3)),
      }
    }

    scaleFactor *= 0.9
  }

  // Fallback to exact non-overlapping grid centers
  const fallbackScale = Math.max(MIN_SCALE_FACTOR, scaleFactor)
  const cardW = baseCardW * fallbackScale
  const cardH = baseCardH * fallbackScale
  const fontSize = Math.round(cardW * 0.62)

  const items: PlacedLetter[] = entries.map((entry, idx) => {
    const col = idx % cols
    const row = Math.floor(idx / cols)
    return {
      id: entry.id,
      displayChar: entry.displayChar,
      wordIndex: entry.wordIndex,
      targetIndex: entry.targetIndex,
      x: CANVAS_MARGIN + cellW * (col + 0.5),
      y: CANVAS_MARGIN + cellH * (row + 0.5),
      width: cardW,
      height: cardH,
      fontSize,
      rotation: Number(((rng() * 2 - 1) * 10).toFixed(1)),
    }
  })

  return {
    canvasSize,
    items,
    scaleFactor: Number(fallbackScale.toFixed(3)),
  }
}

export interface ComputeLetterLayoutOptions {
  rng?: () => number
  canvasSize?: number
}

export function computeLetterLayout(
  puzzle: ScramblePuzzle,
  layoutMode: LayoutMode,
  caseMode: CaseMode,
  options: ComputeLetterLayoutOptions = {},
): ScrambleLayout {
  const { rng = Math.random, canvasSize = SCRAMBLE_CANVAS_SIZE } = options
  const displayChars = getDisplayCharsForPuzzle(puzzle.answer, caseMode)
  const entries = puzzle.letters.map((letter) => ({
    id: letter.id,
    displayChar: displayChars[letter.targetIndex] ?? letter.char,
    wordIndex: letter.wordIndex,
    targetIndex: letter.targetIndex,
  }))

  if (layoutMode === 'row') {
    return computeRowItems(entries, puzzle.wordLengths, canvasSize)
  }
  return computeScatterItems(entries, canvasSize, rng)
}

export function computeAnswerRowLayout(
  rawAnswer: string,
  caseMode: CaseMode,
  canvasSize: number = SCRAMBLE_CANVAS_SIZE,
  puzzleKey: string = 'p',
): ScrambleLayout {
  const answer = sanitizeEnglishInput(rawAnswer)
  if (!answer) {
    return { canvasSize, items: [], scaleFactor: 1 }
  }

  const words = answer.split(' ')
  const wordLengths = words.map((w) => w.length)
  const displayChars = getDisplayCharsForPuzzle(answer, caseMode)
  const entries: Array<{
    id: string
    displayChar: string
    wordIndex: number
    targetIndex: number
  }> = []

  let targetIndex = 0
  words.forEach((word, wordIndex) => {
    for (let charIndex = 0; charIndex < word.length; charIndex++) {
      entries.push({
        id: `${puzzleKey}-${wordIndex}-${charIndex}`,
        displayChar: displayChars[targetIndex] ?? word[charIndex],
        wordIndex,
        targetIndex,
      })
      targetIndex += 1
    }
  })

  return computeRowItems(entries, wordLengths, canvasSize)
}
