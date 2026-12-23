import { createContext, useContext } from 'react'
import type { PhoneSession } from './phonePlay'

/** Null on the big screen, before joining, and without a room; games read it through `usePhone`. */
export const PhoneContext = createContext<PhoneSession | null>(null)

export function usePhoneSession(): PhoneSession | null {
  return useContext(PhoneContext)
}
