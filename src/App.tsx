import { QrCode } from 'lucide-react'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getRegisteredGame } from './platform/gameRegistry'
import {
  LIVE_VOTE_GAME_ID,
  PARTY_GAMES,
  TEXT_DISASSEMBLE_GAME_ID,
} from './platform/games'
import { HostBuzzBar } from './platform/HostBuzzBar'
import { QrDisplayWindow } from './platform/QrDisplayWindow'
import { RoomProjectionModal } from './platform/RoomProjectionModal'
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
  type RoomStatus,
  type RoomTransport,
  saveNickname,
} from './platform/roomSync'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
  type SyncChannel,
} from './platform/syncChannel'
import { PAPER_THEME } from './platform/theme'
import { ViewerBuzzPanel } from './platform/ViewerBuzzPanel'
import { ViewerContext } from './platform/ViewerContext'

export interface AppProps {
  mode?: 'host' | 'projector'
  channelName?: string
  /** Optional room id override for remote room viewer testing */
  roomId?: string | null
  /** Optional transport factory for tests or mock preview without Supabase */
  createRoomTransport?: (
    roomId: string,
    role: 'host' | 'viewer',
    presenceKey: string,
  ) => RoomTransport | null
}

function isActiveGameId(gameId: string | null | undefined): gameId is string {
  if (!gameId) return false
  return PARTY_GAMES.some((game) => game.id === gameId && game.status === 'active')
}

