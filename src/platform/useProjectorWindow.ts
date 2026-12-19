import { useCallback, useState } from 'react'
import { buildProjectorUrl } from './projectorUrl'

export interface ProjectorWindowState {
  popupBlocked: boolean
  openProjector: () => Window | null
}

export function useProjectorWindow(gameId: string): ProjectorWindowState {
  const [popupBlocked, setPopupBlocked] = useState(false)

  const openProjector = useCallback((): Window | null => {
    const url = buildProjectorUrl(undefined, gameId)
    const opened = window.open(
      url,
      'party-game-projector',
      'popup=yes,width=1280,height=720',
    )
    if (!opened) {
      setPopupBlocked(true)
      return null
    }
    setPopupBlocked(false)
    opened.focus?.()
    return opened
  }, [gameId])

  return { popupBlocked, openProjector }
}
