import { NO_TOPIC_OPTION } from '../../platform/TopicSelector'
import type { BopomofoMode, BopomofoRound } from './types'

export const RANDOM_TOPIC_OPTION = '隨機'

/** 21 聲母 + ㄧㄨㄩ（共 24 個常見起首注音，預設防死局） */
export const INITIAL_BOPOMOFO_POOL: readonly string[] = [
  'ㄅ',
  'ㄆ',
  'ㄇ',
  'ㄈ',
  'ㄉ',
  'ㄊ',
  'ㄋ',
  'ㄌ',
  'ㄍ',
  'ㄎ',
  'ㄏ',
  'ㄐ',
  'ㄑ',
  'ㄒ',
  'ㄓ',
  'ㄔ',
  'ㄕ',
  'ㄖ',
  'ㄗ',
  'ㄘ',
  'ㄙ',
  'ㄧ',
  'ㄨ',
  'ㄩ',
]

/** 完整 37 個注音符號（21 聲母 + 3 介音 + 13 韻母） */
export const ALL_BOPOMOFO_POOL: readonly string[] = [
  ...INITIAL_BOPOMOFO_POOL,
  'ㄚ',
  'ㄛ',
  'ㄜ',
  'ㄝ',
  'ㄞ',
  'ㄟ',
  'ㄠ',
  'ㄡ',
  'ㄢ',
  'ㄣ',
  'ㄤ',
  'ㄥ',
  'ㄦ',
]

/** 精選 15 個台灣聚會常用主題 */
export const DEFAULT_TOPICS: readonly string[] = [
  '生活用品',
  '食物／飲料',
  '動物',
  '水果／蔬菜',
  '地名／國家',
  '交通工具',
  '身體部位',
  '學校相關',
  '運動／休閒',
  '工作／職業',
  '品牌／店名',
  '影視／動漫',
  '科技／3C',
  '顏色／形狀',
  '天氣／自然',
]

export interface DrawBopomofoRoundOptions {
  mode: BopomofoMode
  allowDuplicate: boolean
  includeAllZhuyin: boolean
  selectedTopic?: string
  previousRound?: BopomofoRound
  keepSymbolFromPrevious?: boolean
  random?: () => number
}

export interface RerollPairSlotOptions {
  allowDuplicate: boolean
  includeAllZhuyin: boolean
  random?: () => number
}

export interface RerollTopicSymbolOptions {
  includeAllZhuyin: boolean
  random?: () => number
}

function getPool(includeAllZhuyin: boolean): readonly string[] {
  return includeAllZhuyin ? ALL_BOPOMOFO_POOL : INITIAL_BOPOMOFO_POOL
}

function pickFrom<T>(items: readonly T[], random: () => number): T {
  const index = Math.min(
    items.length - 1,
    Math.max(0, Math.floor(random() * items.length)),
  )
  return items[index]
}

function pickTopic(
  selectedTopic: string | undefined,
  previousTopic: string | undefined,
  random: () => number,
): string | undefined {
  if (selectedTopic === NO_TOPIC_OPTION) return undefined
  if (selectedTopic && selectedTopic !== RANDOM_TOPIC_OPTION) {
    return selectedTopic
  }
  const candidates =
    previousTopic && DEFAULT_TOPICS.length > 1
      ? DEFAULT_TOPICS.filter((topic) => topic !== previousTopic)
      : DEFAULT_TOPICS
  return pickFrom(candidates, random)
}

