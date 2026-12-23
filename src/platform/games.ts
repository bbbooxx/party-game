export const TEXT_DISASSEMBLE_GAME_ID = 'text-disassemble' as const
export const BOPOMOFO_PARTY_GAME_ID = 'bopomofo-party' as const
export const FLASH_MATH_GAME_ID = 'flash-math' as const
export const ENGLISH_SCRAMBLE_GAME_ID = 'english-scramble' as const
export const ENGLISH_WORD_CUE_GAME_ID = 'english-word-cue' as const
export const STROOP_COLOR_GAME_ID = 'stroop-color' as const
export const LIVE_VOTE_GAME_ID = 'live-vote' as const
export const BULLS_AND_COWS_GAME_ID = 'bulls-and-cows' as const
export const UNDERCOVER_GAME_ID = 'undercover' as const
export const CARD_DEALER_GAME_ID = 'card-dealer' as const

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
  | typeof CARD_DEALER_GAME_ID

export interface PartyGameEntry {
  id: PartyGameId
  name: string
  status: 'active' | 'coming-soon'
}

/** Platform game list, in navigation order. */
export const PARTY_GAMES: readonly PartyGameEntry[] = [
  {
    id: TEXT_DISASSEMBLE_GAME_ID,
    name: '文字解體',
    status: 'active',
  },
  {
    id: ENGLISH_SCRAMBLE_GAME_ID,
    name: '瞎拼英文',
    status: 'active',
  },
  {
    id: FLASH_MATH_GAME_ID,
    name: '算什麼東西',
    status: 'active',
  },
  {
    id: STROOP_COLOR_GAME_ID,
    name: '不可以色色',
    status: 'active',
  },
  {
    id: BULLS_AND_COWS_GAME_ID,
    name: '1A2B',
    status: 'active',
  },
  {
    id: BOPOMOFO_PARTY_GAME_ID,
    name: '詞擅團體',
    status: 'active',
  },
  {
    id: ENGLISH_WORD_CUE_GAME_ID,
    name: '頭尾拼字',
    status: 'active',
  },
  {
    id: LIVE_VOTE_GAME_ID,
    name: '選我正解',
    status: 'active',
  },
  {
    id: UNDERCOVER_GAME_ID,
    name: '誰是臥底',
    status: 'active',
  },
  {
    id: CARD_DEALER_GAME_ID,
    name: '發牌員',
    status: 'active',
  },
]

export function isActiveGameId(gameId: string | null | undefined): gameId is string {
  return PARTY_GAMES.some((game) => game.id === gameId && game.status === 'active')
}

/** From `?game=`, or the first game. */
export function resolveInitialGameId(): string {
  const gameId = new URLSearchParams(window.location.search).get('game')
  return isActiveGameId(gameId) ? gameId : TEXT_DISASSEMBLE_GAME_ID
}
