/**
 * Build the projector window URL while preserving host origin, subpath
 * (e.g. GitHub Pages `/repo-name/`), existing query parameters, and hash.
 */
export function buildProjectorUrl(currentHref?: string): string {
  const href =
    currentHref ?? (typeof window !== 'undefined' ? window.location.href : '')
  if (!href) {
    return '?mode=projector'
  }
  const url = new URL(href)
  url.searchParams.set('mode', 'projector')
  return url.toString()
}
