import { QrCode } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RaceViewerPanel } from './games/bulls-and-cows/components/RaceViewerPanel'
import {
  emitBacGuess,
  emitBacSyncRequest,
  registerBacHostBridge,
} from './games/bulls-and-cows/raceBridge'
import type {
  BullsAndCowsProjectorState,
  GuessEntry,
} from './games/bulls-and-cows/types'
import { emitCardAction } from './games/card-dealer/bridge'
import { CardDealerViewerPanel } from './games/card-dealer/components/CardDealerViewerPanel'
import type {
  CardAction,
  CardProjectorState,
  HandCard,
} from './games/card-dealer/types'
import { emitUcAction } from './games/undercover/bridge'
import { emitVoteRoomOpened, registerVoteHostBridge } from './games/live-vote/bridge'
import { UndercoverViewerPanel } from './games/undercover/components/UndercoverViewerPanel'
import type {
  UcAssignment,
  UndercoverProjectorState,
} from './games/undercover/types'
import { AwardsPodiumView } from './platform/AwardsPodiumView'
import { DrawStageView } from './platform/DrawStageView'
import { getRegisteredGame } from './platform/gameRegistry'
import {
  BULLS_AND_COWS_GAME_ID,
  CARD_DEALER_GAME_ID,
  PARTY_GAMES,
  TEXT_DISASSEMBLE_GAME_ID,
  UNDERCOVER_GAME_ID,
} from './platform/games'
import { HostBuzzBar } from './platform/HostBuzzBar'
import {
  emitHostRoster,
  emitRoomSyncRequest,
  registerHostRoom,
} from './platform/hostRoom'
import { QrDisplayWindow } from './platform/QrDisplayWindow'
import { RoomProjectionModal } from './platform/RoomProjectionModal'
import {
  addHostPresetMember,
  adjustMemberScore,
  adjustTeamScore,
  buildDrawLabel,
  claimRosterMember,
  createInitialRosterState,
  kickRosterMember,
  releaseClientMember,
  type RosterConfig,
  type RosterState,
  runRosterDraw,
  type TeamId,
  toggleMemberCaptain,
  updateMemberTeam,
} from './platform/roomRoster'
import {
  appendBuzzEntry,
  type BuzzEntry,
  clearViewerSession,
  createSupabaseRoomTransport,
  generateHostToken,
  generateRoomId,
  getOrCreateClientId,
  hasSupabaseConfig,
  loadSavedNickname,
  loadSavedViewerSession,
  resolveRoomIdFromUrl,
  resolveIsScreenView,
  type RoomPeerRole,
  type RoomStatus,
  type RoomTransport,
  type RosterCommand,
  saveNickname,
  saveViewerSession,
} from './platform/roomSync'
import { goHome } from './platform/goHome'
import { RoomNoticeScreen } from './platform/RoomNoticeScreen'
import { RosterManagerView } from './platform/RosterManagerView'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
  type SyncChannel,
} from './platform/syncChannel'
import { PAPER_THEME } from './platform/theme'
import { setActiveHostRoomId } from './platform/useProjectorWindow'
import { ViewerBuzzPanel } from './platform/ViewerBuzzPanel'
import { ViewerContext } from './platform/ViewerContext'
import { ActionButton } from './platform/ActionButton'
import {
  ViewerIdentityBar,
  ViewerIdentityGate,
} from './platform/ViewerIdentityGate'

/** Retry / give-up timing while waiting for the host's first roster snapshot. */
const SYNC_RETRY_MS = 1500
const SYNC_TIMEOUT_MS = 6000
/** How long viewers see 找不到房間 before returning to the home page. */
const ROOM_MISSING_REDIRECT_MS = 5000

export interface AppProps {
  mode?: 'host' | 'projector'
  channelName?: string
  /** Optional room id override for remote room viewer testing */
  roomId?: string | null
  /** Optional transport factory for tests or mock preview without Supabase */
  createRoomTransport?: (
    roomId: string,
    role: RoomPeerRole,
    presenceKey: string,
  ) => RoomTransport | null
}

function isActiveGameId(gameId: string | null | undefined): gameId is string {
  if (!gameId) return false
  return PARTY_GAMES.some((game) => game.id === gameId && game.status === 'active')
}

function resolveViewMode(
  explicitMode?: 'host' | 'projector',
): 'host' | 'projector' | 'qr' | 'roster' {
  if (explicitMode) return explicitMode
  if (typeof window === 'undefined') return 'host'
  const params = new URLSearchParams(window.location.search)
  const modeParam = params.get('mode')
  if (modeParam === 'projector') return 'projector'
  if (modeParam === 'qr') return 'qr'
  if (modeParam === 'roster') return 'roster'
  return 'host'
}

function applyRosterCommand(
  state: RosterState,
  command: RosterCommand,
): RosterState {
  switch (command.action) {
    case 'adjust_team_score':
      return adjustTeamScore(state, command.teamId, command.delta)
    case 'adjust_member_score':
      return adjustMemberScore(state, command.memberId, command.delta)
    case 'update_member_team':
      return updateMemberTeam(state, command.memberId, command.teamId)
    case 'toggle_captain':
      return toggleMemberCaptain(state, command.memberId)
    case 'kick_member':
      return kickRosterMember(state, command.memberId)
    case 'add_member':
      return addHostPresetMember(state, command.name, command.teamId)
    case 'set_show_scores':
      return { ...state, showScores: command.showScores, updatedAt: Date.now() }
    case 'set_show_podium':
      return {
        ...state,
        showPodium: command.showPodium,
        draw: command.showPodium && state.draw
          ? { ...state.draw, phase: 'idle' }
          : state.draw,
        updatedAt: Date.now(),
      }
    case 'set_podium_view':
      return { ...state, podiumView: command.podiumView, updatedAt: Date.now() }
    case 'prepare_draw': {
      const effectiveScope = state.teamsEnabled ? command.scope : 'all'
      return {
        ...state,
        showPodium: false,
        draw: {
          phase: 'ready',
          scope: effectiveScope,
          selectedTeams: command.selectedTeams,
          count: command.count,
          onlyClaimed: command.onlyClaimed,
          runId: state.draw?.runId ?? 0,
          poolNames: [],
          winners: [],
          label: buildDrawLabel(
            state,
            effectiveScope,
            command.selectedTeams,
            command.count,
          ),
        },
        updatedAt: Date.now(),
      }
    }
    case 'run_draw':
      return {
        ...state,
        showPodium: false,
        draw: runRosterDraw(state, {
          scope: command.scope,
          selectedTeams: command.selectedTeams,
          count: command.count,
          onlyClaimed: command.onlyClaimed,
          order: command.order,
        }),
        updatedAt: Date.now(),
      }
    case 'close_draw':
      return {
        ...state,
        draw: state.draw ? { ...state.draw, phase: 'idle' } : undefined,
        updatedAt: Date.now(),
      }
    default:
      return state
  }
}

