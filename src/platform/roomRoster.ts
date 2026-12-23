export type TeamId = 'A' | 'B' | 'C' | 'D' | 'E'
export type TeamCount = 2 | 3 | 4 | 5

export const ALL_TEAM_IDS: readonly TeamId[] = ['A', 'B', 'C', 'D', 'E']
export const SCORE_DELTAS: readonly number[] = [-1, 1]
/** Visual width cap: 12 units (full-width/CJK chars count as 2, ASCII as 1) -> up to 6 Chinese or 12 English chars. */
export const MAX_MEMBER_NAME_WIDTH = 12

function getCharVisualWidth(ch: string): number {
  const cp = ch.codePointAt(0) ?? 0
  if (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe10 && cp <= 0xfe6f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    cp >= 0x20000
  ) {
    return 2
  }
  return 1
}

export function sanitizeMemberName(raw: string, trimEnd = true): string {
  // Strip ASCII control characters and collapse newlines/tabs into single spaces
  const cleaned = raw.replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ')
  const startTrimmed = cleaned.trimStart()
  let width = 0
  let out = ''
  for (const ch of startTrimmed) {
    const w = getCharVisualWidth(ch)
    if (width + w > MAX_MEMBER_NAME_WIDTH) break
    out += ch
    width += w
  }
  return trimEnd ? out.trimEnd() : out
}

export interface TeamMeta {
  id: TeamId
  label: string
  color: string
  softBg: string
}

export const TEAM_META: Record<TeamId, TeamMeta> = {
  A: { id: 'A', label: 'A 組', color: '#2F3B52', softBg: '#EDF0F5' },
  B: { id: 'B', label: 'B 組', color: '#C85A3F', softBg: '#FBEFE9' },
  C: { id: 'C', label: 'C 組', color: '#2F855A', softBg: '#ECF7F1' },
  D: { id: 'D', label: 'D 組', color: '#B7791F', softBg: '#FAF3E6' },
  E: { id: 'E', label: 'E 組', color: '#6B46C1', softBg: '#F3EEFC' },
}

export interface RosterMember {
  id: string
  name: string
  teamId: TeamId | null
  isCaptain: boolean
  /** True when the viewer typed their name manually instead of claiming a preset entry */
  isManual: boolean
  claimedByClientId: string | null
  /** Used when teamsEnabled === false (each player is scored individually) */
  score: number
}

/** A member who is playing on a phone right now */
export interface JoinedMember {
  id: string
  /** The phone */
  clientId: string
  name: string
  teamId: TeamId | null
}

export function getJoinedMembers(roster: RosterState | null): JoinedMember[] {
  return (roster?.members ?? []).flatMap(({ id, claimedByClientId: clientId, name, teamId }) =>
    clientId ? [{ id, clientId, name, teamId }] : [],
  )
}

export function findMemberByPhone(
  roster: RosterState | null,
  clientId: string,
): RosterMember | undefined {
  return roster?.members.find((m) => m.claimedByClientId === clientId)
}

export interface RosterConfig {
  teamsEnabled: boolean
  teamCount: TeamCount
  rawNamesText?: string
}

export type PodiumViewMode = 'combined' | 'teams' | 'individuals'

export type DrawScope = 'by_team' | 'all'

export interface DrawWinner {
  memberId: string
  name: string
  teamId: TeamId | null
}

export interface DrawState {
  phase: 'idle' | 'ready' | 'spinning'
  scope: DrawScope
  selectedTeams: TeamId[]
  count: number
  onlyClaimed: boolean
  runId: number
  poolNames: string[]
  winners: DrawWinner[]
  label: string
}

export interface RosterState {
  teamsEnabled: boolean
  teamCount: TeamCount
  /** Bonus/penalty applied directly to the whole team (total = bonus + sum of member scores) */
  teamScores: Record<TeamId, number>
  members: RosterMember[]
  showScores: boolean
  showPodium: boolean
  podiumView?: PodiumViewMode
  draw?: DrawState
  updatedAt: number
}

export interface PodiumEntry {
  id: string
  name: string
  score: number
  rank: number
  color: string
  softBg: string
  subtitle?: string
}

