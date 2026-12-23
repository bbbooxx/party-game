import { Dices, Layers, Plus, Shuffle, Spade, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActionButton } from '../../platform/ActionButton'
import { CollapsibleCard } from '../../platform/CollapsibleCard'
import { GamePageLayout } from '../../platform/GamePageLayout'
import { CARD_DEALER_GAME_ID } from '../../platform/games'
import {
  closeRoomOverlays,
  getHostRoom,
  subscribeHostRoster,
  subscribeRoomSyncRequest,
} from '../../platform/hostRoom'
import { ModeToggleBar } from '../../platform/ModeToggleBar'
import { ProjectorControlCard } from '../../platform/ProjectorControlCard'
import type { RosterState } from '../../platform/roomRoster'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
  type SyncChannel,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { ToggleRow } from '../../platform/ToggleRow'
import { useFullscreen } from '../../platform/useFullscreen'
import { useProjectorWindow } from '../../platform/useProjectorWindow'
import { useSpaceShortcut } from '../../platform/useSpaceShortcut'
import { CardDealerStage } from './components/CardDealerStage'
import { PlayingCard } from './components/PlayingCard'
import {
  assignRemainingPiles,
  canDealIn,
  canFlipCommunity,
  canGiveCard,
  createLobbyState,
  deal,
  dealIn,
  DECK_OPTIONS,
  DEFAULT_CARD_CONFIG,
  DOUBLE_CLICK_MS,
  DRAW_LIMIT_OPTIONS,
  drawCard,
  flipCommunity,
  getDealBlocker,
  giveCardByHost,
  HAND_SIZE_OPTIONS,
  MAX_HAND_SIZE,
  hasHiddenCards,
  pickPile,
  revealAll,
  revealCards,
  STANDBY_STATE,
  syncPlayers,
  toHands,
  toPublicState,
} from './engine'
import { cardPhone } from './phone'
import type { CardCandidate, CardConfig, CardGameState, CardProjectorState } from './types'

const CARD_CLASS = 'flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm'
/** One bordered box per player, so each button clearly belongs to the name beside it */
const PLAYER_TILE_CLASS =
  'flex min-h-12 items-center gap-2 rounded-xl border py-1.5 pl-3 pr-1.5 text-sm'
const PLAYER_TILE_STYLE = {
  backgroundColor: PAPER_THEME.pageBackground,
  borderColor: PAPER_THEME.frameInnerGold,
}
const CARD_STYLE = {
  backgroundColor: PAPER_THEME.canvasBackground,
  borderColor: PAPER_THEME.frameInnerGold,
}

function toCandidates(roster: RosterState | null): CardCandidate[] {
  return (roster?.members ?? []).flatMap((m) =>
    m.claimedByClientId
      ? [{ id: m.id, clientId: m.claimedByClientId, name: m.name, teamId: m.teamId }]
      : [],
  )
}