export function drawBopomofoRound(
  options: DrawBopomofoRoundOptions,
): BopomofoRound {
  const {
    mode,
    allowDuplicate,
    includeAllZhuyin,
    selectedTopic = RANDOM_TOPIC_OPTION,
    previousRound,
    keepSymbolFromPrevious = false,
    random = Math.random,
  } = options

  const pool = getPool(includeAllZhuyin)
  const roundId = (previousRound?.roundId ?? 0) + 1

  if (mode === 'topic') {
    const topic = pickTopic(
      selectedTopic,
      previousRound?.mode === 'topic' ? previousRound.topic : undefined,
      random,
    )
    if (keepSymbolFromPrevious && previousRound?.symbols[0]) {
      return {
        roundId,
        mode: 'topic',
        symbols: [previousRound.symbols[0]],
        topic,
        symbolVersions: [previousRound.symbolVersions?.[0] ?? 1],
        topicVersion: (previousRound.topicVersion ?? 0) + 1,
      }
    }

    const prevSymbol =
      previousRound?.mode === 'topic' && previousRound.topic === topic
        ? previousRound.symbols[0]
        : undefined
    const symbolCandidates =
      prevSymbol && pool.length > 1
        ? pool.filter((s) => s !== prevSymbol)
        : pool
    const symbol = pickFrom(symbolCandidates, random)

    return {
      roundId,
      mode: 'topic',
      symbols: [symbol],
      topic,
      symbolVersions: [(previousRound?.symbolVersions?.[0] ?? 0) + 1],
      topicVersion: (previousRound?.topicVersion ?? 0) + 1,
    }
  }

  const prevPairKey =
    previousRound?.mode === 'pair' ? previousRound.symbols.join('') : undefined
  const maxAttempts = 12
  let first = ''
  let second = ''

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    first = pickFrom(pool, random)
    const secondPool = allowDuplicate ? pool : pool.filter((s) => s !== first)
    second = pickFrom(secondPool, random)

    if (!prevPairKey || `${first}${second}` !== prevPairKey) {
      break
    }
  }

  const prevLeftVer = previousRound?.symbolVersions?.[0] ?? 0
  const prevRightVer = previousRound?.symbolVersions?.[1] ?? 0

  return {
    roundId,
    mode: 'pair',
    symbols: [first, second],
    symbolVersions: [prevLeftVer + 1, prevRightVer + 1],
  }
}

export function rerollTopicSymbol(
  round: BopomofoRound,
  options: RerollTopicSymbolOptions,
): BopomofoRound {
  const { includeAllZhuyin, random = Math.random } = options
  const pool = getPool(includeAllZhuyin)
  const prevSymbol = round.symbols[0]
  const candidates =
    prevSymbol && pool.length > 1 ? pool.filter((s) => s !== prevSymbol) : pool
  const nextSymbol = pickFrom(candidates, random)

  return {
    roundId: round.roundId + 1,
    mode: 'topic',
    symbols: [nextSymbol],
    topic: round.topic,
    symbolVersions: [(round.symbolVersions?.[0] ?? 0) + 1],
    topicVersion: round.topicVersion ?? 1,
  }
}

export function rerollPairSlot(
  round: BopomofoRound,
  slotIndex: 0 | 1,
  options: RerollPairSlotOptions,
): BopomofoRound {
  const { allowDuplicate, includeAllZhuyin, random = Math.random } = options
  const pool = getPool(includeAllZhuyin)
  const otherIndex: 0 | 1 = slotIndex === 0 ? 1 : 0
  const currentSymbol = round.symbols[slotIndex]
  const otherSymbol = round.symbols[otherIndex] ?? round.symbols[0]

  const candidates = allowDuplicate
    ? pool.filter((s) => s !== currentSymbol)
    : pool.filter((s) => s !== otherSymbol && s !== currentSymbol)
  const fallbackCandidates = allowDuplicate
    ? pool
    : pool.filter((s) => s !== otherSymbol)
  const effectivePool =
    candidates.length > 0
      ? candidates
      : fallbackCandidates.length > 0
        ? fallbackCandidates
        : pool

  const nextSymbol = pickFrom(effectivePool, random)
  const nextSymbols: [string, string] =
    slotIndex === 0 ? [nextSymbol, otherSymbol] : [otherSymbol, nextSymbol]
  const prevLeftVer = round.symbolVersions?.[0] ?? 1
  const prevRightVer = round.symbolVersions?.[1] ?? 1
  const nextVersions: [number, number] =
    slotIndex === 0
      ? [prevLeftVer + 1, prevRightVer]
      : [prevLeftVer, prevRightVer + 1]

  return {
    roundId: round.roundId + 1,
    mode: 'pair',
    symbols: nextSymbols,
    symbolVersions: nextVersions,
  }
}