function RosterWindowRouter({
  roomId,
  createRoomTransport,
}: {
  roomId: string
  createRoomTransport?: AppProps['createRoomTransport']
}) {
  const [roster, setRoster] = useState<RosterState | null>(null)
  const [buzzEnabled, setBuzzEnabled] = useState(false)
  const [buzzOpen, setBuzzOpen] = useState(false)
  const [buzzCount, setBuzzCount] = useState(0)
  const [roomClosed, setRoomClosed] = useState(false)
  const [roomStatus, setRoomStatus] = useState<RoomStatus>('connecting')
  const [syncTimedOut, setSyncTimedOut] = useState(false)
  const [retryToken, setRetryToken] = useState(0)
  const transportRef = useRef<RoomTransport | null>(null)
  const hasRosterRef = useRef(false)

  useEffect(() => {
    hasRosterRef.current = Boolean(roster)
  }, [roster])

  useEffect(() => {
    const factory = createRoomTransport ?? createSupabaseRoomTransport
    const transport = factory(roomId, 'roster', `roster-${getOrCreateClientId()}`)
    if (!transport) return
    transportRef.current = transport

    let retryInterval: number | null = null
    let timeoutTimer: number | null = null

    const clearTimers = () => {
      if (retryInterval !== null) {
        window.clearInterval(retryInterval)
        retryInterval = null
      }
      if (timeoutTimer !== null) {
        window.clearTimeout(timeoutTimer)
        timeoutTimer = null
      }
    }

    const requestSync = () => {
      if (hasRosterRef.current) {
        clearTimers()
        return
      }
      transport.send({ kind: 'roster_request' })
    }

    const unsubRemote = transport.subscribe((msg) => {
      if (msg.kind === 'roster_sync') {
        hasRosterRef.current = true
        clearTimers()
        setSyncTimedOut(false)
        setRoster(msg.roster)
      } else if (msg.kind === 'buzz_config') {
        setBuzzEnabled(msg.enabled)
        setBuzzOpen(msg.open ?? false)
        if (typeof msg.count === 'number') {
          setBuzzCount(msg.count)
        } else if (!msg.enabled) {
          setBuzzCount(0)
        }
      } else if (msg.kind === 'reset_buzz') {
        setBuzzCount(0)
      } else if (msg.kind === 'room_closed') {
        clearTimers()
        setRoomClosed(true)
      }
    })

    const startSyncLoop = () => {
      if (hasRosterRef.current) return
      requestSync()
      if (retryInterval === null) {
        retryInterval = window.setInterval(requestSync, SYNC_RETRY_MS)
      }
      if (timeoutTimer === null) {
        timeoutTimer = window.setTimeout(() => {
          if (!hasRosterRef.current) setSyncTimedOut(true)
        }, SYNC_TIMEOUT_MS)
      }
    }

    const unsubStatus = transport.onStatusChange?.((status) => {
      setRoomStatus(status)
      if (status === 'connected') startSyncLoop()
    })
    if (!transport.onStatusChange) startSyncLoop()

    return () => {
      clearTimers()
      unsubStatus?.()
      unsubRemote()
      transport.close()
      if (transportRef.current === transport) {
        transportRef.current = null
      }
    }
  }, [createRoomTransport, retryToken, roomId])

  const handleCommand = useCallback((command: RosterCommand) => {
    transportRef.current?.send({ kind: 'roster_command', command })
  }, [])

  if (roomClosed) {
    return (
      <div
        className="flex h-dvh w-full items-center justify-center p-6 text-center"
        style={{
          backgroundColor: PAPER_THEME.pageBackground,
          color: PAPER_THEME.inkDefault,
          fontFamily: PAPER_THEME.fontFamily,
        }}
      >
        <p className="text-base tracking-wider">房間已關閉，請關閉主控台。</p>
      </div>
    )
  }

  if (!roster) {
    return (
      <div
        className="flex h-dvh w-full flex-col items-center justify-center gap-4 p-6 text-center"
        style={{
          backgroundColor: PAPER_THEME.pageBackground,
          color: PAPER_THEME.inkMuted,
          fontFamily: PAPER_THEME.fontFamily,
        }}
      >
        <p className="text-sm tracking-wider">
          {syncTimedOut
            ? `目前找不到房間 ${roomId} 的主持人回應。若你已關閉或重新整理主視窗，請回到首頁重新開房。`
            : `正在同步房間 ${roomId} 名單與分數…`}
        </p>
        {syncTimedOut && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <ActionButton
              onClick={() => {
                setSyncTimedOut(false)
                setRetryToken((t) => t + 1)
              }}
            >
              重新同步
            </ActionButton>
            <ActionButton
              variant="primary"
              onClick={goHome}
            >
              回到首頁
            </ActionButton>
          </div>
        )}
      </div>
    )
  }

  return (
    <RosterManagerView
      roomId={roomId}
      roster={roster}
      roomStatus={roomStatus}
      buzzEnabled={buzzEnabled}
      buzzOpen={buzzOpen}
      buzzCount={buzzCount}
      onToggleBuzz={(enabled) =>
        handleCommand({ action: 'set_buzz_enabled', enabled })
      }
      onToggleBuzzOpen={() =>
        handleCommand({ action: 'set_buzz_open', open: !buzzOpen })
      }
      onClearBuzz={() => handleCommand({ action: 'clear_buzz' })}
      onCommand={handleCommand}
    />
  )
}

