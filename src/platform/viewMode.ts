export type AppViewMode = 'solo' | 'host'

export function resolveInitialViewMode(): AppViewMode {
  if (typeof window === 'undefined') return 'solo'
  const params = new URLSearchParams(window.location.search)
  return params.get('mode') === 'host' ? 'host' : 'solo'
}
