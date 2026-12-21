import type { ReactNode } from 'react'
import {
  PAPER_THEME,
  STAGE_HOST_SIZE_CLASS,
  STAGE_PROJECTOR_SIZE_CLASS,
} from './theme'

export interface StageFrameProps {
  variant?: 'host' | 'projector'
  /** `square` (default) for game stages; `wide` for multi-column podium/draw stages. */
  layout?: 'square' | 'wide'
  wideMaxWidthClass?: string
  role?: string
  ariaLabel?: string
  className?: string
  innerClassName?: string
  dataAttributes?: Record<string, string | number | boolean | undefined>
  children: ReactNode
}

/**
 * Shared stage frame used across all games and room overlays for consistent
 * warm paper borders, double-frame tokens, and overflow protection.
 */
export function StageFrame({
  variant = 'host',
  layout = 'square',
  wideMaxWidthClass = 'max-w-4xl',
  role,
  ariaLabel,
  className = '',
  innerClassName = '',
  dataAttributes,
  children,
}: StageFrameProps) {
  if (layout === 'wide') {
    return (
      <div
        role={role}
        aria-label={ariaLabel}
        {...dataAttributes}
        className={`flex max-h-full w-full flex-col overflow-hidden rounded-2xl p-2.5 shadow-lg sm:p-3 ${wideMaxWidthClass} ${className}`.trim()}
        style={{ backgroundColor: PAPER_THEME.frameOuter }}
      >
        <div
          className={`flex min-h-0 flex-1 flex-col overflow-y-auto rounded-xl border-2 p-3 sm:p-5 ${innerClassName}`.trim()}
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
            fontFamily: PAPER_THEME.fontFamily,
          }}
        >
          {children}
        </div>
      </div>
    )
  }

  const sizeClass =
    variant === 'projector' ? STAGE_PROJECTOR_SIZE_CLASS : STAGE_HOST_SIZE_CLASS

  return (
    <div
      role={role}
      aria-label={ariaLabel}
      {...dataAttributes}
      className={`relative overflow-hidden rounded-2xl shadow-lg ${sizeClass} ${className}`.trim()}
      style={{ backgroundColor: PAPER_THEME.frameOuter }}
    >
      <div
        className={`absolute inset-2.5 overflow-hidden rounded-xl border-2 sm:inset-3 ${innerClassName}`.trim()}
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
          fontFamily: PAPER_THEME.fontFamily,
        }}
      >
        {children}
      </div>
    </div>
  )
}
