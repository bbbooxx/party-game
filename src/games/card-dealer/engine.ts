import { type Rng, shuffle } from '../../platform/math'
import type {
  Card,
  CardCandidate,
  CardConfig,
  CardFace,
  CardGameState,
  CardPlayer,
  CardProjectorState,
  HandCard,
  Suit,
} from './types'

/** Dealt and drawn cards together, so every hand fits on the stage and on a phone. */
export const MAX_HAND_SIZE = 5
export const HAND_SIZE_OPTIONS = [1, 2, 3, 4, 5] as const
export const DECK_OPTIONS = [1, 2, 3, 4] as const
export const DRAW_LIMIT_OPTIONS = [0, 1, 2, 3, 4] as const
export const MAX_COMMUNITY = 5
/** A second click this soon after dealing, flipping, drawing or revealing is a double click. */
export const DOUBLE_CLICK_MS = 600
export const MAX_PICK_PLAYERS = 12
/** Spare piles, so the last person to pick still has a choice */
const EXTRA_PILES = 2

const SUIT_LABEL: Record<Suit, string> = {
  spade: '黑桃',
  heart: '紅心',
  diamond: '方塊',
  club: '梅花',
}
const SUITS = Object.keys(SUIT_LABEL) as Suit[]
export const RANK_LABEL: Record<number, string> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }

export function getCardLabel(face: CardFace): string {
  if ('joker' in face) return face.joker === 'big' ? '大鬼' : '小鬼'
  return `${SUIT_LABEL[face.suit]} ${RANK_LABEL[face.rank] ?? face.rank}`
}

export const DEFAULT_CARD_CONFIG: CardConfig = {
  mode: 'direct',
  handSize: 1,
  decks: 1,
  jokers: false,
}

export function getDeckSize({ decks, jokers }: Pick<CardConfig, 'decks' | 'jokers'>): number {
  return decks * (jokers ? 54 : 52)
}

export function buildDeck(
  { decks, jokers }: Pick<CardConfig, 'decks' | 'jokers'>,
  rng: Rng = Math.random,
): Card[] {
  const faces: CardFace[] = []
  for (let d = 0; d < decks; d += 1) {
    for (const suit of SUITS) {
      for (let rank = 1; rank <= 13; rank += 1) faces.push({ suit, rank })
    }
    if (jokers) faces.push({ joker: 'big' }, { joker: 'small' })
  }
  // Ids come after the shuffle; given before, they would reveal the face
  return shuffle(faces, rng).map((face, i) => ({ id: `c${i}`, face }))
}

export function createLobbyState(dealId = 0): CardGameState {
  return {
    phase: 'lobby',
    dealId,
    handSize: DEFAULT_CARD_CONFIG.handSize,
    deck: [],
    piles: [],
    players: [],
    community: [],
  }
}

export function getDealBlocker(playerCount: number, config: CardConfig): string | null {
  if (playerCount === 0) return '至少要有 1 位參加者'
  if (playerCount * config.handSize > getDeckSize(config)) {
    return '牌不夠，請增加副數或減少張數'
  }
  if (config.mode === 'pick' && playerCount > MAX_PICK_PLAYERS) {
    return `自己選牌最多 ${MAX_PICK_PLAYERS} 人，請改用直接發`
  }
  return null
}

/** With no players this just opens a fresh deck for 公牌. */
export function deal(
  candidates: readonly CardCandidate[],
  config: CardConfig,
  dealId: number,
  rng: Rng = Math.random,
): CardGameState {
  const deck = buildDeck(config, rng)
  const { handSize } = config
  const take = () => deck.splice(0, handSize)
  const isPick = config.mode === 'pick' && candidates.length > 0
  const pileCount = isPick
    ? Math.min(candidates.length + EXTRA_PILES, Math.floor(deck.length / handSize))
    : 0
  const piles = Array.from({ length: pileCount }, () => ({ cards: take(), ownerId: null }))
  const players = candidates.map((c) => ({
    ...c,
    hand: isPick ? [] : take(),
    revealedIds: [],
    drawn: 0,
  }))
  return {
    phase: isPick ? 'picking' : 'playing',
    dealId,
    handSize,
    deck,
    piles,
    players,
    community: [],
  }
}

function patchPlayer(
  state: CardGameState,
  playerId: string,
  patch: Partial<CardPlayer>,
): CardGameState {
  return {
    ...state,
    players: state.players.map((p) => (p.id === playerId ? { ...p, ...patch } : p)),
  }
}

export function getUnpicked(state: CardGameState): CardPlayer[] {
  return state.players.filter((p) => !state.piles.some((pile) => pile.ownerId === p.id))
}

function finishPicking(state: CardGameState): CardGameState {
  return state.phase === 'picking' && getUnpicked(state).length === 0
    ? { ...state, phase: 'playing' }
    : state
}

function givePile(state: CardGameState, playerId: string, index: number): CardGameState {
  const next = patchPlayer(state, playerId, { hand: state.piles[index].cards })
  return {
    ...next,
    piles: state.piles.map((p, i) => (i === index ? { ...p, ownerId: playerId } : p)),
  }
}

/** First request to arrive wins; a pick cannot be changed. */
export function pickPile(state: CardGameState, playerId: string, index: number): CardGameState {
  if (state.phase !== 'picking' || state.piles[index]?.ownerId !== null) return state
  if (!getUnpicked(state).some((p) => p.id === playerId)) return state
  return finishPicking(givePile(state, playerId, index))
}

