import { motion, MotionConfig } from 'framer-motion'
import { ReadyCover } from '../../../platform/ReadyCover'
import { PAPER_THEME } from '../../../platform/theme'
import type { WordCueRound } from '../types'

export interface WordCueStageProps {
  round: WordCueRound
  variant?: 'host' | 'projector'
  covered?: boolean
}

export function WordCueStage({
  round,
  variant = 'host',
  covered = false,
}: WordCueStageProps) {
  const isProjector = variant === 'projector'
  const isBookend = round.mode === 'bookend'

  return (
    <MotionConfig reducedMotion="user">
      <div
        role="region"
        aria-label="英文聯想搶答舞台"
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
            isProjector
              ? 'min-h-[min(68vh,560px)]'
              : 'min-h-[300px] sm:min-h-[360px]'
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
            頭尾拼字
          </span>

          {covered ? (
            <ReadyCover
              title="頭尾拼字"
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
                className={`tracking-[0.12em] ${
                  isProjector ? 'text-2xl sm:text-4xl' : 'text-lg sm:text-2xl'
                }`}
                data-testid="word-cue-topic"
              >
                {round.topic}
              </span>
            </motion.div>
          )}

          <div
            className={`flex w-full items-center justify-center ${
              isBookend ? 'gap-3 sm:gap-6' : 'gap-0'
            }`}
          >
            {round.letters.map((letter, index) => {
              const slotVersion = round.letterVersions[index] ?? round.roundId
              const slotLabel =
                isBookend && index === 1 ? '結尾' : '開頭'

              return (
                <div
                  key={`slot-wrap-${index}`}
                  className="contents"
                >
                  {isBookend && index === 1 && (
                    <span
                      aria-hidden="true"
                      className={`shrink-0 leading-none select-none ${
                        isProjector
                          ? 'text-4xl sm:text-6xl'
                          : 'text-3xl sm:text-5xl'
                      }`}
                      style={{ color: PAPER_THEME.inkMuted }}
                    >
                      …
                    </span>
                  )}

                  <motion.div
                    key={`slot-${index}-v${slotVersion}`}
                    initial={{ opacity: 0, rotateY: -65, scale: 0.88 }}
                    animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                    transition={{
                      type: 'spring',
                      stiffness: 320,
                      damping: 24,
                      delay: isBookend ? index * 0.06 : 0,
                    }}
                    className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border-2 shadow-md select-none sm:gap-2 ${
                      isProjector
                        ? isBookend
                          ? 'w-[min(34vw,280px)] sm:w-[min(32vw,310px)]'
                          : 'w-[min(52vw,340px)]'
                        : isBookend
                          ? 'w-[min(34vw,210px)] sm:w-[min(30vw,230px)]'
                          : 'w-[min(48vw,240px)] sm:w-[260px]'
                    }`}
                    style={{
                      backgroundColor: PAPER_THEME.canvasBackground,
                      borderColor: PAPER_THEME.frameInnerGold,
                      color: PAPER_THEME.inkDefault,
                    }}
                  >
                    <span
                      className={`rounded-full px-2.5 py-0.5 tracking-[0.2em] ${
                        isProjector
                          ? 'text-xs sm:text-sm'
                          : 'text-[11px] sm:text-xs'
                      }`}
                      style={{
                        backgroundColor: PAPER_THEME.pageBackground,
                        color: PAPER_THEME.inkMuted,
                      }}
                    >
                      {slotLabel}
                    </span>
                    <span
                      data-testid="word-cue-letter"
                      className={`leading-none font-normal ${
                        isProjector
                          ? 'text-[clamp(4.5rem,13vw,9.5rem)]'
                          : 'text-[clamp(3.75rem,11vw,6.75rem)]'
                      }`}
                    >
                      {letter.toUpperCase()}
                    </span>
                  </motion.div>
                </div>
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