function resolveInitialGameId(): string {
  if (typeof window === 'undefined') return TEXT_DISASSEMBLE_GAME_ID
  const params = new URLSearchParams(window.location.search)
  const gameParam = params.get('game')
  return isActiveGameId(gameParam) ? gameParam : TEXT_DISASSEMBLE_GAME_ID
}

interface ProjectorRouterState {
  activeGameId: string
  lastStateByGame: Partial<Record<string, unknown>>
}

function ProjectorRouter({
  channelName,
  roomId,
  createRoomTransport,
}: {
  channelName: string
  roomId: string | null
  createRoomTransport?: AppProps['createRoomTransport']
}) {
  const [routerState, setRouterState] = useState<ProjectorRouterState>(() => ({
    activeGameId: resolveInitialGameId(),
    lastStateByGame: {},
  }))
  const [buzzEnabled, setBuzzEnabled] = useState(false)
  const [buzzOpen, setBuzzOpen] = useState(false)
  const [buzzed, setBuzzed] = useState(false)
  const [roomClosed, setRoomClosed] = useState(false)
  const [roomMissing, setRoomMissing] = useState(false)
  const [viewerNickname, setViewerNickname] = useState<string>(loadSavedNickname)
  const [roster, setRoster] = useState<RosterState | null>(null)
  const [claimedMemberId, setClaimedMemberId] = useState<string | null>(() =>
    roomId ? (loadSavedViewerSession(roomId)?.memberId ?? null) : null,
  )
  const [claimError, setClaimError] = useState<string | null>(null)
  const [claimSubmitting, setClaimSubmitting] = useState(false)
  const [bacSync, setBacSync] = useState<{
    teamId: TeamId | null
    guesses: GuessEntry[]
    error: string | null
  }>({ teamId: null, guesses: [], error: null })
  const [ucDeal, setUcDeal] = useState<{
    dealId: number
    assignment: UcAssignment | null
  }>({ dealId: 0, assignment: null })
  const [cardHand, setCardHand] = useState<{
    dealId: number
    memberId: string | null
    cards: HandCard[] | null
  }>({ dealId: 0, memberId: null, cards: null })
  const [clientId] = useState<string>(getOrCreateClientId)
  const isScreenView = resolveIsScreenView()
  // Isolate room viewer/screen BroadcastChannel from the Host's default channel
  // so remote SYNC_STATE / PROJECTOR_READY messages never echo back into Host -> Supabase.
  const stageChannelName = roomId ? `${channelName}:room:${roomId}` : channelName
  const transportRef = useRef<RoomTransport | null>(null)
  const activeGameIdRef = useRef<string>(routerState.activeGameId)
  const claimedTeamIdRef = useRef<TeamId | null>(null)
  const claimedMemberIdRef = useRef<string | null>(claimedMemberId)
  const recheckHostRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    activeGameIdRef.current = routerState.activeGameId
  }, [routerState.activeGameId])

  useEffect(() => {
    claimedMemberIdRef.current = claimedMemberId
  }, [claimedMemberId])

  const claimedMember = useMemo(() => {
    if (!roster || !claimedMemberId) return null
    return (
      roster.members.find(
        (m) => m.id === claimedMemberId && m.claimedByClientId === clientId,
      ) ?? null
    )
  }, [claimedMemberId, clientId, roster])

  useEffect(() => {
    claimedTeamIdRef.current = claimedMember?.teamId ?? null
  }, [claimedMember?.teamId])

  const effectiveNickname = claimedMember ? claimedMember.name : viewerNickname

  const handleViewerNicknameChange = useCallback((nextName: string) => {
    setViewerNickname(nextName)
    saveNickname(nextName)
  }, [])

  useEffect(() => {
    const channel = createSyncChannel(stageChannelName)
    const unsubscribe = channel.subscribe((message) => {
      if (message.type === 'SWITCH_GAME' && isActiveGameId(message.gameId)) {
        setRouterState((prev) => {
          if (prev.activeGameId === message.gameId) return prev
          const nextCache = { ...prev.lastStateByGame }
          delete nextCache[prev.activeGameId]
          return {
            activeGameId: message.gameId,
            lastStateByGame: nextCache,
          }
        })
      } else if (message.type === 'SYNC_STATE' && isActiveGameId(message.gameId)) {
        setRouterState((prev) => {
          const nextCache = { ...prev.lastStateByGame }
          if (prev.activeGameId !== message.gameId) {
            delete nextCache[prev.activeGameId]
          }
          nextCache[message.gameId] = message.state
          return {
            activeGameId: message.gameId,
            lastStateByGame: nextCache,
          }
        })
      }
    })
    return () => {
      unsubscribe()
      channel.close()
    }
  }, [stageChannelName])

  // Optional remote room bridge when opened via ?room=XXXX&mode=projector
  useEffect(() => {
    if (!roomId) return
    const factory = createRoomTransport ?? createSupabaseRoomTransport
    const transport = factory(
      roomId,
      isScreenView ? 'screen' : 'viewer',
      isScreenView ? `screen-${clientId}` : clientId,
    )
    if (!transport) return
    transportRef.current = transport

    const localBridge = createSyncChannel(stageChannelName)
    const unsubLocal = localBridge.subscribe((message) => {
      // stageChannelName is isolated from the Host's default channel, so forwarding
      // a child projector's PROJECTOR_READY once over Supabase cannot echo back.
      if (message.type === 'PROJECTOR_READY') {
        transport.send({ kind: 'game_sync', message })
      } else if (message.type === 'VOTE_CAST') {
        transport.send({
          kind: 'vote_cast',
          gameId: message.gameId,
          clientId: message.clientId,
          name: message.name,
          roundId: message.roundId,
          optionIndex: message.optionIndex,
        })
      }
    })

    // A live host always answers with roster_sync; silence means the link is stale.
    let isHostKnown = false
    let isConnected = !transport.onStatusChange
    let retryInterval: number | null = null
    let missingTimer: number | null = null
    const stopSyncWait = () => {
      if (retryInterval !== null) window.clearInterval(retryInterval)
      if (missingTimer !== null) window.clearTimeout(missingTimer)
      retryInterval = null
      missingTimer = null
      setRoomMissing(false)
    }
    const startSyncWait = () => {
      if (isHostKnown || !isConnected || retryInterval !== null) return
      // Keeps retrying after the notice appears, so a slow host still wins
      retryInterval = window.setInterval(
        () => transport.send({ kind: 'roster_request' }),
        SYNC_RETRY_MS,
      )
      missingTimer = window.setTimeout(() => setRoomMissing(true), SYNC_TIMEOUT_MS)
    }
    const markHostAlive = () => {
      isHostKnown = true
      stopSyncWait()
    }
    // A phone that slept through room_closed still shows the old roster, so joining checks again
    recheckHostRef.current = () => {
      isHostKnown = false
      startSyncWait()
    }

    const unsubRemote = transport.subscribe((msg) => {
      if (msg.kind === 'game_sync') {
        const inner = msg.message
        if (inner.type === 'SWITCH_GAME' && isActiveGameId(inner.gameId)) {
          setRouterState((prev) => {
            if (prev.activeGameId === inner.gameId) return prev
            const nextCache = { ...prev.lastStateByGame }
            delete nextCache[prev.activeGameId]
            return { activeGameId: inner.gameId, lastStateByGame: nextCache }
          })
        } else if (inner.type === 'SYNC_STATE' && isActiveGameId(inner.gameId)) {
          setRouterState((prev) => {
            const nextCache = { ...prev.lastStateByGame }
            if (prev.activeGameId !== inner.gameId) {
              delete nextCache[prev.activeGameId]
            }
            nextCache[inner.gameId] = inner.state
            return { activeGameId: inner.gameId, lastStateByGame: nextCache }
          })
        }
        // Another viewer's PROJECTOR_READY is for the host only: a second tab of this browser
        // would forward it to the room again, and the two tabs would never stop
        if (inner.type !== 'PROJECTOR_READY') localBridge.postMessage(inner)
      } else if (msg.kind === 'buzz_config') {
        setBuzzEnabled(msg.enabled)
        setBuzzOpen(msg.open ?? false)
        if (!msg.enabled) setBuzzed(false)
      } else if (msg.kind === 'reset_buzz') {
        setBuzzed(false)
      } else if (msg.kind === 'roster_sync') {
        // The host is back but may have missed our claim: let the player tap 加入房間 again
        if (!isHostKnown) setClaimSubmitting(false)
        markHostAlive()
        setRoster(msg.roster)
      } else if (msg.kind === 'claim_ack' && msg.clientId === clientId) {
        markHostAlive()
        setClaimSubmitting(false)
        setClaimError(null)
        setClaimedMemberId(msg.memberId)
        claimedMemberIdRef.current = msg.memberId
        saveViewerSession({ roomId, memberId: msg.memberId })
        // Re-request private game state (e.g. undercover word) now that our identity is known
        transport.send({ kind: 'roster_request' })
      } else if (
        msg.kind === 'claim_rejected' &&
        msg.clientId === clientId
      ) {
        markHostAlive()
        setClaimSubmitting(false)
        setClaimError(msg.reason)
      } else if (msg.kind === 'room_closed') {
        stopSyncWait()
        setRoomClosed(true)
        setBuzzEnabled(false)
        setBuzzOpen(false)
        setBuzzed(false)
        clearViewerSession(roomId)
        setClaimedMemberId(null)
        transport.close()
        if (transportRef.current === transport) {
          transportRef.current = null
        }
      } else if (msg.kind === 'bac_team_sync') {
        if (claimedTeamIdRef.current && msg.teamId === claimedTeamIdRef.current) {
          setBacSync((prev) => ({
            teamId: msg.teamId,
            guesses: msg.guesses,
            error:
              msg.rejected && msg.rejected.clientId === clientId
                ? msg.rejected.reason
                : !msg.rejected
                  ? null
                  : prev.teamId === msg.teamId
                    ? prev.error
                    : null,
          }))
        }
      } else if (msg.kind === 'uc_deal_sync') {
        // Keep only this phone's own word; other players' entries are discarded.
        const ownId = claimedMemberIdRef.current
        setUcDeal({
          dealId: msg.dealId,
          assignment: ownId ? (msg.assignments[ownId] ?? null) : null,
        })
      } else if (msg.kind === 'card_hand_sync') {
        // Same rule: never keep another player's hand
        const ownId = claimedMemberIdRef.current
        setCardHand({
          dealId: msg.dealId,
          memberId: ownId,
          cards: ownId ? (msg.hands[ownId] ?? null) : null,
        })
      }
    })

    // Announce viewer readiness both immediately (mock/sync hubs) and whenever
    // Supabase Realtime transitions to SUBSCRIBED (late-join / reconnect)
    const announceReady = () => {
      transport.send({
        kind: 'game_sync',
        message: { type: 'PROJECTOR_READY', gameId: activeGameIdRef.current },
      })
      transport.send({ kind: 'roster_request' })
    }
    const unsubStatus = transport.onStatusChange?.((status) => {
      isConnected = status === 'connected'
      if (isConnected) {
        startSyncWait()
        announceReady()
      } else {
        // Our own connection is down, which says nothing about the room.
        // We may miss room_closed meanwhile, so check the host again once reconnected.
        isHostKnown = false
        stopSyncWait()
      }
    })
    if (!transport.onStatusChange) {
      startSyncWait()
      announceReady()
    }

    return () => {
      stopSyncWait()
      recheckHostRef.current = null
      unsubStatus?.()
      unsubRemote()
      unsubLocal()
      localBridge.close()
      transport.close()
      if (transportRef.current === transport) {
        transportRef.current = null
      }
    }
  }, [clientId, createRoomTransport, isScreenView, roomId, stageChannelName])

  useEffect(() => {
    if (!roomMissing) return
    const timer = window.setTimeout(goHome, ROOM_MISSING_REDIRECT_MS)
    return () => window.clearTimeout(timer)
  }, [roomMissing])

  const handleClaim = useCallback(
    (payload: {
      memberId?: string
      manualName?: string
      teamId: TeamId | null
    }) => {
      setClaimSubmitting(true)
      setClaimError(null)
      recheckHostRef.current?.()
      transportRef.current?.send({
        kind: 'claim_member',
        clientId,
        memberId: payload.memberId,
        manualName: payload.manualName,
        teamId: payload.teamId,
      })
    },
    [clientId],
  )

  const handleLeaveRoom = useCallback(() => {
    if (roomId) clearViewerSession(roomId)
    setClaimedMemberId(null)
    setClaimError(null)
    setBuzzed(false)
    transportRef.current?.send({
      kind: 'leave_room',
      clientId,
    })
  }, [clientId, roomId])

  const handleBuzz = useCallback((name: string) => {
    setBuzzed(true)
    transportRef.current?.send({
      kind: 'buzz',
      clientId,
      name,
    })
  }, [clientId])

  const handleBacGuess = useCallback(
    (guess: string) => {
      setBacSync((prev) => ({ ...prev, error: null }))
      transportRef.current?.send({
        kind: 'bac_guess',
        clientId,
        guess,
      })
    },
    [clientId],
  )

  const handleUcSignup = useCallback(
    (joined: boolean) => {
      transportRef.current?.send({ kind: 'uc_signup', clientId, joined })
    },
    [clientId],
  )

  const handleUcAck = useCallback(() => {
    transportRef.current?.send({ kind: 'uc_ack_word', clientId })
  }, [clientId])

  const handleUcVote = useCallback(
    (targetId: string, voteRound: number) => {
      transportRef.current?.send({ kind: 'uc_vote', clientId, targetId, voteRound })
    },
    [clientId],
  )

  const handleUcGuess = useCallback(
    (guess: string) => {
      transportRef.current?.send({ kind: 'uc_whiteboard_guess', clientId, guess })
    },
    [clientId],
  )

  const handleCardAction = useCallback(
    (dealId: number, action: CardAction) => {
      transportRef.current?.send({ kind: 'card_action', clientId, dealId, action })
    },
    [clientId],
  )

  const { activeGameId: projectedGameId, lastStateByGame } = routerState
  const bacState =
    projectedGameId === BULLS_AND_COWS_GAME_ID
      ? ((lastStateByGame[BULLS_AND_COWS_GAME_ID] as
          | BullsAndCowsProjectorState
          | undefined) ?? null)
      : null
  const showBacRacePanel = Boolean(
    !isScreenView &&
      !roster?.showPodium &&
      (!roster?.draw || roster.draw.phase === 'idle') &&
      bacState &&
      bacState.playMode === 'race' &&
      bacState.phase === 'playing' &&
      claimedMember?.teamId,
  )
  const ucState =
    projectedGameId === UNDERCOVER_GAME_ID
      ? ((lastStateByGame[UNDERCOVER_GAME_ID] as
          | UndercoverProjectorState
          | undefined) ?? null)
      : null
  const showUcPanel = Boolean(
    !isScreenView &&
      !roster?.showPodium &&
      (!roster?.draw || roster.draw.phase === 'idle') &&
      ucState &&
      (ucState.phase !== 'lobby' || ucState.entry) &&
      claimedMember,
  )
  const cardState =
    projectedGameId === CARD_DEALER_GAME_ID
      ? ((lastStateByGame[CARD_DEALER_GAME_ID] as CardProjectorState | undefined) ?? null)
      : null
  const showCardPanel = Boolean(
    !isScreenView &&
      !roster?.showPodium &&
      (!roster?.draw || roster.draw.phase === 'idle') &&
      cardState &&
      cardState.phase !== 'lobby' &&
      claimedMember,
  )
  /** While this phone still has to pick, it taps the stage and needs no panel. */
  const pickingDealId =
    showCardPanel &&
    cardState?.phase === 'picking' &&
    cardState.players.some((p) => p.id === claimedMember?.id) &&
    !cardState.piles.some((p) => p.ownerId === claimedMember?.id)
      ? cardState.dealId
      : null
  const viewerContextValue = useMemo(
    () => ({
      nickname: effectiveNickname,
      setNickname: handleViewerNicknameChange,
      isScreen: isScreenView,
      onPickPile:
        pickingDealId === null
          ? undefined
          : (pile: number) => handleCardAction(pickingDealId, { type: 'pick', pile }),
    }),
    [effectiveNickname, handleViewerNicknameChange, isScreenView, pickingDealId, handleCardAction],
  )
  const bacTeamSolved = Boolean(
    claimedMember?.teamId &&
      bacState?.raceProgress.find((p) => p.teamId === claimedMember.teamId)
        ?.solved,
  )

  const renderStage = () => {
    const entry = getRegisteredGame(projectedGameId)
    return entry.renderProjector(stageChannelName, lastStateByGame[projectedGameId])
  }

  if (roomClosed) {
    return (
      <RoomNoticeScreen
        label="房間已關閉"
        title="主持人已關閉房間"
        message="本場互動已結束，謝謝參與！"
      />
    )
  }

  if (roomMissing) {
    return (
      <RoomNoticeScreen
        label="找不到房間"
        title="找不到房間"
        message={`房間 ${roomId} 可能已關閉，即將自動回到首頁。`}
      />
    )
  }

  const isDrawActive = Boolean(roster?.draw && roster.draw.phase !== 'idle')

  // Require identity gate when connected to a room whose host sent a roster snapshot,
  // except on pure screen projector view or while host is actively projecting podium/draw.
  if (
    roomId &&
    !isScreenView &&
    roster &&
    !claimedMember &&
    !roster.showPodium &&
    !isDrawActive
  ) {
    return (
      <ViewerIdentityGate
        roomId={roomId}
        roster={roster}
        error={claimError}
        submitting={claimSubmitting}
        onClaim={handleClaim}
      />
    )
  }

  return (
    <ViewerContext.Provider value={viewerContextValue}>
      <div
        className={`flex h-dvh w-full flex-col overflow-hidden overscroll-none ${
          roster && claimedMember ? 'viewer-has-top-bar' : ''
        }`}
        style={{ backgroundColor: PAPER_THEME.pageBackground }}
      >
        {!isScreenView && roster && claimedMember && (
          <ViewerIdentityBar
            roster={roster}
            member={claimedMember}
            onLeave={handleLeaveRoom}
          />
        )}
        <div className="min-h-0 w-full flex-1 overflow-hidden">
          {roster?.showPodium ? (
            <AwardsPodiumView roster={roster} variant="projector" />
          ) : roster?.draw && roster.draw.phase !== 'idle' ? (
            <DrawStageView draw={roster.draw} variant="projector" />
          ) : (
            renderStage()
          )}
        </div>
        {showBacRacePanel && bacState && claimedMember?.teamId && (
          <RaceViewerPanel
            teamId={claimedMember.teamId}
            isCaptain={claimedMember.isCaptain}
            digitLength={bacState.digitLength}
            maxAttempts={bacState.maxAttempts}
            allowNotes={bacState.allowNotes}
            guesses={
              bacSync.teamId === claimedMember.teamId ? bacSync.guesses : []
            }
            error={
              bacSync.teamId === claimedMember.teamId ? bacSync.error : null
            }
            solved={bacTeamSolved}
            onSubmitGuess={handleBacGuess}
          />
        )}
        {showUcPanel && ucState && claimedMember && (
          <UndercoverViewerPanel
            key={ucState.dealId}
            state={ucState}
            memberId={claimedMember.id}
            assignment={
              ucDeal.dealId === ucState.dealId ? ucDeal.assignment : null
            }
            needsTeam={Boolean(roster?.teamsEnabled && !claimedMember.teamId)}
            onSignup={handleUcSignup}
            onAck={handleUcAck}
            onVote={handleUcVote}
            onGuess={handleUcGuess}
          />
        )}
        {showCardPanel && pickingDealId === null && cardState && claimedMember && (
          <CardDealerViewerPanel
            // A new deal, or looking being switched off and on, turns every card face down again
            key={`${cardState.dealId}-${cardState.canPeek}`}
            state={cardState}
            memberId={claimedMember.id}
            hand={
              cardHand.dealId === cardState.dealId && cardHand.memberId === claimedMember.id
                ? cardHand.cards
                : null
            }
            onAction={(action) => handleCardAction(cardState.dealId, action)}
          />
        )}
        {!isScreenView &&
          !roster?.showPodium &&
          (!roster?.draw || roster.draw.phase === 'idle') && (
            <ViewerBuzzPanel
              enabled={buzzEnabled}
              open={buzzOpen}
              buzzed={buzzed}
              nickname={effectiveNickname}
              onBuzz={handleBuzz}
            />
          )}
      </div>
    </ViewerContext.Provider>
  )
}

