import { type Rng, shuffle } from '../../platform/math'
import type {
  UcAssignment,
  UcCandidate,
  UcGameState,
  UcPlayer,
  UcPublicPlayer,
  UcRole,
  UcRoleConfig,
  UcRoundResult,
  UcWinner,
  UcWordPair,
  UndercoverCount,
  UndercoverProjectorState,
} from './types'

export const MIN_PLAYERS = 4
export const UNDERCOVER_COUNT_OPTIONS: readonly UndercoverCount[] = [1, 2, 3]

/** 4–6 → 1 臥底；7–12 → 2；13+ → 3。白板預設不加（主持人手動開）。 */
export function suggestRoleConfig(playerCount: number): UcRoleConfig {
  const undercoverCount: UndercoverCount =
    playerCount >= 13 ? 3 : playerCount >= 7 ? 2 : 1
  return { undercoverCount, whiteboardCount: 0 }
}

/** Returns a user-facing reason why dealing is blocked, or null when it is allowed. */
export function getDealBlocker(
  playerCount: number,
  config: UcRoleConfig,
): string | null {
  if (playerCount < MIN_PLAYERS) {
    return `至少需要 ${MIN_PLAYERS} 位已加入的玩家（目前 ${playerCount} 位）`
  }
  const hidden = config.undercoverCount + config.whiteboardCount
  if (playerCount - hidden <= hidden) {
    return '平民人數必須多於臥底＋白板，請減少臥底或白板'
  }
  return null
}

export function createLobbyState(revealRoleOnOut = true): UcGameState {
  return {
    phase: 'lobby',
    dealId: 0,
    round: 0,
    voteRound: 0,
    words: null,
    players: [],
    initialTotal: 0,
    revealRoleOnOut,
    ackedIds: [],
    speakingOrder: [],
    votes: {},
    pkCandidateIds: null,
    lastResult: null,
    whiteboardGuesserId: null,
    whiteboardGuess: null,
    winner: null,
  }
}

export function dealGame(
  prev: UcGameState,
  candidates: readonly UcCandidate[],
  words: UcWordPair,
  config: UcRoleConfig,
  rng: Rng = Math.random,
): UcGameState {
  const roles: UcRole[] = shuffle(
    candidates.map((_, i): UcRole =>
      i < config.undercoverCount
        ? 'undercover'
        : i < config.undercoverCount + config.whiteboardCount
          ? 'whiteboard'
          : 'civilian',
    ),
    rng,
  )
  const players: UcPlayer[] = candidates.map((c, i) => ({
    ...c,
    role: roles[i],
    word:
      roles[i] === 'civilian'
        ? words.civilian
        : roles[i] === 'undercover'
          ? words.undercover
          : '',
    alive: true,
  }))
  return {
    ...createLobbyState(prev.revealRoleOnOut),
    phase: 'dealing',
    dealId: prev.dealId + 1,
    voteRound: prev.voteRound,
    words,
    players,
    initialTotal: players.length,
  }
}

export function toAssignments(state: UcGameState): Record<string, UcAssignment> {
  const out: Record<string, UcAssignment> = {}
  for (const p of state.players) {
    out[p.id] = { word: p.word, isWhiteboard: p.role === 'whiteboard' }
  }
  return out
}

/**
 * Someone who leaves and types a name again gets a new member id. When a player's old id is gone
 * from the roster and the same phone is back under another one, the seat follows the phone.
 */
export function followRejoinedPlayers(
  state: UcGameState,
  memberIds: readonly string[],
  candidates: readonly UcCandidate[],
): UcGameState {
  const back = new Map<string, UcCandidate>()
  for (const p of state.players) {
    if (memberIds.includes(p.id)) continue
    const now = candidates.find((c) => c.clientId === p.clientId)
    if (now && !state.players.some((other) => other.id === now.id)) back.set(p.id, now)
  }
  if (back.size === 0) return state
  const swap = (id: string) => back.get(id)?.id ?? id
  const swapKeys = <T>(record: Record<string, T>) =>
    Object.fromEntries(Object.entries(record).map(([id, value]) => [swap(id), value]))
  const { lastResult: last } = state
  return {
    ...state,
    players: state.players.map((p) => ({ ...p, ...back.get(p.id) })),
    ackedIds: state.ackedIds.map(swap),
    speakingOrder: state.speakingOrder.map(swap),
    votes: Object.fromEntries(
      Object.entries(state.votes).map(([voter, target]) => [swap(voter), swap(target)]),
    ),
    pkCandidateIds: state.pkCandidateIds?.map(swap) ?? null,
    whiteboardGuesserId: state.whiteboardGuesserId && swap(state.whiteboardGuesserId),
    lastResult: last && {
      ...last,
      tally: swapKeys(last.tally),
      ...(last.type === 'eliminated' ? { playerId: swap(last.playerId) } : {}),
      ...(last.type === 'pk' ? { candidateIds: last.candidateIds.map(swap) } : {}),
    },
  }
}

function getPlayer(state: UcGameState, id: string): UcPlayer | undefined {
  return state.players.find((p) => p.id === id)
}

