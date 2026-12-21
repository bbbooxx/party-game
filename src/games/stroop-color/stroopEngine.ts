import type {
  SafeStroopCard,
  StroopCard,
  StroopColorDef,
  StroopColorId,
  StroopConfig,
  StroopLanguageMode,
  StroopPromptMode,
  StroopPromptType,
} from './types'

export const MIN_STROOP_INTERVAL = 0.8
export const MAX_STROOP_INTERVAL = 4.0
export const DEFAULT_STROOP_INTERVAL = 1.5

/**
 * 10 high-contrast colors tuned for white paper cards & projectors
 * (amber-yellow instead of pale yellow; excludes white to preserve legibility).
 */
export const STROOP_COLORS: readonly StroopColorDef[] = [
  { id: 'red', zh: '紅', en: 'RED', hex: '#DC2626' },
  { id: 'blue', zh: '藍', en: 'BLUE', hex: '#2563EB' },
  { id: 'green', zh: '綠', en: 'GREEN', hex: '#16A34A' },
  { id: 'yellow', zh: '黃', en: 'YELLOW', hex: '#D97706' },
  { id: 'purple', zh: '紫', en: 'PURPLE', hex: '#9333EA' },
  { id: 'orange', zh: '橘', en: 'ORANGE', hex: '#EA580C' },
  { id: 'pink', zh: '粉', en: 'PINK', hex: '#EC4899' },
  { id: 'brown', zh: '棕', en: 'BROWN', hex: '#78350F' },
  { id: 'gray', zh: '灰', en: 'GRAY', hex: '#6B7280' },
  { id: 'black', zh: '黑', en: 'BLACK', hex: '#111827' },
] as const

export const STROOP_COLOR_MAP: Record<StroopColorId, StroopColorDef> =
  STROOP_COLORS.reduce(
    (acc, item) => {
      acc[item.id] = item
      return acc
    },
    {} as Record<StroopColorId, StroopColorDef>,
  )

export const DEFAULT_STROOP_CONFIG: StroopConfig = {
  language: 'zh',
  forceMismatch: true,
  promptMode: 'ink',
  intervalSeconds: DEFAULT_STROOP_INTERVAL,
}

export const STROOP_LANGUAGE_LABELS: Record<StroopLanguageMode, string> = {
  zh: '中文',
  en: '英文',
  mixed: '中英混合',
}

export const STROOP_PROMPT_LABELS: Record<StroopPromptType, string> = {
  ink: '唸顏色',
  word: '唸文字',
}

export const STROOP_PROMPT_MODE_LABELS: Record<StroopPromptMode, string> = {
  ink: '唸顏色',
  word: '唸文字',
  random: '隨機',
}

function pickRandom<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)]
}

export function drawStroopCard(
  config: StroopConfig,
  previousCard?: StroopCard | null,
  rng: () => number = Math.random,
): StroopCard {
  const nextId = (previousCard?.cardId ?? 0) + 1

  // Avoid repeating the exact same (word, ink) pair back-to-back
  let wordDef = pickRandom(STROOP_COLORS, rng)
  let inkPool = config.forceMismatch
    ? STROOP_COLORS.filter((c) => c.id !== wordDef.id)
    : STROOP_COLORS
  let inkDef = pickRandom(inkPool, rng)

  if (
    previousCard &&
    wordDef.id === previousCard.wordColorId &&
    inkDef.id === previousCard.inkColorId
  ) {
    const altWords = STROOP_COLORS.filter((c) => c.id !== previousCard.wordColorId)
    wordDef = pickRandom(altWords, rng)
    inkPool = config.forceMismatch
      ? STROOP_COLORS.filter((c) => c.id !== wordDef.id)
      : STROOP_COLORS
    inkDef = pickRandom(inkPool, rng)
  }

  const useEnglish =
    config.language === 'en' ||
    (config.language === 'mixed' && rng() >= 0.5)

  const prompt: StroopPromptType =
    config.promptMode === 'random'
      ? rng() < 0.5
        ? 'ink'
        : 'word'
      : config.promptMode

  const answerDef = prompt === 'ink' ? inkDef : wordDef

  return {
    cardId: nextId,
    wordColorId: wordDef.id,
    inkColorId: inkDef.id,
    displayText: useEnglish ? wordDef.en : wordDef.zh,
    inkHex: inkDef.hex,
    prompt,
    answerColorId: answerDef.id,
    answerZh: answerDef.zh,
    answerEn: answerDef.en,
  }
}

export function toSafeStroopCard(card: StroopCard): SafeStroopCard {
  return {
    cardId: card.cardId,
    displayText: card.displayText,
    inkHex: card.inkHex,
    prompt: card.prompt,
  }
}