function resolveViewMode(
  explicitMode?: 'host' | 'projector',
): 'host' | 'projector' | 'qr' {
  if (explicitMode) return explicitMode
  if (typeof window === 'undefined') return 'host'
  const params = new URLSearchParams(window.location.search)
  const modeParam = params.get('mode')
  if (modeParam === 'projector') return 'projector'
  if (modeParam === 'qr') return 'qr'
  return 'host'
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
  const [viewerNickname, setViewerNickname] = useState<string>(loadSavedNickname)
  const transportRef = useRef<RoomTransport | null>(null)
  const clientIdRef = useRef<string>(getOrCreateClientId())
  const activeGameIdRef = useRef<string>(routerState.activeGameId)

  useEffect(() => {
    activeGameIdRef.current = routerState.activeGameId
  }, [routerState.activeGameId])

  const handleViewerNicknameChange = useCallback((nextName: string) => {
    setViewerNickname(nextName)
    saveNickname(nextName)
  }, [])

  const viewerContextValue = useMemo(
    () => ({
      nickname: viewerNickname,
      setNickname: handleViewerNicknameChange,
    }),
    [handleViewerNicknameChange, viewerNickname],
  )

  useEffect(() => {
    const channel = createSyncChannel(channelName)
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
  }, [channelName])

  // Optional remote room bridge when opened via ?room=XXXXXX&mode=projector
  useEffect(() => {
    if (!roomId) return
    const factory = createRoomTransport ?? createSupabaseRoomTransport
    const transport = factory(roomId, 'viewer', clientIdRef.current)
    if (!transport) return
    transportRef.current = transport

    const localBridge = createSyncChannel(channelName)
    const unsubLocal = localBridge.subscribe((message) => {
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
        localBridge.postMessage(inner)
      } else if (msg.kind === 'buzz_config') {
        setBuzzEnabled(msg.enabled)
        setBuzzOpen(msg.open ?? false)
        if (!msg.enabled) setBuzzed(false)
      } else if (msg.kind === 'reset_buzz') {
        setBuzzed(false)
      } else if (msg.kind === 'room_closed') {
        setRoomClosed(true)
        setBuzzEnabled(false)
        setBuzzOpen(false)
        setBuzzed(false)
        transport.close()
        if (transportRef.current === transport) {
          transportRef.current = null
        }
      }
    })

    // Announce viewer readiness both immediately (mock/sync hubs) and whenever
    // Supabase Realtime transitions to SUBSCRIBED (late-join / reconnect)
    const announceReady = () => {
      transport.send({
        kind: 'game_sync',
        message: { type: 'PROJECTOR_READY', gameId: activeGameIdRef.current },
      })
    }
    const unsubStatus = transport.onStatusChange?.((status) => {
      if (status === 'connected') {
        announceReady()
      }
    })
    announceReady()

    return () => {
      unsubStatus?.()
      unsubRemote()
      unsubLocal()
      localBridge.close()
      transport.close()
      if (transportRef.current === transport) {
        transportRef.current = null
      }
    }
  }, [channelName, createRoomTransport, roomId])

  const handleBuzz = useCallback((name: string) => {
    setBuzzed(true)
    transportRef.current?.send({
      kind: 'buzz',
      clientId: clientIdRef.current,
      name,
    })
  }, [])

  const { activeGameId: projectedGameId, lastStateByGame } = routerState

  const renderStage = () => {
    const entry = getRegisteredGame(projectedGameId)
    return entry.renderProjector(channelName, lastStateByGame[projectedGameId])
  }

  if (roomClosed) {
    return (
      <div
        role="region"
        aria-label="房間已關閉"
        className="flex h-dvh w-full flex-col items-center justify-center overflow-hidden overscroll-none p-6 text-center"
        style={{
          backgroundColor: PAPER_THEME.pageBackground,
          color: PAPER_THEME.inkDefault,
          fontFamily: PAPER_THEME.fontFamily,
        }}
      >
        <div
          className="flex w-full max-w-sm flex-col items-center gap-5 rounded-3xl border-[8px] p-8 shadow-lg"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameOuter,
            boxShadow: `inset 0 0 0 2px ${PAPER_THEME.frameInnerGold}`,
          }}
        >
          <h1 className="text-2xl tracking-[0.2em]">主持人已關閉房間</h1>
          <p className="text-sm leading-relaxed" style={{ color: PAPER_THEME.inkMuted }}>
            本場互動已結束，謝謝參與！
          </p>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                const url = new URL(window.location.href)
                url.search = ''
                window.location.assign(url.toString())
              }
            }}
            className="inline-flex cursor-pointer items-center justify-center rounded-xl px-5 py-2.5 text-sm tracking-widest transition hover:opacity-90"
            style={{
              backgroundColor: PAPER_THEME.frameOuter,
              color: PAPER_THEME.canvasBackground,
            }}
          >
            回到首頁
          </button>
        </div>
      </div>
    )
  }

  return (
    <ViewerContext.Provider value={viewerContextValue}>
      <div
        className="flex h-dvh w-full flex-col overflow-hidden overscroll-none"
        style={{ backgroundColor: PAPER_THEME.pageBackground }}
      >
        <div className="min-h-0 w-full flex-1 overflow-hidden">
          {renderStage()}
        </div>
        <ViewerBuzzPanel
          enabled={buzzEnabled}
          showNicknameOnly={projectedGameId === LIVE_VOTE_GAME_ID}
          open={buzzOpen}
          buzzed={buzzed}
          nickname={viewerNickname}
          onNicknameChange={handleViewerNicknameChange}
          onBuzz={handleBuzz}
        />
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

  const roomTransportRef = useRef<RoomTransport | null>(null)
  const hostTokenRef = useRef<string>('')
  const activeGameIdRef = useRef<string>(activeGameId)
  const buzzEnabledRef = useRef<boolean>(buzzEnabled)
  const buzzOpenRef = useRef<boolean>(buzzOpen)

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
    return () => {
      roomTransportRef.current?.close()
      roomTransportRef.current = null
    }
  }, [])

  const handleOpenRoom = useCallback(() => {
    if (hostRoomId) return
    const nextRoomId = generateRoomId(6)
    const token = generateHostToken()
    const factory = createRoomTransport ?? createSupabaseRoomTransport
    const transport = factory(nextRoomId, 'host', `host-${token}`)
    if (!transport) return

    hostTokenRef.current = token
    roomTransportRef.current = transport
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
        syncChannelRef.current?.postMessage({
          type: 'PROJECTOR_READY',
          gameId: currentGame,
        })
      } else if (
        msg.kind === 'buzz' &&
        buzzEnabledRef.current &&
        buzzOpenRef.current
      ) {
        setBuzzEntries((prev) => appendBuzzEntry(prev, msg.clientId, msg.name))
      } else if (msg.kind === 'vote_cast') {
        syncChannelRef.current?.postMessage({
          type: 'VOTE_CAST',
          gameId: msg.gameId,
          clientId: msg.clientId,
          name: msg.name,
          roundId: msg.roundId,
          optionIndex: msg.optionIndex,
        })
      }
    })
  }, [createRoomTransport, hostRoomId])

  const handleCloseRoom = useCallback(() => {
    const transport = roomTransportRef.current
    const token = hostTokenRef.current
    roomTransportRef.current = null
    hostTokenRef.current = ''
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

  const handleToggleBuzz = useCallback((enabled: boolean) => {
    setBuzzEnabled(enabled)
    setBuzzOpen(false)
    if (!enabled) setBuzzEntries([])
    roomTransportRef.current?.send({
      kind: 'buzz_config',
      hostToken: hostTokenRef.current,
      enabled,
      open: false,
    })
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
                {hostRoomId} · {viewerCount}
              </span>
            ) : (
              <span>裝置互動</span>
            )}
          </button>

          <div className="order-3 flex w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:order-2 sm:w-auto sm:flex-wrap sm:overflow-visible sm:pb-0">
            {PARTY_GAMES.map((game, idx) => {
              const isActive = activeGameId === game.id
              const showDivider =
                idx > 0 && PARTY_GAMES[idx - 1].category !== game.category
              return (
                <Fragment key={game.id}>
                  {showDivider && (
                    <span
                      aria-hidden="true"
                      className="mx-0.5 h-4 w-px shrink-0 opacity-60"
                      style={{ backgroundColor: PAPER_THEME.frameInnerGold }}
                    />
                  )}
                  <button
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
                </Fragment>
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
        isConfigured={isRemoteConfigured}
        buzzEnabled={buzzEnabled}
        buzzCount={buzzEntries.length}
        onOpenRoom={handleOpenRoom}
        onCloseRoom={handleCloseRoom}
        onToggleBuzz={handleToggleBuzz}
        onClearBuzz={handleClearBuzz}
      />

      {getRegisteredGame(activeGameId).renderHost(channelName)}
    </div>
  )
}

export default App
