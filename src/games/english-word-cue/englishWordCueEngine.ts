import type { WordCueMode, WordCueRound } from './types'

export const RANDOM_TOPIC_OPTION = '隨機'

/** Complete 26 uppercase English letters (A-Z) */
export const ALL_ENGLISH_LETTERS: readonly string[] = Array.from(
  { length: 26 },
  (_, index) => String.fromCharCode(65 + index),
)

const EXCLUDED_START_LETTERS = new Set(['Q', 'X', 'Z'])
const EXCLUDED_END_LETTERS = new Set(['J', 'Q', 'U', 'V', 'X', 'Z'])

/** 23 common starting letters (excludes Q, X, Z to avoid deadlocks) */
export const COMMON_START_LETTERS: readonly string[] =
  ALL_ENGLISH_LETTERS.filter((letter) => !EXCLUDED_START_LETTERS.has(letter))

/** 20 common ending letters (excludes J, Q, U, V, X, Z to avoid deadlocks) */
export const COMMON_END_LETTERS: readonly string[] =
  ALL_ENGLISH_LETTERS.filter((letter) => !EXCLUDED_END_LETTERS.has(letter))

/** 15 curated bilingual topics suited for English party word cueing */
export const DEFAULT_TOPICS: readonly string[] = [
  '食物／飲料 (Food & Drinks)',
  '水果／蔬菜 (Fruits & Veggies)',
  '動物 (Animals)',
  '生活用品 (Daily Objects)',
  '地名／國家 (Places & Countries)',
  '交通工具 (Transportation)',
  '身體部位 (Body Parts)',
  '學校相關 (School)',
  '運動／休閒 (Sports & Hobbies)',
  '工作／職業 (Jobs)',
  '品牌／店名 (Brands & Shops)',
  '影視／音樂 (Movies & Music)',
  '科技／3C (Tech & Gadgets)',
  '顏色／形狀 (Colors & Shapes)',
  '天氣／自然 (Weather & Nature)',
]

export interface DrawWordCueRoundOptions {
  mode: WordCueMode
  allowDuplicate: boolean
  includeAllLetters: boolean
  selectedTopic?: string
  previousRound?: WordCueRound
  keepLetterFromPrevious?: boolean
  random?: () => number
}

export interface RerollBookendSlotOptions {
  allowDuplicate: boolean
  includeAllLetters: boolean
  random?: () => number
}

export interface RerollTopicLetterOptions {
  includeAllLetters: boolean
  random?: () => number
}

function getStartPool(includeAllLetters: boolean): readonly string[] {
  return includeAllLetters ? ALL_ENGLISH_LETTERS : COMMON_START_LETTERS
}

function getEndPool(includeAllLetters: boolean): readonly string[] {
  return includeAllLetters ? ALL_ENGLISH_LETTERS : COMMON_END_LETTERS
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
): string {
  if (selectedTopic && selectedTopic !== RANDOM_TOPIC_OPTION) {
    return selectedTopic
  }
  const candidates =
    previousTopic && DEFAULT_TOPICS.length > 1
      ? DEFAULT_TOPICS.filter((topic) => topic !== previousTopic)
      : DEFAULT_TOPICS
  return pickFrom(candidates, random)
}

