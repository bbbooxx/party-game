import { motion, MotionConfig } from 'framer-motion'
import { useState } from 'react'
import { ReadyCover } from '../../../platform/ReadyCover'
import { TEAM_META } from '../../../platform/roomRoster'
import { StageFrame } from '../../../platform/StageFrame'
import { PAPER_THEME } from '../../../platform/theme'
import type { CardProjectorState } from '../types'
import { PlayingCard } from './PlayingCard'

const TILE_STYLE = {
  backgroundColor: PAPER_THEME.pageBackground,
  borderColor: PAPER_THEME.frameInnerGold,
}

export function CardDealerStage({
  state,
  variant = 'host',
  onPickPile,
}: {
  state: CardProjectorState
  variant?: 'host' | 'projector'
  /** Set on a phone that still has to pick: the piles become buttons */
  onPickPile?: (pile: number) => void
}) {
  const [triedPile, setTriedPile] = useState<number | null>(null)
  const { phase, players, piles, community } = state
  if (phase === 'lobby') {
    return (
      <StageFrame variant={variant} role="region" ariaLabel="發牌員舞台">
        <ReadyCover title="發牌員" subtitle="主持人準備發牌" size={variant} />
      </StageFrame>
    )
  }

  const isProjector = variant === 'projector'
  /** Few enough players for large hands on the big screen without scrolling */
  const isRoomy = isProjector && players.length <= 4
  const wasTaken = onPickPile && triedPile !== null && piles[triedPile]?.ownerId
  const picked = players.filter((p) => piles.some((pile) => pile.ownerId === p.id)).length

  return (
    <StageFrame
      variant={variant}
      // The host page keeps the square frame so switching games does not move the page
      layout={isProjector ? 'wide' : 'square'}
      wideMaxWidthClass="max-w-6xl"
      role="region"
      ariaLabel="發牌員舞台"
    >
      <div
        className={`flex w-full flex-col gap-3 ${isProjector ? '' : 'h-full overflow-y-auto p-3 sm:p-4'}`}
      >
        <div
          className={`flex shrink-0 items-center justify-between gap-2 text-sm tracking-wider ${isProjector ? 'lg:text-xl' : ''}`}
        >
          {phase === 'picking' ? (
            <span role="status">
              {wasTaken ? '這組被選走了，請選別組' : `從裝置選一組牌・每組 ${state.handSize} 張`}
            </span>
          ) : (
            <span>公牌</span>
          )}
          <span className="shrink-0 tabular-nums" style={{ color: PAPER_THEME.inkMuted }}>
            {phase === 'picking' ? `已選 ${picked} / ${players.length}` : `剩 ${state.deckCount} 張`}
          </span>
        </div>

        {phase === 'picking' ? (
          <ol
            aria-label="蓋著的牌"
            className="flex flex-1 flex-wrap content-center justify-center gap-2"
          >
            {piles.map((pile, i) => {
              const owner = players.find((p) => p.id === pile.ownerId)
              return (
                <li
                  key={i}
                  className="flex w-16 flex-col items-center gap-0.5 sm:w-[5.5rem]"
                >
                  <button
                    type="button"
                    aria-label={`第 ${i + 1} 組`}
                    disabled={!onPickPile || pile.ownerId !== null}
                    onClick={() => {
                      setTriedPile(i)
                      onPickPile?.(i)
                    }}
                    className={`rounded-lg transition enabled:cursor-pointer enabled:active:scale-95 ${
                      pile.ownerId ? 'opacity-40' : ''
                    }`}
                  >
                    <PlayingCard face={null} size="lg" />
                  </button>
                  {/* Always takes a line, so picking does not move the other piles */}
                  <span className="h-5 max-w-full truncate text-xs leading-5 sm:text-sm">
                    {pile.ownerId && (owner?.name ?? '已選走')}
                  </span>
                </li>
              )
            })}
          </ol>
        ) : (
          <MotionConfig reducedMotion="user">
            {/* Takes the free space, so the first card lands in the middle and later ones push it aside */}
            <ul
              aria-label="公牌"
              className="flex min-h-14 flex-[1_0_auto] flex-wrap content-center items-center justify-center gap-2"
            >
              {community.length === 0 ? (
                <li className="text-sm" style={{ color: PAPER_THEME.inkMuted }}>
                  還沒翻公牌
                </li>
              ) : (
                community.map((card) => (
                  <motion.li
                    key={card.id}
                    layout
                    initial={{ opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.35 }}
                  >
                    <PlayingCard
                      face={card.face}
                      size={isProjector && players.length === 0 ? 'xl' : 'lg'}
                    />
                  </motion.li>
                ))
              )}
            </ul>
            {players.length > 0 && (
              <ul
                aria-label="玩家的牌"
                className="flex shrink-0 flex-wrap items-start justify-center gap-1.5"
              >
                {players.map((p) => (
                  <li
                    key={p.id}
                    className="flex max-w-full min-w-0 flex-col gap-1 rounded-lg border px-2 py-0.5"
                    style={TILE_STYLE}
                  >
                    <span className={`flex items-center gap-1.5 text-xs ${isProjector ? 'lg:text-base' : ''}`}>
                      {p.teamId && (
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: TEAM_META[p.teamId].color }}
                        />
                      )}
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      <span
                        className="shrink-0 tabular-nums"
                        style={{ color: PAPER_THEME.inkMuted }}
                      >
                        {p.count} 張
                      </span>
                    </span>
                    {p.revealed.length > 0 && (
                      <span className="flex flex-wrap gap-1 pb-1">
                        {p.revealed.map((card) => (
                          <PlayingCard key={card.id} face={card.face} size={isRoomy ? 'tv' : 'sm'} />
                        ))}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </MotionConfig>
        )}
      </div>
    </StageFrame>
  )
}
