import { createContext, useContext } from 'react'
import type { PhoneSession } from './phonePlay'

export interface ViewerContextValue {
  nickname: string
  setNickname: (name: string) => void
  /** Shared big screen (`view=screen`): never act as, or show results of, one player */
  isScreen?: boolean
  /** Set once this phone's player has joined; games read it through `usePhone` */
  phone?: PhoneSession | null
}

export const ViewerContext = createContext<ViewerContextValue | null>(null)

export function useViewerContext(): ViewerContextValue | null {
  return useContext(ViewerContext)
}
