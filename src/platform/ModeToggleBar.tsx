import type { ReactNode } from 'react'
import { PAPER_THEME } from './theme'

export interface ModeToggleOption<T extends string | number> {
  value: T
  label: string
  icon?: ReactNode
}

export interface ModeToggleBarProps<T extends string | number> {
  /** Shown on the left and used as the group's accessible name */
  label: string
  value: T
  options: readonly ModeToggleOption<T>[]
  onChange: (value: T) => void
  disabled?: boolean
}

/** Pick-one pill group. Use alone only where there is no room for a left label. */
export function PillGroup<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled,
}: ModeToggleBarProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex flex-wrap items-center gap-1 rounded-xl border p-0.5"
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
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-sm tracking-wider whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-60"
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
  )
}

/**
 * Pick-one settings row: label left, pills right. The in-game mode row (e.g. 雙注音 /
 * 主題＋單注音) is the first row of the settings card below the stage (ADR 0002).
 */
export function ModeToggleBar<T extends string | number>(props: ModeToggleBarProps<T>) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      <span className="text-xs tracking-wider" style={{ color: PAPER_THEME.inkMuted }}>
        {props.label}
      </span>
      <PillGroup {...props} />
    </div>
  )
}
