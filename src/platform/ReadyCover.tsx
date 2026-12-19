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

/** Spoiler-free "準備好了嗎？" cover shown before a puzzle is flipped open. */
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
      className="flex h-full w-full flex-col items-center justify-center gap-3 text-center select-none"
    >
      <Sparkles
        className={`opacity-70 ${isProjector ? 'h-14 w-14' : 'h-10 w-10'}`}
        style={{ color: PAPER_THEME.frameInnerGold }}
        aria-hidden="true"
      />
      <h2
        className={`tracking-[0.25em] ${
          isProjector ? 'text-5xl sm:text-6xl' : 'text-3xl sm:text-4xl'
        }`}
        style={{ color: PAPER_THEME.inkDefault }}
      >
        {title}
      </h2>
      <p
        className={`tracking-widest ${
          isProjector ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'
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
