import { useEffect, useState } from 'react'
import { FullscreenButton } from '../../platform/FullscreenButton'
import { CARD_DEALER_GAME_ID } from '../../platform/games'
import { createSyncChannel, DEFAULT_SYNC_CHANNEL_NAME } from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { CardDealerStage } from './components/CardDealerStage'
import { isPicking, STANDBY_STATE } from './engine'
import { cardPhone } from './phone'
import type { CardProjectorState } from './types'

export function CardDealerProjector({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  initialState = null,
}: {
  channelName?: string
  initialState?: CardProjectorState | null
}) {
  const [state, setState] = useState<CardProjectorState>(() => initialState ?? STANDBY_STATE)
  const phone = cardPhone.usePhone()
  const onPickPile =
    phone && isPicking(state, phone.member.id)
      ? (pile: number) => phone.send({ type: 'pick', pile, dealId: state.dealId })
      : undefined
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  useEffect(() => {
    const channel = createSyncChannel<CardProjectorState>(channelName)
    const unsubscribe = channel.subscribe((message) => {
      if (message.gameId === CARD_DEALER_GAME_ID && message.type === 'SYNC_STATE') {
        setState(message.state)
      }
    })
    channel.postMessage({ type: 'PROJECTOR_READY', gameId: CARD_DEALER_GAME_ID })
    return () => {
      unsubscribe()
      channel.close()
    }
  }, [channelName])

  return (
    <div
      className="relative flex h-full min-h-0 w-full items-center justify-center overflow-hidden p-3 sm:p-6 landscape:p-2"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <CardDealerStage
        key={state.dealId}
        state={state}
        variant="projector"
        onPickPile={onPickPile}
      />
      <FullscreenButton
        isFullscreen={isFullscreen}
        onToggle={() => void toggleFullscreen()}
        variant="floating"
      />
    </div>
  )
}
