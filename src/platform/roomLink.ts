import type { RoomMessage, RoomStatus, RoomTransport } from './roomSync'

/** Retry / give-up timing while waiting for the host to answer. */
export const SYNC_RETRY_MS = 1500
export const SYNC_TIMEOUT_MS = 6000

/**
 * What a guest page knows about its room. `missing` recovers by itself when the host answers;
 * `closed` is final. While our own connection is down it stays `syncing`: that says nothing
 * about the room.
 */
export type HostStatus = 'syncing' | 'live' | 'missing' | 'closed'

export interface RoomLink {
  /** Doubt the host again, e.g. before joining from a page that may have slept through room_closed */
  recheckHost: () => void
  /** Also closes the transport */
  close: () => void
}

/**
 * Keeps a page that is not the host (phone, big screen, 主控台) in step with the host: asks for the
 * room's state on every connection, retries, and gives up on a silent host. Callbacks may run
 * before this returns, so use the transport in them rather than the link.
 */
export function openRoomLink(
  transport: RoomTransport,
  {
    clientId,
    onHostStatus,
    onConnection,
    onMessage,
  }: {
    clientId?: string
    /** Runs before `onMessage` for the message that caused the change */
    onHostStatus: (status: HostStatus) => void
    /**
     * Our own connection. `connected` repeats whenever anyone enters or leaves the room; pages ask
     * for the state each time, which is also how they recover after the host's connection dropped.
     */
    onConnection?: (status: RoomStatus) => void
    onMessage: (message: RoomMessage) => void
  },
): RoomLink {
  let hostStatus: HostStatus | null = null
  let isConnected = false
  let retryInterval: number | undefined
  let missingTimer: number | undefined

  const setHostStatus = (next: HostStatus) => {
    if (hostStatus === next) return
    hostStatus = next
    onHostStatus(next)
  }
  const requestSync = () => void transport.send({ kind: 'roster_request' })
  const stopWaiting = () => {
    window.clearInterval(retryInterval)
    window.clearTimeout(missingTimer)
    retryInterval = undefined
    missingTimer = undefined
  }
  const waitForHost = () => {
    if (hostStatus !== 'syncing' || !isConnected || retryInterval !== undefined) return
    // Keeps retrying after giving up, so a slow host still wins
    retryInterval = window.setInterval(requestSync, SYNC_RETRY_MS)
    missingTimer = window.setTimeout(() => setHostStatus('missing'), SYNC_TIMEOUT_MS)
  }
  const isHostReply = (msg: RoomMessage) =>
    msg.kind === 'roster_sync' ||
    ((msg.kind === 'claim_ack' || msg.kind === 'claim_rejected') && msg.clientId === clientId)

  setHostStatus('syncing')
  const stopMessages = transport.subscribe((msg) => {
    if (msg.kind === 'room_closed') {
      stopWaiting()
      setHostStatus('closed')
      transport.close()
    } else if (isHostReply(msg)) {
      stopWaiting()
      setHostStatus('live')
    }
    onMessage(msg)
  })

  const handleConnection = (status: RoomStatus) => {
    if (hostStatus === 'closed') return
    isConnected = status === 'connected'
    if (!isConnected) {
      // We may miss room_closed meanwhile, so the host must answer again once reconnected
      stopWaiting()
      setHostStatus('syncing')
    }
    waitForHost()
    onConnection?.(status)
    if (isConnected) requestSync()
  }
  const stopStatus = transport.onStatusChange?.(handleConnection)
  if (!transport.onStatusChange) handleConnection('connected')

  return {
    recheckHost: () => {
      if (hostStatus !== 'live') return
      setHostStatus('syncing')
      waitForHost()
    },
    close: () => {
      stopWaiting()
      stopStatus?.()
      stopMessages()
      transport.close()
    },
  }
}
