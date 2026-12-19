import { describe, expect, it } from 'vitest'
import {
  ALL_BOPOMOFO_POOL,
  DEFAULT_TOPICS,
  drawBopomofoRound,
  INITIAL_BOPOMOFO_POOL,
  RANDOM_TOPIC_OPTION,
  rerollPairSlot,
  rerollTopicSymbol,
} from './bopomofoEngine'

describe('bopomofoEngine', () => {
  it('exposes 24 unique initial symbols (21 initials + ㄧㄨㄩ) and 37 unique full Zhuyin symbols', () => {
    expect(INITIAL_BOPOMOFO_POOL).toHaveLength(24)
    expect(new Set(INITIAL_BOPOMOFO_POOL).size).toBe(24)
    expect(INITIAL_BOPOMOFO_POOL).toContain('ㄅ')
    expect(INITIAL_BOPOMOFO_POOL).toContain('ㄙ')
    expect(INITIAL_BOPOMOFO_POOL).toContain('ㄧ')
    expect(INITIAL_BOPOMOFO_POOL).toContain('ㄨ')
    expect(INITIAL_BOPOMOFO_POOL).toContain('ㄩ')
    expect(INITIAL_BOPOMOFO_POOL).not.toContain('ㄤ')
    expect(INITIAL_BOPOMOFO_POOL).not.toContain('ㄥ')
    expect(INITIAL_BOPOMOFO_POOL).not.toContain('ㄦ')

    expect(ALL_BOPOMOFO_POOL).toHaveLength(37)
    expect(new Set(ALL_BOPOMOFO_POOL).size).toBe(37)
    expect(ALL_BOPOMOFO_POOL).toContain('ㄤ')
    expect(ALL_BOPOMOFO_POOL).toContain('ㄥ')
    expect(ALL_BOPOMOFO_POOL).toContain('ㄦ')
    for (const symbol of INITIAL_BOPOMOFO_POOL) {
      expect(ALL_BOPOMOFO_POOL).toContain(symbol)
    }

    expect(DEFAULT_TOPICS.length).toBeGreaterThanOrEqual(12)
    expect(DEFAULT_TOPICS.length).toBeLessThanOrEqual(16)
    expect(new Set(DEFAULT_TOPICS).size).toBe(DEFAULT_TOPICS.length)
  })

  it('draws two distinct symbols in pair mode when allowDuplicate is false', () => {
    let prev = drawBopomofoRound({
      mode: 'pair',
      allowDuplicate: false,
      includeAllZhuyin: false,
      selectedTopic: RANDOM_TOPIC_OPTION,
    })

    expect(prev.mode).toBe('pair')
    expect(prev.symbols).toHaveLength(2)
    expect(prev.symbols[0]).not.toBe(prev.symbols[1])
    expect(prev.topic).toBeUndefined()
    expect(prev.roundId).toBe(1)

    for (let i = 0; i < 40; i++) {
      const next = drawBopomofoRound({
        mode: 'pair',
        allowDuplicate: false,
        includeAllZhuyin: false,
        selectedTopic: RANDOM_TOPIC_OPTION,
        previousRound: prev,
      })
      expect(next.symbols).toHaveLength(2)
      expect(next.symbols[0]).not.toBe(next.symbols[1])
      expect(INITIAL_BOPOMOFO_POOL).toContain(next.symbols[0])
      expect(INITIAL_BOPOMOFO_POOL).toContain(next.symbols[1])
      expect(next.roundId).toBe(prev.roundId + 1)
      expect(next.symbols.join('')).not.toBe(prev.symbols.join(''))
      prev = next
    }
  })

  it('allows duplicate symbols in pair mode when allowDuplicate is true', () => {
    const round = drawBopomofoRound({
      mode: 'pair',
      allowDuplicate: true,
      includeAllZhuyin: false,
      selectedTopic: RANDOM_TOPIC_OPTION,
      random: () => 0,
    })
    expect(round.symbols).toEqual([
      INITIAL_BOPOMOFO_POOL[0],
      INITIAL_BOPOMOFO_POOL[0],
    ])
  })

  it('draws from all 37 Zhuyin symbols when includeAllZhuyin is true', () => {
    const round = drawBopomofoRound({
      mode: 'pair',
      allowDuplicate: false,
      includeAllZhuyin: true,
      selectedTopic: RANDOM_TOPIC_OPTION,
      random: () => 0.999,
    })
    expect(round.symbols).toHaveLength(2)
    for (const symbol of round.symbols) {
      expect(ALL_BOPOMOFO_POOL).toContain(symbol)
    }
    expect(round.symbols[0]).not.toBe(INITIAL_BOPOMOFO_POOL[0])
    expect(
      round.symbols.some((s) => !INITIAL_BOPOMOFO_POOL.includes(s)),
    ).toBe(true)
  })

  it('rerolls only the requested slot and avoids colliding with the other side when allowDuplicate is false', () => {
    const initial = {
      roundId: 3,
      mode: 'pair' as const,
      symbols: ['ㄅ', 'ㄆ'] as [string, string],
    }

    // random returning 0 would pick 'ㄅ' first (same as left slot); engine must avoid it for right slot
    const rerolledRight = rerollPairSlot(initial, 1, {
      allowDuplicate: false,
      includeAllZhuyin: false,
      random: () => 0,
    })
    expect(rerolledRight.roundId).toBe(4)
    expect(rerolledRight.symbols[0]).toBe('ㄅ')
    expect(rerolledRight.symbols[1]).not.toBe('ㄅ')
    expect(rerolledRight.symbols[1]).not.toBe('ㄆ')

    const rerolledLeft = rerollPairSlot(initial, 0, {
      allowDuplicate: false,
      includeAllZhuyin: false,
      random: () => 0,
    })
    expect(rerolledLeft.roundId).toBe(4)
    expect(rerolledLeft.symbols[1]).toBe('ㄆ')
    expect(rerolledLeft.symbols[0]).not.toBe('ㄆ')
    expect(rerolledLeft.symbols[0]).not.toBe('ㄅ')

    // When allowDuplicate is true, colliding with the other slot is permitted,
    // while still avoiding currentSymbol ('ㄆ') whenever other candidates exist
    const rerolledAllowDup = rerollPairSlot(initial, 1, {
      allowDuplicate: true,
      includeAllZhuyin: false,
      random: () => 0,
    })
    expect(rerolledAllowDup.symbols).toEqual(['ㄅ', 'ㄅ'])

    const initialSameLeft = {
      roundId: 5,
      mode: 'pair' as const,
      symbols: ['ㄅ', 'ㄅ'] as [string, string],
    }
    const rerolledAvoidCurrent = rerollPairSlot(initialSameLeft, 1, {
      allowDuplicate: true,
      includeAllZhuyin: false,
      random: () => 0,
    })
    expect(rerolledAvoidCurrent.symbols[0]).toBe('ㄅ')
    expect(rerolledAvoidCurrent.symbols[1]).not.toBe('ㄅ')
  })

  it('draws a topic + single symbol in topic mode and respects manual topic selection', () => {
    const manual = drawBopomofoRound({
      mode: 'topic',
      allowDuplicate: false,
      includeAllZhuyin: false,
      selectedTopic: '動物',
    })
    expect(manual.mode).toBe('topic')
    expect(manual.topic).toBe('動物')
    expect(manual.symbols).toHaveLength(1)
    expect(INITIAL_BOPOMOFO_POOL).toContain(manual.symbols[0])

    let prev = drawBopomofoRound({
      mode: 'topic',
      allowDuplicate: false,
      includeAllZhuyin: false,
      selectedTopic: RANDOM_TOPIC_OPTION,
    })
    for (let i = 0; i < 30; i++) {
      const next = drawBopomofoRound({
        mode: 'topic',
        allowDuplicate: false,
        includeAllZhuyin: false,
        selectedTopic: RANDOM_TOPIC_OPTION,
        previousRound: prev,
      })
      expect(next.mode).toBe('topic')
      expect(DEFAULT_TOPICS).toContain(next.topic)
      expect(next.symbols).toHaveLength(1)
      expect(`${next.topic}:${next.symbols[0]}`).not.toBe(
        `${prev.topic}:${prev.symbols[0]}`,
      )
      prev = next
    }
  })

  it('changes only the topic when rerolling topic in topic mode with random pool', () => {
    const initial = {
      roundId: 2,
      mode: 'topic' as const,
      symbols: ['ㄇ'] as [string],
      topic: '生活用品',
      symbolVersions: [1] as [number],
      topicVersion: 1,
    }
    const next = drawBopomofoRound({
      mode: 'topic',
      allowDuplicate: false,
      includeAllZhuyin: false,
      selectedTopic: RANDOM_TOPIC_OPTION,
      previousRound: initial,
      keepSymbolFromPrevious: true,
    })
    expect(next.roundId).toBe(3)
    expect(next.symbols).toEqual(['ㄇ'])
    expect(next.topic).not.toBe('生活用品')
    expect(next.symbolVersions).toEqual([1])
    expect(next.topicVersion).toBe(2)
  })

  it('rerolls only the symbol in topic mode while preserving topic and topicVersion', () => {
    const initial = {
      roundId: 4,
      mode: 'topic' as const,
      symbols: ['ㄅ'] as [string],
      topic: '動物',
      symbolVersions: [2] as [number],
      topicVersion: 3,
    }
    const next = rerollTopicSymbol(initial, {
      includeAllZhuyin: false,
      random: () => 0,
    })
    expect(next.roundId).toBe(5)
    expect(next.mode).toBe('topic')
    expect(next.topic).toBe('動物')
    expect(next.symbols[0]).not.toBe('ㄅ')
    expect(next.topicVersion).toBe(3)
    expect(next.symbolVersions).toEqual([3])
  })

  it('increments only the rerolled slot version in pair mode', () => {
    const initial = {
      roundId: 1,
      mode: 'pair' as const,
      symbols: ['ㄅ', 'ㄆ'] as [string, string],
      symbolVersions: [1, 1] as [number, number],
    }
    const leftReroll = rerollPairSlot(initial, 0, {
      allowDuplicate: false,
      includeAllZhuyin: false,
    })
    expect(leftReroll.symbolVersions).toEqual([2, 1])

    const rightReroll = rerollPairSlot(leftReroll, 1, {
      allowDuplicate: false,
      includeAllZhuyin: false,
    })
    expect(rightReroll.symbolVersions).toEqual([2, 2])
  })
})
