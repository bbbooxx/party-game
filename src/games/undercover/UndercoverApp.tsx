import {
  ChevronDown,
  ChevronUp,
  Eye,
  Flag,
  Mic,
  RotateCcw,
  Shuffle,
  Sparkles,
  UserMinus,
  UserPlus,
  Vote,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GamePageLayout } from '../../platform/GamePageLayout'
import { UNDERCOVER_GAME_ID } from '../../platform/games'
import { ProjectorControlCard } from '../../platform/ProjectorControlCard'
import type { RosterState } from '../../platform/roomRoster'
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
  subscribeUcAction,
  subscribeUcRoster,
  subscribeUcSyncRequest,
} from './bridge'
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
} from './engine'
import type {
  UcCandidate,
  UcGameState,
  UcRoleConfig,
  UcWordPair,
  UndercoverProjectorState,
} from './types'
import { pickWordPair } from './wordBank'

export interface UndercoverAppProps {
  channelName?: string
}

const PRIMARY_BTN =
  'inline-flex min-w-[136px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium tracking-wider whitespace-nowrap text-white shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50'
const SECONDARY_BTN =
  'inline-flex min-w-[136px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50'
const CARD_CLASS = 'flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm'
const CARD_STYLE = {
  backgroundColor: PAPER_THEME.canvasBackground,
  borderColor: PAPER_THEME.frameInnerGold,
}
const SECONDARY_STYLE = {
  backgroundColor: PAPER_THEME.canvasBackground,
  borderColor: PAPER_THEME.frameInnerGold,
  color: PAPER_THEME.inkDefault,
}

