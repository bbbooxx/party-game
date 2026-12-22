import type { TeamId } from '../../platform/roomRoster'

export type Suit = 'spade' | 'heart' | 'diamond' | 'club'
export type CardFace = { suit: Suit; rank: number } | { joker: 'big' | 'small' }

export interface Card {
  /** Position in the shuffled deck, so it says nothing about the face. */
  id: string
  face: CardFace
}

/** A card as one phone sees it; `face` is null while looking is not allowed. */
export interface HandCard {
  id: string
  face: CardFace | null
}

export type DealMode = 'direct' | 'pick'
export type CardPhase = 'lobby' | 'picking' | 'playing'

export interface CardConfig {
  mode: DealMode
  handSize: number
  decks: number
  jokers: boolean
}

export interface CardCandidate {
  id: string
  clientId: string
  name: string
  teamId: TeamId | null
}

export interface CardPlayer extends CardCandidate {
  hand: Card[]
  revealedIds: string[]
  /** Cards this player drew themselves; host help is not counted */
  drawn: number
}

export interface CardPile {
  cards: Card[]
  ownerId: string | null
}

export interface CardGameState {
  phase: CardPhase
  dealId: number
  handSize: number
  /** Remaining cards, dealt from the front */
  deck: Card[]
  piles: CardPile[]
  players: CardPlayer[]
  community: Card[]
}

export interface CardPublicPlayer {
  id: string
  name: string
  teamId: TeamId | null
  count: number
  drawn: number
  revealed: Card[]
}

/** Everything the big screen and every phone receive. Never holds a face-down card. */
export interface CardProjectorState {
  phase: CardPhase
  dealId: number
  handSize: number
  deckCount: number
  drawLimit: number
  canPeek: boolean
  piles: { ownerId: string | null }[]
  players: CardPublicPlayer[]
  community: Card[]
}

/** Phone → host. Every action carries the deal it belongs to. */
export type CardAction =
  | { type: 'pick'; pile: number }
  /** `have`: cards in hand when tapped, so a double tap draws once */
  | { type: 'draw'; have: number }
  | { type: 'reveal'; cardIds: string[] }

export interface CardHandSync {
  dealId: number
  /** Keyed by roster member id; each phone keeps only its own entry. */
  hands: Record<string, HandCard[]>
}
