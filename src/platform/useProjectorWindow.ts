import { useCallback } from 'react'
import {
  openNamedWindow,
  useWindowNotice,
  type WindowNotice,
  type WindowOpenResult,
} from './openNamedWindow'
import { buildProjectorUrl } from './projectorUrl'
import { buildRoomScreenUrl } from './roomSync'

let activeHostRoomId: string | null = null

export function setActiveHostRoomId(roomId: string | null): void {
  activeHostRoomId = roomId
}

const PROJECTOR_FEATURES = 'popup=yes,width=1280,height=800'

export function openRoomProjectorWindow(roomId: string): WindowOpenResult {
  return openNamedWindow(
    buildRoomScreenUrl(roomId),
    'party-game-room-projector',
    PROJECTOR_FEATURES,
  )
}

export interface ProjectorWindowState {
  windowNotice: WindowNotice | null
  openProjector: () => void
}

export function useProjectorWindow(gameId: string): ProjectorWindowState {
  const { notice, report } = useWindowNotice()

  const openProjector = useCallback(() => {
    const result = activeHostRoomId
      ? openRoomProjectorWindow(activeHostRoomId)
      : openNamedWindow(
          buildProjectorUrl(undefined, gameId),
          'party-game-projector',
          PROJECTOR_FEATURES,
        )
    report(result, '投影視窗')
  }, [gameId, report])

  return { windowNotice: notice, openProjector }
}