function App({
  mode,
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  roomId: explicitRoomId,
  createRoomTransport,
}: AppProps) {
  const viewMode = resolveViewMode(mode)
  const viewerRoomId =
    explicitRoomId !== undefined ? explicitRoomId : resolveRoomIdFromUrl()
  const [activeGameId, setActiveGameId] = useState<string>(resolveInitialGameId)
  const syncChannelRef = useRef<SyncChannel | null>(null)

  // Remote QR room state (Host side)
  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false)
  const [hostRoomId, setHostRoomId] = useState<string | null>(null)
  const [roomStatus, setRoomStatus] = useState<RoomStatus>('idle')
  const [viewerCount, setViewerCount] = useState(0)
  const [buzzEnabled, setBuzzEnabled] = useState(false)
  const [buzzOpen, setBuzzOpen] = useState(false)
  const [buzzEntries, setBuzzEntries] = useState<BuzzEntry[]>([])
  const buzzEntriesRef = useRef<BuzzEntry[]>(buzzEntries)
  const [claimedCount, setClaimedCount] = useState(0)
  const rosterRef = useRef<RosterState | null>(null)

  useEffect(() => {
    buzzEntriesRef.current = buzzEntries
  }, [buzzEntries])

  const roomTransportRef = useRef<RoomTransport | null>(null)
  const hostTokenRef = useRef<string>('')
  const activeGameIdRef = useRef<string>(activeGameId)
  const buzzEnabledRef = useRef<boolean>(buzzEnabled)
  const buzzOpenRef = useRef<boolean>(buzzOpen)

  const broadcastRoster = useCallback((nextRoster: RosterState) => {
    rosterRef.current = nextRoster
    emitHostRoster(nextRoster)
    setClaimedCount(
      nextRoster.members.filter((m) => Boolean(m.claimedByClientId)).length,
    )
    roomTransportRef.current?.send({
      kind: 'roster_sync',
      hostToken: hostTokenRef.current,
      roster: nextRoster,
    })
  }, [])

  const isRemoteConfigured =
    Boolean(createRoomTransport) || hasSupabaseConfig()

  useEffect(() => {
    activeGameIdRef.current = activeGameId
  }, [activeGameId])

  useEffect(() => {
    buzzEnabledRef.current = buzzEnabled
  }, [buzzEnabled])

  useEffect(() => {
    buzzOpenRef.current = buzzOpen
  }, [buzzOpen])

  useEffect(() => {
    // 回到首頁 inside a popup keeps its window name; drop it so this host window is never
    // the target of its own 開啟主控台 / 開啟投影視窗 (that would navigate the room away).
    if (viewMode === 'host') window.name = ''
  }, [viewMode])

  useEffect(() => {
    if (viewMode === 'projector') return
    const channel = createSyncChannel(channelName)
    syncChannelRef.current = channel
    const unsubscribe = channel.subscribe((message) => {
      if (
        roomTransportRef.current &&
        (message.type === 'SYNC_STATE' ||
          message.type === 'SWITCH_GAME' ||
          message.type === 'SET_STANDBY')
      ) {
        roomTransportRef.current.send({
          kind: 'game_sync',
          hostToken: hostTokenRef.current,
          message,
        })
      }
    })
    return () => {
      unsubscribe()
      channel.close()
      if (syncChannelRef.current === channel) {
        syncChannelRef.current = null
      }
    }
  }, [channelName, viewMode])

  useEffect(() => {
    // Only the host window owns the bridges; projector/roster Apps in the same page must not overwrite them
    if (viewMode !== 'host') return
    registerBacHostBridge({
      getRoster: () => rosterRef.current,
      sendTeamSync: (payload) => {
        roomTransportRef.current?.send({
          kind: 'bac_team_sync',
          hostToken: hostTokenRef.current,
          teamId: payload.teamId,
          guesses: payload.guesses,
          rejected: payload.rejected,
        })
      },
    })
    registerHostRoom({
      getRoster: () => rosterRef.current,
      applyRosterCommands: (commands) => {
        if (!rosterRef.current || commands.length === 0) return
        broadcastRoster(commands.reduce(applyRosterCommand, rosterRef.current))
      },
      sendPrivate: (message) => {
        roomTransportRef.current?.send({ ...message, hostToken: hostTokenRef.current })
      },
    })
    registerVoteHostBridge({
      getPlayers: () =>
        (rosterRef.current?.members ?? []).flatMap((m) =>
          m.claimedByClientId ? [{ clientId: m.claimedByClientId, name: m.name }] : [],
        ),
      awardPoints: (awards) => {
        const roster = rosterRef.current
        if (!roster) return
        const next = awards.reduce((state, award) => {
          const member = roster.members.find((m) => m.claimedByClientId === award.clientId)
          return member ? adjustMemberScore(state, member.id, award.points) : state
        }, roster)
        if (next !== roster) broadcastRoster(next)
      },
    })
    return () => {
      registerVoteHostBridge(null)
      registerBacHostBridge(null)
      registerHostRoom(null)
    }
  }, [broadcastRoster, viewMode])

  useEffect(() => {
    setActiveHostRoomId(hostRoomId)
    return () => {
      setActiveHostRoomId(null)
    }
  }, [hostRoomId])

  useEffect(() => {
    return () => {
      roomTransportRef.current?.close()
      roomTransportRef.current = null
    }
  }, [])

  const handleOpenRoom = useCallback(
    (config?: RosterConfig) => {
      if (hostRoomId) return
      const nextRoomId = generateRoomId()
      const token = generateHostToken()
      const factory = createRoomTransport ?? createSupabaseRoomTransport
      const transport = factory(nextRoomId, 'host', `host-${token}`)
      if (!transport) return

      const initialRoster = createInitialRosterState(
        config ?? { teamsEnabled: false, teamCount: 2 },
      )
      hostTokenRef.current = token
      roomTransportRef.current = transport
      rosterRef.current = initialRoster
      emitHostRoster(initialRoster)
      emitVoteRoomOpened()
      setHostRoomId(nextRoomId)
      setBuzzEntries([])
      setRoomStatus('connecting')
      setViewerCount(0)

      transport.onStatusChange?.((status, count) => {
        setRoomStatus(status)
        setViewerCount(count)
      })

      transport.subscribe((msg) => {
        if (msg.kind === 'game_sync' && msg.message.type === 'PROJECTOR_READY') {
          const currentGame = activeGameIdRef.current
          transport.send({
            kind: 'game_sync',
            hostToken: hostTokenRef.current,
            message: { type: 'SWITCH_GAME', gameId: currentGame },
          })
          transport.send({
            kind: 'buzz_config',
            hostToken: hostTokenRef.current,
            enabled: buzzEnabledRef.current,
            open: buzzOpenRef.current,
          })
          emitBacSyncRequest()
          emitRoomSyncRequest()
          if (rosterRef.current) {
            transport.send({
              kind: 'roster_sync',
              hostToken: hostTokenRef.current,
              roster: rosterRef.current,
            })
          }
          syncChannelRef.current?.postMessage({
            type: 'PROJECTOR_READY',
            gameId: currentGame,
          })
        } else if (msg.kind === 'roster_request') {
          if (rosterRef.current) {
            transport.send({
              kind: 'roster_sync',
              hostToken: hostTokenRef.current,
              roster: rosterRef.current,
            })
          }
          transport.send({
            kind: 'buzz_config',
            hostToken: hostTokenRef.current,
            enabled: buzzEnabledRef.current,
            open: buzzOpenRef.current,
          })
          emitBacSyncRequest()
          emitRoomSyncRequest()
        } else if (msg.kind === 'claim_member') {
          const current = rosterRef.current
          if (!current) return
          const result = claimRosterMember(current, {
            clientId: msg.clientId,
            memberId: msg.memberId,
            manualName: msg.manualName,
            teamId: msg.teamId,
          })
          if (result.ok) {
            broadcastRoster(result.state)
            transport.send({
              kind: 'claim_ack',
              hostToken: hostTokenRef.current,
              clientId: msg.clientId,
              memberId: result.member.id,
            })
          } else {
            transport.send({
              kind: 'claim_rejected',
              hostToken: hostTokenRef.current,
              clientId: msg.clientId,
              reason: result.reason,
            })
          }
        } else if (msg.kind === 'leave_room') {
          if (!rosterRef.current) return
          broadcastRoster(releaseClientMember(rosterRef.current, msg.clientId))
        } else if (msg.kind === 'roster_command') {
          const cmd = msg.command
          if (cmd.action === 'set_buzz_enabled') {
            setBuzzEnabled(cmd.enabled)
            setBuzzOpen(false)
            if (!cmd.enabled) setBuzzEntries([])
            transport.send({
              kind: 'buzz_config',
              hostToken: hostTokenRef.current,
              enabled: cmd.enabled,
              open: false,
            })
          } else if (cmd.action === 'set_buzz_open') {
            buzzOpenRef.current = cmd.open
            setBuzzOpen(cmd.open)
            transport.send({
              kind: 'buzz_config',
              hostToken: hostTokenRef.current,
              enabled: buzzEnabledRef.current,
              open: cmd.open,
            })
          } else if (cmd.action === 'clear_buzz') {
            setBuzzEntries([])
            transport.send({
              kind: 'reset_buzz',
              hostToken: hostTokenRef.current,
            })
          } else if (rosterRef.current) {
            broadcastRoster(applyRosterCommand(rosterRef.current, cmd))
          }
        } else if (
          msg.kind === 'buzz' &&
          buzzEnabledRef.current &&
          buzzOpenRef.current
        ) {
          const prev = buzzEntriesRef.current
          const next = appendBuzzEntry(prev, msg.clientId, msg.name)
          if (next.length !== prev.length) {
            buzzEntriesRef.current = next
            setBuzzEntries(next)
            transport.send({
              kind: 'buzz_config',
              hostToken: hostTokenRef.current,
              enabled: buzzEnabledRef.current,
              open: buzzOpenRef.current,
              count: next.length,
            })
          }
        } else if (msg.kind === 'vote_cast') {
          syncChannelRef.current?.postMessage({
            type: 'VOTE_CAST',
            gameId: msg.gameId,
            clientId: msg.clientId,
            name: msg.name,
            roundId: msg.roundId,
            optionIndex: msg.optionIndex,
          })
        } else if (msg.kind === 'bac_guess') {
          emitBacGuess({ clientId: msg.clientId, guess: msg.guess })
        } else if (msg.kind === 'uc_ack_word') {
          emitUcAction({ type: 'ack', clientId: msg.clientId })
        } else if (msg.kind === 'uc_signup') {
          emitUcAction({ type: 'signup', clientId: msg.clientId, joined: msg.joined })
        } else if (msg.kind === 'uc_vote') {
          emitUcAction({
            type: 'vote',
            clientId: msg.clientId,
            targetId: msg.targetId,
            voteRound: msg.voteRound,
          })
        } else if (msg.kind === 'uc_whiteboard_guess') {
          emitUcAction({ type: 'guess', clientId: msg.clientId, guess: msg.guess })
        } else if (msg.kind === 'card_action') {
          emitCardAction({ clientId: msg.clientId, dealId: msg.dealId, action: msg.action })
        }
      })
    },
    [broadcastRoster, createRoomTransport, hostRoomId],
  )

  const handleCloseRoom = useCallback(() => {
    const transport = roomTransportRef.current
    const token = hostTokenRef.current
    roomTransportRef.current = null
    hostTokenRef.current = ''
    rosterRef.current = null
    emitHostRoster(null)
    setClaimedCount(0)
    setHostRoomId(null)
    setRoomStatus('idle')
    setViewerCount(0)
    setBuzzEnabled(false)
    setBuzzOpen(false)
    setBuzzEntries([])

    if (transport) {
      const sendResult = transport.send({
        kind: 'room_closed',
        hostToken: token,
      })
      if (sendResult && typeof (sendResult as Promise<void>).then === 'function') {
        const timeout = new Promise<void>((resolve) => {
          window.setTimeout(resolve, 350)
        })
        void Promise.race([sendResult, timeout]).finally(() => {
          transport.close()
        })
      } else {
        transport.close()
      }
    }
  }, [])

  const handleToggleBuzzOpen = useCallback(() => {
    const next = !buzzOpenRef.current
    buzzOpenRef.current = next
    setBuzzOpen(next)
    roomTransportRef.current?.send({
      kind: 'buzz_config',
      hostToken: hostTokenRef.current,
      enabled: buzzEnabledRef.current,
      open: next,
    })
  }, [])

  const handleClearBuzz = useCallback(() => {
    setBuzzEntries([])
    roomTransportRef.current?.send({
      kind: 'reset_buzz',
      hostToken: hostTokenRef.current,
    })
  }, [])

  if (viewMode === 'qr' && viewerRoomId) {
    return <QrDisplayWindow roomId={viewerRoomId} />
  }

  if (viewMode === 'roster' && viewerRoomId) {
    return (
      <RosterWindowRouter
        roomId={viewerRoomId}
        createRoomTransport={createRoomTransport}
      />
    )
  }

  if (viewMode === 'projector') {
    return (
      <ProjectorRouter
        channelName={channelName}
        roomId={viewerRoomId}
        createRoomTransport={createRoomTransport}
      />
    )
  }

  const handleSelectGame = (gameId: string) => {
    // The draw stage covers every game, and the page that opened it is about to unmount
    const roster = rosterRef.current
    if (gameId !== activeGameId && roster?.draw && roster.draw.phase !== 'idle') {
      broadcastRoster(applyRosterCommand(roster, { action: 'close_draw' }))
    }
    setActiveGameId(gameId)
    const msg = { type: 'SWITCH_GAME' as const, gameId }
    syncChannelRef.current?.postMessage(msg)
    roomTransportRef.current?.send({
      kind: 'game_sync',
      hostToken: hostTokenRef.current,
      message: msg,
    })
  }

  return (
    <div
      className="min-h-screen"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <nav
        aria-label="遊戲選單"
        className="w-full border-b px-4 py-2.5"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
        }}
      >
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 sm:flex-nowrap">
          <span
            className="order-1 shrink-0 text-xs tracking-widest whitespace-nowrap"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            派對遊戲
          </span>

          <button
            type="button"
            onClick={() => setIsRoomModalOpen(true)}
            className="order-2 inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1 text-xs tracking-wider whitespace-nowrap transition hover:opacity-90 sm:order-3 sm:text-sm"
            style={{
              backgroundColor: hostRoomId
                ? PAPER_THEME.frameOuter
                : PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: hostRoomId
                ? PAPER_THEME.canvasBackground
                : PAPER_THEME.inkDefault,
            }}
          >
            <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {hostRoomId ? (
              <span className="tabular-nums">
                {hostRoomId} · {claimedCount} 人
              </span>
            ) : (
              <span>裝置互動</span>
            )}
          </button>

          <div className="order-3 flex w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:order-2 sm:w-auto sm:flex-wrap sm:overflow-visible sm:pb-0">
            {PARTY_GAMES.map((game) => {
              const isActive = activeGameId === game.id
              return (
                <button
                  key={game.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  disabled={game.status !== 'active'}
                  onClick={() => handleSelectGame(game.id)}
                  className="shrink-0 cursor-pointer rounded-xl border px-3 py-1 text-sm tracking-wider whitespace-nowrap transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  style={{
                    backgroundColor: isActive
                      ? PAPER_THEME.frameOuter
                      : PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: isActive
                      ? PAPER_THEME.canvasBackground
                      : PAPER_THEME.inkDefault,
                  }}
                >
                  {game.name}
                </button>
              )
            })}
          </div>
        </div>
      </nav>

      {hostRoomId && buzzEnabled && (
        <HostBuzzBar
          entries={buzzEntries}
          buzzOpen={buzzOpen}
          onToggleOpen={handleToggleBuzzOpen}
          onClear={handleClearBuzz}
        />
      )}

      <RoomProjectionModal
        open={isRoomModalOpen}
        onClose={() => setIsRoomModalOpen(false)}
        roomId={hostRoomId}
        status={roomStatus}
        viewerCount={viewerCount}
        claimedCount={claimedCount}
        isConfigured={isRemoteConfigured}
        onOpenRoom={handleOpenRoom}
        onCloseRoom={handleCloseRoom}
      />

      {getRegisteredGame(activeGameId).renderHost(channelName)}
    </div>
  )
}

export default App
