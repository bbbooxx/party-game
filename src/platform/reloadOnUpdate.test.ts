import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { emitHostRoster, registerHostRoom } from './hostRoom'
import { reloadOnUpdate } from './reloadOnUpdate'
import { createInitialRosterState, type RosterState } from './roomRoster'

const ROSTER = createInitialRosterState({ teamsEnabled: false, teamCount: 2 })
let roster: RosterState | null = null

beforeEach(() => {
  vi.useFakeTimers()
  roster = null
})
afterEach(() => {
  registerHostRoom(null)
  vi.useRealTimers()
})

function openPage({ isFirstVisit = false, isHost = false } = {}) {
  const worker = Object.assign(new EventTarget(), {
    controller: isFirstVisit ? null : ({} as ServiceWorker),
  })
  if (isHost) {
    registerHostRoom({
      getRoster: () => roster,
      applyRosterCommands: () => {},
      sendPrivate: () => {},
    })
  }
  const reload = vi.fn()
  reloadOnUpdate(worker as unknown as ServiceWorkerContainer, reload)
  return { reload, update: () => worker.dispatchEvent(new Event('controllerchange')) }
}

const setRoom = (next: RosterState | null) => {
  roster = next
  emitHostRoster(next)
}

it('moves a phone, or a host page just opened, to the new version', () => {
  const phone = openPage()
  vi.advanceTimersByTime(60_000)
  phone.update()
  expect(phone.reload).toHaveBeenCalledOnce()

  const host = openPage({ isHost: true })
  vi.advanceTimersByTime(5000)
  host.update()
  expect(host.reload).toHaveBeenCalledOnce()
})

it('leaves a first visit and a host page in use alone', () => {
  const first = openPage({ isFirstVisit: true })
  first.update()
  expect(first.reload).not.toHaveBeenCalled()

  const host = openPage({ isHost: true })
  vi.advanceTimersByTime(60_000)
  host.update()
  expect(host.reload).not.toHaveBeenCalled()
})

it('a host page with a room catches up once no room is open', () => {
  const { reload, update } = openPage({ isHost: true })
  setRoom(ROSTER)
  update()
  setRoom(null)
  expect(reload).not.toHaveBeenCalled()
  // Opened again right away
  setRoom(ROSTER)
  vi.advanceTimersByTime(5000)
  expect(reload).not.toHaveBeenCalled()
  setRoom(null)
  vi.advanceTimersByTime(1000)
  expect(reload).toHaveBeenCalledOnce()
})

it('a host page that is up to date stays when its room closes', () => {
  const { reload } = openPage({ isHost: true })
  setRoom(ROSTER)
  setRoom(null)
  vi.advanceTimersByTime(5000)
  expect(reload).not.toHaveBeenCalled()
})
