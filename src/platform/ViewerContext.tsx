import { createContext, useContext } from 'react'

export interface ViewerContextValue {
  nickname: string
  setNickname: (name: string) => void
  /** Shared big screen (`view=screen`): never act as, or show results of, one player */
  isScreen?: boolean
}

export const ViewerContext = createContext<ViewerContextValue | null>(null)

export function useViewerContext(): ViewerContextValue | null {
  return useContext(ViewerContext)
}
