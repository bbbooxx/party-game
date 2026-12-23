import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BUZZ_OFF, hasRaisedHand } from './buzz'
import { isActiveGameId, resolveInitialGameId } from './games'
import type { PhoneSession } from './phonePlay'
import { type HostStatus, openRoomLink, type RoomLink } from './roomLink'
import type { RosterState, TeamId } from './roomRoster'
import {
  clearViewerSession,
  createSupabaseRoomTransport,
  getOrCreateClientId,
  loadSavedViewerSession,
  type RoomTransport,
  type RoomTransportFactory,
  saveViewerSession,
} from './roomSync'
import { createSyncChannel, type SyncMessage } from './syncChannel'

const RAISE_HAND_TIMEOUT_MS = 3000

interface StageGame {
  gameId: string
  /** Last public state; none in standby, which also means no phone panel */
  state?: unknown
}

function applyStageMessage(prev: StageGame, message: SyncMessage): StageGame {
  const { gameId } = message
  if (!isActiveGameId(gameId)) return prev
  if (message.type === 'SYNC_STATE') return { gameId, state: message.state }
  if (message.type === 'SWITCH_GAME' && prev.gameId !== gameId) return { gameId }
  if (message.type === 'SET_STANDBY' && prev.gameId === gameId) return { gameId }
  return prev
}

/**
 * A phone or 大螢幕 in a room: which game is on, who this phone plays as, and what it may send.
 * Without a room it only follows the host page of the same browser.
 */
