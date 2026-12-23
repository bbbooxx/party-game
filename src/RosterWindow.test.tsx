import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'
import {
  addHostPresetMember,
  createInitialRosterState,
  type RosterState,
} from './platform/roomRoster'
import { createMockRoomHub, type RoomPeerRole, type RoomStatus } from './platform/roomSync'
import { installMockBroadcastChannel } from './test/mockBroadcastChannel'

let restoreBroadcastChannel: (() => void) | null = null

beforeEach(() => {
  restoreBroadcastChannel = installMockBroadcastChannel()
  window.localStorage.clear()
  window.history.replaceState({}, '', '/?mode=roster&room=AB3K')
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  restoreBroadcastChannel?.()
  window.history.replaceState({}, '', '/')
})

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const rosterWith = (name: string) =>
  addHostPresetMember(createInitialRosterState({ teamsEnabled: false, teamCount: 2 }), name, null)

/** The 主控台 of a room whose host answers with `current.roster`, or not at all when it is null. */
function setup() {
  const hub = createMockRoomHub()
  const host = hub.connect('host')
  const current: { roster: RosterState | null } = { roster: rosterWith('小明') }
  host.subscribe((msg) => {
    if (msg.kind === 'roster_request' && current.roster) {
      void host.send({ kind: 'roster_sync', hostToken: 't', roster: current.roster })
    }
  })
  let setStatus: (status: RoomStatus) => void = () => {}
  render(
    <App
      createRoomTransport={(_id: string, role: RoomPeerRole) => ({
        ...hub.connect(role),
        onStatusChange: (listener) => {
          setStatus = (status) => listener(status, 1)
          listener('connected', 1)
          return () => {}
        },
      })}
    />,
  )
  return { current, setStatus: (status: RoomStatus) => act(() => setStatus(status)) }
}

const lostHost = () => screen.queryByText(/目前找不到房間 AB3K 的主持人回應/)

it('主控台 gets what it missed while its own connection was down', async () => {
  const { current, setStatus } = setup()
  expect(screen.getByText('小明')).toBeInTheDocument()

  setStatus('error')
  current.roster = rosterWith('小華')
  await advance(20000)
  // Our own connection is down, which says nothing about the room
  expect(screen.getByText('小明')).toBeInTheDocument()

  setStatus('connected')
  expect(screen.getByText('小華')).toBeInTheDocument()
  await advance(20000)
  expect(lostHost()).not.toBeInTheDocument()
})

it('主控台 notices that the room is gone after reconnecting, and recovers by itself', async () => {
  const { current, setStatus } = setup()
  setStatus('error')
  current.roster = null
  setStatus('connected')
  await advance(5900)
  expect(screen.getByText('小明')).toBeInTheDocument()
  await advance(200)
  expect(lostHost()).toBeInTheDocument()

  // Trying again must not bring the old names back as if the room had answered
  fireEvent.click(screen.getByRole('button', { name: '重新同步' }))
  expect(screen.getByText('正在同步房間 AB3K 名單與分數…')).toBeInTheDocument()
  await advance(6100)
  expect(lostHost()).toBeInTheDocument()

  current.roster = rosterWith('小華')
  await advance(1500)
  expect(lostHost()).not.toBeInTheDocument()
  expect(screen.getByText('小華')).toBeInTheDocument()
})
