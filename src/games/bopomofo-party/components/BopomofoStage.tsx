import { motion, MotionConfig } from 'framer-motion'
import { ReadyCover } from '../../../platform/ReadyCover'
import { PAPER_THEME } from '../../../platform/theme'
import type { BopomofoRound } from '../types'

export interface BopomofoStageProps {
  round: BopomofoRound
  variant?: 'host' | 'projector'
  covered?: boolean
}

export function BopomofoStage({
  round,
  variant = 'host',
  covered = false,
}: BopomofoStageProps) {
  const isProjector = variant === 'projector'
  const isPair = round.mode === 'pair'

  return (
    <MotionConfig reducedMotion="user">
      <div
        role="region"
        aria-label="注音搶答舞台"
        data-mode={round.mode}
        data-round-id={round.roundId}
        data-covered={covered}
        className={`w-full rounded-2xl p-2.5 shadow-lg sm:p-3 ${
          isProjector
            ? 'max-w-[min(92vw,920px)]'
            : 'max-w-[min(92vw,720px)]'
        }`}
        style={{ backgroundColor: PAPER_THEME.frameOuter }}
      >
        <div
          className={`relative flex w-full flex-col items-center justify-center rounded-xl border-2 px-4 py-8 sm:px-8 sm:py-12 ${
            isProjector ? 'min-h-[min(68vh,560px)]' : 'min-h-[300px] sm:min-h-[360px]'
          }`}
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
            fontFamily: PAPER_THEME.fontFamily,
          }}
        >
          <span
            className="pointer-events-none absolute top-4 left-5 text-xs tracking-[0.28em] opacity-55 select-none sm:text-sm"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            詞擅團體
          </span>

          {covered ? (
            <ReadyCover
              title="詞擅團體"
              subtitle="下一題準備好了嗎？"
              size={variant}
            />
          ) : (
          <>
          {round.mode === 'topic' && round.topic && (
            <motion.div
              key={`topic-${round.topicVersion ?? 1}-${round.topic}`}
              initial={{ opacity: 0, y: -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="mb-6 rounded-full border-2 px-6 py-2 text-center shadow-sm sm:mb-8 sm:px-8 sm:py-2.5"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.frameOuter,
              }}
            >
              <span
                className={`tracking-[0.2em] ${
                  isProjector ? 'text-2xl sm:text-4xl' : 'text-xl sm:text-3xl'
                }`}
                data-testid="bopomofo-topic"
              >
                {round.topic}
              </span>
            </motion.div>
          )}

          <div
            className={`flex w-full items-center justify-center ${
              isPair ? 'gap-5 sm:gap-10' : 'gap-0'
            }`}
          >
            {round.symbols.map((symbol, index) => {
              const slotVersion = round.symbolVersions?.[index] ?? round.roundId
              return (
              <motion.div
                key={`slot-${index}-v${slotVersion}`}
                initial={{ opacity: 0, rotateY: -65, scale: 0.88 }}
                animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                transition={{
                  type: 'spring',
                  stiffness: 320,
                  damping: 24,
                  delay: isPair ? index * 0.06 : 0,
                }}
                className={`flex aspect-square items-center justify-center rounded-2xl border-2 shadow-md select-none ${
                  isProjector
                    ? isPair
                      ? 'w-[min(36vw,290px)] sm:w-[min(34vw,320px)]'
                      : 'w-[min(52vw,340px)]'
                    : isPair
                      ? 'w-[min(36vw,220px)] sm:w-[min(32vw,240px)]'
                      : 'w-[min(48vw,240px)] sm:w-[260px]'
                }`}
                style={{
                  backgroundColor: PAPER_THEME.canvasBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <span
                  data-testid="bopomofo-symbol"
                  className={`leading-none font-normal ${
                    isProjector
                      ? 'text-[clamp(4.5rem,14vw,10.5rem)]'
                      : 'text-[clamp(4rem,12vw,7.5rem)]'
                  }`}
                >
                  {symbol}
                </span>
              </motion.div>
              )
            })}
          </div>
          </>
          )}
        </div>
      </div>
    </MotionConfig>
  )
}
