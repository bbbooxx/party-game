import { createEmitter } from '../../platform/hostRoom'
import type { CardAction } from './types'

/** Phone actions relayed by App.tsx from the room transport. */
export const { emit: emitCardAction, subscribe: subscribeCardAction } = createEmitter<{
  clientId: string
  dealId: number
  action: CardAction
}>()
