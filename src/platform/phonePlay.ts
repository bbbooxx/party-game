import { createEmitter, getHostRoom } from './hostRoom'
import type { PartyGameId } from './games'
import type { RosterMember, RosterState } from './roomRoster'
import { useViewerContext } from './ViewerContext'

/** Content for some members only, e.g. one hand, or the guesses shared by a team. */
export interface PrivateDelivery<TPrivate = unknown> {
  memberIds: string[]
  content: TPrivate
}

/** What the platform gives a phone whose player has joined. Never set on the big screen. */
export interface PhoneSession {
  member: RosterMember
  teamsEnabled: boolean
  /** Latest private content for this member, not validated yet */
  received: { gameId: string; content: unknown } | null
  sendAction: (gameId: string, action: unknown) => void
}

export interface PhoneAction<TAction> {
  /** Looked up in the roster by the platform, so a phone cannot act for someone else's name */
  member: RosterMember
  /** The phone; it stays the same when its player joins again under a new member id */
  clientId: string
  action: TAction
}

export interface PhonePlay<TAction, TPrivate> {
  /** Host: valid actions from joined members, while this game's page is mounted. */
  subscribeActions: (listener: (event: PhoneAction<TAction>) => void) => () => void
  /**
   * Host: replaces the private content of every phone; members left out have none.
   * Send it again on `subscribeRoomSyncRequest`, because a phone may have just (re)joined.
   */
  sendPrivate: (deliveries: PrivateDelivery<TPrivate>[]) => void
  /** Phone (stage or panel): null on the big screen, before joining, and without a room. */
  usePhone: () => {
    member: RosterMember
    teamsEnabled: boolean
    content: TPrivate | null
    send: (action: TAction) => void
  } | null
}

const { emit, subscribe } = createEmitter<PhoneAction<unknown> & { gameId: string }>()

/** Platform only: hands a phone's action to its game. Phones that have not joined are ignored. */
export function deliverPhoneAction(
  roster: RosterState | null,
  message: { gameId: string; clientId: string; action: unknown },
): void {
  const { gameId, clientId, action } = message
  const member = roster?.members.find((m) => m.claimedByClientId === clientId)
  if (member) emit({ gameId, clientId, action, member })
}

/**
 * Declares how phones take part in one game. Messages arrive from the network, so both
 * guards are required; anything they reject is dropped here and never reaches the game.
 */
export function definePhonePlay<TAction, TPrivate>({
  gameId,
  isAction,
  isPrivate,
}: {
  gameId: PartyGameId
  isAction: (value: unknown) => value is TAction
  isPrivate: (value: unknown) => value is TPrivate
}): PhonePlay<TAction, TPrivate> {
  return {
    subscribeActions: (listener) =>
      subscribe(({ gameId: target, member, clientId, action }) => {
        if (target === gameId && isAction(action)) listener({ member, clientId, action })
      }),
    sendPrivate: (deliveries) => getHostRoom()?.sendPrivate(gameId, deliveries),
    usePhone: () => {
      const phone = useViewerContext()?.phone
      if (!phone) return null
      const { member, teamsEnabled, received, sendAction } = phone
      return {
        member,
        teamsEnabled,
        content:
          received?.gameId === gameId && isPrivate(received.content) ? received.content : null,
        send: (action) => sendAction(gameId, action),
      }
    },
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