export function usePhoneRoom({
  channelName,
  roomId,
  isScreen,
  createRoomTransport = createSupabaseRoomTransport,
}: {
  channelName: string
  roomId: string | null
  isScreen: boolean
  createRoomTransport?: RoomTransportFactory
}) {
  const [stage, setStage] = useState<StageGame>(() => ({ gameId: resolveInitialGameId() }))
  const [hostStatus, setHostStatus] = useState<HostStatus>('syncing')
  const [roster, setRoster] = useState<RosterState | null>(null)
  const [claimedMemberId, setClaimedMemberId] = useState<string | null>(() =>
    roomId ? (loadSavedViewerSession(roomId)?.memberId ?? null) : null,
  )
  const [claimError, setClaimError] = useState<string | null>(null)
  const [isClaiming, setIsClaiming] = useState(false)
  /** This member's own private content; what the others received is never kept */
  const [received, setReceived] = useState<{
    gameId: string
    memberId: string | null
    content: unknown
  } | null>(null)
  const [buzz, setBuzz] = useState(BUZZ_OFF)
  /** 舉手 sent, and the host has not said yet whether it counts */
  const [isRaising, setIsRaising] = useState(false)
  const [clientId] = useState(getOrCreateClientId)
  // Isolate room viewer/screen BroadcastChannel from the Host's default channel
  // so remote SYNC_STATE / PROJECTOR_READY messages never echo back into Host -> Supabase.
  const stageChannelName = roomId ? `${channelName}:room:${roomId}` : channelName
  const transportRef = useRef<RoomTransport | null>(null)
  const linkRef = useRef<RoomLink | null>(null)
  const gameIdRef = useRef(stage.gameId)
  const claimedMemberIdRef = useRef(claimedMemberId)

  useEffect(() => {
    gameIdRef.current = stage.gameId
  }, [stage.gameId])

  useEffect(() => {
    claimedMemberIdRef.current = claimedMemberId
  }, [claimedMemberId])

  useEffect(() => {
    const channel = createSyncChannel(stageChannelName)
    const unsubscribe = channel.subscribe((message) =>
      setStage((prev) => applyStageMessage(prev, message)),
    )
    return () => {
      unsubscribe()
      channel.close()
    }
  }, [stageChannelName])

  useEffect(() => {
    if (!roomId) return
    const transport = createRoomTransport(
      roomId,
      isScreen ? 'screen' : 'viewer',
      isScreen ? `screen-${clientId}` : clientId,
    )
    if (!transport) return
    transportRef.current = transport

    const localBridge = createSyncChannel(stageChannelName)
    const unsubLocal = localBridge.subscribe((message) => {
      if (message.type === 'PROJECTOR_READY') {
        transport.send({ kind: 'game_sync', message })
      }
    })

    const link = openRoomLink(transport, {
      clientId,
      onHostStatus: (status) => {
        setHostStatus(status)
        // The host is back but may have missed our claim: let the player tap 加入房間 again
        if (status === 'live') setIsClaiming(false)
      },
      onConnection: (status) => {
        if (status !== 'connected') return
        transport.send({
          kind: 'game_sync',
          message: { type: 'PROJECTOR_READY', gameId: gameIdRef.current },
        })
      },
      onMessage: (msg) => {
        if (msg.kind === 'game_sync') {
          const inner = msg.message
          setStage((prev) => applyStageMessage(prev, inner))
          // Another viewer's PROJECTOR_READY is for the host only: a second tab of this browser
          // would forward it to the room again, and the two tabs would never stop
          if (inner.type !== 'PROJECTOR_READY') localBridge.postMessage(inner)
        } else if (msg.kind === 'buzz_state') {
          setBuzz(msg.buzz)
          // Someone else's hand says nothing about ours
          if (!msg.buzz.open || hasRaisedHand(msg.buzz, clientId)) setIsRaising(false)
        } else if (msg.kind === 'roster_sync') {
          setRoster(msg.roster)
        } else if (msg.kind === 'claim_ack' && msg.clientId === clientId) {
          setIsClaiming(false)
          setClaimError(null)
          setClaimedMemberId(msg.memberId)
          // Private content may follow before the next render
          claimedMemberIdRef.current = msg.memberId
          saveViewerSession({ roomId, memberId: msg.memberId })
          // Re-request private game state (e.g. undercover word) now that our identity is known
          transport.send({ kind: 'roster_request' })
        } else if (msg.kind === 'claim_rejected' && msg.clientId === clientId) {
          setIsClaiming(false)
          setClaimError(msg.reason)
        } else if (msg.kind === 'room_closed') {
          clearViewerSession(roomId)
          setClaimedMemberId(null)
        } else if (msg.kind === 'private_content') {
          const ownId = claimedMemberIdRef.current
          const own = msg.deliveries.find((d) => ownId && d.memberIds.includes(ownId))
          setReceived({ gameId: msg.gameId, memberId: ownId, content: own?.content ?? null })
        }
      },
    })
    linkRef.current = link

    return () => {
      link.close()
      unsubLocal()
      localBridge.close()
      linkRef.current = null
      transportRef.current = null
    }
  }, [clientId, createRoomTransport, isScreen, roomId, stageChannelName])

  // The message may be lost: let the player press again
  useEffect(() => {
    if (!isRaising) return
    const timer = window.setTimeout(() => setIsRaising(false), RAISE_HAND_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
  }, [isRaising])

  const member =
    roster?.members.find((m) => m.id === claimedMemberId && m.claimedByClientId === clientId) ??
    null

  const claim = (who: { memberId?: string; manualName?: string; teamId: TeamId | null }) => {
    setIsClaiming(true)
    setClaimError(null)
    // A phone that slept through room_closed still shows the old roster
    linkRef.current?.recheckHost()
    transportRef.current?.send({ kind: 'claim_member', clientId, ...who })
  }

  const leave = () => {
    if (roomId) clearViewerSession(roomId)
    setClaimedMemberId(null)
    setClaimError(null)
    setIsRaising(false)
    transportRef.current?.send({ kind: 'leave_room', clientId })
  }

  const raiseHand = () => {
    setIsRaising(true)
    transportRef.current?.send({ kind: 'buzz', clientId })
  }

  const sendAction = useCallback(
    (gameId: string, action: unknown) => {
      transportRef.current?.send({ kind: 'phone_action', gameId, clientId, action })
    },
    [clientId],
  )

  const teamsEnabled = roster?.teamsEnabled ?? false
  const phone = useMemo<PhoneSession | null>(
    () =>
      member && !isScreen
        ? {
            member,
            teamsEnabled,
            received: received?.memberId === member.id ? received : null,
            sendAction,
          }
        : null,
    [isScreen, member, received, sendAction, teamsEnabled],
  )

  return {
    /** For the stage: the game page listens here for what the host shows */
    stageChannelName,
    stage,
    hostStatus,
    roster,
    member,
    phone,
    claim,
    claimError,
    isClaiming,
    leave,
    buzz,
    hand: hasRaisedHand(buzz, clientId) ? 'raised' : isRaising ? 'raising' : 'down',
    raiseHand,
  } as const
}
