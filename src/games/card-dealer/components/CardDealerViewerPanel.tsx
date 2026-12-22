import { Plus } from 'lucide-react'
import { Fragment, useRef, useState } from 'react'
import { ActionButton } from '../../../platform/ActionButton'
import { PAPER_THEME } from '../../../platform/theme'
import { DOUBLE_CLICK_MS, getCardLabel } from '../engine'
import type { CardAction, CardProjectorState, HandCard } from '../types'
import { PlayingCard } from './PlayingCard'

function toggle(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
}

/** Audience phone panel for 發牌員: pick a pile, look at the own hand, draw and reveal. */
export function CardDealerViewerPanel({
  state,
  memberId,
  hand,
  onAction,
}: {
  state: CardProjectorState
  memberId: string
  /** This phone's own cards (null until synced). */
  hand: HandCard[] | null
  onAction: (action: CardAction) => void
}) {
  const [openIds, setOpenIds] = useState<string[]>([])
  const [triedPile, setTriedPile] = useState<number | null>(null)
  /** Revealing cannot be undone, so it has its own mode; a normal tap only turns the card. */
  const [selection, setSelection] = useState<string[] | null>(null)
  const lastSentAtRef = useRef(0)

  const me = state.players.find((p) => p.id === memberId)
  const myPile = state.piles.findIndex((p) => p.ownerId === memberId)
  const muted = { color: PAPER_THEME.inkMuted }

  const renderBody = () => {
    if (!me) {
      return (
        <p className="text-center text-sm" style={muted}>
          這局觀戰中，等主持人補發或下一局再加入
        </p>
      )
    }

    if (state.phase === 'picking' && myPile < 0) {
      const wasTaken = triedPile !== null && state.piles[triedPile]?.ownerId
      return (
        <>
          <p className="text-center text-sm" role="status">
            {wasTaken ? `${triedPile + 1} 號被選走了，請選別份` : '選一份牌，選了不能換'}
          </p>
          <div role="group" aria-label="選一份牌" className="grid grid-cols-4 gap-2">
            {state.piles.map((pile, i) => (
              <ActionButton
                key={i}
                disabled={pile.ownerId !== null}
                aria-label={`${i + 1} 號`}
                onClick={() => {
                  setTriedPile(i)
                  onAction({ type: 'pick', pile: i })
                }}
              >
                {i + 1}
              </ActionButton>
            ))}
          </div>
        </>
      )
    }

    if (!hand) {
      return (
        <p className="text-center text-sm" style={muted}>
          等待同步…
        </p>
      )
    }

    const isPlaying = state.phase === 'playing'
    const hiddenIds = hand.map((c) => c.id).filter((id) => !me.revealed.some((r) => r.id === id))
    const drawsLeft = Math.max(0, state.drawLimit - me.drawn)
    // 全部攤牌 by the host ends selecting, also for cards that arrive later
    if (selection && hiddenIds.length === 0) setSelection(null)
    const selectedIds = selection?.filter((id) => hiddenIds.includes(id)) ?? null
    const send = (action: CardAction) => {
      lastSentAtRef.current = Date.now()
      onAction(action)
    }
    // 補一張 appears where 攤開 was, and a fast sync can outrun the second tap, so `have` is not enough
    const draw = () => {
      if (Date.now() - lastSentAtRef.current < DOUBLE_CLICK_MS) return
      send({ type: 'draw', have: hand.length })
    }
    const reveal = (cardIds: string[]) => {
      send({ type: 'reveal', cardIds })
      setSelection(null)
    }

    return (
      <>
        <p className="text-center text-xs" style={muted}>
          {selectedIds
            ? '點選要攤開的牌，攤開後不能收回'
            : hand.length > 0 && hiddenIds.length === 0
              ? '手牌已全部攤開'
              : state.canPeek
                ? '點牌翻開，再點蓋回去'
                : '主持人還沒開放看牌'}
        </p>
        <ul aria-label="我的手牌" className="flex flex-wrap justify-center gap-2">
          {hand.map((card, i) => {
            const shown = me.revealed.find((r) => r.id === card.id)
            const face = shown?.face ?? (openIds.includes(card.id) ? card.face : null)
            const isSelected = selectedIds?.includes(card.id) ?? false
            return (
              <li key={card.id} className="flex flex-col items-center gap-0.5">
                <button
                  type="button"
                  aria-label={`第 ${i + 1} 張：${face ? getCardLabel(face) : '蓋著'}`}
                  aria-pressed={selectedIds ? isSelected : face !== null}
                  disabled={Boolean(shown) || (!selectedIds && !card.face)}
                  onClick={() =>
                    selectedIds
                      ? setSelection(toggle(selectedIds, card.id))
                      : setOpenIds((prev) => toggle(prev, card.id))
                  }
                  className={`cursor-pointer rounded-lg transition disabled:cursor-default ${
                    isSelected ? '-translate-y-1 ring-4 ring-[#B7791F]' : ''
                  }`}
                >
                  <PlayingCard face={face} />
                </button>
                {shown && (
                  <span className="text-xs" style={muted}>
                    已攤開
                  </span>
                )}
              </li>
            )
          })}
        </ul>
        {isPlaying && hiddenIds.length > 0 && (
          <div className="flex flex-wrap justify-center gap-2">
            {/* Keyed, with the disabled 攤開（0） in the middle: a double tap on 攤牌 must not reveal all */}
            {selectedIds ? (
              <Fragment key="reveal">
                <ActionButton onClick={() => reveal(hiddenIds)}>全部攤開</ActionButton>
                <ActionButton
                  variant="primary"
                  disabled={selectedIds.length === 0}
                  onClick={() => reveal(selectedIds)}
                >
                  攤開（{selectedIds.length}）
                </ActionButton>
                <ActionButton onClick={() => setSelection(null)}>取消</ActionButton>
              </Fragment>
            ) : (
              <Fragment key="hand">
                {state.drawLimit > 0 && (
                  <ActionButton
                    disabled={drawsLeft === 0 || state.deckCount === 0}
                    onClick={draw}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {state.deckCount === 0 ? '牌發完了' : `補一張（剩 ${drawsLeft} 次）`}
                  </ActionButton>
                )}
                <ActionButton variant="primary" onClick={() => setSelection([])}>
                  攤牌
                </ActionButton>
              </Fragment>
            )}
          </div>
        )}
      </>
    )
  }

  return (
    <section
      aria-label="發牌員 手機面板"
      className="flex max-h-[55dvh] w-full shrink-0 flex-col gap-2 overflow-y-auto border-t px-3 py-2.5"
      style={{
        backgroundColor: PAPER_THEME.canvasBackground,
        borderColor: PAPER_THEME.frameInnerGold,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      {renderBody()}
    </section>
  )
}
