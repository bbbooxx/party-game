import { Crown, Send } from 'lucide-react'
import { useState } from 'react'
import { TEAM_META, type TeamId } from '../../../platform/roomRoster'
import { PAPER_THEME } from '../../../platform/theme'
import { createEmptyNotes, cycleNoteState } from '../engine'
import type { DigitLength, GuessEntry, NoteState } from '../types'
import { NotePalette } from './NotePalette'

export interface RaceViewerPanelProps {
  teamId: TeamId
  isCaptain: boolean
  digitLength: DigitLength
  maxAttempts: number
  allowNotes: boolean
  guesses: GuessEntry[]
  error: string | null
  solved: boolean
  onSubmitGuess: (guess: string) => void
}

/**
 * Audience phone panel during 1A2B `race` mode.
 * - Shows this team's private guess history to all members of the team.
 * - Only the team captain sees the input box and submit button.
 */
export function RaceViewerPanel({
  teamId,
  isCaptain,
  digitLength,
  maxAttempts,
  allowNotes,
  guesses,
  error,
  solved,
  onSubmitGuess,
}: RaceViewerPanelProps) {
  const [input, setInput] = useState('')
  const [notes, setNotes] = useState<Record<string, NoteState>>(createEmptyNotes)
  const meta = TEAM_META[teamId]
  const reachedLimit = maxAttempts > 0 && guesses.length >= maxAttempts
  const canSubmit = isCaptain && !solved && !reachedLimit

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!canSubmit) return
    onSubmitGuess(input)
    setInput('')
  }

  return (
    <section
      aria-label="1A2B 本組競速面板"
      className="flex w-full shrink-0 flex-col gap-2 border-t px-3 py-2.5"
      style={{
        backgroundColor: PAPER_THEME.canvasBackground,
        borderColor: meta.color,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <span
            className="rounded-full px-2 py-0.5 font-medium text-white"
            style={{ backgroundColor: meta.color }}
          >
            {meta.label}
          </span>
          <span style={{ color: PAPER_THEME.inkMuted }}>
            已猜 {guesses.length}
            {maxAttempts > 0 ? ` / ${maxAttempts}` : ''} 次
          </span>
        </div>
        {isCaptain ? (
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]"
            style={{
              backgroundColor: '#FAF3E6',
              borderColor: '#B7791F',
              color: '#8C5B12',
            }}
          >
            <Crown className="h-3 w-3" aria-hidden="true" />
            隊長輸入
          </span>
        ) : (
          <span style={{ color: PAPER_THEME.inkMuted }}>
            由本組隊長代表送出
          </span>
        )}
      </div>

      {guesses.length > 0 && (
        <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
          {guesses.map((entry, idx) => (
            <span
              key={entry.id}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono text-xs tabular-nums"
              style={{
                backgroundColor:
                  entry.hint.a === digitLength
                    ? '#ECF7F1'
                    : PAPER_THEME.pageBackground,
                borderColor:
                  entry.hint.a === digitLength
                    ? '#2F855A'
                    : PAPER_THEME.frameInnerGold,
                color:
                  entry.hint.a === digitLength
                    ? '#166534'
                    : PAPER_THEME.inkDefault,
              }}
            >
              <span className="opacity-50">{idx + 1}.</span>
              <strong>{entry.guess}</strong>
              <span className="font-sans font-bold">{entry.hint.label}</span>
            </span>
          ))}
        </div>
      )}

      {allowNotes && (
        <NotePalette
          notes={notes}
          onToggleDigit={(digit) =>
            setNotes((prev) => ({
              ...prev,
              [digit]: cycleNoteState(prev[digit] ?? 'none'),
            }))
          }
          compact
        />
      )}

      {isCaptain && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              aria-label="隊長輸入猜測數字"
              disabled={!canSubmit}
              maxLength={digitLength}
              value={input}
              onChange={(e) =>
                setInput(e.target.value.replace(/\D/g, '').slice(0, digitLength))
              }
              placeholder={
                solved
                  ? '本組已猜中！'
                  : reachedLimit
                    ? '已達次數上限'
                    : `輸入 ${digitLength} 位不重複數字`
              }
              className="min-w-0 flex-1 rounded-xl border bg-transparent px-3 py-1.5 text-center font-mono text-base tracking-[0.2em] outline-none disabled:opacity-50"
              style={{
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.inkDefault,
              }}
            />
            <button
              type="submit"
              disabled={!canSubmit || input.length !== digitLength}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-medium tracking-wider text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              style={{ backgroundColor: meta.color }}
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              送出
            </button>
          </div>
          {error && (
            <p
              role="alert"
              className="text-center text-xs"
              style={{ color: '#C53030' }}
            >
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  )
}