export interface ClaimRequest {
  clientId: string
  memberId?: string
  manualName?: string
  teamId: TeamId | null
}

export type ClaimResult =
  | { ok: true; state: RosterState; member: RosterMember }
  | { ok: false; reason: string }

export function getActiveTeamIds(teamCount: TeamCount): TeamId[] {
  return ALL_TEAM_IDS.slice(0, teamCount)
}

export function getTeamColumnGridClass(teamCount: number): string {
  if (teamCount <= 1) return 'mx-auto max-w-xs grid-cols-1'
  if (teamCount === 2) return 'mx-auto max-w-lg grid-cols-2'
  if (teamCount === 3) return 'grid-cols-1 sm:grid-cols-3'
  if (teamCount === 4) return 'grid-cols-2 lg:grid-cols-4'
  return 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
}

export function createEmptyTeamScores(): Record<TeamId, number> {
  return { A: 0, B: 0, C: 0, D: 0, E: 0 }
}

function makeMemberId(prefix = 'm'): string {
  const rand = Math.random().toString(36).slice(2, 8)
  return `${prefix}-${Date.now().toString(36)}-${rand}`
}

const NUMERIC_TEAM_MAP: Record<string, TeamId> = {
  '1': 'A',
  '2': 'B',
  '3': 'C',
  '4': 'D',
  '5': 'E',
}

export function normalizeTeamId(
  raw: string | undefined | null,
  allowedTeams: readonly TeamId[],
): TeamId | null {
  if (!raw) return null
  // Convert full-width digits (１-５) and uppercase letters; strip trailing 「組」
  const cleaned = raw
    .trim()
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .toUpperCase()
    .replace(/組$/, '')
  const mapped = NUMERIC_TEAM_MAP[cleaned] ?? cleaned
  return allowedTeams.includes(mapped as TeamId) ? (mapped as TeamId) : null
}

/**
 * Parse textarea lines: one member per line, optionally `name,A` (or full-width `，`).
 */
export function parsePresetMemberLines(
  rawText: string,
  allowedTeams: readonly TeamId[],
): Array<{ name: string; teamId: TeamId | null }> {
  const seen = new Set<string>()
  const parsed: Array<{ name: string; teamId: TeamId | null }> = []
  for (const line of rawText.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const [rawName, rawTeam] = trimmed.split(/[,，]/, 2)
    const name = sanitizeMemberName(rawName)
    if (!name || seen.has(name)) continue
    seen.add(name)
    parsed.push({
      name,
      teamId: normalizeTeamId(rawTeam, allowedTeams),
    })
  }
  return parsed
}

export function createInitialRosterState(config: RosterConfig): RosterState {
  const allowedTeams = config.teamsEnabled ? getActiveTeamIds(config.teamCount) : []
  const parsed = config.rawNamesText
    ? parsePresetMemberLines(config.rawNamesText, allowedTeams)
    : []

  return {
    teamsEnabled: config.teamsEnabled,
    teamCount: config.teamCount,
    teamScores: createEmptyTeamScores(),
    members: parsed.map((entry, idx) => ({
      id: `p-${idx + 1}-${entry.name}`,
      name: entry.name,
      teamId: config.teamsEnabled ? entry.teamId : null,
      isCaptain: false,
      isManual: false,
      claimedByClientId: null,
      score: 0,
    })),
    showScores: false,
    showPodium: false,
    podiumView: config.teamsEnabled ? 'combined' : 'individuals',
    updatedAt: Date.now(),
  }
}

/** 臨時 only means something next to a preset list; without one everybody types a name. */
export function isTemporaryMember(state: RosterState, member: RosterMember): boolean {
  return member.isManual && state.members.some((m) => !m.isManual)
}

