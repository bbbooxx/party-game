import {
  findMemberByPhone,
  type JoinedMember,
  type RosterState,
} from '../../platform/roomRoster'
import type {
  EliminationResult,
  EliminatedRecord,
  PhoneAnswer,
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
): (QuizAward & { id: string })[] {
  return correctIds
    .flatMap((id) => players.find((p) => p.id === id) ?? [])
    .map(({ id, name }, rank) => {
      const bonus = speedBonus ? (SPEED_BONUSES[rank] ?? 0) : 0
      return { id, name, points: points + bonus, bonus }
    })
}

export const NOBODY_OUT: EliminatedRecord = { phones: new Set(), ids: new Set() }

export function isOut(
  eliminated: EliminatedRecord,
  player: Pick<JoinedMember, 'id' | 'clientId'>,
): boolean {
  return eliminated.phones.has(player.clientId) || eliminated.ids.has(player.id)
}

/**
 * Everyone still in who did not answer correctly (no answer counts as wrong) is out, also when they
 * have left since, unless nobody still here was right. Phones are judged, not names: changing names
 * before the reveal neither saves nor costs anyone. Null when there is no roster to play with.
 */
export function resolveElimination({
  players,
  eliminated,
  openedWith,
  answers,
  correctIndices,
  matchSize,
}: {
  players: readonly JoinedMember[]
  eliminated: EliminatedRecord
  /** Phone → member id of those still in at 開放投票; later phones may stay silent */
  openedWith: ReadonlyMap<string, string>
  /** By phone, oldest first */
  answers: ReadonlyMap<string, PhoneAnswer>
  correctIndices: readonly number[]
  /** Phones seen this match, so people leaving still produces a winner */
  matchSize: number
}): { result: EliminationResult; eliminated: EliminatedRecord } | null {
  if (players.length === 0) return null
  const isRight = (phone: string) => {
    const answer = answers.get(phone)
    return answer !== undefined && correctIndices.includes(answer.optionIndex)
  }
  const alive = players.filter((p) => !isOut(eliminated, p))
  if (!alive.some((p) => isRight(p.clientId))) {
    return {
      result: { outIds: [], aliveCount: alive.length, allWrong: true, winnerName: null },
      eliminated,
    }
  }
  const lost = new Set([...openedWith.keys(), ...answers.keys()].filter((phone) => !isRight(phone)))
  const remaining = alive.filter((p) => !lost.has(p.clientId))
  const outNow = alive.filter((p) => lost.has(p.clientId))
  const ids = new Set(eliminated.ids)
  for (const [phone, id] of openedWith) if (lost.has(phone)) ids.add(id)
  // Someone else may have taken a name over: its last answer counts, also when they have left
  for (const [phone, { id }] of answers) {
    if (lost.has(phone)) ids.add(id)
    else ids.delete(id)
  }
  for (const p of outNow) ids.add(p.id)
  for (const p of remaining) ids.delete(p.id)
  return {
    result: {
      outIds: outNow.map((p) => p.id),
      aliveCount: remaining.length,
      allWrong: false,
      winnerName: remaining.length === 1 && matchSize > 1 ? remaining[0].name : null,
    },
    eliminated: { phones: new Set([...eliminated.phones, ...lost]), ids },
  }
}

/**
 * Records or changes one player's choice. A phone has one vote per question: voting under another
 * name takes back the earlier vote. Out-of-range options are ignored.
 */
export function recordVote(
  votes: Readonly<Record<string, VoterRecord>>,
  { id, clientId, name }: Omit<JoinedMember, 'teamId'>,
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

/** A name typed on the phone leaves the roster with it: the vote follows the phone to its new name. */
export function followRetypedNames(
  votes: Readonly<Record<string, VoterRecord>>,
  roster: RosterState,
): Readonly<Record<string, VoterRecord>> {
  return Object.fromEntries(
    Object.entries(votes).map(([id, vote]) => {
      if (roster.members.some((m) => m.id === id)) return [id, vote]
      const next = findMemberByPhone(roster, vote.clientId)
      return [next && !votes[next.id] ? next.id : id, vote]
    }),
  )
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
