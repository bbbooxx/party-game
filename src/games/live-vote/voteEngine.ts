import type { VoteRule, VoteTallyResult } from './types'

export const MIN_VOTE_OPTIONS = 2
export const MAX_VOTE_OPTIONS = 4
export const VOTE_OPTION_LABELS = ['A', 'B', 'C', 'D'] as const

export const VOTE_RULE_LABELS: Record<VoteRule, string> = {
  majority: '多數派勝出',
  minority: '少數派勝出',
}

export function sanitizeOptions(rawOptions: readonly string[]): string[] {
  return rawOptions
    .slice(0, MAX_VOTE_OPTIONS)
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
}

export function canStartVote(rawOptions: readonly string[]): boolean {
  return sanitizeOptions(rawOptions).length >= MIN_VOTE_OPTIONS
}

/**
 * Records or updates a voter's selection by clientId (1 vote per client, overwritable before reveal).
 */
export function recordClientVote(
  votesByClient: Readonly<Record<string, number>>,
  clientId: string,
  optionIndex: number,
  optionCount: number,
): Record<string, number> {
  if (!clientId.trim()) return { ...votesByClient }
  if (
    !Number.isInteger(optionIndex) ||
    optionIndex < 0 ||
    optionIndex >= optionCount
  ) {
    return { ...votesByClient }
  }
  return {
    ...votesByClient,
    [clientId]: optionIndex,
  }
}

export function tallyVotes(
  votesByClient: Readonly<Record<string, number>>,
  optionCount: number,
  rule: VoteRule,
): VoteTallyResult {
  const counts = Array.from({ length: optionCount }, () => 0)
  let totalVotes = 0

  for (const choice of Object.values(votesByClient)) {
    if (Number.isInteger(choice) && choice >= 0 && choice < optionCount) {
      counts[choice] += 1
      totalVotes += 1
    }
  }

  const percentages = counts.map((count) =>
    totalVotes === 0 ? 0 : Math.round((count / totalVotes) * 100),
  )

  const nonZeroCounts = counts.filter((c) => c > 0)
  let winnerIndices: number[] = []

  if (nonZeroCounts.length > 0) {
    const target =
      rule === 'majority'
        ? Math.max(...nonZeroCounts)
        : Math.min(...nonZeroCounts)
    winnerIndices = counts
      .map((count, idx) => (count === target ? idx : -1))
      .filter((idx) => idx >= 0)
  }

  return {
    counts,
    percentages,
    totalVotes,
    winnerIndices,
  }
}
