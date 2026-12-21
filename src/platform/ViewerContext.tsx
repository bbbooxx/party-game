import { createContext, useContext } from 'react'

export interface ViewerContextValue {
  nickname: string
  setNickname: (name: string) => void
}

export const ViewerContext = createContext<ViewerContextValue | null>(null)

export function useViewerContext(): ViewerContextValue | null {
  return useContext(ViewerContext)
}
