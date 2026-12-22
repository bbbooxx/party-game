import type { ButtonHTMLAttributes } from 'react'
import { PAPER_THEME } from './theme'

export interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * `primary`: the next step. `danger`: stops something running or confirms a
   * destructive step. `danger-outline`: the entry point that ends or closes something.
   */
  variant?: 'primary' | 'secondary' | 'danger' | 'danger-outline'
  /** `md`: action row, dialogs, notice pages. `sm`: inside cards and toolbars. */
  size?: 'md' | 'sm'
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
  danger: {
    backgroundColor: PAPER_THEME.danger,
    borderColor: PAPER_THEME.danger,
    color: PAPER_THEME.canvasBackground,
  },
  'danger-outline': {
    backgroundColor: PAPER_THEME.canvasBackground,
    borderColor: PAPER_THEME.danger,
    color: PAPER_THEME.danger,
  },
}

/** The only text button style; rules live in .scratch/ui-consistency-and-polish/spec.md. */
export function ActionButton({
  variant = 'secondary',
  size = 'md',
  className = '',
  style,
  ...props
}: ActionButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${size === 'sm' ? 'px-3 py-1.5' : 'px-4 py-2'} ${className}`}
      style={{ ...VARIANT_STYLE[variant], ...style }}
      {...props}
    />
  )
}