export function claimRosterMember(
  state: RosterState,
  req: ClaimRequest,
): ClaimResult {
  const allowedTeams = state.teamsEnabled ? getActiveTeamIds(state.teamCount) : []
  const resolvedTeam = state.teamsEnabled
    ? normalizeTeamId(req.teamId, allowedTeams)
    : null

  if (state.teamsEnabled && !resolvedTeam) {
    // Allow preset member with an existing assigned team to proceed without requiring req.teamId
    const presetTarget = req.memberId
      ? state.members.find((m) => m.id === req.memberId)
      : undefined
    if (!presetTarget?.teamId) {
      return { ok: false, reason: '請先選擇組別' }
    }
  }

  // Idempotent reclaim by the same clientId on their own preset/manual record
  if (req.memberId) {
    const target = state.members.find((m) => m.id === req.memberId)
    if (!target) {
      return { ok: false, reason: '找不到該名單項目，請重新選擇' }
    }
    if (target.claimedByClientId && target.claimedByClientId !== req.clientId) {
      return { ok: false, reason: '此名稱剛被其他人認領了，請改選其他名稱' }
    }

    // Lock team when a preset member already has an assigned team so claiming cannot scramble rosters
    const finalTeam = state.teamsEnabled
      ? (target.teamId ?? resolvedTeam)
      : null

    if (state.teamsEnabled && !finalTeam) {
      return { ok: false, reason: '請先選擇組別' }
    }

    const updatedMember: RosterMember = {
      ...target,
      teamId: finalTeam,
      claimedByClientId: req.clientId,
      isCaptain: target.teamId === finalTeam ? target.isCaptain : false,
    }
    const nextMembers = state.members.map((m) => {
      if (m.id === updatedMember.id) return updatedMember
      // Release any previous entry previously claimed by the same client
      if (m.claimedByClientId === req.clientId) {
        return { ...m, claimedByClientId: null, isCaptain: false }
      }
      return m
    })
    return {
      ok: true,
      member: updatedMember,
      state: { ...state, members: nextMembers, updatedAt: Date.now() },
    }
  }

  const trimmedName = sanitizeMemberName(req.manualName ?? '')
  if (!trimmedName) {
    return { ok: false, reason: '請輸入名稱或認領名單' }
  }

  // Reject if a preset or active member with same name is already claimed by someone else
  const existing = state.members.find(
    (m) => m.name === trimmedName && m.claimedByClientId !== req.clientId,
  )
  if (existing && existing.claimedByClientId) {
    return { ok: false, reason: '此名稱已被其他人使用，請更換名稱' }
  }

  // Reuse an unclaimed preset entry with exact name match so it stays non-manual
  if (existing && !existing.claimedByClientId) {
    return claimRosterMember(state, {
      clientId: req.clientId,
      memberId: existing.id,
      teamId: resolvedTeam,
    })
  }

  const existingSelf = state.members.find(
    (m) => m.claimedByClientId === req.clientId && m.name === trimmedName,
  )
  if (existingSelf) {
    const updatedMember: RosterMember = {
      ...existingSelf,
      teamId: resolvedTeam,
    }
    return {
      ok: true,
      member: updatedMember,
      state: {
        ...state,
        members: state.members.map((m) =>
          m.id === updatedMember.id ? updatedMember : m,
        ),
        updatedAt: Date.now(),
      },
    }
  }

  const manualMember: RosterMember = {
    id: makeMemberId('u'),
    name: trimmedName,
    teamId: resolvedTeam,
    isCaptain: false,
    isManual: true,
    claimedByClientId: req.clientId,
    score: 0,
  }

  const cleaned = state.members
    .filter((m) => !(m.isManual && m.claimedByClientId === req.clientId))
    .map((m) =>
      m.claimedByClientId === req.clientId
        ? { ...m, claimedByClientId: null, isCaptain: false }
        : m,
    )

  return {
    ok: true,
    member: manualMember,
    state: {
      ...state,
      members: [...cleaned, manualMember],
      updatedAt: Date.now(),
    },
  }
}

export function releaseClientMember(
  state: RosterState,
  clientId: string,
): RosterState {
  const nextMembers = state.members
    .filter((m) => !(m.isManual && m.claimedByClientId === clientId))
    .map((m) =>
      m.claimedByClientId === clientId
        ? { ...m, claimedByClientId: null, isCaptain: false }
        : m,
    )
  return { ...state, members: nextMembers, updatedAt: Date.now() }
}

export function kickRosterMember(
  state: RosterState,
  memberId: string,
): RosterState {
  const target = state.members.find((m) => m.id === memberId)
  if (!target) return state
  const nextMembers = target.isManual
    ? state.members.filter((m) => m.id !== memberId)
    : state.members.map((m) =>
        m.id === memberId
          ? { ...m, claimedByClientId: null, isCaptain: false }
          : m,
      )
  return { ...state, members: nextMembers, updatedAt: Date.now() }
}

