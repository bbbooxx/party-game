import type { ReactNode } from 'react'
import {
  PAPER_THEME,
  STAGE_HOST_SIZE_CLASS,
  STAGE_PROJECTOR_SIZE_CLASS,
} from './theme'

export interface StageFrameProps {
  variant?: 'host' | 'projector'
  role?: string
  ariaLabel?: string
  className?: string
  innerClassName?: string
  dataAttributes?: Record<string, string | number | boolean | undefined>
  children: ReactNode
}

/**
 * Shared square stage frame used across all 5 games for identical dimensions,
 * warm paper borders, and Safari flex/aspect-square overflow protection.
 */
export function StageFrame({
  variant = 'host',
  role,
  ariaLabel,
  className = '',
  innerClassName = '',
  dataAttributes,
  children,
}: StageFrameProps) {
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
