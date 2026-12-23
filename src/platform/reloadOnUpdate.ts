import { getHostRoom, subscribeHostRoster } from './hostRoom'

/** The new version takes over within seconds of opening a page; later a game may be going on. */
const HOST_RELOAD_WINDOW_MS = 30_000
/** Lets `room_closed` reach the phones first */
const ROOM_CLOSE_DELAY_MS = 1000

/**
 * After a deploy the service worker still opens the cached old version once, and an old phone
 * cannot read what a new host page sends (or the other way round). Reload as soon as the new
 * version takes over. A host page only does so when just opened and without a room, which a reload
 * would close for everyone; otherwise it catches up when its room closes.
 */
export function reloadOnUpdate(
  serviceWorker: Pick<ServiceWorkerContainer, 'controller' | 'addEventListener'> | undefined =
    navigator.serviceWorker,
  reload: () => void = () => window.location.reload(),
): void {
  // First visit: the page came from the network, so it is the new version already
  if (!serviceWorker?.controller) return
  const openedAt = Date.now()
  let isOutdated = false
  serviceWorker.addEventListener('controllerchange', () => {
    const host = getHostRoom()
    const isJustOpened = Date.now() - openedAt < HOST_RELOAD_WINDOW_MS
    if (!host || (isJustOpened && !host.getRoster())) reload()
    else isOutdated = true
  })
  subscribeHostRoster((roster) => {
    if (roster || !isOutdated) return
    window.setTimeout(() => {
      // A room opened again meanwhile: wait for that one to close
      if (!getHostRoom()?.getRoster()) reload()
    }, ROOM_CLOSE_DELAY_MS)
  })
}
