import { ChevronDown, ChevronUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { PAPER_THEME } from './theme'

export interface CollapsibleCardProps {
  title: string
  /** Region name when it differs from the title */
  label?: string
  /** Small extra shown next to the title */
  badge?: ReactNode
  open: boolean
  onToggle: () => void
  children: ReactNode
}

/** Host-only card: the whole header row toggles it. Callers start it closed (ADR 0004). */
export function CollapsibleCard({
  title,
  label = title,
  badge,
  open,
  onToggle,
  children,
}: CollapsibleCardProps) {
  const Chevron = open ? ChevronUp : ChevronDown
  return (
    <section
      aria-label={label}
      className="w-full rounded-2xl border shadow-sm"
      style={{
        backgroundColor: PAPER_THEME.canvasBackground,
        borderColor: PAPER_THEME.frameInnerGold,
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center justify-between gap-2 p-4 text-left text-xs tracking-wider"
        style={{ color: PAPER_THEME.inkMuted }}
      >
        <span className="flex items-center gap-2">
          {title}
          {badge}
        </span>
        <Chevron className="h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
      {open && <div className="flex flex-col gap-3 px-4 pb-4">{children}</div>}
    </section>
  )
}
