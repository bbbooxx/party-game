import type { ReactNode } from 'react'
import { PAPER_THEME } from './theme'

export interface ModeToggleOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
}

export interface ModeToggleBarProps<T extends string> {
  ariaLabel: string
  value: T
  options: readonly ModeToggleOption<T>[]
  onChange: (value: T) => void
}

/**
 * Shared segmented mode toggle bar rendered directly above the square stage
 * for games with in-game play modes (e.g. 雙注音 / 主題＋單注音, 開頭＋結尾 / 主題＋單字母).
 */
export function ModeToggleBar<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
}: ModeToggleBarProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex w-full items-center rounded-2xl border p-1 shadow-sm"
      style={{
        backgroundColor: PAPER_THEME.canvasBackground,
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
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm tracking-wider whitespace-nowrap transition hover:opacity-90 active:scale-[0.99]"
            style={{
              backgroundColor: isActive ? PAPER_THEME.frameOuter : 'transparent',
              color: isActive
                ? PAPER_THEME.canvasBackground
                : PAPER_THEME.inkDefault,
            }}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        )
      })}
    </div>
  )
}