function toCandidates(roster: RosterState | null): UcCandidate[] {
  if (!roster) return []
  return roster.members.flatMap((m) =>
    m.claimedByClientId
      ? [{ id: m.id, clientId: m.claimedByClientId, name: m.name, teamId: m.teamId }]
      : [],
  )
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

  const [manualConfig, setManualConfig] = useState<UcRoleConfig | null>(null)
  const roleConfig = manualConfig ?? suggestRoleConfig(candidates.length)
  const [revealRoleOnOut, setRevealRoleOnOut] = useState(true)
  const [hostPlaying, setHostPlaying] = useState(true)

  const [game, setGame] = useState<UcGameState>(() => createLobbyState(true))
  const gameRef = useRef(game)
  const commit = useCallback((update: (prev: UcGameState) => UcGameState) => {
    const next = update(gameRef.current)
    if (next === gameRef.current) return
    gameRef.current = next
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

  const publicState = useMemo(() => toPublicState(game), [game])
  const publicStateRef = useRef(publicState)

  useEffect(() => subscribeUcRoster(setRoster), [])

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
      (game.phase === 'dealing' || game.phase === 'voting' || game.phase === 'whiteboard_guess') &&
      !isProjectingRef.current
    ) {
      setProjecting(true)
    }
  }, [game.phase, setProjecting])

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
        if (action.type === 'ack') {
          commit((s) => ackWord(s, playerId))
        } else if (action.type === 'vote') {
          if (action.voteRound !== current.voteRound) return
          commit((s) => castVote(s, playerId, action.targetId).state)
        } else {
          commit((s) => submitWhiteboardGuess(s, playerId, action.guess))
        }
      }),
    [commit],
  )

  const dealBlocker = roster
    ? getDealBlocker(candidates.length, roleConfig)
    : '請先開啟「裝置互動」房間，讓玩家用手機加入'

  const handleDeal = () => {
    if (dealBlocker) return
    const words = (!hostPlaying && customWords) || pickWordPair(gameRef.current.words)
    commit((s) => dealGame({ ...s, revealRoleOnOut }, candidates, words, roleConfig))
    setCustomWords(null)
  }

  // Keep dealId / voteRound monotonic (stale phone messages are dropped) and last words (avoid repeats)
  const handleNewGame = () =>
    commit((s) => ({
      ...createLobbyState(revealRoleOnOut),
      dealId: s.dealId,
      voteRound: s.voteRound,
      words: s.words,
    }))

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
    ? `已加入 ${candidates.length} 人 · 臥底 ${roleConfig.undercoverCount}${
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
            <button
              type="button"
              disabled={Boolean(dealBlocker)}
              onClick={handleDeal}
              className={PRIMARY_BTN}
              style={{ backgroundColor: PAPER_THEME.frameOuter }}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              開始發詞
            </button>
          )}
          {phase === 'dealing' && (
            <button
              type="button"
              onClick={() => commit((s) => startDescribing(s))}
              className={PRIMARY_BTN}
              style={{ backgroundColor: PAPER_THEME.frameOuter }}
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              進入描述階段
            </button>
          )}
          {phase === 'describing' && (
            <>
              <button
                type="button"
                onClick={() => commit(startVoting)}
                className={PRIMARY_BTN}
                style={{ backgroundColor: PAPER_THEME.frameOuter }}
              >
                <Vote className="h-4 w-4" aria-hidden="true" />
                開始投票
              </button>
              <button
                type="button"
                onClick={() => commit((s) => reshuffleSpeakingOrder(s))}
                className={SECONDARY_BTN}
                style={SECONDARY_STYLE}
              >
                <Shuffle className="h-4 w-4" aria-hidden="true" />
                重新洗牌順序
              </button>
            </>
          )}
          {phase === 'voting' && (
            <button
              type="button"
              onClick={() => commit((s) => settleVotes(s))}
              className={PRIMARY_BTN}
              style={{ backgroundColor: PAPER_THEME.frameOuter }}
            >
              <Vote className="h-4 w-4" aria-hidden="true" />
              結算投票
            </button>
          )}
          {phase === 'whiteboard_guess' && (
            <>
              <button
                type="button"
                onClick={() => commit((s) => judgeWhiteboardGuess(s, true))}
                className={PRIMARY_BTN}
                style={{ backgroundColor: '#2F855A' }}
              >
                判定猜中
              </button>
              <button
                type="button"
                onClick={() => commit((s) => judgeWhiteboardGuess(s, false))}
                className={SECONDARY_BTN}
                style={SECONDARY_STYLE}
              >
                判定猜錯
              </button>
            </>
          )}
          {phase !== 'lobby' && phase !== 'finished' && (
            <button
              type="button"
              onClick={handleForceReveal}
              className={SECONDARY_BTN}
              style={{ backgroundColor: '#FAF3E6', borderColor: '#B7791F', color: '#8C5B12' }}
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              結束揭曉
            </button>
          )}
          {phase === 'finished' && (
            <button
              type="button"
              onClick={handleNewGame}
              className={PRIMARY_BTN}
              style={{ backgroundColor: PAPER_THEME.frameOuter }}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              新局
            </button>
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

      {/* Layer 5: Role config & players */}
      <section aria-label="角色配置" className={CARD_CLASS} style={CARD_STYLE}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm tracking-wider" style={{ color: PAPER_THEME.inkMuted }}>
            臥底人數
          </span>
          <div className="inline-flex items-center gap-1">
            {UNDERCOVER_COUNT_OPTIONS.map((n) => {
              const active = roleConfig.undercoverCount === n
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={active}
                  disabled={configLocked}
                  onClick={() => setManualConfig({ ...roleConfig, undercoverCount: n })}
                  className="cursor-pointer rounded-lg border px-3 py-1 text-sm tabular-nums whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-60"
                  style={{
                    backgroundColor: active ? PAPER_THEME.frameOuter : PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: active ? PAPER_THEME.canvasBackground : PAPER_THEME.inkDefault,
                  }}
                >
                  {n} 人
                </button>
              )
            })}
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
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 py-0.5 text-xs whitespace-nowrap"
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
      <section aria-label="自訂詞組" className="w-full rounded-2xl border p-4 shadow-sm" style={CARD_STYLE}>
        <button
          type="button"
          aria-expanded={customOpen}
          onClick={() => setCustomOpen((o) => !o)}
          className="flex w-full cursor-pointer items-center justify-between text-xs tracking-wider"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          <span>自訂詞組</span>
          {customOpen ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
        {customOpen &&
          (hostPlaying ? (
            <p className="mt-3 text-xs" style={{ color: PAPER_THEME.inkMuted }}>
              主持人參戰中，僅從內建題庫隨機抽詞。關閉「允許主持人參戰」即可自訂詞組。
            </p>
          ) : (
            <form onSubmit={handleApplyCustom} className="mt-3 flex flex-col gap-2">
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
                <button
                  type="submit"
                  className="shrink-0 cursor-pointer rounded-xl px-4 py-1.5 text-xs font-medium tracking-wider text-white transition hover:opacity-90"
                  style={{ backgroundColor: PAPER_THEME.frameOuter }}
                >
                  下一局使用
                </button>
              </div>
              {customWords && (
                <p className="text-xs" style={{ color: PAPER_THEME.inkMuted }}>
                  下一局將使用：{customWords.civilian} / {customWords.undercover}
                </p>
              )}
            </form>
          ))}
      </section>

      <section
        aria-label="上帝視角"
        className="w-full rounded-2xl border p-4 shadow-sm"
        style={CARD_STYLE}
      >
        <button
          type="button"
          aria-expanded={godViewOpen}
          onClick={() => setGodViewOpen((o) => !o)}
          className="flex w-full cursor-pointer items-center justify-between text-xs tracking-wider"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          <span>上帝視角（詞語與角色）{hostPlaying ? '・參戰中請勿展開' : ''}</span>
          {godViewOpen ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
        {godViewOpen && (
          <div className="mt-3 flex flex-col gap-2 text-sm">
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
        )}
      </section>
    </GamePageLayout>
  )
}
