import { describe, expect, it } from 'vitest'
import {
  ackWord,
  castVote,
  checkWinner,
  createLobbyState,
  dealGame,
  eliminateManually,
  getDealBlocker,
  isWhiteboardGuessCorrect,
  judgeWhiteboardGuess,
  restorePlayer,
  settleVotes,
  startDescribing,
  startVoting,
  submitWhiteboardGuess,
  suggestRoleConfig,
  toAssignments,
  toPublicState,
} from './engine'
import type { UcCandidate, UcGameState, UcRole } from './types'
import { pickWordPair, UNDERCOVER_WORD_BANK } from './wordBank'

const WORDS = { civilian: '蘋果', undercover: '梨子' }
const noShuffle = () => 0.999999

function candidates(n: number): UcCandidate[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `m${i + 1}`,
    clientId: `c${i + 1}`,
    name: `玩家${i + 1}`,
    teamId: null,
  }))
}

/** Deals a game, then overrides roles to a fixed layout for deterministic tests. */
function dealWithRoles(roles: UcRole[], revealRoleOnOut = true): UcGameState {
  const dealt = dealGame(
    createLobbyState(revealRoleOnOut),
    candidates(roles.length),
    WORDS,
    { undercoverCount: 1, whiteboardCount: 0 },
    noShuffle,
  )
  return {
    ...dealt,
    players: dealt.players.map((p, i) => ({
      ...p,
      role: roles[i],
      word:
        roles[i] === 'civilian' ? WORDS.civilian : roles[i] === 'undercover' ? WORDS.undercover : '',
    })),
  }
}

function toVoting(state: UcGameState): UcGameState {
  return startVoting(startDescribing(state, noShuffle))
}

function voteAll(state: UcGameState, votes: Record<string, string>): UcGameState {
  let s = state
  for (const [voter, target] of Object.entries(votes)) {
    s = castVote(s, voter, target, noShuffle).state
  }
  return s
}