export function assignRemainingPiles(
  state: CardGameState,
  rng: Rng = Math.random,
): CardGameState {
  if (state.phase !== 'picking') return state
  const free = shuffle(
    state.piles.flatMap((p, i) => (p.ownerId === null ? [i] : [])),
    rng,
  )
  return finishPicking(
    getUnpicked(state).reduce((s, p, i) => givePile(s, p.id, free[i]), state),
  )
}

/** Drops players who left; their cards leave the game. Also follows name and team changes. */
export function syncPlayers(
  state: CardGameState,
  candidates: readonly CardCandidate[],
): CardGameState {
  const players = state.players.flatMap((p) => {
    // A preset name keeps its id when someone else claims it, so the phone must match too
    const now = candidates.find((c) => c.id === p.id && c.clientId === p.clientId)
    if (!now) return []
    return now.name === p.name && now.teamId === p.teamId
      ? [p]
      : [{ ...p, name: now.name, teamId: now.teamId }]
  })
  if (players.length === state.players.length && players.every((p, i) => p === state.players[i])) {
    return state
  }
  return finishPicking({ ...state, players })
}

export function canDealIn(state: CardGameState): boolean {
  return state.phase === 'playing' && state.deck.length >= state.handSize
}

/** Someone who joined after the deal gets a full hand from the deck. */
export function dealIn(state: CardGameState, candidate: CardCandidate): CardGameState {
  if (!canDealIn(state) || state.players.some((p) => p.id === candidate.id)) return state
  return {
    ...state,
    deck: state.deck.slice(state.handSize),
    players: [
      ...state.players,
      { ...candidate, hand: state.deck.slice(0, state.handSize), revealedIds: [], drawn: 0 },
    ],
  }
}

export function canGiveCard(state: CardGameState, player: CardPlayer): boolean {
  return (
    state.phase === 'playing' && state.deck.length > 0 && player.hand.length < MAX_HAND_SIZE
  )
}

function giveCard(state: CardGameState, player: CardPlayer, drawn: number): CardGameState {
  const next = patchPlayer(state, player.id, { hand: [...player.hand, state.deck[0]], drawn })
  return { ...next, deck: state.deck.slice(1) }
}

export function drawCard(
  state: CardGameState,
  playerId: string,
  have: number,
  drawLimit: number,
): CardGameState {
  const player = state.players.find((p) => p.id === playerId)
  if (!player || !canGiveCard(state, player)) return state
  if (
    player.hand.length !== have ||
    player.drawn >= drawLimit ||
    player.revealedIds.length === player.hand.length
  ) {
    return state
  }
  return giveCard(state, player, player.drawn + 1)
}

/** The host ignores the draw limit (not MAX_HAND_SIZE), and it does not use up the player's draws. */
export function giveCardByHost(state: CardGameState, playerId: string): CardGameState {
  const player = state.players.find((p) => p.id === playerId)
  if (!player || !canGiveCard(state, player)) return state
  return giveCard(state, player, player.drawn)
}

export function revealCards(
  state: CardGameState,
  playerId: string,
  cardIds: readonly string[],
): CardGameState {
  const player = state.players.find((p) => p.id === playerId)
  if (!player || state.phase !== 'playing') return state
  const added = player.hand
    .map((c) => c.id)
    .filter((id) => cardIds.includes(id) && !player.revealedIds.includes(id))
  if (added.length === 0) return state
  return patchPlayer(state, playerId, { revealedIds: [...player.revealedIds, ...added] })
}

export function hasHiddenCards(state: CardGameState): boolean {
  return state.players.some((p) => p.revealedIds.length < p.hand.length)
}

export function revealAll(state: CardGameState): CardGameState {
  return state.players.reduce(
    (s, p) => revealCards(s, p.id, p.hand.map((c) => c.id)),
    state,
  )
}

export function canFlipCommunity(state: CardGameState): boolean {
  return (
    state.phase === 'playing' && state.community.length < MAX_COMMUNITY && state.deck.length > 0
  )
}

export function flipCommunity(state: CardGameState): CardGameState {
  if (!canFlipCommunity(state)) return state
  return {
    ...state,
    community: [...state.community, state.deck[0]],
    deck: state.deck.slice(1),
  }
}

export function toPublicState(
  state: CardGameState,
  drawLimit: number,
  canPeek: boolean,
): CardProjectorState {
  return {
    phase: state.phase,
    dealId: state.dealId,
    handSize: state.handSize,
    deckCount: state.deck.length,
    drawLimit,
    canPeek,
    piles: state.piles.map(({ ownerId }) => ({ ownerId })),
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      teamId: p.teamId,
      count: p.hand.length,
      drawn: p.drawn,
      revealed: p.revealedIds.flatMap((id) => p.hand.find((c) => c.id === id) ?? []),
    })),
    community: state.community,
  }
}

/** While looking is off the faces never leave the host page. */
export function toHands(
  players: readonly CardPlayer[],
  canPeek: boolean,
): Record<string, HandCard[]> {
  return Object.fromEntries(
    players.map((p) => [
      p.id,
      p.hand.map((c) => ({ id: c.id, face: canPeek ? c.face : null })),
    ]),
  )
}

/** Whether this member still has to choose a pile. */
export function isPicking(state: CardProjectorState, memberId: string): boolean {
  return (
    state.phase === 'picking' &&
    state.players.some((p) => p.id === memberId) &&
    !state.piles.some((p) => p.ownerId === memberId)
  )
}

/** What the audience sees before a deal and while 同步投影 is off. */
export const STANDBY_STATE = toPublicState(createLobbyState(), 0, true)
