export const TEXT_DISASSEMBLE_GAME_ID = 'text-disassemble' as const
export const BOPOMOFO_PARTY_GAME_ID = 'bopomofo-party' as const
export const FLASH_MATH_GAME_ID = 'flash-math' as const
export const ENGLISH_SCRAMBLE_GAME_ID = 'english-scramble' as const
export const ENGLISH_WORD_CUE_GAME_ID = 'english-word-cue' as const
export const STROOP_COLOR_GAME_ID = 'stroop-color' as const
export const LIVE_VOTE_GAME_ID = 'live-vote' as const
export const BULLS_AND_COWS_GAME_ID = 'bulls-and-cows' as const
export const UNDERCOVER_GAME_ID = 'undercover' as const

export type PartyGameId =
  | typeof TEXT_DISASSEMBLE_GAME_ID
  | typeof ENGLISH_SCRAMBLE_GAME_ID
  | typeof FLASH_MATH_GAME_ID
  | typeof STROOP_COLOR_GAME_ID
  | typeof BULLS_AND_COWS_GAME_ID
  | typeof BOPOMOFO_PARTY_GAME_ID
  | typeof ENGLISH_WORD_CUE_GAME_ID
  | typeof LIVE_VOTE_GAME_ID
  | typeof UNDERCOVER_GAME_ID

/**
 * - `puzzle`: games with a canonical answer and 單機遊玩 / 主持人控制台 dual modes
 * - `prompt`: open-ended prompt games where players shout answers and the host judges
 */
export type PartyGameCategory = 'puzzle' | 'prompt'

export interface PartyGameEntry {
  id: PartyGameId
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
    id: STROOP_COLOR_GAME_ID,
    name: '不可以色色',
    category: 'puzzle',
    status: 'active',
  },
  {
    id: BULLS_AND_COWS_GAME_ID,
    name: '1A2B',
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
  {
    id: LIVE_VOTE_GAME_ID,
    name: '現場投票',
    category: 'prompt',
    status: 'active',
  },
  {
    id: UNDERCOVER_GAME_ID,
    name: '誰是臥底',
    category: 'prompt',
    status: 'active',
  },
]
