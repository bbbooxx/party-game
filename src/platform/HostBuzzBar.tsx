import { Hand, RotateCcw } from 'lucide-react'
import type { BuzzEntry } from './roomSync'
import { PAPER_THEME } from './theme'

export interface HostBuzzBarProps {
  entries: readonly BuzzEntry[]
  onClear: () => void
}

export function HostBuzzBar({ entries, onClear }: HostBuzzBarProps) {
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
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span
            className="inline-flex items-center gap-1 text-xs tracking-widest"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            <Hand className="h-3.5 w-3.5" aria-hidden="true" />
            舉手順序
          </span>

          {entries.length === 0 ? (
            <span className="text-xs" style={{ color: PAPER_THEME.inkMuted }}>
              等待觀眾舉手…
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

        <button
          type="button"
          disabled={entries.length === 0}
          onClick={onClear}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs tracking-wider transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
            color: PAPER_THEME.inkDefault,
          }}
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          清空
        </button>
      </div>
    </div>
  )
}