export function addHostPresetMember(
  state: RosterState,
  rawName: string,
  teamId: TeamId | null,
): RosterState {
  const name = sanitizeMemberName(rawName)
  if (!name) return state
  if (state.members.some((m) => m.name === name)) return state
  const allowedTeams = state.teamsEnabled ? getActiveTeamIds(state.teamCount) : []
  const resolvedTeam = state.teamsEnabled
    ? normalizeTeamId(teamId, allowedTeams)
    : null
  const member: RosterMember = {
    id: makeMemberId('p'),
    name,
    teamId: resolvedTeam,
    isCaptain: false,
    isManual: false,
    claimedByClientId: null,
    score: 0,
  }
  return {
    ...state,
    members: [...state.members, member],
    updatedAt: Date.now(),
  }
}

export function updateMemberTeam(
  state: RosterState,
  memberId: string,
  teamId: TeamId | null,
): RosterState {
  if (!state.teamsEnabled) return state
  const allowedTeams = getActiveTeamIds(state.teamCount)
  const resolvedTeam = normalizeTeamId(teamId, allowedTeams)
  const nextMembers = state.members.map((m) => {
    if (m.id !== memberId) return m
    return {
      ...m,
      teamId: resolvedTeam,
      isCaptain: m.teamId === resolvedTeam ? m.isCaptain : false,
    }
  })
  return { ...state, members: nextMembers, updatedAt: Date.now() }
}

export function toggleMemberCaptain(
  state: RosterState,
  memberId: string,
): RosterState {
  const target = state.members.find((m) => m.id === memberId)
  if (!target || !state.teamsEnabled || !target.teamId) return state
  const nextCaptainState = !target.isCaptain
  const nextMembers = state.members.map((m) => {
    if (m.teamId !== target.teamId) return m
    if (m.id === memberId) return { ...m, isCaptain: nextCaptainState }
    return nextCaptainState ? { ...m, isCaptain: false } : m
  })
  return { ...state, members: nextMembers, updatedAt: Date.now() }
}

export function adjustTeamScore(
  state: RosterState,
  teamId: TeamId,
  delta: number,
): RosterState {
  return {
    ...state,
    teamScores: {
      ...state.teamScores,
      [teamId]: (state.teamScores[teamId] ?? 0) + delta,
    },
    updatedAt: Date.now(),
  }
}

export function adjustMemberScore(
  state: RosterState,
  memberId: string,
  delta: number,
): RosterState {
  return {
    ...state,
    members: state.members.map((m) =>
      m.id === memberId ? { ...m, score: m.score + delta } : m,
    ),
    updatedAt: Date.now(),
  }
}

export function getTeamMembersScoreSum(
  state: RosterState,
  teamId: TeamId,
): number {
  return state.members
    .filter((m) => m.teamId === teamId)
    .reduce((sum, m) => sum + m.score, 0)
}

export function getTeamTotalScore(
  state: RosterState,
  teamId: TeamId,
): number {
  return (state.teamScores[teamId] ?? 0) + getTeamMembersScoreSum(state, teamId)
}

export function getMemberDisplayScore(
  state: RosterState,
  member: RosterMember,
): number {
  if (state.teamsEnabled && member.teamId) {
    return getTeamTotalScore(state, member.teamId)
  }
  return member.score
}

