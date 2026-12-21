import { useCallback, useState } from 'react'
import { buildProjectorUrl } from './projectorUrl'
import { buildRoomScreenUrl } from './roomSync'

let activeHostRoomId: string | null = null

export function setActiveHostRoomId(roomId: string | null): void {
  activeHostRoomId = roomId
}

export function openRoomProjectorWindow(roomId: string): Window | null {
  const opened = window.open(
    buildRoomScreenUrl(roomId),
    'party-game-room-projector',
    'popup=yes,width=1280,height=800',
  )
  opened?.focus?.()
  return opened
}

export interface ProjectorWindowState {
  popupBlocked: boolean
  openProjector: () => Window | null
}

export function useProjectorWindow(gameId: string): ProjectorWindowState {
  const [popupBlocked, setPopupBlocked] = useState(false)

  const openProjector = useCallback((): Window | null => {
    const opened = activeHostRoomId
      ? openRoomProjectorWindow(activeHostRoomId)
      : window.open(
          buildProjectorUrl(undefined, gameId),
          'party-game-projector',
          'popup=yes,width=1280,height=800',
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
