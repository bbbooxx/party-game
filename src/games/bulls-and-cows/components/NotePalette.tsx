import { ALL_DIGITS } from '../engine'
import type { NoteState } from '../types'
import { PAPER_THEME } from '../../../platform/theme'

export interface NotePaletteProps {
  notes: Record<string, NoteState>
  onToggleDigit: (digit: string) => void
  compact?: boolean
}

/**
 * Interactive 0-9 scratchpad toggled by the host's `開放推理筆記` switch.
 * Always renders in a single 10-column row even on narrow mobile screens.
 */
export function NotePalette({
  notes,
  onToggleDigit,
  compact = false,
}: NotePaletteProps) {
  return (
    <div
      role="group"
      aria-label="推理筆記"
      className="grid w-full grid-cols-10 gap-1"
    >
      {ALL_DIGITS.map((digit) => {
        const state = notes[digit] ?? 'none'
        const isExcluded = state === 'excluded'
        const isConfirmed = state === 'confirmed'
        return (
          <button
            key={digit}
            type="button"
            aria-label={`數字 ${digit} 標記（${
              isExcluded ? '已排除' : isConfirmed ? '已確定' : '未標記'
            }）`}
            onClick={() => onToggleDigit(digit)}
            className={`inline-flex aspect-square w-full max-w-9 cursor-pointer items-center justify-center justify-self-center rounded-lg border font-semibold tabular-nums transition active:scale-95 ${
              compact ? 'text-[11px] sm:text-xs' : 'text-xs sm:text-sm'
            } ${isExcluded ? 'line-through opacity-45' : ''}`}
            style={{
              backgroundColor: isConfirmed
                ? '#ECF7F1'
                : isExcluded
                  ? '#EDF0F5'
                  : PAPER_THEME.canvasBackground,
              borderColor: isConfirmed
                ? '#2F855A'
                : isExcluded
                  ? '#94A3B8'
                  : PAPER_THEME.frameInnerGold,
              color: isConfirmed
                ? '#166534'
                : isExcluded
                  ? '#64748B'
                  : PAPER_THEME.inkDefault,
            }}
          >
            {digit}
          </button>
        )
      })}
    </div>
  )
}