describe('undercover engine', () => {
  it('suggests role counts by player count', () => {
    expect(suggestRoleConfig(4)).toEqual({ undercoverCount: 1, whiteboardCount: 0 })
    expect(suggestRoleConfig(6).undercoverCount).toBe(1)
    expect(suggestRoleConfig(7).undercoverCount).toBe(2)
    expect(suggestRoleConfig(12).undercoverCount).toBe(2)
    expect(suggestRoleConfig(13).undercoverCount).toBe(3)
  })

  it('blocks dealing under 4 players or when civilians do not outnumber hidden roles', () => {
    expect(getDealBlocker(3, { undercoverCount: 1, whiteboardCount: 0 })).toMatch('至少需要 4')
    expect(getDealBlocker(4, { undercoverCount: 1, whiteboardCount: 0 })).toBeNull()
    expect(getDealBlocker(4, { undercoverCount: 1, whiteboardCount: 1 })).toMatch('平民人數')
    expect(getDealBlocker(5, { undercoverCount: 1, whiteboardCount: 1 })).toBeNull()
    expect(getDealBlocker(6, { undercoverCount: 3, whiteboardCount: 0 })).toMatch('平民人數')
  })

  it('deals the configured role counts and gives whiteboards an empty word', () => {
    const state = dealGame(
      createLobbyState(),
      candidates(8),
      WORDS,
      { undercoverCount: 2, whiteboardCount: 1 },
    )
    const count = (r: UcRole) => state.players.filter((p) => p.role === r).length
    expect(state.phase).toBe('dealing')
    expect(count('undercover')).toBe(2)
    expect(count('whiteboard')).toBe(1)
    expect(count('civilian')).toBe(5)
    const assignments = toAssignments(state)
    for (const p of state.players) {
      expect(assignments[p.id].isWhiteboard).toBe(p.role === 'whiteboard')
      expect(assignments[p.id].word).toBe(
        p.role === 'civilian' ? '蘋果' : p.role === 'undercover' ? '梨子' : '',
      )
    }
  })

  it('never leaks words or hidden roles in the public state before finishing', () => {
    let state = dealWithRoles(['undercover', 'civilian', 'civilian', 'civilian', 'civilian'], false)
    state = ackWord(state, 'm1')
    state = toVoting(state)
    const json = JSON.stringify(toPublicState(state))
    expect(json).not.toContain('蘋果')
    expect(json).not.toContain('梨子')
    expect(toPublicState(state).players.every((p) => p.role === null)).toBe(true)
    expect(toPublicState(state).ackedIds).toEqual(['m1'])
  })

  it('rejects self votes, dead voters/targets, and double votes', () => {
    let state = toVoting(
      dealWithRoles(['undercover', 'civilian', 'civilian', 'civilian', 'civilian']),
    )
    expect(castVote(state, 'm1', 'm1').error).toBe('不能投給自己')
    state = eliminateManually(state, 'm5')
    expect(castVote(state, 'm5', 'm1').error).toBe('已淘汰的玩家不能投票')
    expect(castVote(state, 'm1', 'm5').error).toBe('只能投給仍存活的玩家')
    state = castVote(state, 'm2', 'm1').state
    expect(castVote(state, 'm2', 'm3').error).toBe('你已經投過票了')
    expect(toPublicState(state).votedIds).toEqual(['m2'])
  })

  it('eliminates the single top-voted player once everyone has voted and starts the next round', () => {
    const state = voteAll(
      toVoting(dealWithRoles(['civilian', 'undercover', 'civilian', 'civilian', 'civilian', 'civilian'])),
      { m1: 'm3', m2: 'm3', m3: 'm2', m4: 'm3', m5: 'm2', m6: 'm4' },
    )
    expect(state.phase).toBe('describing')
    expect(state.round).toBe(2)
    expect(state.players.find((p) => p.id === 'm3')?.alive).toBe(false)
    expect(state.lastResult).toMatchObject({ type: 'eliminated', playerId: 'm3' })
    expect(toPublicState(state).players.find((p) => p.id === 'm3')?.role).toBe('civilian')
  })

  it('runs a PK on the first tie, restricts PK votes, and eliminates nobody on a second tie', () => {
    let state = voteAll(
      toVoting(dealWithRoles(['undercover', 'civilian', 'civilian', 'civilian'])),
      { m1: 'm2', m2: 'm1', m3: 'm1', m4: 'm2' },
    )
    expect(state.phase).toBe('describing')
    expect(state.pkCandidateIds?.sort()).toEqual(['m1', 'm2'])
    expect(state.round).toBe(1)

    state = startVoting(state)
    expect(castVote(state, 'm3', 'm4').error).toBe('平票加賽只能投給平票候選人')

    state = voteAll(state, { m1: 'm2', m2: 'm1', m3: 'm1', m4: 'm2' })
    expect(state.phase).toBe('describing')
    expect(state.round).toBe(2)
    expect(state.pkCandidateIds).toBeNull()
    expect(state.lastResult?.type).toBe('no_elimination')
    expect(state.players.every((p) => p.alive)).toBe(true)
  })

  it('lets the host end voting early and treats zero votes as no elimination', () => {
    const state = settleVotes(toVoting(dealWithRoles(['undercover', 'civilian', 'civilian', 'civilian'])))
    expect(state.lastResult?.type).toBe('no_elimination')
    expect(state.phase).toBe('describing')
  })

  it('civilians win once all undercovers and whiteboards are out', () => {
    const state = voteAll(
      toVoting(dealWithRoles(['undercover', 'civilian', 'civilian', 'civilian', 'civilian'])),
      { m1: 'm2', m2: 'm1', m3: 'm1', m4: 'm1', m5: 'm1' },
    )
    expect(state.phase).toBe('finished')
    expect(state.winner).toBe('civilian')
    expect(toPublicState(state).reveal).toEqual(WORDS)
    expect(toPublicState(state).players.every((p) => p.role !== null)).toBe(true)
  })

  it('undercover wins when survivors drop to 2 (under 6 players) or 3 (6+ players)', () => {
    let small = toVoting(dealWithRoles(['undercover', 'civilian', 'civilian', 'civilian']))
    small = voteAll(small, { m1: 'm2', m2: 'm3', m3: 'm2', m4: 'm2' })
    expect(small.phase).toBe('describing')
    small = voteAll(startVoting(small), { m1: 'm3', m3: 'm4', m4: 'm3' })
    expect(small.winner).toBe('undercover')

    const six = dealWithRoles(['undercover', 'civilian', 'civilian', 'civilian', 'civilian', 'civilian'])
    const players = six.players.map((p) => ({ ...p, alive: ['m1', 'm2', 'm3'].includes(p.id) }))
    expect(checkWinner(players, 6)).toBe('undercover')
    expect(checkWinner(six.players, 6)).toBeNull()
  })

  it('gives an eliminated whiteboard a last guess: exact match wins immediately', () => {
    let state = voteAll(
      toVoting(dealWithRoles(['undercover', 'whiteboard', 'civilian', 'civilian', 'civilian', 'civilian'])),
      { m1: 'm2', m2: 'm1', m3: 'm2', m4: 'm2', m5: 'm2', m6: 'm2' },
    )
    expect(state.phase).toBe('whiteboard_guess')
    expect(state.whiteboardGuesserId).toBe('m2')
    expect(submitWhiteboardGuess(state, 'm3', '蘋果')).toBe(state)

    state = submitWhiteboardGuess(state, 'm2', ' 蘋 果 ')
    expect(state.phase).toBe('finished')
    expect(state.winner).toBe('whiteboard')
  })

  it('wrong whiteboard guess waits for the host, who may override or continue', () => {
    let state = voteAll(
      toVoting(dealWithRoles(['undercover', 'whiteboard', 'civilian', 'civilian', 'civilian', 'civilian'])),
      { m1: 'm2', m2: 'm1', m3: 'm2', m4: 'm2', m5: 'm2', m6: 'm2' },
    )
    state = submitWhiteboardGuess(state, 'm2', '香蕉')
    expect(state.phase).toBe('whiteboard_guess')
    expect(toPublicState(state).whiteboardGuess).toBe('香蕉')

    expect(judgeWhiteboardGuess(state, true).winner).toBe('whiteboard')
    const continued = judgeWhiteboardGuess(state, false, noShuffle)
    expect(continued.phase).toBe('describing')
    expect(continued.round).toBe(2)
  })

  it('a surviving whiteboard with no undercover left wins by survival (no endless tie)', () => {
    const state = dealWithRoles(['whiteboard', 'civilian', 'civilian', 'civilian'])
    const players = state.players.map((p) => ({ ...p, alive: ['m1', 'm2'].includes(p.id) }))
    expect(checkWinner(players, 4)).toBe('whiteboard')
  })

  it('host can manually eliminate and restore players without leaving the phase', () => {
    let state = startDescribing(
      dealWithRoles(['undercover', 'civilian', 'civilian', 'civilian', 'civilian']),
      noShuffle,
    )
    state = eliminateManually(state, 'm3')
    expect(state.phase).toBe('describing')
    expect(state.players.find((p) => p.id === 'm3')?.alive).toBe(false)
    expect(state.lastResult).toMatchObject({ type: 'eliminated', playerId: 'm3', manual: true })
    state = restorePlayer(state, 'm3')
    expect(state.players.find((p) => p.id === 'm3')?.alive).toBe(true)

    expect(eliminateManually(state, 'm1').winner).toBe('civilian')
  })

  it('ships 30+ word pairs and never repeats the previous pair', () => {
    expect(UNDERCOVER_WORD_BANK.length).toBeGreaterThanOrEqual(30)
    const prev = { civilian: '可樂', undercover: '雪碧' }
    for (let i = 0; i < 50; i += 1) {
      const pair = pickWordPair(prev)
      expect([pair.civilian, pair.undercover].sort()).not.toEqual(['可樂', '雪碧'].sort())
    }
  })
})

it('normalizes whiteboard guesses', () => {
  expect(isWhiteboardGuessCorrect('7-11 ', '7-11')).toBe(true)
  expect(isWhiteboardGuessCorrect('KTV', 'ktv')).toBe(true)
  expect(isWhiteboardGuessCorrect('', '蘋果')).toBe(false)
})
