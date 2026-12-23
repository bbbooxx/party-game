import { afterEach, expect, it, vi } from 'vitest'
import { registerHostRoom } from './hostRoom'
import { reloadOnUpdate } from './reloadOnUpdate'
import { createInitialRosterState } from './roomRoster'

afterEach(() => registerHostRoom(null))

function update({ isFirstVisit = false, isHosting = false } = {}) {
  const worker = Object.assign(new EventTarget(), {
    controller: isFirstVisit ? null : ({} as ServiceWorker),
  })
  if (isHosting) {
    registerHostRoom({
      getRoster: () => createInitialRosterState({ teamsEnabled: false, teamCount: 2 }),
      applyRosterCommands: () => {},
      sendPrivate: () => {},
    })
  }
  const reload = vi.fn()
  reloadOnUpdate(worker as unknown as ServiceWorkerContainer, reload)
  worker.dispatchEvent(new Event('controllerchange'))
  return reload
}

it('moves a page that opened from the cache to the new version', () => {
  expect(update()).toHaveBeenCalledOnce()
})

it('leaves a first visit and a host with an open room alone', () => {
  expect(update({ isFirstVisit: true })).not.toHaveBeenCalled()
  expect(update({ isHosting: true })).not.toHaveBeenCalled()
})
