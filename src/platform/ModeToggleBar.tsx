import { ShieldCheck, SlidersHorizontal } from 'lucide-react'
import type { ReactNode } from 'react'
import { PAPER_THEME } from './theme'
import type { AppViewMode } from './viewMode'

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

const SOLO_HOST_MODE_OPTIONS: readonly ModeToggleOption<AppViewMode>[] = [
  {
    value: 'solo',
    label: '單機遊玩',
    icon: <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  {
    value: 'host',
    label: '主持人控制台',
    icon: <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
]

export interface SoloHostModeToggleProps {
  ariaLabel?: string
  value: AppViewMode
  onChange: (value: AppViewMode) => void
}

/**
 * Shared 單機遊玩 / 主持人控制台 mode switcher used by all canonical-answer games.
 */
export function SoloHostModeToggle({
  ariaLabel = '遊玩模式',
  value,
  onChange,
}: SoloHostModeToggleProps) {
  return (
    <ModeToggleBar
      ariaLabel={ariaLabel}
      value={value}
      onChange={onChange}
      options={SOLO_HOST_MODE_OPTIONS}
    />
  )
}

/**
 * Shared segmented mode toggle bar rendered directly above the square stage
 * across all 5 games (e.g. 單機遊玩 / 主持人控制台, or 雙注音 / 主題＋單注音).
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
