import {
  Flag,
  Mic,
  RotateCcw,
  Send,
  Shuffle,
  Sparkles,
  UserMinus,
  UserPlus,
  Vote,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActionButton } from '../../platform/ActionButton'
import { GamePageLayout } from '../../platform/GamePageLayout'
import { UNDERCOVER_GAME_ID } from '../../platform/games'
import { ProjectorControlCard } from '../../platform/ProjectorControlCard'
import type { RosterState } from '../../platform/roomRoster'
import type { RosterCommand } from '../../platform/roomSync'
import { SwitchTrack } from '../../platform/SwitchTrack'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
  type SyncChannel,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { useProjectorWindow } from '../../platform/useProjectorWindow'
import { useSpaceShortcut } from '../../platform/useSpaceShortcut'
import {
  getUcHostBridge,
  hasUcPlayed,
  markUcPlayed,
  subscribeUcAction,
  subscribeUcRoster,
  subscribeUcSyncRequest,
} from './bridge'
import { RepresentativeCard } from './components/RepresentativeCard'
import { UndercoverStage } from './components/UndercoverStage'
import {
  ackWord,
  castVote,
  createLobbyState,
  dealGame,
  eliminateManually,
  finishGame,
  getDealBlocker,
  judgeWhiteboardGuess,
  reshuffleSpeakingOrder,
  restorePlayer,
  ROLE_LABEL,
  settleVotes,
  startDescribing,
  startVoting,
  submitWhiteboardGuess,
  suggestRoleConfig,
  toAssignments,
  toPublicState,
  UNDERCOVER_COUNT_OPTIONS,
  WIN_POINTS,
} from './engine'
import {
  buildRepGroups,
  getDrawBlocker,
  getDrawOrder,
  getLineupBlocker,
  getRepCountOptions,
  getRepTeams,
  type Lineup,
  MAX_REPRESENTATIVES,
  refillLineup,
} from './representatives'
import type {
  UcCandidate,
  UcEntryMode,
  UcGameState,
  UcRoleConfig,
  UcWordPair,
  UndercoverProjectorState,
} from './types'
import { CollapsibleCard } from '../../platform/CollapsibleCard'
import { ModeToggleBar, PillGroup } from '../../platform/ModeToggleBar'
import { pickWordPair } from './wordBank'

export interface UndercoverAppProps {
  channelName?: string
}

const CARD_CLASS = 'flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm'
const CARD_STYLE = {
  backgroundColor: PAPER_THEME.canvasBackground,
  borderColor: PAPER_THEME.frameInnerGold,
}

function toCandidates(roster: RosterState | null): UcCandidate[] {
  if (!roster) return []
  return roster.members.flatMap((m) =>
    m.claimedByClientId
      ? [{ id: m.id, clientId: m.claimedByClientId, name: m.name, teamId: m.teamId }]
      : [],
  )
}

function getLineupTotal(lineup: Lineup | null): number {
  return lineup ? lineup.count * Math.max(1, lineup.teams.length) : 0
}

