import { describe, expect, it } from 'vitest'
import {
  ALL_ENGLISH_LETTERS,
  COMMON_END_LETTERS,
  COMMON_START_LETTERS,
  DEFAULT_TOPICS,
  drawWordCueRound,
  RANDOM_TOPIC_OPTION,
  rerollBookendSlot,
  rerollTopicLetter,
} from './englishWordCueEngine'

describe('englishWordCueEngine', () => {
  it('defines expected letter pools and 15 curated topics', () => {
    expect(ALL_ENGLISH_LETTERS).toHaveLength(26)
    expect(ALL_ENGLISH_LETTERS[0]).toBe('A')
    expect(ALL_ENGLISH_LETTERS[25]).toBe('Z')

    expect(COMMON_START_LETTERS).toHaveLength(23)
    for (const excluded of ['Q', 'X', 'Z']) {
      expect(COMMON_START_LETTERS).not.toContain(excluded)
    }

    expect(COMMON_END_LETTERS).toHaveLength(20)
    for (const excluded of ['J', 'Q', 'U', 'V', 'X', 'Z']) {
      expect(COMMON_END_LETTERS).not.toContain(excluded)
    }

    expect(DEFAULT_TOPICS).toHaveLength(15)
  })

  it('draws bookend rounds from common start/end pools by default and avoids duplicate letters when allowDuplicate is false', () => {
    // Force identical raw random value to verify duplicate prevention
    const fixedRandom = () => 0
    const round = drawWordCueRound({
      mode: 'bookend',
      allowDuplicate: false,
      includeAllLetters: false,
      random: fixedRandom,
    })

    expect(round.mode).toBe('bookend')
    expect(round.letters).toHaveLength(2)
    expect(COMMON_START_LETTERS).toContain(round.letters[0])
    expect(COMMON_END_LETTERS).toContain(round.letters[1])
    expect(round.letters[0]).not.toBe(round.letters[1])
    expect(round.letterVersions).toEqual([1, 1])

    // When allowDuplicate is true, both slots can pick the same letter
    const dupRound = drawWordCueRound({
      mode: 'bookend',
      allowDuplicate: true,
      includeAllLetters: false,
      random: fixedRandom,
    })
    expect(dupRound.letters[0]).toBe(dupRound.letters[1])
  })

  it('draws from all 26 letters when includeAllLetters is true', () => {
    const pickLast = () => 0.9999
    const bookendRound = drawWordCueRound({
      mode: 'bookend',
      allowDuplicate: true,
      includeAllLetters: true,
      random: pickLast,
    })
    expect(bookendRound.letters).toEqual(['Z', 'Z'])

    const topicRound = drawWordCueRound({
      mode: 'topic',
      allowDuplicate: false,
      includeAllLetters: true,
      random: pickLast,
    })
    expect(topicRound.letters).toEqual(['Z'])
  })

  it('avoids repeating the exact previous bookend pair', () => {
    const first = drawWordCueRound({
      mode: 'bookend',
      allowDuplicate: false,
      includeAllLetters: false,
      random: () => 0,
    })

    let calls = 0
    const seq = [0, 0, 0.5, 0.5]
    const next = drawWordCueRound({
      mode: 'bookend',
      allowDuplicate: false,
      includeAllLetters: false,
      previousRound: first,
      random: () => seq[calls++] ?? 0.5,
    })

    expect(next.roundId).toBe(first.roundId + 1)
    expect(next.letters.join('')).not.toBe(first.letters.join(''))
    expect(next.letterVersions).toEqual([2, 2])
  })

  it('rerolls only the targeted bookend slot and bumps only that slot version', () => {
    const initial = drawWordCueRound({
      mode: 'bookend',
      allowDuplicate: false,
      includeAllLetters: false,
      random: () => 0,
    })

    const rerolledStart = rerollBookendSlot(initial, 0, {
      allowDuplicate: false,
      includeAllLetters: false,
      random: () => 0.2,
    })

    expect(rerolledStart.roundId).toBe(initial.roundId + 1)
    expect(rerolledStart.letters[0]).not.toBe(initial.letters[0])
    expect(rerolledStart.letters[0]).not.toBe(initial.letters[1])
    expect(rerolledStart.letters[1]).toBe(initial.letters[1])
    expect(rerolledStart.letterVersions).toEqual([2, 1])

    const rerolledEnd = rerollBookendSlot(rerolledStart, 1, {
      allowDuplicate: false,
      includeAllLetters: false,
      random: () => 0.4,
    })

    expect(rerolledEnd.letters[0]).toBe(rerolledStart.letters[0])
    expect(rerolledEnd.letters[1]).not.toBe(rerolledStart.letters[1])
    expect(rerolledEnd.letters[1]).not.toBe(rerolledStart.letters[0])
    expect(rerolledEnd.letterVersions).toEqual([2, 2])
  })

  it('draws topic rounds with curated or selected topic and supports independent topic/letter rerolls', () => {
    const initial = drawWordCueRound({
      mode: 'topic',
      allowDuplicate: false,
      includeAllLetters: false,
      selectedTopic: RANDOM_TOPIC_OPTION,
      random: () => 0,
    })

    expect(initial.mode).toBe('topic')
    expect(initial.letters).toHaveLength(1)
    expect(COMMON_START_LETTERS).toContain(initial.letters[0])
    expect(DEFAULT_TOPICS).toContain(initial.topic)
    expect(initial.letterVersions).toEqual([1])
    expect(initial.topicVersion).toBe(1)

    // Reroll only the letter: topic & topicVersion stay unchanged
    const rerolledLetter = rerollTopicLetter(initial, {
      includeAllLetters: false,
      random: () => 0,
    })
    expect(rerolledLetter.topic).toBe(initial.topic)
    expect(rerolledLetter.topicVersion).toBe(1)
    expect(rerolledLetter.letterVersions).toEqual([2])
    expect(rerolledLetter.letters[0]).not.toBe(initial.letters[0])

    // Reroll only the topic keeping letter: letterVersion stays unchanged
    const rerolledTopic = drawWordCueRound({
      mode: 'topic',
      allowDuplicate: false,
      includeAllLetters: false,
      selectedTopic: RANDOM_TOPIC_OPTION,
      previousRound: rerolledLetter,
      keepLetterFromPrevious: true,
      random: () => 0,
    })
    expect(rerolledTopic.letters).toEqual(rerolledLetter.letters)
    expect(rerolledTopic.letterVersions).toEqual([2])
    expect(rerolledTopic.topic).not.toBe(rerolledLetter.topic)
    expect(rerolledTopic.topicVersion).toBe(2)

    // Explicit selectedTopic overrides random selection
    const fixedTopic = drawWordCueRound({
      mode: 'topic',
      allowDuplicate: false,
      includeAllLetters: false,
      selectedTopic: DEFAULT_TOPICS[3],
      random: () => 0,
    })
    expect(fixedTopic.topic).toBe(DEFAULT_TOPICS[3])
  })
})
