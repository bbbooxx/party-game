import { motion, MotionConfig } from 'framer-motion'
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
}: {
  state: CardProjectorState
  variant?: 'host' | 'projector'
}) {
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
        <div className={`flex shrink-0 items-center justify-between gap-2 tracking-wider ${isProjector ? 'text-sm lg:text-xl' : 'text-sm'}`}>
          <span>{phase === 'picking' ? '用手機選一份牌' : '公牌'}</span>
          <span className="tabular-nums" style={{ color: PAPER_THEME.inkMuted }}>
            {phase === 'picking' ? `已選 ${picked} / ${players.length}` : `剩 ${state.deckCount} 張`}
          </span>
        </div>

        {phase === 'picking' ? (
          <ol aria-label="蓋著的牌" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {piles.map((pile, i) => {
              const owner = players.find((p) => p.id === pile.ownerId)
              return (
                <li
                  key={i}
                  className={`flex min-w-0 flex-col items-center gap-1 rounded-xl border p-2 ${
                    pile.ownerId ? 'opacity-50' : ''
                  }`}
                  style={TILE_STYLE}
                >
                  <PlayingCard face={null} size={isProjector ? 'tv' : 'sm'} />
                  <span className={`text-lg leading-none tabular-nums ${isProjector ? 'lg:text-3xl' : ''}`}>{i + 1}</span>
                  <span className={`max-w-full truncate text-xs ${isProjector ? 'lg:text-lg' : ''}`} style={{ color: PAPER_THEME.inkMuted }}>
                    {pile.ownerId ? (owner?.name ?? '已選走') : `${state.handSize} 張`}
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
                className={`grid grid-cols-2 gap-2 ${isProjector ? 'md:grid-cols-3 lg:grid-cols-4' : ''}`}
              >
                {players.map((p) => (
                  <li
                    key={p.id}
                    className="flex min-w-0 flex-col gap-1.5 rounded-xl border px-2.5 py-1.5"
                    style={TILE_STYLE}
                  >
                    <span className={`flex items-center gap-1.5 text-sm ${isProjector ? 'lg:text-xl' : ''}`}>
                      {p.teamId && (
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: TEAM_META[p.teamId].color }}
                        />
                      )}
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      <span
                        className={`shrink-0 text-xs tabular-nums ${isProjector ? 'lg:text-base' : ''}`}
                        style={{ color: PAPER_THEME.inkMuted }}
                      >
                        {p.count} 張
                      </span>
                    </span>
                    {p.revealed.length > 0 && (
                      <span className="flex flex-wrap gap-1">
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
