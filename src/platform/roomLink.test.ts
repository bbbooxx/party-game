import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openRoomLink } from './roomLink'
import { createInitialRosterState } from './roomRoster'
import type { RoomMessage, RoomStatus } from './roomSync'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const rosterSync: RoomMessage = {
  kind: 'roster_sync',
  hostToken: 't',
  roster: createInitialRosterState({ teamsEnabled: false, teamCount: 2 }),
}

/** A link on a transport driven by hand. `reply` answers each request at once, like the mock hub. */
function setup(initial: RoomStatus = 'connected', reply?: RoomMessage) {
  let receive: (msg: RoomMessage) => void = () => {}
  let setConnection: (status: RoomStatus) => void = () => {}
  const send = vi.fn(() => {
    if (reply) receive(reply)
  })
  const close = vi.fn()
  const statuses: string[] = []
  const link = openRoomLink(
    {
      send,
      close,
      subscribe: (listener) => {
        receive = listener
        return () => {
          receive = () => {}
        }
      },
      onStatusChange: (listener) => {
        setConnection = (status) => listener(status, 1)
        listener(initial, 1)
        return () => {
          setConnection = () => {}
        }
      },
    },
    { clientId: 'me', onHostStatus: (status) => statuses.push(status), onMessage: () => {} },
  )
  return {
    link,
    send,
    close,
    statuses,
    receive: (msg: RoomMessage) => receive(msg),
    setConnection: (status: RoomStatus) => setConnection(status),
  }
}

describe('openRoomLink', () => {
  it('gives up on a silent host but keeps asking, and recovers when it answers', () => {
    const { statuses, send, receive } = setup()
    vi.advanceTimersByTime(5999)
    expect(statuses).toEqual(['syncing'])
    vi.advanceTimersByTime(1)
    expect(statuses).toEqual(['syncing', 'missing'])
    const asked = send.mock.calls.length
    vi.advanceTimersByTime(3000)
    expect(send).toHaveBeenCalledTimes(asked + 2)

    receive(rosterSync)
    expect(statuses).toEqual(['syncing', 'missing', 'live'])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not judge the host while our own connection is down, and checks it again afterwards', () => {
    const { statuses, setConnection, receive } = setup('connecting')
    vi.advanceTimersByTime(20000)
    expect(statuses).toEqual(['syncing'])
    setConnection('connected')
    receive(rosterSync)
    setConnection('error')
    vi.advanceTimersByTime(20000)
    expect(statuses).toEqual(['syncing', 'live', 'syncing'])
    setConnection('connected')
    vi.advanceTimersByTime(6000)
    expect(statuses.at(-1)).toBe('missing')
  })

  it('asks again on every connected report without doubting a host that answered', () => {
    const { statuses, send, setConnection } = setup('connected', rosterSync)
    // The answer arrived while the link was still being opened
    expect(statuses).toEqual(['syncing', 'live'])
    setConnection('connected')
    expect(send).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(20000)
    expect(statuses).toEqual(['syncing', 'live'])
  })

  it('doubts the host again on request; only answers to this phone count', () => {
    const { link, statuses, receive } = setup('connected', undefined)
    receive(rosterSync)
    link.recheckHost()
    receive({ kind: 'claim_rejected', hostToken: 't', clientId: 'other', reason: '' })
    expect(statuses.at(-1)).toBe('syncing')
    receive({ kind: 'claim_rejected', hostToken: 't', clientId: 'me', reason: '' })
    expect(statuses.at(-1)).toBe('live')
  })

  it('stops for good when the room closes or the page leaves', () => {
    const closed = setup()
    closed.receive({ kind: 'room_closed', hostToken: 't' })
    expect(closed.close).toHaveBeenCalled()
    closed.link.recheckHost()
    closed.setConnection('connected')
    const left = setup()
    left.link.close()
    left.receive(rosterSync)
    expect(vi.getTimerCount()).toBe(0)
    expect(closed.statuses).toEqual(['syncing', 'closed'])
    expect(left.statuses).toEqual(['syncing'])
  })
})