function aliveIds(state: UcGameState): string[] {
  return state.players.filter((p) => p.alive).map((p) => p.id)
}

export function ackWord(state: UcGameState, playerId: string): UcGameState {
  if (state.phase === 'lobby' || state.phase === 'finished') return state
  if (!getPlayer(state, playerId) || state.ackedIds.includes(playerId)) {
    return state
  }
  return { ...state, ackedIds: [...state.ackedIds, playerId] }
}

function nextDescribingRound(state: UcGameState, rng: Rng): UcGameState {
  return {
    ...state,
    phase: 'describing',
    round: state.round + 1,
    speakingOrder: shuffle(aliveIds(state), rng),
    votes: {},
    pkCandidateIds: null,
    whiteboardGuesserId: null,
    whiteboardGuess: null,
  }
}

/** The living in speaking order: the stage numbers them, and each phone shows its own number */
export function getSpeakers({
  players,
  speakingOrder,
}: Pick<UndercoverProjectorState, 'players' | 'speakingOrder'>): UcPublicPlayer[] {
  return speakingOrder.flatMap((id) => players.find((p) => p.id === id && p.alive) ?? [])
}

export function startDescribing(state: UcGameState, rng: Rng = Math.random): UcGameState {
  if (state.phase !== 'dealing') return state
  return nextDescribingRound({ ...state, round: 0 }, rng)
}

export function reshuffleSpeakingOrder(
  state: UcGameState,
  rng: Rng = Math.random,
): UcGameState {
  if (state.phase !== 'describing') return state
  return { ...state, speakingOrder: shuffle(state.speakingOrder, rng) }
}

export function startVoting(state: UcGameState): UcGameState {
  if (state.phase !== 'describing') return state
  return {
    ...state,
    phase: 'voting',
    voteRound: state.voteRound + 1,
    votes: {},
  }
}

/** Returns a user-facing rejection reason, or null when the vote is valid. */
export function validateVote(
  state: UcGameState,
  voterId: string,
  targetId: string,
): string | null {
  if (state.phase !== 'voting') return '目前不是投票階段'
  const voter = getPlayer(state, voterId)
  if (!voter) return '你不在本局玩家名單中'
  if (!voter.alive) return '已淘汰的玩家不能投票'
  if (state.votes[voterId]) return '你已經投過票了'
  if (voterId === targetId) return '不能投給自己'
  const target = getPlayer(state, targetId)
  if (!target || !target.alive) return '只能投給仍存活的玩家'
  if (state.pkCandidateIds && !state.pkCandidateIds.includes(targetId)) {
    return '平票加賽只能投給平票候選人'
  }
  return null
}

export function tallyVotes(votes: Record<string, string>): Record<string, number> {
  const tally: Record<string, number> = {}
  for (const target of Object.values(votes)) {
    tally[target] = (tally[target] ?? 0) + 1
  }
  return tally
}

/** Records a vote; auto-settles once every alive player has voted. */
export function castVote(
  state: UcGameState,
  voterId: string,
  targetId: string,
  rng: Rng = Math.random,
): { state: UcGameState; error: string | null } {
  const error = validateVote(state, voterId, targetId)
  if (error) return { state, error }
  const next = { ...state, votes: { ...state.votes, [voterId]: targetId } }
  const allVoted = aliveIds(next).every((id) => next.votes[id])
  return { state: allVoted ? settleVotes(next, rng) : next, error: null }
}

export function checkWinner(
  players: readonly UcPlayer[],
  initialTotal: number,
): UcWinner | null {
  const alive = players.filter((p) => p.alive)
  const undercoverAlive = alive.filter((p) => p.role === 'undercover').length
  const whiteboardAlive = alive.filter((p) => p.role === 'whiteboard').length
  if (undercoverAlive === 0 && whiteboardAlive === 0) return 'civilian'
  const threshold = initialTotal >= 6 ? 3 : 2
  if (alive.length <= threshold) {
    // A surviving whiteboard (no undercover left) wins by survival,
    // so 1 平民 vs 1 白板 can't tie forever.
    return undercoverAlive > 0 ? 'undercover' : 'whiteboard'
  }
  return null
}

export function finishGame(state: UcGameState, winner: UcWinner | null): UcGameState {
  return { ...state, phase: 'finished', winner }
}

/**
 * Marks a player out. A whiteboard gets a last-words guess before any win check.
 * `advance` moves on to the next describing round when nobody has won yet
 * (vote eliminations); manual eliminations stay in the current phase.
 */
