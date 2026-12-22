import type { ReactNode } from 'react'
import { PAPER_THEME } from './theme'

export interface ModeToggleOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
}

export interface ModeToggleBarProps<T extends string> {
  /** Shown on the left and used as the group's accessible name */
  label: string
  value: T
  options: readonly ModeToggleOption<T>[]
  onChange: (value: T) => void
}

/**
 * In-game mode row (e.g. 雙注音 / 主題＋單注音): first row of the settings card below
 * the stage, never above it, so every game's stage starts at the same height (ADR 0002).
 */
export function ModeToggleBar<T extends string>({
  label,
  value,
  options,
  onChange,
}: ModeToggleBarProps<T>) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      <span className="text-xs tracking-wider" style={{ color: PAPER_THEME.inkMuted }}>
        {label}
      </span>
      <div
        role="group"
        aria-label={label}
        className="inline-flex items-center gap-1 rounded-xl border p-0.5"
        style={{
          backgroundColor: PAPER_THEME.pageBackground,
          borderColor: PAPER_THEME.frameInnerGold,
        }}
      >
        {options.map((opt) => {
          const isActive = value === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={isActive}
              onClick={() => onChange(opt.value)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-sm tracking-wider whitespace-nowrap transition"
              style={{
                backgroundColor: isActive ? PAPER_THEME.frameOuter : 'transparent',
                color: isActive ? PAPER_THEME.canvasBackground : PAPER_THEME.inkDefault,
              }}
            >
              {opt.icon}
              {opt.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