export function buildPodiumRankings(
  state: RosterState,
  viewMode?: PodiumViewMode,
): PodiumEntry[] {
  const effectiveView: 'teams' | 'individuals' =
    !state.teamsEnabled
      ? 'individuals'
      : viewMode === 'individuals' || (viewMode === undefined && state.podiumView === 'individuals')
        ? 'individuals'
        : 'teams'

  const raw: Array<Omit<PodiumEntry, 'rank'>> =
    effectiveView === 'teams'
      ? getActiveTeamIds(state.teamCount).map((teamId) => {
          const meta = TEAM_META[teamId]
          const teamMembers = state.members.filter((m) => m.teamId === teamId)
          const captain = teamMembers.find((m) => m.isCaptain)
          return {
            id: teamId,
            name: meta.label,
            score: getTeamTotalScore(state, teamId),
            color: meta.color,
            softBg: meta.softBg,
            subtitle: captain
              ? `隊長：${captain.name} · ${teamMembers.length} 人`
              : `${teamMembers.length} 人`,
          }
        })
      : state.members.map((m) => {
          const meta = state.teamsEnabled && m.teamId ? TEAM_META[m.teamId] : null
          const parts: string[] = []
          if (meta) parts.push(meta.label)
          if (m.isCaptain) parts.push('隊長')
          if (isTemporaryMember(state, m)) parts.push('臨時加入')
          return {
            id: m.id,
            name: m.name,
            score: m.score,
            color: meta?.color ?? TEAM_META.A.color,
            softBg: meta?.softBg ?? TEAM_META.A.softBg,
            subtitle: parts.length > 0 ? parts.join(' · ') : undefined,
          }
        })

  raw.sort((a, b) => b.score - a.score)

  const ranked: PodiumEntry[] = []
  let currentRank = 0
  let prevScore: number | null = null
  raw.forEach((item, index) => {
    if (prevScore === null || item.score !== prevScore) {
      currentRank = index + 1
      prevScore = item.score
    }
    ranked.push({ ...item, rank: currentRank })
  })
  return ranked
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export function buildDrawLabel(
  state: RosterState,
  scope: DrawScope,
  selectedTeams: readonly TeamId[],
  count: number,
): string {
  if (!state.teamsEnabled || scope === 'all') {
    return `全員隨機抽 ${count} 人`
  }
  if (selectedTeams.length === 0) return '請先勾選組別'
  const teamLabels = selectedTeams.map((t) => TEAM_META[t].label).join('、')
  return `${teamLabels} 各抽 ${count} 人`
}

/** Random pick; with `order`, lower numbers go first and ties stay random. */
export function pickRandomMembers(
  pool: readonly RosterMember[],
  count: number,
  order?: Readonly<Record<string, number>>,
): RosterMember[] {
  const shuffled = shuffleArray(pool)
  if (order) shuffled.sort((a, b) => (order[a.id] ?? 0) - (order[b.id] ?? 0))
  return shuffled.slice(0, count)
}

export function runRosterDraw(
  state: RosterState,
  options: {
    scope: DrawScope
    selectedTeams: TeamId[]
    count: number
    onlyClaimed: boolean
    /** Member id -> priority, see pickRandomMembers */
    order?: Readonly<Record<string, number>>
  },
): DrawState {
  const effectiveScope: DrawScope = state.teamsEnabled ? options.scope : 'all'
  const safeCount = Math.max(1, Math.min(10, Math.floor(options.count) || 1))
  const poolBase = options.onlyClaimed
    ? state.members.filter((m) => Boolean(m.claimedByClientId))
    : state.members

  const winners: DrawWinner[] = []
  let poolNames: string[] = []

  if (effectiveScope === 'by_team') {
    const allowed = getActiveTeamIds(state.teamCount)
    const activeSelection = options.selectedTeams.filter((t) => allowed.includes(t))
    for (const teamId of activeSelection) {
      const teamPool = poolBase.filter((m) => m.teamId === teamId)
      poolNames.push(...teamPool.map((m) => m.name))
      for (const picked of pickRandomMembers(teamPool, safeCount, options.order)) {
        winners.push({
          memberId: picked.id,
          name: picked.name,
          teamId: picked.teamId,
        })
      }
    }
  } else {
    poolNames = poolBase.map((m) => m.name)
    for (const picked of pickRandomMembers(poolBase, safeCount, options.order)) {
      winners.push({
        memberId: picked.id,
        name: picked.name,
        teamId: picked.teamId,
      })
    }
  }

  return {
    phase: 'spinning',
    scope: effectiveScope,
    selectedTeams: options.selectedTeams,
    count: safeCount,
    onlyClaimed: options.onlyClaimed,
    runId: (state.draw?.runId ?? 0) + 1,
    poolNames: poolNames.length > 0 ? poolNames : ['？'],
    winners,
    label: buildDrawLabel(state, effectiveScope, options.selectedTeams, safeCount),
  }
}
