import { describe, expect, it } from 'vitest'
import {
  assignRemainingPiles,
  buildDeck,
  deal,
  dealIn,
  DEFAULT_CARD_CONFIG,
  drawCard,
  flipCommunity,
  getDealBlocker,
  giveCardByHost,
  pickPile,
  revealAll,
  revealCards,
  syncPlayers,
  toHands,
  toPublicState,
} from './engine'
import type { CardCandidate, CardConfig, CardGameState } from './types'

const people = (n: number): CardCandidate[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `m${i}`,
    clientId: `c${i}`,
    name: `玩家${i}`,
    teamId: null,
  }))
const config = (patch: Partial<CardConfig> = {}): CardConfig => ({
  ...DEFAULT_CARD_CONFIG,
  ...patch,
})
const allCards = (s: CardGameState) => [
  ...s.deck,
  ...s.community,
  ...s.piles.filter((p) => p.ownerId === null).flatMap((p) => p.cards),
  ...s.players.flatMap((p) => p.hand),
]

describe('card dealer engine', () => {
  it('builds 1–4 decks with or without jokers and gives every card its own id', () => {
    for (const decks of [1, 2, 3, 4]) {
      expect(buildDeck({ decks, jokers: false })).toHaveLength(52 * decks)
      const deck = buildDeck({ decks, jokers: true })
      expect(deck).toHaveLength(54 * decks)
      expect(new Set(deck.map((c) => c.id)).size).toBe(deck.length)
      const copies = new Map<string, number>()
      for (const { face } of deck) {
        const key = JSON.stringify(face)
        copies.set(key, (copies.get(key) ?? 0) + 1)
      }
      expect([...copies.values()].every((n) => n === decks)).toBe(true)
    }
  })

  it('card ids say nothing about the face', () => {
    const faceOfFirst = () => JSON.stringify(buildDeck({ decks: 1, jokers: false })[0])
    expect(new Set(Array.from({ length: 30 }, faceOfFirst)).size).toBeGreaterThan(1)
  })

  it('blocks a deal only when the cards really run out', () => {
    expect(getDealBlocker(0, config())).toContain('1 位')
    expect(getDealBlocker(13, config({ handSize: 4 }))).toBeNull()
    expect(getDealBlocker(11, config({ handSize: 5 }))).toContain('牌不夠')
    expect(getDealBlocker(11, config({ handSize: 5, decks: 2 }))).toBeNull()
    expect(getDealBlocker(12, config({ mode: 'pick' }))).toBeNull()
    expect(getDealBlocker(13, config({ mode: 'pick' }))).toContain('直接發')
  })

  it('never puts one physical card in two places', () => {
    let s = deal(people(4), config({ handSize: 3 }), 1)
    s = drawCard(s, 'm0', 3, 1)
    s = giveCardByHost(s, 'm1')
    s = flipCommunity(s)
    const ids = allCards(s).map((c) => c.id)
    expect(ids).toHaveLength(52)
    expect(new Set(ids).size).toBe(52)
  })

  it('picking: first request wins, no second pick, spares stay hidden and unused', () => {
    let s = deal(people(2), config({ mode: 'pick', handSize: 2 }), 1)
    expect(s.piles).toHaveLength(4)
    s = pickPile(s, 'm0', 1)
    expect(pickPile(s, 'm1', 1)).toBe(s)
    expect(pickPile(s, 'm0', 2)).toBe(s)
    expect(pickPile(s, 'm1', 9)).toBe(s)
    s = pickPile(s, 'm1', 0)
    expect(s.phase).toBe('playing')
    expect(s.players.map((p) => p.hand.length)).toEqual([2, 2])
    expect(s.deck).toHaveLength(52 - 8)
  })

  it('picking: fewer spare piles when cards are short, auto-assign fills the rest', () => {
    let s = deal(people(10), config({ mode: 'pick', handSize: 5 }), 1)
    expect(s.piles).toHaveLength(10)
    s = assignRemainingPiles(pickPile(s, 'm3', 0))
    expect(s.phase).toBe('playing')
    expect(new Set(s.piles.map((p) => p.ownerId)).size).toBe(10)
    expect(s.players.every((p) => p.hand.length === 5)).toBe(true)
  })

  it('picking does not wait for someone who left', () => {
    const s = pickPile(deal(people(2), config({ mode: 'pick' }), 1), 'm0', 0)
    expect(syncPlayers(s, people(1)).phase).toBe('playing')
  })

  it('draws up to the limit, once per tap, and never from an empty deck', () => {
    const s = deal(people(1), config({ handSize: 2 }), 1)
    expect(drawCard(s, 'm0', 2, 0)).toBe(s)
    const one = drawCard(s, 'm0', 2, 2)
    expect(one.players[0].hand).toHaveLength(3)
    expect(drawCard(one, 'm0', 2, 2)).toBe(one) // double tap
    const two = drawCard(one, 'm0', 3, 2)
    expect(drawCard(two, 'm0', 4, 2)).toBe(two)
    expect(giveCardByHost(two, 'm0').players[0]).toMatchObject({ drawn: 2 })
    const empty = { ...one, deck: [] }
    expect(drawCard(empty, 'm0', 3, 5)).toBe(empty)
    expect(giveCardByHost(empty, 'm0')).toBe(empty)
  })

  it('no hand grows past five cards, whoever gives them', () => {
    let s = deal(people(1), config({ handSize: 3 }), 1)
    s = giveCardByHost(drawCard(s, 'm0', 3, 4), 'm0')
    expect(s.players[0].hand).toHaveLength(5)
    expect(drawCard(s, 'm0', 5, 4)).toBe(s)
    expect(giveCardByHost(s, 'm0')).toBe(s)
  })

  it('no drawing after revealing everything', () => {
    const s = revealAll(deal(people(1), config(), 1))
    expect(drawCard(s, 'm0', 1, 3)).toBe(s)
  })

  it('flips at most five community cards, also without players', () => {
    let s = deal([], config(), 1)
    for (let i = 0; i < 7; i += 1) s = flipCommunity(s)
    expect(s.community).toHaveLength(5)
    expect(s.deck).toHaveLength(47)
  })

  it('reveals chosen cards for good and ignores cards of others', () => {
    let s = deal(people(2), config({ handSize: 3 }), 1)
    const [mine, other] = s.players.map((p) => p.hand.map((c) => c.id))
    expect(revealCards(s, 'm0', other)).toBe(s)
    s = revealCards(s, 'm0', [mine[1]])
    expect(revealCards(s, 'm0', [mine[1]])).toBe(s)
    expect(toPublicState(s, 0, true).players[0].revealed.map((c) => c.id)).toEqual([mine[1]])
    s = revealAll(s)
    expect(toPublicState(s, 0, true).players.map((p) => p.revealed.length)).toEqual([3, 3])
  })

  it('takes the hand of someone who left, even when the same name is claimed again', () => {
    const s = deal(people(2), config(), 1)
    const reclaimed = people(2).map((p, i) => (i === 1 ? { ...p, clientId: 'new phone' } : p))
    const next = syncPlayers(s, reclaimed)
    expect(next.players.map((p) => p.id)).toEqual(['m0'])
    expect(next.deck).toBe(s.deck)
    expect(syncPlayers(s, people(2))).toBe(s)
    const back = dealIn(next, reclaimed[1])
    expect(back.players[1]).toMatchObject({ clientId: 'new phone', drawn: 0 })
    expect(back.players[1].hand).toHaveLength(1)
  })

  it('public state never holds a face-down card; hands lose their faces when looking is off', () => {
    const s = deal(people(3), config({ handSize: 2, mode: 'pick' }), 1)
    expect(JSON.stringify(toPublicState(s, 0, true))).not.toMatch(/"(face|suit|joker|id":"c)/)
    const hands = toHands(assignRemainingPiles(s).players, false)
    expect(Object.values(hands).flat()).toHaveLength(6)
    expect(JSON.stringify(hands)).not.toMatch(/suit|joker/)
  })
})
