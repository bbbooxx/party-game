import { getHostRoom } from './hostRoom'

/**
 * After a deploy the service worker still opens the cached old version once, and an old phone
 * cannot read what a new host page sends (or the other way round). Reload as soon as the new
 * version takes over. Not while hosting a room: a reload would close it for everyone.
 */
export function reloadOnUpdate(
  serviceWorker: Pick<ServiceWorkerContainer, 'controller' | 'addEventListener'> | undefined =
    navigator.serviceWorker,
  reload: () => void = () => window.location.reload(),
): void {
  // First visit: the page came from the network, so it is the new version already
  if (!serviceWorker?.controller) return
  serviceWorker.addEventListener('controllerchange', () => {
    if (!getHostRoom()?.getRoster()) reload()
  })
}
