import type {
  EliminationResult,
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

/** Clients whose final choice is any of the correct options. */
export function getCorrectClientIds(
  votesByClient: Readonly<Record<string, VoterRecord>>,
  correctIndices: readonly number[],
): string[] {
  return Object.entries(votesByClient)
    .filter(([, vote]) => correctIndices.includes(vote.optionIndex))
    .map(([clientId]) => clientId)
}

/**
 * Everyone still in who did not answer correctly (no answer counts as wrong) is out,
 * unless that would leave nobody.
 */
export function resolveElimination(
  players: readonly QuizPlayer[],
  eliminatedIds: ReadonlySet<string>,
  correctClientIds: readonly string[],
): EliminationResult {
  const alive = players.filter((p) => !eliminatedIds.has(p.clientId))
  const survivors = alive.filter((p) => correctClientIds.includes(p.clientId))
  if (survivors.length === 0) {
    return { outIds: [], aliveCount: alive.length, allWrong: true, winnerName: null }
  }
  const outIds = alive.filter((p) => !survivors.includes(p)).map((p) => p.clientId)
  return {
    outIds,
    aliveCount: survivors.length,
    allWrong: false,
    winnerName: survivors.length === 1 && outIds.length > 0 ? survivors[0].name : null,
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
  return {
    ...votesByClient,
    [clientId]: {
      optionIndex,
      name: cleanName,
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