function applyElimination(
  state: UcGameState,
  playerId: string,
  options: { manual: boolean; advance: boolean; tally: Record<string, number> },
  rng: Rng,
): UcGameState {
  const target = getPlayer(state, playerId)
  if (!target || !target.alive) return state
  const remainingVotes = Object.fromEntries(
    Object.entries(state.votes).filter(
      ([voter, t]) => voter !== playerId && t !== playerId,
    ),
  )
  const pk = state.pkCandidateIds?.filter((id) => id !== playerId) ?? null
  const next: UcGameState = {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId ? { ...p, alive: false } : p,
    ),
    votes: remainingVotes,
    pkCandidateIds: pk && pk.length >= 2 ? pk : null,
    lastResult: {
      type: 'eliminated',
      playerId,
      manual: options.manual,
      tally: options.tally,
    },
  }
  if (target.role === 'whiteboard') {
    return {
      ...next,
      phase: 'whiteboard_guess',
      whiteboardGuesserId: playerId,
      whiteboardGuess: null,
    }
  }
  const winner = checkWinner(next.players, next.initialTotal)
  if (winner) return finishGame(next, winner)
  return options.advance ? nextDescribingRound(next, rng) : next
}

export function settleVotes(state: UcGameState, rng: Rng = Math.random): UcGameState {
  if (state.phase !== 'voting') return state
  const tally = tallyVotes(state.votes)
  const max = Math.max(0, ...Object.values(tally))
  const top = max > 0 ? Object.keys(tally).filter((id) => tally[id] === max) : []

  if (top.length === 1) {
    return applyElimination(
      state,
      top[0],
      { manual: false, advance: true, tally },
      rng,
    )
  }
  if (top.length > 1 && !state.pkCandidateIds) {
    const result: UcRoundResult = { type: 'pk', candidateIds: top, tally }
    return {
      ...state,
      phase: 'describing',
      speakingOrder: shuffle(top, rng),
      votes: {},
      pkCandidateIds: top,
      lastResult: result,
    }
  }
  return nextDescribingRound({ ...state, lastResult: { type: 'no_elimination', tally } }, rng)
}

export function eliminateManually(
  state: UcGameState,
  playerId: string,
  rng: Rng = Math.random,
): UcGameState {
  if (state.phase !== 'describing' && state.phase !== 'voting') return state
  return applyElimination(state, playerId, { manual: true, advance: false, tally: {} }, rng)
}

export function restorePlayer(state: UcGameState, playerId: string): UcGameState {
  if (state.phase !== 'describing' && state.phase !== 'voting') return state
  const target = getPlayer(state, playerId)
  if (!target || target.alive) return state
  return {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId ? { ...p, alive: true } : p,
    ),
    speakingOrder: state.speakingOrder.includes(playerId)
      ? state.speakingOrder
      : [...state.speakingOrder, playerId],
  }
}

function normalizeWord(value: string): string {
  return value.replace(/\s+/g, '').toLowerCase()
}

export function isWhiteboardGuessCorrect(guess: string, civilianWord: string): boolean {
  const g = normalizeWord(guess)
  return g.length > 0 && g === normalizeWord(civilianWord)
}

/** Exact (normalized) match wins immediately; otherwise waits for the host's judgement. */
export function submitWhiteboardGuess(
  state: UcGameState,
  playerId: string,
  guess: string,
): UcGameState {
  if (
    state.phase !== 'whiteboard_guess' ||
    state.whiteboardGuesserId !== playerId ||
    state.whiteboardGuess !== null
  ) {
    return state
  }
  const next = { ...state, whiteboardGuess: guess.trim().slice(0, 20) }
  if (state.words && isWhiteboardGuessCorrect(guess, state.words.civilian)) {
    return finishGame(next, 'whiteboard')
  }
  return next
}

export function judgeWhiteboardGuess(
  state: UcGameState,
  correct: boolean,
  rng: Rng = Math.random,
): UcGameState {
  if (state.phase !== 'whiteboard_guess') return state
  if (correct) return finishGame(state, 'whiteboard')
  const winner = checkWinner(state.players, state.initialTotal)
  if (winner) return finishGame(state, winner)
  return nextDescribingRound(state, rng)
}

export function toPublicState(state: UcGameState): UndercoverProjectorState {
  const finished = state.phase === 'finished'
  return {
    phase: state.phase,
    dealId: state.dealId,
    round: state.round,
    voteRound: state.voteRound,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      teamId: p.teamId,
      alive: p.alive,
      role: finished || (!p.alive && state.revealRoleOnOut) ? p.role : null,
    })),
    speakingOrder: state.speakingOrder,
    ackedIds: state.ackedIds,
    votedIds: Object.keys(state.votes),
    pkCandidateIds: state.pkCandidateIds,
    lastResult: state.lastResult,
    whiteboardGuesserId: state.whiteboardGuesserId,
    whiteboardGuess: state.whiteboardGuess,
    winner: state.winner,
    reveal: finished ? state.words : null,
  }
}

export const ROLE_LABEL: Record<UcRole, string> = {
  civilian: '平民',
  undercover: '臥底',
  whiteboard: '白板',
}

/** 代表戰 points for each player on the winning side */
export const WIN_POINTS: Record<UcWinner, number> = {
  civilian: 1,
  undercover: 3,
  whiteboard: 3,
}

export const WINNER_LABEL: Record<UcWinner, string> = {
  civilian: '平民勝利',
  undercover: '臥底勝利',
  whiteboard: '白板反敗為勝',
}
