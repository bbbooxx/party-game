/** Leaves the current room / popup URL and loads the home (host) page. */
export function goHome(): void {
  const url = new URL(window.location.href)
  url.search = ''
  window.location.assign(url.toString())
}
