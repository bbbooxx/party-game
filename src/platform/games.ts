export const TEXT_DISASSEMBLE_GAME_ID = 'text-disassemble'
export const BOPOMOFO_PARTY_GAME_ID = 'bopomofo-party'
export const FLASH_MATH_GAME_ID = 'flash-math'
export const ENGLISH_SCRAMBLE_GAME_ID = 'english-scramble'
export const ENGLISH_WORD_CUE_GAME_ID = 'english-word-cue'

export interface PartyGameEntry {
  id: string
  name: string
  status: 'active' | 'coming-soon'
}

/**
 * Lightweight platform game registry.
 * Additional party games can be appended here in future releases.
 */
export const PARTY_GAMES: readonly PartyGameEntry[] = [
  {
    id: TEXT_DISASSEMBLE_GAME_ID,
    name: '文字解體',
    status: 'active',
  },
  {
    id: BOPOMOFO_PARTY_GAME_ID,
    name: '詞擅團體',
    status: 'active',
  },
  {
    id: FLASH_MATH_GAME_ID,
    name: '算什麼東西',
    status: 'active',
  },
  {
    id: ENGLISH_SCRAMBLE_GAME_ID,
    name: '瞎拼英文',
    status: 'active',
  },
  {
    id: ENGLISH_WORD_CUE_GAME_ID,
    name: '頭尾拼字',
    status: 'active',
  },
]
