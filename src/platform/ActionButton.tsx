import type { ButtonHTMLAttributes } from 'react'
import { PAPER_THEME } from './theme'

export interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `primary`: the one next step of the current phase. Everything else is `secondary`. */
  variant?: 'primary' | 'secondary'
}

const VARIANT_STYLE = {
  primary: {
    backgroundColor: PAPER_THEME.frameOuter,
    borderColor: PAPER_THEME.frameOuter,
    color: PAPER_THEME.canvasBackground,
  },
  secondary: {
    backgroundColor: PAPER_THEME.canvasBackground,
    borderColor: PAPER_THEME.frameInnerGold,
    color: PAPER_THEME.inkDefault,
  },
}

/** Button for the action row under the stage; icon rules live in ADR 0002. */
export function ActionButton({
  variant = 'secondary',
  className = '',
  style,
  ...props
}: ActionButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
      style={{ ...VARIANT_STYLE[variant], ...style }}
      {...props}
    />
  )
}