export function drawWordCueRound(
  options: DrawWordCueRoundOptions,
): WordCueRound {
  const {
    mode,
    allowDuplicate,
    includeAllLetters,
    selectedTopic = RANDOM_TOPIC_OPTION,
    previousRound,
    keepLetterFromPrevious = false,
    random = Math.random,
  } = options

  const startPool = getStartPool(includeAllLetters)
  const endPool = getEndPool(includeAllLetters)
  const roundId = (previousRound?.roundId ?? 0) + 1

  if (mode === 'topic') {
    const topic = pickTopic(
      selectedTopic,
      previousRound?.mode === 'topic' ? previousRound.topic : undefined,
      random,
    )
    if (keepLetterFromPrevious && previousRound?.letters[0]) {
      return {
        roundId,
        mode: 'topic',
        letters: [previousRound.letters[0]],
        topic,
        letterVersions: [previousRound.letterVersions[0] ?? 1],
        topicVersion: (previousRound.topicVersion ?? 0) + 1,
      }
    }

    const prevLetter =
      previousRound?.mode === 'topic' && previousRound.topic === topic
        ? previousRound.letters[0]
        : undefined
    const letterCandidates =
      prevLetter && startPool.length > 1
        ? startPool.filter((letter) => letter !== prevLetter)
        : startPool
    const letter = pickFrom(letterCandidates, random)

    return {
      roundId,
      mode: 'topic',
      letters: [letter],
      topic,
      letterVersions: [(previousRound?.letterVersions[0] ?? 0) + 1],
      topicVersion: (previousRound?.topicVersion ?? 0) + 1,
    }
  }

  const prevPairKey =
    previousRound?.mode === 'bookend' ? previousRound.letters.join('') : undefined
  const maxAttempts = 12
  let start = pickFrom(startPool, random)
  let end = pickFrom(endPool, random)

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    start = pickFrom(startPool, random)
    const endCandidates = allowDuplicate
      ? endPool
      : endPool.filter((letter) => letter !== start)
    end = pickFrom(endCandidates.length > 0 ? endCandidates : endPool, random)

    if (!prevPairKey || `${start}${end}` !== prevPairKey) {
      break
    }
  }

  const prevLeftVer = previousRound?.letterVersions[0] ?? 0
  const prevRightVer = previousRound?.letterVersions[1] ?? 0

  return {
    roundId,
    mode: 'bookend',
    letters: [start, end],
    letterVersions: [prevLeftVer + 1, prevRightVer + 1],
  }
}

export function rerollBookendSlot(
  round: WordCueRound,
  slotIndex: 0 | 1,
  options: RerollBookendSlotOptions,
): WordCueRound {
  const { allowDuplicate, includeAllLetters, random = Math.random } = options
  const pool =
    slotIndex === 0
      ? getStartPool(includeAllLetters)
      : getEndPool(includeAllLetters)
  const otherIndex: 0 | 1 = slotIndex === 0 ? 1 : 0
  const currentLetter = round.letters[slotIndex]
  const otherLetter = round.letters[otherIndex] ?? round.letters[0]

  const candidates = allowDuplicate
    ? pool.filter((letter) => letter !== currentLetter)
    : pool.filter((letter) => letter !== otherLetter && letter !== currentLetter)
  const fallbackCandidates = allowDuplicate
    ? pool
    : pool.filter((letter) => letter !== otherLetter)
  const effectivePool =
    candidates.length > 0
      ? candidates
      : fallbackCandidates.length > 0
        ? fallbackCandidates
        : pool

  const nextLetter = pickFrom(effectivePool, random)
  const nextLetters: [string, string] =
    slotIndex === 0 ? [nextLetter, otherLetter] : [otherLetter, nextLetter]
  const prevLeftVer = round.letterVersions[0] ?? 1
  const prevRightVer = round.letterVersions[1] ?? 1
  const nextVersions: [number, number] =
    slotIndex === 0
      ? [prevLeftVer + 1, prevRightVer]
      : [prevLeftVer, prevRightVer + 1]

  return {
    roundId: round.roundId + 1,
    mode: 'bookend',
    letters: nextLetters,
    letterVersions: nextVersions,
  }
}

export function rerollTopicLetter(
  round: WordCueRound,
  options: RerollTopicLetterOptions,
): WordCueRound {
  const { includeAllLetters, random = Math.random } = options
  const pool = getStartPool(includeAllLetters)
  const prevLetter = round.letters[0]
  const candidates =
    prevLetter && pool.length > 1
      ? pool.filter((letter) => letter !== prevLetter)
      : pool
  const nextLetter = pickFrom(candidates, random)

  return {
    roundId: round.roundId + 1,
    mode: 'topic',
    letters: [nextLetter],
    topic: round.topic,
    letterVersions: [(round.letterVersions[0] ?? 0) + 1],
    topicVersion: round.topicVersion ?? 1,
  }
}
