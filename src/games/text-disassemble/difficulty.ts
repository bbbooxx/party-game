import type { DifficultyLevel, GameSettings } from './types'

export const DIFFICULTY_LABELS: Readonly<Record<DifficultyLevel, string>> = {
  easy: '簡單',
  normal: '普通',
  hard: '困難',
}

export const DIFFICULTY_PRESETS: Readonly<
  Record<DifficultyLevel, Omit<GameSettings, 'difficulty'>>
> = {
  easy: {
    colorByChar: true,
    showCharCount: true,
    fineDecompose: false,
    enableTransform: false,
  },
  normal: {
    colorByChar: false,
    showCharCount: true,
    fineDecompose: false,
    enableTransform: false,
  },
  hard: {
    colorByChar: false,
    showCharCount: false,
    fineDecompose: true,
    enableTransform: true,
  },
}

export function createSettingsForDifficulty(
  difficulty: DifficultyLevel,
): GameSettings {
  return {
    difficulty,
    ...DIFFICULTY_PRESETS[difficulty],
  }
}
