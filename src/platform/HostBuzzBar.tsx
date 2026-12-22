import { Hand } from 'lucide-react'
import type { BuzzEntry } from './roomSync'
import { BuzzControls } from './BuzzControls'
import { PAPER_THEME } from './theme'

export interface HostBuzzBarProps {
  entries: readonly BuzzEntry[]
  buzzOpen: boolean
  onToggleOpen: () => void
  onClear: () => void
}

export function HostBuzzBar({
  entries,
  buzzOpen,
  onToggleOpen,
  onClear,
}: HostBuzzBarProps) {
  return (
    <div
      role="region"
      aria-label="舉手順序"
      className="w-full border-b px-4 py-2"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        borderColor: PAPER_THEME.frameInnerGold,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span
            className="inline-flex items-center gap-1 text-xs tracking-widest"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            <Hand className="h-3.5 w-3.5" aria-hidden="true" />
            {buzzOpen ? '搶答開放中' : '搶答已鎖定'}
          </span>

          {entries.length === 0 ? (
            <span className="text-xs" style={{ color: PAPER_THEME.inkMuted }}>
              {buzzOpen ? '等待觀眾舉手…' : '按下「開放搶答」讓大家舉手'}
            </span>
          ) : (
            <ol className="flex flex-wrap items-center gap-1.5">
              {entries.map((entry, idx) => (
                <li
                  key={entry.clientId}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs tracking-wider"
                  style={{
                    backgroundColor:
                      idx === 0
                        ? PAPER_THEME.frameOuter
                        : PAPER_THEME.canvasBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color:
                      idx === 0
                        ? PAPER_THEME.canvasBackground
                        : PAPER_THEME.inkDefault,
                  }}
                >
                  <span className="tabular-nums opacity-80">{entry.order}.</span>
                  <span>{entry.name}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <BuzzControls
          buzzOpen={buzzOpen}
          buzzCount={entries.length}
          onToggleOpen={onToggleOpen}
          onClear={onClear}
        />
      </div>
    </div>
  )
}
