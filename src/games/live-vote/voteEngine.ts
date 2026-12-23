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

/** Players whose final choice is any of the correct options, fastest first. */
export function getCorrectIds(
  votes: Readonly<Record<string, VoterRecord>>,
  correctIndices: readonly number[],
): string[] {
  return Object.entries(votes)
    .filter(([, vote]) => correctIndices.includes(vote.optionIndex))
    .sort(([, a], [, b]) => a.seq - b.seq)
    .map(([id]) => id)
}

export const MIN_POINTS = 1
export const MAX_POINTS = 10
/** 搶快加分 for the 1st, 2nd and 3rd correct answer */
export const SPEED_BONUSES: readonly number[] = [3, 2, 1]

/** Points per correct player in the room; people outside the roster never take a bonus slot. */
export function computeAwards(
  players: readonly QuizPlayer[],
  correctIds: readonly string[],
  points: number,
  speedBonus: boolean,
): QuizAward[] {
  return correctIds
    .flatMap((id) => players.find((p) => p.id === id) ?? [])
    .map(({ id, name }, rank) => {
      const bonus = speedBonus ? (SPEED_BONUSES[rank] ?? 0) : 0
      return { id, name, points: points + bonus, bonus }
    })
}

/**
 * Everyone still in who did not answer correctly (no answer counts as wrong) is out,
 * unless that would leave nobody. Null when there is no roster to play with.
 */
export function resolveElimination({
  players,
  eliminatedIds,
  correctIds,
  lateIds,
  matchSize,
}: {
  players: readonly QuizPlayer[]
  eliminatedIds: ReadonlySet<string>
  correctIds: readonly string[]
  /** Joined after the question opened and did not answer: they stay in */
  lateIds: readonly string[]
  /** Distinct players seen this match, so people leaving still produces a winner */
  matchSize: number
}): EliminationResult | null {
  if (players.length === 0) return null
  const alive = players.filter((p) => !eliminatedIds.has(p.id))
  if (!alive.some((p) => correctIds.includes(p.id))) {
    return { outIds: [], aliveCount: alive.length, allWrong: true, winnerName: null }
  }
  const remaining = alive.filter(
    (p) => correctIds.includes(p.id) || lateIds.includes(p.id),
  )
  return {
    outIds: alive.filter((p) => !remaining.includes(p)).map((p) => p.id),
    aliveCount: remaining.length,
    allWrong: false,
    winnerName: remaining.length === 1 && matchSize > 1 ? remaining[0].name : null,
  }
}

/**
 * Records or changes one player's choice. A phone has one vote per question: voting under another
 * name takes back the earlier vote. Out-of-range options are ignored.
 */
export function recordVote(
  votes: Readonly<Record<string, VoterRecord>>,
  { id, clientId, name }: QuizPlayer & { clientId: string },
  optionIndex: number,
  optionCount: number,
): Readonly<Record<string, VoterRecord>> {
  if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= optionCount) return votes
  const previous = votes[id]
  const others = Object.entries(votes).filter(([, vote]) => vote.clientId !== clientId)
  return {
    ...Object.fromEntries(others),
    [id]: {
      clientId,
      optionIndex,
      name,
      // Tapping the same option again keeps the place in the queue
      seq:
        previous?.optionIndex === optionIndex
          ? previous.seq
          : Math.max(0, ...Object.values(votes).map((v) => v.seq)) + 1,
    },
  }
}

export function tallyVotes(
  votes: Readonly<Record<string, VoterRecord>>,
  optionCount: number,
): VoteTallyResult {
  const counts = Array.from({ length: optionCount }, () => 0)
  const votersByOption: string[][] = Array.from(
    { length: optionCount },
    () => [],
  )
  let totalVotes = 0

  for (const record of Object.values(votes)) {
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