export function CardDealerApp({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
}: {
  channelName?: string
}) {
  const [roster, setRoster] = useState<RosterState | null>(
    () => getHostRoom()?.getRoster() ?? null,
  )
  const hasRoomRef = useRef(roster !== null)
  const candidates = useMemo(() => toCandidates(roster), [roster])
  /** Members sitting this game out */
  const [excludedIds, setExcludedIds] = useState<string[]>([])
  const participants = candidates.filter((c) => !excludedIds.includes(c.id))

  const [config, setConfig] = useState<CardConfig>(DEFAULT_CARD_CONFIG)
  const [chosenDrawLimit, setDrawLimit] = useState<number>(0)
  const maxDraws = MAX_HAND_SIZE - config.handSize
  const drawLimit = Math.min(chosenDrawLimit, maxDraws)
  const [canPeek, setCanPeek] = useState(true)
  const [godViewOpen, setGodViewOpen] = useState(false)

  const [game, setGame] = useState<CardGameState>(createLobbyState)
  const gameRef = useRef(game)
  /** Actions reduce over the ref, so two phones acting in the same tick cannot both win. */
  const lockRef = useRef({ at: 0, key: '' })
  const commit = useCallback((update: (prev: CardGameState) => CardGameState) => {
    const next = update(gameRef.current)
    if (next === gameRef.current) return
    if (next.phase !== gameRef.current.phase) lockRef.current = { at: Date.now(), key: '' }
    gameRef.current = next
    setGame(next)
  }, [])
  const backToLobby = useCallback(
    () => commit((s) => (s.phase === 'lobby' ? s : createLobbyState(s.dealId))),
    [commit],
  )

  const [isProjecting, setIsProjecting] = useState(true)
  const syncChannelRef = useRef<SyncChannel<CardProjectorState> | null>(null)
  const { windowNotice, openProjector } = useProjectorWindow(CARD_DEALER_GAME_ID)
  const { isFullscreen, toggleFullscreen } = useFullscreen(false)

  const publicState = useMemo(
    () => toPublicState(game, drawLimit, canPeek),
    [game, drawLimit, canPeek],
  )
  const audienceState = isProjecting ? publicState : STANDBY_STATE
  const projectedRef = useRef<CardProjectorState>(STANDBY_STATE)
  const lastProjectingRef = useRef(isProjecting)

  // The only sender. Standby goes out as a state (not SET_STANDBY) so phones drop their panel too.
  useEffect(() => {
    // Nothing new while still in standby: posting on load would take over the audience (ADR 0003).
    // Flipping 同步投影 always posts: a projector may still show cards from before a reload.
    const isToggled = lastProjectingRef.current !== isProjecting
    lastProjectingRef.current = isProjecting
    if (!isToggled && projectedRef.current.phase === 'lobby' && audienceState.phase === 'lobby') return
    projectedRef.current = audienceState
    syncChannelRef.current?.postMessage({
      type: 'SYNC_STATE',
      gameId: CARD_DEALER_GAME_ID,
      state: audienceState,
    })
  }, [audienceState, isProjecting])

  useEffect(() => {
    const channel = createSyncChannel<CardProjectorState>(channelName)
    syncChannelRef.current = channel
    const unsubscribe = channel.subscribe((message) => {
      if (message.type !== 'PROJECTOR_READY' || message.gameId !== CARD_DEALER_GAME_ID) return
      channel.postMessage({
        type: 'SYNC_STATE',
        gameId: CARD_DEALER_GAME_ID,
        state: projectedRef.current,
      })
    })
    return () => {
      unsubscribe()
      channel.close()
      if (syncChannelRef.current === channel) syncChannelRef.current = null
    }
  }, [channelName])

  useEffect(
    () =>
      subscribeHostRoster((next) => {
        const isSameRoom = next !== null && hasRoomRef.current
        hasRoomRef.current = next !== null
        setRoster(next)
        const present = toCandidates(next)
        setExcludedIds((prev) => prev.filter((id) => present.some((c) => c.id === id)))
        if (isSameRoom) commit((s) => syncPlayers(s, present))
        else backToLobby()
      }),
    [backToLobby, commit],
  )

  // Hands go out whenever they change, and again when a phone (re)joins
  const { dealId, players } = game
  const sendHands = useCallback(() => {
    if (players.length === 0) return
    const hands = toHands(players, canPeek)
    cardPhone.sendPrivate(
      players.map((p) => ({ memberIds: [p.id], content: { dealId, cards: hands[p.id] } })),
    )
  }, [canPeek, dealId, players])
  useEffect(() => {
    sendHands()
    return subscribeRoomSyncRequest(sendHands)
  }, [sendHands])

  useEffect(
    () =>
      cardPhone.subscribeActions(({ member, clientId, action }) => {
        commit((s) => {
          const player = s.players.find((p) => p.id === member.id && p.clientId === clientId)
          if (!player || action.dealId !== s.dealId) return s
          if (action.type === 'pick') return pickPile(s, player.id, action.pile)
          if (action.type === 'draw') return drawCard(s, player.id, action.have, drawLimit)
          return revealCards(s, player.id, action.cardIds)
        })
      }),
    [commit, drawLimit],
  )

  /**
   * Swallows the second click of a double click, because dealt or revealed cards cannot be taken
   * back. A key only blocks the same action again (other players can get cards right away). ''
   * blocks every button, for actions that move other buttons under the pointer.
   */
  const guard = (action: () => void, key?: string) => {
    const { at, key: locked } = lockRef.current
    if (Date.now() - at < DOUBLE_CLICK_MS && (locked === '' || locked === key)) return
    // Set first: a phase change inside the action widens the lock to every button
    if (key !== undefined) lockRef.current = { at: Date.now(), key }
    action()
  }

  const { phase } = game
  const isLobby = phase === 'lobby'
  const dealBlocker = getDealBlocker(participants.length, config)
  const canStartWithCommunity = isLobby && participants.length === 0
  const canFlip = canStartWithCommunity || canFlipCommunity(game)

  /** A fresh id even after leaving this page, so a phone never shows an old hand */
  const start = (who: readonly CardCandidate[]) =>
    commit((s) => deal(who, config, Math.max(Date.now(), s.dealId + 1)))

  const handleDeal = () => {
    if (!isLobby || dealBlocker) return
    closeRoomOverlays()
    setIsProjecting(true) // phones only get their cards while 同步投影 is on
    start(participants)
  }

  const handleFlip = () => {
    if (canStartWithCommunity) start([])
    commit(flipCommunity)
  }

  // Space never reveals hands, reshuffles or hands out piles: those cannot be undone
  useSpaceShortcut(() => (canFlip ? guard(handleFlip, 'flip') : guard(handleDeal)))

  const updateConfig = (patch: Partial<CardConfig>) => setConfig((prev) => ({ ...prev, ...patch }))
  const waiting = candidates.filter((c) => !players.some((p) => p.id === c.id))

  return (
    <GamePageLayout title="發牌員" subtitle="幫你洗牌、發牌、攤牌，玩什麼由現場決定">
      <CardDealerStage state={publicState} variant="host" />

      <div className="flex w-full flex-col items-center gap-2">
        <div className="flex w-full flex-wrap items-center justify-center gap-2">
          {isLobby && (
            <ActionButton
              variant={canStartWithCommunity ? 'secondary' : 'primary'}
              className="min-w-[136px]"
              disabled={dealBlocker !== null}
              onClick={() => guard(handleDeal)}
            >
              <Spade className="h-4 w-4" aria-hidden="true" />
              發牌
            </ActionButton>
          )}
          {phase === 'picking' && (
            <ActionButton
              variant="primary"
              className="min-w-[136px]"
              onClick={() => guard(() => commit((s) => assignRemainingPiles(s)))}
            >
              <Dices className="h-4 w-4" aria-hidden="true" />
              剩下的自動分配
            </ActionButton>
          )}
          {(canStartWithCommunity || phase === 'playing') && (
            <ActionButton
              variant={canFlip ? 'primary' : 'secondary'}
              className="min-w-[136px]"
              disabled={!canFlip}
              onClick={() => guard(handleFlip, 'flip')}
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              翻一張公牌
            </ActionButton>
          )}
          {phase === 'playing' && (
            <>
              {players.length > 0 && (
                <ActionButton
                  className="min-w-[136px]"
                  disabled={!hasHiddenCards(game)}
                  onClick={() => guard(() => commit(revealAll))}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  全部攤牌
                </ActionButton>
              )}
              <ActionButton
                variant={canFlip ? 'secondary' : 'primary'}
                className="min-w-[136px]"
                onClick={() => guard(backToLobby)}
              >
                <Shuffle className="h-4 w-4" aria-hidden="true" />
                重新洗牌
              </ActionButton>
            </>
          )}
        </div>
        {isLobby && dealBlocker && (
          <p
            role="note"
            className="text-center text-xs"
            style={{ color: roster ? PAPER_THEME.danger : PAPER_THEME.inkMuted }}
          >
            {roster ? dealBlocker : '發手牌要先開啟「裝置互動」房間；只翻公牌可以直接開始'}
          </p>
        )}
      </div>

      <ProjectorControlCard
        isProjecting={isProjecting}
        onToggleProjecting={() => setIsProjecting((prev) => !prev)}
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => void toggleFullscreen()}
        onOpenProjector={() => void openProjector()}
        windowNotice={windowNotice}
      />

      <section aria-label="發牌設定" className={CARD_CLASS} style={CARD_STYLE}>
        <ModeToggleBar
          label="發牌方式"
          value={config.mode}
          disabled={!isLobby}
          onChange={(mode) => updateConfig({ mode })}
          options={[
            { value: 'direct', label: '直接發' },
            { value: 'pick', label: '自己選牌' },
          ]}
        />
        <ModeToggleBar
          label="每人張數"
          value={config.handSize}
          disabled={!isLobby}
          onChange={(handSize) => updateConfig({ handSize })}
          options={HAND_SIZE_OPTIONS.map((value) => ({ value, label: `${value} 張` }))}
        />
        <ModeToggleBar
          label="牌組"
          value={config.decks}
          disabled={!isLobby}
          onChange={(decks) => updateConfig({ decks })}
          options={DECK_OPTIONS.map((value) => ({ value, label: `${value} 副` }))}
        />
        <ModeToggleBar
          label="最多補幾張"
          value={drawLimit}
          disabled={!isLobby}
          onChange={setDrawLimit}
          options={DRAW_LIMIT_OPTIONS.filter((value) => value <= maxDraws).map((value) => ({
            value,
            label: value === 0 ? '不開放' : `${value} 張`,
          }))}
        />
        <div
          className="grid grid-cols-1 gap-2.5 border-t pt-3 sm:grid-cols-2"
          style={{ borderColor: PAPER_THEME.frameInnerGold }}
        >
          <ToggleRow
            label="包含鬼牌"
            checked={config.jokers}
            disabled={!isLobby}
            onChange={(jokers) => updateConfig({ jokers })}
          />
          <ToggleRow label="可以看自己的牌" checked={canPeek} onChange={setCanPeek} />
        </div>
      </section>

      {roster && (
        <section aria-label="玩家" className={CARD_CLASS} style={CARD_STYLE}>
          <span className="text-xs tracking-wider" style={{ color: PAPER_THEME.inkMuted }}>
            {isLobby
              ? `參加者（${participants.length} / ${candidates.length}），點名字切換這局要不要參加`
              : `本局玩家（${players.length}）`}
          </span>
          {candidates.length === 0 && <p className="text-sm">等待玩家用手機加入</p>}
          <ul aria-label="玩家列表" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {isLobby
              ? candidates.map((c) => {
                  const isIn = !excludedIds.includes(c.id)
                  return (
                    <li key={c.id}>
                      <ActionButton
                        size="sm"
                        className="w-full"
                        variant={isIn ? 'primary' : 'secondary'}
                        aria-pressed={isIn}
                        onClick={() =>
                          setExcludedIds((prev) =>
                            isIn ? [...prev, c.id] : prev.filter((id) => id !== c.id),
                          )
                        }
                      >
                        <span className={`truncate ${isIn ? '' : 'line-through opacity-60'}`}>
                          {c.name}
                        </span>
                      </ActionButton>
                    </li>
                  )
                })
              : [
                  ...players.map((p) => (
                    <li key={p.id} className={PLAYER_TILE_CLASS} style={PLAYER_TILE_STYLE}>
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      <span
                        className="shrink-0 pr-1.5 text-xs tabular-nums"
                        style={{ color: PAPER_THEME.inkMuted }}
                      >
                        {p.hand.length} 張
                      </span>
                      {phase === 'playing' && (
                        <ActionButton
                          size="sm"
                          aria-label={`幫 ${p.name} 補一張`}
                          disabled={!canGiveCard(game, p)}
                          onClick={() => guard(() => commit((s) => giveCardByHost(s, p.id)), p.id)}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          補一張
                        </ActionButton>
                      )}
                    </li>
                  )),
                  ...waiting.map((c) => (
                    <li
                      key={c.id}
                      className={`${PLAYER_TILE_CLASS} border-dashed`}
                      style={{ ...PLAYER_TILE_STYLE, backgroundColor: 'transparent' }}
                    >
                      <span className="min-w-0 flex-1 truncate">{c.name}</span>
                      <span
                        className="shrink-0 pr-1.5 text-xs"
                        style={{ color: PAPER_THEME.inkMuted }}
                      >
                        觀戰
                      </span>
                      {phase === 'playing' && (
                        <ActionButton
                          size="sm"
                          aria-label={`補發給 ${c.name}`}
                          disabled={!canDealIn(game)}
                          onClick={() => guard(() => commit((s) => dealIn(s, c)), '')}
                        >
                          <Spade className="h-3.5 w-3.5" aria-hidden="true" />
                          補發
                        </ActionButton>
                      )}
                    </li>
                  )),
                ]}
          </ul>
        </section>
      )}

      <CollapsibleCard
        title="上帝視角（所有手牌）・自己有玩時請勿展開"
        label="上帝視角"
        open={godViewOpen}
        onToggle={() => setGodViewOpen((prev) => !prev)}
      >
        {players.some((p) => p.hand.length > 0) ? (
          <ul className="flex flex-col gap-2 text-sm">
            {players.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-1.5">
                <span className="w-24 truncate">{p.name}</span>
                {p.hand.map((card) => (
                  <PlayingCard key={card.id} face={card.face} size="sm" />
                ))}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm" style={{ color: PAPER_THEME.inkMuted }}>
            發牌後才有內容
          </p>
        )}
      </CollapsibleCard>
    </GamePageLayout>
  )
}
