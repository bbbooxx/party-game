export const TEXT_DISASSEMBLE_GAME_ID = 'text-disassemble'
export const BOPOMOFO_PARTY_GAME_ID = 'bopomofo-party'
export const FLASH_MATH_GAME_ID = 'flash-math'
export const ENGLISH_SCRAMBLE_GAME_ID = 'english-scramble'
export const ENGLISH_WORD_CUE_GAME_ID = 'english-word-cue'

/**
 * - `puzzle`: games with a canonical answer and 單機遊玩 / 主持人控制台 dual modes
 * - `prompt`: open-ended prompt games where players shout answers and the host judges
 */
export type PartyGameCategory = 'puzzle' | 'prompt'

export interface PartyGameEntry {
  id: string
  name: string
  category: PartyGameCategory
  status: 'active' | 'coming-soon'
}

/**
 * Platform game list ordered by category:
 * left group = puzzle (host-controlled / canonical answer),
 * right group = prompt (open-ended instant play).
 */
export const PARTY_GAMES: readonly PartyGameEntry[] = [
  {
    id: TEXT_DISASSEMBLE_GAME_ID,
    name: '文字解體',
    category: 'puzzle',
    status: 'active',
  },
  {
    id: ENGLISH_SCRAMBLE_GAME_ID,
    name: '瞎拼英文',
    category: 'puzzle',
    status: 'active',
  },
  {
    id: FLASH_MATH_GAME_ID,
    name: '算什麼東西',
    category: 'puzzle',
    status: 'active',
  },
  {
    id: BOPOMOFO_PARTY_GAME_ID,
    name: '詞擅團體',
    category: 'prompt',
    status: 'active',
  },
  {
    id: ENGLISH_WORD_CUE_GAME_ID,
    name: '頭尾拼字',
    category: 'prompt',
    status: 'active',
  },
]
