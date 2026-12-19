/**
 * Build the projector window URL while preserving host origin, subpath
 * (e.g. GitHub Pages `/repo-name/`), existing query parameters, and hash.
 */
export function buildProjectorUrl(
  currentHref?: string,
  gameId?: string,
): string {
  const href =
    currentHref ?? (typeof window !== 'undefined' ? window.location.href : '')
  if (!href) {
    const params = new URLSearchParams()
    if (gameId) params.set('game', gameId)
    params.set('mode', 'projector')
    return `?${params.toString()}`
  }
  const url = new URL(href)
  if (gameId) {
    url.searchParams.set('game', gameId)
  }
  url.searchParams.set('mode', 'projector')
  return url.toString()
}
