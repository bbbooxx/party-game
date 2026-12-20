import { Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'
import { PAPER_THEME } from './theme'

export interface ReadyCoverProps {
  title: string
  subtitle?: string
  /** Optional action buttons rendered under the subtitle */
  children?: ReactNode
  size?: 'host' | 'projector'
}

/**
 * Unified spoiler-free cover used by all 5 games for both 「準備好了嗎？」
 * round covers and projector standby screens.
 */
export function ReadyCover({
  title,
  subtitle = '準備好了嗎？',
  children,
  size = 'host',
}: ReadyCoverProps) {
  const isProjector = size === 'projector'
  return (
    <div
      role="region"
      aria-label="準備畫面"
      className="flex h-full w-full flex-col items-center justify-center gap-3 px-4 text-center select-none sm:gap-4"
    >
      <Sparkles
        className={`shrink-0 opacity-70 ${
          isProjector
            ? 'h-10 w-10 sm:h-14 sm:w-14 landscape:h-9 landscape:w-9'
            : 'h-9 w-9 sm:h-11 sm:w-11'
        }`}
        style={{ color: PAPER_THEME.frameInnerGold }}
        aria-hidden="true"
      />
      <h2
        className={`font-normal whitespace-nowrap tracking-[0.2em] ${
          isProjector
            ? 'text-[clamp(1.75rem,7vw,3.5rem)] landscape:text-[clamp(1.75rem,7dvh,3rem)]'
            : 'text-[clamp(1.6rem,6vw,2.5rem)]'
        }`}
        style={{ color: PAPER_THEME.inkDefault }}
      >
        {title}
      </h2>
      <p
        className={`tracking-widest ${
          isProjector
            ? 'text-sm sm:text-xl landscape:text-sm'
            : 'text-sm sm:text-base'
        }`}
        style={{ color: PAPER_THEME.inkMuted }}
      >
        {subtitle}
      </p>
      {children && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
          {children}
        </div>
      )}
    </div>
  )
}
