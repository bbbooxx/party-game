import type {
  EliminationResult,
  QuizAward,
  QuizMode,
  QuizOption,
  QuizPlayer,
  VoterRecord,
  VoteTallyResult,
} from './types'

export const QUIZ_MODE_LABELS: Record<QuizMode, string> = {
  score: '計分制',
  elimination: '淘汰制',
}

export const MIN_VOTE_OPTIONS = 2
export const MAX_VOTE_OPTIONS = 4
export const VOTE_OPTION_LABELS = ['A', 'B', 'C', 'D'] as const

/** Drops blank options; correct marks travel with their option, so indices never drift. */
export function sanitizeOptions(rawOptions: readonly QuizOption[]): QuizOption[] {
  return rawOptions
    .slice(0, MAX_VOTE_OPTIONS)
    .map((item) => ({ ...item, text: item.text.trim() }))
    .filter((item) => item.text.length > 0)
}

export function canStartVote(rawOptions: readonly QuizOption[]): boolean {
  return sanitizeOptions(rawOptions).length >= MIN_VOTE_OPTIONS
}

export function getCorrectIndices(options: readonly QuizOption[]): number[] {
  return options.flatMap((option, idx) => (option.correct ? [idx] : []))
}

/** Clients whose final choice is any of the correct options, fastest first. */
export function getCorrectClientIds(
  votesByClient: Readonly<Record<string, VoterRecord>>,
  correctIndices: readonly number[],
): string[] {
  return Object.entries(votesByClient)
    .filter(([, vote]) => correctIndices.includes(vote.optionIndex))
    .sort(([, a], [, b]) => a.seq - b.seq)
    .map(([clientId]) => clientId)
}

export const MIN_POINTS = 1
export const MAX_POINTS = 10
/** 搶快加分 for the 1st, 2nd and 3rd correct answer */
export const SPEED_BONUSES: readonly number[] = [3, 2, 1]

/** Points per correct player in the room; people outside the roster never take a bonus slot. */
export function computeAwards(
  players: readonly QuizPlayer[],
  correctClientIds: readonly string[],
  points: number,
  speedBonus: boolean,
): QuizAward[] {
  return correctClientIds
    .flatMap((id) => players.find((p) => p.clientId === id) ?? [])
    .map(({ clientId, name }, rank) => {
      const bonus = speedBonus ? (SPEED_BONUSES[rank] ?? 0) : 0
      return { clientId, name, points: points + bonus, bonus }
    })
}

/**
 * Everyone still in who did not answer correctly (no answer counts as wrong) is out,
 * unless that would leave nobody. Null when there is no roster to play with.
 */
export function resolveElimination({
  players,
  eliminatedIds,
  correctClientIds,
  lateClientIds,
  matchSize,
}: {
  players: readonly QuizPlayer[]
  eliminatedIds: ReadonlySet<string>
  correctClientIds: readonly string[]
  /** Joined after the question opened and did not answer: they stay in */
  lateClientIds: readonly string[]
  /** Distinct players seen this match, so people leaving still produces a winner */
  matchSize: number
}): EliminationResult | null {
  if (players.length === 0) return null
  const alive = players.filter((p) => !eliminatedIds.has(p.clientId))
  if (!alive.some((p) => correctClientIds.includes(p.clientId))) {
    return { outIds: [], aliveCount: alive.length, allWrong: true, winnerName: null }
  }
  const remaining = alive.filter(
    (p) => correctClientIds.includes(p.clientId) || lateClientIds.includes(p.clientId),
  )
  return {
    outIds: alive.filter((p) => !remaining.includes(p)).map((p) => p.clientId),
    aliveCount: remaining.length,
    allWrong: false,
    winnerName: remaining.length === 1 && matchSize > 1 ? remaining[0].name : null,
  }
}

/**
 * Records or updates a voter's selection by clientId (1 vote per client, overwritable before reveal).
 * Rejects blank nicknames and out-of-range options.
 */
export function recordClientVote(
  votesByClient: Readonly<Record<string, VoterRecord>>,
  clientId: string,
  name: string,
  optionIndex: number,
  optionCount: number,
): Record<string, VoterRecord> {
  const cleanName = name.trim().slice(0, 16)
  if (!clientId.trim() || !cleanName) return { ...votesByClient }
  if (
    !Number.isInteger(optionIndex) ||
    optionIndex < 0 ||
    optionIndex >= optionCount
  ) {
    return { ...votesByClient }
  }
  const previous = votesByClient[clientId]
  return {
    ...votesByClient,
    [clientId]: {
      optionIndex,
      name: cleanName,
      // Tapping the same option again keeps the place in the queue
      seq:
        previous?.optionIndex === optionIndex
          ? previous.seq
          : Math.max(0, ...Object.values(votesByClient).map((v) => v.seq)) + 1,
    },
  }
}

export function tallyVotes(
  votesByClient: Readonly<Record<string, VoterRecord>>,
  optionCount: number,
): VoteTallyResult {
  const counts = Array.from({ length: optionCount }, () => 0)
  const votersByOption: string[][] = Array.from(
    { length: optionCount },
    () => [],
  )
  let totalVotes = 0

  for (const record of Object.values(votesByClient)) {
    const choice = record.optionIndex
    if (Number.isInteger(choice) && choice >= 0 && choice < optionCount) {
      counts[choice] += 1
      votersByOption[choice].push(record.name)
      totalVotes += 1
    }
  }

  const percentages = counts.map((count) =>
    totalVotes === 0 ? 0 : Math.round((count / totalVotes) * 100),
  )

  return {
    counts,
    percentages,
    totalVotes,
    votersByOption,
  }
}