function ToggleRow({
  label,
  checked,
  disabled = false,
  onChange,
}: {
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <label
      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm tracking-wider ${
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
      }`}
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        borderColor: PAPER_THEME.frameInnerGold,
      }}
    >
      <span>{label}</span>
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <SwitchTrack checked={checked} />
    </label>
  )
}

export function UndercoverApp({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
}: UndercoverAppProps) {
  const [roster, setRoster] = useState<RosterState | null>(
    () => getUcHostBridge()?.getRoster() ?? null,
  )
  const candidates = useMemo(() => toCandidates(roster), [roster])

  const [entryMode, setEntryMode] = useState<UcEntryMode>('all')
  const isRepMode = entryMode === 'representatives'
  /** Phones, not names: whoever claims the same name next has not signed up */
  const [signupClientIds, setSignupClientIds] = useState<string[]>([])
  const signupIds = useMemo(
    () =>
      (roster?.members ?? [])
        .filter(
          (m) =>
            m.claimedByClientId &&
            signupClientIds.includes(m.claimedByClientId) &&
            (!roster?.teamsEnabled || m.teamId),
        )
        .map((m) => m.id),
    [roster, signupClientIds],
  )
  const [lineup, setLineup] = useState<Lineup | null>(null)
  /** Removed by the host this game, so 補抽 does not bring them back */
  const [excludedIds, setExcludedIds] = useState<string[]>([])
  const [manualRepCount, setManualRepCount] = useState<number | null>(null)
  const resetReps = useCallback(() => {
    setSignupClientIds([])
    setLineup(null)
    setExcludedIds([])
  }, [])

  const repCountOptions = roster ? getRepCountOptions(roster) : []
  const nextRepCount =
    manualRepCount !== null && repCountOptions.includes(manualRepCount)
      ? manualRepCount
      : roster?.teamsEnabled
        ? 2
        : 6
  /** What a fresh draw would use; `lineup` keeps the values of the last one */
  const emptyLineup: Lineup | null = roster
    ? { teams: getRepTeams(roster), count: nextRepCount, members: [] }
    : null
  const shownLineup = lineup ?? emptyLineup
  const repGroups = roster && shownLineup ? buildRepGroups(roster, shownLineup) : []
  const picked = repGroups.flatMap((g) => g.picked)
  const drawBlocker =
    roster && emptyLineup
      ? getDrawBlocker(buildRepGroups(roster, emptyLineup), nextRepCount)
      : null
  const participants = isRepMode
    ? picked.flatMap((m) => candidates.find((c) => c.id === m.id) ?? [])
    : candidates
  const plannedCount = isRepMode ? getLineupTotal(shownLineup) : candidates.length

  const [manualConfig, setManualConfig] = useState<UcRoleConfig | null>(null)
  const roleConfig = manualConfig ?? suggestRoleConfig(plannedCount)
  const [revealRoleOnOut, setRevealRoleOnOut] = useState(true)
  const [hostPlaying, setHostPlaying] = useState(true)

  const [game, setGame] = useState<UcGameState>(() => createLobbyState(true))
  const gameRef = useRef(game)
  /** Whether the dealt game is a 代表戰; the mode is locked until 新局 */
  const isScoredRef = useRef(false)
  const commit = useCallback((update: (prev: UcGameState) => UcGameState) => {
    const prev = gameRef.current
    const next = update(prev)
    if (next === prev) return
    gameRef.current = next
    // Every way to win passes here exactly once; 結束揭曉 has no winner and scores nothing
    const { winner } = next
    if (isScoredRef.current && winner && prev.phase !== 'finished' && next.phase === 'finished') {
      getUcHostBridge()?.applyRosterCommands(
        next.players
          .filter((p) => p.role === winner)
          .map((p) => ({
            action: 'adjust_member_score',
            memberId: p.id,
            delta: WIN_POINTS[winner],
          })),
      )
    }
    setGame(next)
  }, [])

  const [customOpen, setCustomOpen] = useState(false)
  const [customCivilian, setCustomCivilian] = useState('')
  const [customUndercover, setCustomUndercover] = useState('')
  const [customWords, setCustomWords] = useState<UcWordPair | null>(null)
  const [godViewOpen, setGodViewOpen] = useState(false)

  const [isProjecting, setIsProjecting] = useState(false)
  const isProjectingRef = useRef(isProjecting)
  const syncChannelRef = useRef<SyncChannel<UndercoverProjectorState> | null>(null)
  const { windowNotice, openProjector } = useProjectorWindow(UNDERCOVER_GAME_ID)
  const { isFullscreen, toggleFullscreen } = useFullscreen(false)

  const publicState = useMemo<UndercoverProjectorState>(() => {
    const base = toPublicState(game)
    if (!isRepMode) return base
    const chosen =
      roster && lineup ? buildRepGroups(roster, lineup).flatMap((g) => g.picked) : []
    return {
      ...base,
      entry: {
        signupIds,
        lineup: chosen.map((m) => ({
          id: m.id,
          name: m.name,
          teamId: m.teamId,
          alive: true,
          role: null,
        })),
      },
    }
  }, [game, isRepMode, lineup, roster, signupIds])
  const publicStateRef = useRef(publicState)

  useEffect(
    () =>
      subscribeUcRoster((next) => {
        setRoster(next)
        if (next) {
          setSignupClientIds((prev) =>
            prev.filter((id) => next.members.some((m) => m.claimedByClientId === id)),
          )
        } else {
          resetReps()
          // Same preset names get the same ids in the next room: the old game must not score there
          isScoredRef.current = false
        }
      }),
    [resetReps],
  )

  // Mirror public state to projectors / phones while 同步投影 is ON (ADR 0003)
  useEffect(() => {
    publicStateRef.current = publicState
    if (isProjectingRef.current) {
      syncChannelRef.current?.postMessage({
        type: 'SYNC_STATE',
        gameId: UNDERCOVER_GAME_ID,
        state: publicState,
      })
    }
  }, [publicState])

  useEffect(() => {
    const channel = createSyncChannel<UndercoverProjectorState>(channelName)
    syncChannelRef.current = channel
    const unsubscribe = channel.subscribe((message) => {
      if (message.type !== 'PROJECTOR_READY' || message.gameId !== UNDERCOVER_GAME_ID) return
      channel.postMessage(
        isProjectingRef.current
          ? { type: 'SYNC_STATE', gameId: UNDERCOVER_GAME_ID, state: publicStateRef.current }
          : { type: 'SET_STANDBY', gameId: UNDERCOVER_GAME_ID },
      )
    })
    return () => {
      unsubscribe()
      channel.close()
      if (syncChannelRef.current === channel) syncChannelRef.current = null
    }
  }, [channelName])

  const setProjecting = useCallback((next: boolean) => {
    isProjectingRef.current = next
    setIsProjecting(next)
    syncChannelRef.current?.postMessage(
      next
        ? { type: 'SYNC_STATE', gameId: UNDERCOVER_GAME_ID, state: publicStateRef.current }
        : { type: 'SET_STANDBY', gameId: UNDERCOVER_GAME_ID },
    )
  }, [])

  // Phones only see the public phase while 同步投影 is ON, so re-enable it whenever
  // a phase needs phone input (host may still switch it off afterwards).
  useEffect(() => {
    if (
      ((game.phase === 'lobby' && isRepMode) ||
        game.phase === 'dealing' || game.phase === 'voting' || game.phase === 'whiteboard_guess') &&
      !isProjectingRef.current
    ) {
      setProjecting(true)
    }
  }, [game.phase, isRepMode, setProjecting])

  // Private words: send on every new deal, and again whenever a phone (re)joins
  const sendDealSync = useCallback(() => {
    const current = gameRef.current
    if (current.dealId === 0 || current.phase === 'lobby') return
    getUcHostBridge()?.sendDealSync(current.dealId, toAssignments(current))
  }, [])

  useEffect(() => {
    sendDealSync()
  }, [game.dealId, sendDealSync])

  useEffect(() => subscribeUcSyncRequest(sendDealSync), [sendDealSync])

  // Authoritative handling of phone actions
  useEffect(
    () =>
      subscribeUcAction((action) => {
        const current = gameRef.current
        const playerId =
          current.players.find((p) => p.clientId === action.clientId)?.id ??
          getUcHostBridge()
            ?.getRoster()
            ?.members.find((m) => m.claimedByClientId === action.clientId)?.id
        if (!playerId) return
        if (action.type === 'signup') {
          if (!isRepMode || current.phase !== 'lobby') return
          setSignupClientIds((prev) => [
            ...prev.filter((id) => id !== action.clientId),
            ...(action.joined ? [action.clientId] : []),
          ])
        } else if (action.type === 'ack') {
          commit((s) => ackWord(s, playerId))
        } else if (action.type === 'vote') {
          if (action.voteRound !== current.voteRound) return
          commit((s) => castVote(s, playerId, action.targetId).state)
        } else {
          commit((s) => submitWhiteboardGuess(s, playerId, action.guess))
        }
      }),
    [commit, isRepMode],
  )

  const repBlocker = !isRepMode
    ? null
    : lineup
      ? getLineupBlocker(repGroups, lineup.count)
      : (drawBlocker ?? '請先抽出代表')
  const dealBlocker = roster
    ? (repBlocker ?? getDealBlocker(participants.length, roleConfig))
    : '請先開啟「裝置互動」房間，讓玩家用手機加入'

  const isDrawShown = Boolean(roster?.draw && roster.draw.phase !== 'idle')
  /** The draw animation and the podium cover the phone panel, so steps that need phones close them. */
  const closeOverlays = () => {
    const commands: RosterCommand[] = []
    if (isDrawShown) commands.push({ action: 'close_draw' })
    if (roster?.showPodium) commands.push({ action: 'set_show_podium', showPodium: false })
    getUcHostBridge()?.applyRosterCommands(commands)
  }

  const handleDrawReps = () => {
    const bridge = getUcHostBridge()
    if (!roster || !emptyLineup || drawBlocker || !bridge) return
    const command: RosterCommand = {
      action: 'run_draw',
      scope: roster.teamsEnabled ? 'by_team' : 'all',
      selectedTeams: emptyLineup.teams,
      count: emptyLineup.count,
      onlyClaimed: true,
      order: getDrawOrder(roster, signupIds, hasUcPlayed),
    }
    bridge.applyRosterCommands([command])
    // Copy the result: a later draw from 主控台 must not replace the lineup
    const winners = bridge.getRoster()?.draw?.winners ?? []
    setLineup({
      ...emptyLineup,
      members: winners.flatMap((w) => roster.members.find((m) => m.id === w.memberId) ?? []),
    })
    setExcludedIds([])
  }

  const handleRefillReps = () => {
    if (!roster || !lineup) return
    closeOverlays()
    const order = getDrawOrder(roster, signupIds, hasUcPlayed)
    setLineup({
      ...lineup,
      members: refillLineup(repGroups, lineup.count, excludedIds, order),
    })
  }

  const handleAddRep = (memberId: string) => {
    const member = roster?.members.find((m) => m.id === memberId)
    if (!shownLineup || !member) return
    closeOverlays()
    setLineup({ ...shownLineup, members: [...picked, member] })
    setExcludedIds((prev) => prev.filter((id) => id !== memberId))
  }

  const handleRemoveRep = (memberId: string) => {
    if (!lineup) return
    closeOverlays()
    setLineup({ ...lineup, members: picked.filter((m) => m.id !== memberId) })
    setExcludedIds((prev) => [...prev, memberId])
  }

  const handleChangeEntryMode = (next: UcEntryMode) => {
    if (next === entryMode) return
    closeOverlays()
    resetReps()
    setEntryMode(next)
  }

  const handleDeal = () => {
    if (dealBlocker) return
    const words = (!hostPlaying && customWords) || pickWordPair(gameRef.current.words)
    closeOverlays()
    markUcPlayed(participants)
    isScoredRef.current = isRepMode
    commit((s) => dealGame({ ...s, revealRoleOnOut }, participants, words, roleConfig))
    setCustomWords(null)
  }

  // Keep dealId / voteRound monotonic (stale phone messages are dropped) and last words (avoid repeats)
  const handleNewGame = () => {
    closeOverlays()
    resetReps()
    commit((s) => ({
      ...createLobbyState(revealRoleOnOut),
      dealId: s.dealId,
      voteRound: s.voteRound,
      words: s.words,
    }))
  }

  const handleForceReveal = () => commit((s) => finishGame(s, null))

  const phase = game.phase
  const primaryAction: (() => void) | null =
    phase === 'lobby'
      ? dealBlocker
        ? null
        : handleDeal
      : phase === 'dealing'
        ? () => commit((s) => startDescribing(s))
        : phase === 'describing'
          ? () => commit(startVoting)
          : phase === 'voting'
            ? () => commit((s) => settleVotes(s))
            : phase === 'finished'
              ? handleNewGame
              : null

  // ADR 0001: Space runs the current primary action
  useSpaceShortcut(() => primaryAction?.())

  const handleToggleRevealRole = (next: boolean) => {
    setRevealRoleOnOut(next)
    commit((s) => ({ ...s, revealRoleOnOut: next }))
  }

  const handleApplyCustom = (event: React.FormEvent) => {
    event.preventDefault()
    const civilian = customCivilian.trim()
    const undercover = customUndercover.trim()
    if (!civilian || !undercover || civilian === undercover) return
    setCustomWords({ civilian, undercover })
    setCustomCivilian('')
    setCustomUndercover('')
  }

  const aliveCount = game.players.filter((p) => p.alive).length
  const lobbySubtitle = roster
    ? `${isRepMode ? `已報名 ${publicState.entry?.signupIds.length ?? 0}` : `已加入 ${candidates.length}`} 人 · 臥底 ${roleConfig.undercoverCount}${
        roleConfig.whiteboardCount ? ' · 白板 1' : ''
      }`
    : '請先開啟裝置互動房間'
  const configLocked = phase !== 'lobby'
  const canEditPlayers = phase === 'describing' || phase === 'voting'

  return (
    <GamePageLayout title="誰是臥底" subtitle="拿到不同詞的臥底就在你身邊，描述、推理、投票揪出他">
      {/* Layer 3: Stage */}
      <UndercoverStage state={publicState} variant="host" lobbySubtitle={lobbySubtitle} />

      {/* Layer 4: Primary actions (ADR 0001) */}
      <div className="flex w-full flex-col items-center gap-2">
        <div className="flex w-full flex-wrap items-center justify-center gap-2">
          {phase === 'lobby' && (
            <ActionButton
              variant="primary"
              className="min-w-[136px]"
              disabled={Boolean(dealBlocker)}
              onClick={handleDeal}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              開始發詞
            </ActionButton>
          )}
          {phase === 'dealing' && (
            <ActionButton
              variant="primary"
              className="min-w-[136px]"
              onClick={() => commit((s) => startDescribing(s))}
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              進入描述階段
            </ActionButton>
          )}
          {phase === 'describing' && (
            <>
              <ActionButton
                variant="primary"
                className="min-w-[136px]"
                onClick={() => commit(startVoting)}
              >
                <Vote className="h-4 w-4" aria-hidden="true" />
                開始投票
              </ActionButton>
              <ActionButton
                className="min-w-[136px]"
                onClick={() => commit((s) => reshuffleSpeakingOrder(s))}
              >
                <Shuffle className="h-4 w-4" aria-hidden="true" />
                重新洗牌順序
              </ActionButton>
            </>
          )}
          {phase === 'voting' && (
            <ActionButton
              variant="primary"
              className="min-w-[136px]"
              onClick={() => commit((s) => settleVotes(s))}
            >
              <Vote className="h-4 w-4" aria-hidden="true" />
              結算投票
            </ActionButton>
          )}
          {phase === 'whiteboard_guess' && (
            <>
              <ActionButton
                variant="primary"
                className="min-w-[136px]"
                onClick={() => commit((s) => judgeWhiteboardGuess(s, true))}
                style={{ backgroundColor: '#2F855A', borderColor: '#2F855A' }}
              >
                判定猜中
              </ActionButton>
              <ActionButton
                className="min-w-[136px]"
                onClick={() => commit((s) => judgeWhiteboardGuess(s, false))}
              >
                判定猜錯
              </ActionButton>
            </>
          )}
          {phase !== 'lobby' && phase !== 'finished' && (
            <ActionButton
              className="min-w-[136px]"
              onClick={handleForceReveal}
              style={{ backgroundColor: '#FAF3E6', borderColor: '#B7791F', color: '#8C5B12' }}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              結束揭曉
            </ActionButton>
          )}
          {phase === 'finished' && (
            <ActionButton
              variant="primary"
              className="min-w-[136px]"
              onClick={handleNewGame}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              新局
            </ActionButton>
          )}
        </div>
        {phase === 'lobby' && dealBlocker && (
          <p role="note" className="text-center text-xs" style={{ color: '#C53030' }}>
            {dealBlocker}
          </p>
        )}
      </div>

      {/* Layer 5: Projector control (ADR 0003) */}
      <ProjectorControlCard
        isProjecting={isProjecting}
        onToggleProjecting={() => setProjecting(!isProjectingRef.current)}
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => void toggleFullscreen()}
        onOpenProjector={() => void openProjector()}
        windowNotice={windowNotice}
      />

      {/* Layer 5: Who plays */}
      <section aria-label="出場方式" className={CARD_CLASS} style={CARD_STYLE}>
        <ModeToggleBar
          label="出場方式"
          value={entryMode}
          disabled={configLocked}
          onChange={handleChangeEntryMode}
          options={[
            { value: 'all', label: '全員上場' },
            { value: 'representatives', label: '抽代表' },
          ]}
        />
        <p className="text-xs" style={{ color: PAPER_THEME.inkMuted }}>
          {isRepMode
            ? '玩家用手機報名，抽出代表上場，其他人觀戰。勝方加分：平民每人 +1，臥底或白板 +3。'
            : '所有已加入的玩家一起玩，不計分。'}
        </p>
        {!isRepMode && phase === 'lobby' && candidates.length > MAX_REPRESENTATIVES && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs" style={{ color: PAPER_THEME.danger }}>
              目前 {candidates.length} 人，全員上場會玩很久，建議改抽代表
            </p>
            <ActionButton size="sm" onClick={() => handleChangeEntryMode('representatives')}>
              改抽代表
            </ActionButton>
          </div>
        )}
      </section>

      {isRepMode && phase === 'lobby' && roster && shownLineup && (
        <RepresentativeCard
          groups={repGroups}
          signupIds={signupIds}
          hasLineup={lineup !== null}
          count={shownLineup.count}
          countOptions={[...new Set([...repCountOptions, shownLineup.count])].sort((a, b) => a - b)}
          redrawCount={nextRepCount}
          canDraw={!drawBlocker}
          canRefill={repGroups.some(
            (g) =>
              g.picked.length < shownLineup.count &&
              g.pool.some((m) => !g.picked.includes(m) && !excludedIds.includes(m.id)),
          )}
          isDrawShown={isDrawShown}
          onCountChange={(count) => {
            if (count === shownLineup.count) return
            closeOverlays()
            setManualRepCount(count)
            setLineup(null)
            setExcludedIds([])
          }}
          onDraw={handleDrawReps}
          onRefill={handleRefillReps}
          onCloseDraw={closeOverlays}
          onAdd={handleAddRep}
          onRemove={handleRemoveRep}
        />
      )}

      {/* Layer 5: Role config & players */}
      <section aria-label="角色配置" className={CARD_CLASS} style={CARD_STYLE}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs tracking-wider" style={{ color: PAPER_THEME.inkMuted }}>
            臥底人數
          </span>
          <div className="inline-flex items-center gap-1">
            <PillGroup
              label="臥底人數"
              value={roleConfig.undercoverCount}
              disabled={configLocked}
              onChange={(undercoverCount) => setManualConfig({ ...roleConfig, undercoverCount })}
              options={UNDERCOVER_COUNT_OPTIONS.map((value) => ({ value, label: `${value} 人` }))}
            />
            {manualConfig && !configLocked && (
              <button
                type="button"
                onClick={() => setManualConfig(null)}
                className="cursor-pointer rounded-lg px-2 py-1 text-xs underline"
                style={{ color: PAPER_THEME.inkMuted }}
              >
                自動建議
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <ToggleRow
            label="加入白板"
            checked={roleConfig.whiteboardCount === 1}
            disabled={configLocked}
            onChange={(v) => setManualConfig({ ...roleConfig, whiteboardCount: v ? 1 : 0 })}
          />
          <ToggleRow
            label="公布淘汰者身分"
            checked={revealRoleOnOut}
            onChange={handleToggleRevealRole}
          />
          <ToggleRow
            label="允許主持人參戰（隱藏詞語）"
            checked={hostPlaying}
            onChange={setHostPlaying}
          />
        </div>

        <div className="flex flex-col gap-1.5 border-t border-black/10 pt-3">
          <span className="text-xs tracking-wider" style={{ color: PAPER_THEME.inkMuted }}>
            {phase === 'lobby'
              ? `已加入玩家（${candidates.length}）`
              : `本局玩家（存活 ${aliveCount} / ${game.players.length}）`}
          </span>
          <ul aria-label="玩家列表" className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {(phase === 'lobby' ? candidates.map((c) => ({ ...c, alive: true })) : game.players).map(
              (p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-sm"
                  style={{
                    backgroundColor: PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                  }}
                >
                  <span className={`min-w-0 truncate ${p.alive ? '' : 'line-through opacity-60'}`}>
                    {p.name}
                  </span>
                  {canEditPlayers && (
                    <button
                      type="button"
                      onClick={() =>
                        commit((s) => (p.alive ? eliminateManually(s, p.id) : restorePlayer(s, p.id)))
                      }
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-xs whitespace-nowrap"
                      style={{ borderColor: PAPER_THEME.frameInnerGold }}
                    >
                      {p.alive ? (
                        <>
                          <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                          手動淘汰
                        </>
                      ) : (
                        <>
                          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          復原
                        </>
                      )}
                    </button>
                  )}
                </li>
              ),
            )}
          </ul>
        </div>
      </section>

      {/* Layer 6: Collapsed host-only tools (ADR 0004) */}
      <CollapsibleCard
        title="自訂詞組"
        open={customOpen}
        onToggle={() => setCustomOpen((prev) => !prev)}
      >
        {hostPlaying ? (
          <p className="text-xs" style={{ color: PAPER_THEME.inkMuted }}>
            主持人參戰中，僅從內建題庫隨機抽詞。關閉「允許主持人參戰」即可自訂詞組。
          </p>
        ) : (
          <form onSubmit={handleApplyCustom} className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              {(
                [
                  ['平民詞', customCivilian, setCustomCivilian],
                  ['臥底詞', customUndercover, setCustomUndercover],
                ] as const
              ).map(([label, value, setter]) => (
                <input
                  key={label}
                  type="text"
                  aria-label={label}
                  placeholder={label}
                  maxLength={12}
                  value={value}
                  onChange={(e) => setter(e.target.value)}
                  className="min-w-0 flex-1 rounded-xl border bg-transparent px-3 py-1.5 text-center text-sm outline-none"
                  style={{ borderColor: PAPER_THEME.frameInnerGold }}
                />
              ))}
              <ActionButton
                variant="primary"
                size="sm"
                type="submit"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                下一局使用
              </ActionButton>
            </div>
            {customWords && (
              <p className="text-xs" style={{ color: PAPER_THEME.inkMuted }}>
                下一局將使用：{customWords.civilian} / {customWords.undercover}
              </p>
            )}
          </form>
          )}
      </CollapsibleCard>

      <CollapsibleCard
        title={`上帝視角（詞語與角色）${hostPlaying ? '・參戰中請勿展開' : ''}`}
        label="上帝視角"
        open={godViewOpen}
        onToggle={() => setGodViewOpen((prev) => !prev)}
      >
        <div className="flex flex-col gap-2 text-sm">
          {game.words && phase !== 'lobby' ? (
            <>
              <p>
                平民詞「<b>{game.words.civilian}</b>」· 臥底詞「<b>{game.words.undercover}</b>」
              </p>
              <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {game.players.map((p) => (
                  <li
                    key={p.id}
                    className={`flex items-center justify-between gap-1 rounded-lg border px-2 py-1 ${
                      p.alive ? '' : 'opacity-50'
                    }`}
                    style={{ borderColor: PAPER_THEME.frameInnerGold }}
                  >
                    <span className="truncate">{p.name}</span>
                    <span className="shrink-0 text-xs" style={{ color: PAPER_THEME.inkMuted }}>
                      {ROLE_LABEL[p.role]}
                    </span>
                  </li>
                ))}
              </ul>
              {game.whiteboardGuess !== null && (
                <p className="text-xs" style={{ color: PAPER_THEME.inkMuted }}>
                  <Flag className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                  白板猜：{game.whiteboardGuess}
                </p>
              )}
            </>
          ) : (
            <p className="text-xs" style={{ color: PAPER_THEME.inkMuted }}>
              尚未發詞
            </p>
          )}
        </div>
      </CollapsibleCard>
    </GamePageLayout>
  )
}
