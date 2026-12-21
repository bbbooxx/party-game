import type { VoterRecord, VoteRule, VoteTallyResult } from './types'

export const MIN_VOTE_OPTIONS = 2
export const MAX_VOTE_OPTIONS = 4
export const VOTE_OPTION_LABELS = ['A', 'B', 'C', 'D'] as const

export const VOTE_RULE_ORDER: readonly VoteRule[] = [
  'none',
  'majority',
  'minority',
]

export const VOTE_RULE_LABELS: Record<VoteRule, string> = {
  none: '純統計',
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
  rule: VoteRule,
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

  const nonZeroCounts = counts.filter((c) => c > 0)
  let winnerIndices: number[] = []

  if (rule !== 'none' && nonZeroCounts.length > 0) {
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
    votersByOption,
  }
}
