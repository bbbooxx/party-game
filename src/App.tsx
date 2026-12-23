import { QrCode } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AwardsPodiumView } from './platform/AwardsPodiumView'
import { DrawStageView } from './platform/DrawStageView'
import { getRegisteredGame } from './platform/gameRegistry'
import { PARTY_GAMES, resolveInitialGameId } from './platform/games'
import { HostBuzzBar } from './platform/HostBuzzBar'
import {
  emitHostRoster,
  emitRoomSyncRequest,
  registerHostRoom,
} from './platform/hostRoom'
import { deliverPhoneAction } from './platform/phonePlay'
import {
  type HostStatus,
  openRoomLink,
} from './platform/roomLink'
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
  toggleMemberCaptain,
  updateMemberTeam,
} from './platform/roomRoster'
import {
  appendBuzzEntry,
  type BuzzEntry,
  createSupabaseRoomTransport,
  generateHostToken,
  generateRoomId,
  getOrCreateClientId,
  hasSupabaseConfig,
  loadSavedNickname,
  resolveRoomIdFromUrl,
  resolveIsScreenView,
  type RoomStatus,
  type RoomTransport,
  type RoomTransportFactory,
  type RosterCommand,
  saveNickname,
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
import { usePhoneRoom } from './platform/usePhoneRoom'
import { ViewerBuzzPanel } from './platform/ViewerBuzzPanel'
import { ViewerContext } from './platform/ViewerContext'
import { ActionButton } from './platform/ActionButton'
import {
  ViewerIdentityBar,
  ViewerIdentityGate,
} from './platform/ViewerIdentityGate'

/** How long viewers see 找不到房間 before returning to the home page. */
const ROOM_MISSING_REDIRECT_MS = 5000

export interface AppProps {
  mode?: 'host' | 'projector'
  channelName?: string
  /** Optional room id override for remote room viewer testing */
  roomId?: string | null
  /** Optional transport factory for tests or mock preview without Supabase */
  createRoomTransport?: RoomTransportFactory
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
  const [hostStatus, setHostStatus] = useState<HostStatus>('syncing')
  const [roomStatus, setRoomStatus] = useState<RoomStatus>('connecting')
  const [retryToken, setRetryToken] = useState(0)
  const transportRef = useRef<RoomTransport | null>(null)

  useEffect(() => {
    const factory = createRoomTransport ?? createSupabaseRoomTransport
    const transport = factory(roomId, 'roster', `roster-${getOrCreateClientId()}`)
    if (!transport) return
    transportRef.current = transport

    const link = openRoomLink(transport, {
      onHostStatus: (status) => {
        setHostStatus(status)
        // Out of date by now, so 重新同步 must not bring it back
        if (status === 'missing') setRoster(null)
      },
      onConnection: setRoomStatus,
      onMessage: (msg) => {
        if (msg.kind === 'roster_sync') {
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
        }
      },
    })

    return () => {
      link.close()
      if (transportRef.current === transport) {
        transportRef.current = null
      }
    }
  }, [createRoomTransport, retryToken, roomId])

  const handleCommand = useCallback((command: RosterCommand) => {
    transportRef.current?.send({ kind: 'roster_command', command })
  }, [])

  if (hostStatus === 'closed') {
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
          {hostStatus === 'missing'
            ? `目前找不到房間 ${roomId} 的主持人回應。若你已關閉或重新整理主視窗，請回到首頁重新開房。`
            : `正在同步房間 ${roomId} 名單與分數…`}
        </p>
        {hostStatus === 'missing' && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <ActionButton
              onClick={() => setRetryToken((t) => t + 1)}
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

function ProjectorRouter({
  channelName,
  roomId,
  createRoomTransport,
}: {
  channelName: string
  roomId: string | null
  createRoomTransport?: AppProps['createRoomTransport']
}) {
  const isScreenView = resolveIsScreenView()
  const room = usePhoneRoom({ channelName, roomId, isScreen: isScreenView, createRoomTransport })
  const { stage, roster, member, phone, hostStatus } = room
  const [savedNickname, setSavedNickname] = useState<string>(loadSavedNickname)
  const nickname = member ? member.name : savedNickname

  useEffect(() => {
    if (hostStatus !== 'missing') return
    const timer = window.setTimeout(goHome, ROOM_MISSING_REDIRECT_MS)
    return () => window.clearTimeout(timer)
  }, [hostStatus])

  const viewerContextValue = useMemo(
    () => ({
      nickname,
      setNickname: (name: string) => {
        setSavedNickname(name)
        saveNickname(name)
      },
      isScreen: isScreenView,
      phone,
    }),
    [isScreenView, nickname, phone],
  )

  if (hostStatus === 'closed') {
    return (
      <RoomNoticeScreen
        label="房間已關閉"
        title="主持人已關閉房間"
        message="本場互動已結束，謝謝參與！"
      />
    )
  }

  if (hostStatus === 'missing') {
    return (
      <RoomNoticeScreen
        label="找不到房間"
        title="找不到房間"
        message={`房間 ${roomId} 可能已關閉，即將自動回到首頁。`}
      />
    )
  }

  const isDrawActive = Boolean(roster?.draw && roster.draw.phase !== 'idle')
  const game = getRegisteredGame(stage.gameId)

  // Require identity gate when connected to a room whose host sent a roster snapshot,
  // except on pure screen projector view or while host is actively projecting podium/draw.
  if (
    roomId &&
    !isScreenView &&
    roster &&
    !member &&
    !roster.showPodium &&
    !isDrawActive
  ) {
    return (
      <ViewerIdentityGate
        roomId={roomId}
        roster={roster}
        error={room.claimError}
        submitting={room.isClaiming}
        onClaim={room.claim}
      />
    )
  }

  return (
    <ViewerContext.Provider value={viewerContextValue}>
      <div
        className={`flex h-dvh w-full flex-col overflow-hidden overscroll-none ${
          member ? 'viewer-has-top-bar' : ''
        }`}
        style={{ backgroundColor: PAPER_THEME.pageBackground }}
      >
        {!isScreenView && roster && member && (
          <ViewerIdentityBar
            roster={roster}
            member={member}
            onLeave={room.leave}
          />
        )}
        <div className="min-h-0 w-full flex-1 overflow-hidden">
          {roster?.showPodium ? (
            <AwardsPodiumView roster={roster} variant="projector" />
          ) : roster?.draw && isDrawActive ? (
            <DrawStageView draw={roster.draw} variant="projector" />
          ) : (
            game.renderProjector(room.stageChannelName, stage.state)
          )}
        </div>
        {!isScreenView && !roster?.showPodium && !isDrawActive && (
          <>
            {phone && stage.state ? game.renderPhonePanel?.(stage.state) : null}
            <ViewerBuzzPanel
              enabled={room.buzzEnabled}
              open={room.buzzOpen}
              buzzed={room.buzzed}
              nickname={nickname}
              onBuzz={room.buzz}
            />
          </>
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
    registerHostRoom({
      getRoster: () => rosterRef.current,
      applyRosterCommands: (commands) => {
        if (!rosterRef.current || commands.length === 0) return
        broadcastRoster(commands.reduce(applyRosterCommand, rosterRef.current))
      },
      sendPrivate: (gameId, deliveries) => {
        roomTransportRef.current?.send({
          kind: 'private_content',
          hostToken: hostTokenRef.current,
          gameId,
          deliveries,
        })
      },
    })
    return () => {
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
        } else if (msg.kind === 'phone_action') {
          deliverPhoneAction(rosterRef.current, msg)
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
