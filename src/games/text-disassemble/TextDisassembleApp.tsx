import { Send, Shuffle } from 'lucide-react'
import { useCallback, useState } from 'react'
import { PAPER_THEME } from '../../platform/theme'
import { PuzzleCanvas } from './components/PuzzleCanvas'
import {
  decomposeWord,
  MAX_PUZZLE_CHARS,
  sanitizeInput,
} from './idsDecomposer'
import { layoutParts } from './layoutEngine'
import { DEFAULT_PRESET } from './presets'
import type { LayoutResult, PartItem, PuzzlePreset } from './types'

interface TextDisassembleAppProps {
  initialPreset?: PuzzlePreset
  colorByChar?: boolean
}

export function TextDisassembleApp({
  initialPreset = DEFAULT_PRESET,
  colorByChar = false,
}: TextDisassembleAppProps) {
  const [activeParts, setActiveParts] = useState<PartItem[]>(initialPreset.parts)
  const [layout, setLayout] = useState<LayoutResult>(() =>
    layoutParts(initialPreset.parts),
  )
  const [rawInput, setRawInput] = useState('')

  const sanitizedPreview = sanitizeInput(rawInput, MAX_PUZZLE_CHARS)
  const charCount = Array.from(sanitizedPreview).length

  const handleReshuffle = useCallback(() => {
    setLayout(layoutParts(activeParts))
  }, [activeParts])

  const handleSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const result = decomposeWord(rawInput)
      if (result.parts.length === 0) return
      setActiveParts(result.parts)
      setLayout(layoutParts(result.parts))
    },
    [rawInput],
  )

  return (
    <div
      className="flex min-h-screen flex-col items-center justify-between px-4 py-6 sm:py-8"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <header className="flex flex-col items-center gap-1 text-center">
        <h1 className="text-2xl font-normal tracking-widest sm:text-3xl">
          文字解體
        </h1>
        <p
          className="text-sm tracking-wide"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          觀察散落的偏旁部件，拼出原本的詞彙
        </p>
      </header>

      <main className="my-4 flex w-full flex-1 flex-col items-center justify-center gap-4">
        <PuzzleCanvas layout={layout} colorByChar={colorByChar} />

        <form
          onSubmit={handleSubmit}
          className="flex w-full max-w-[min(86vw,560px)] items-center gap-2 rounded-2xl border px-3 py-2 shadow-sm"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
          }}
        >
          <input
            type="text"
            aria-label="題目詞彙"
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder="輸入 1～6 個中文字即時出題（自動過濾標點）"
            className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-base outline-none"
            style={{ color: PAPER_THEME.inkDefault }}
          />
          <span
            className="shrink-0 text-xs tabular-nums"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            {charCount} / {MAX_PUZZLE_CHARS}
          </span>
          <button
            type="submit"
            disabled={charCount === 0}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            style={{
              backgroundColor: PAPER_THEME.frameOuter,
              color: PAPER_THEME.canvasBackground,
            }}
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            出題
          </button>
        </form>
      </main>

      <footer className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={handleReshuffle}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border-2 px-6 py-2.5 text-base tracking-wider shadow-sm transition hover:opacity-90 active:scale-95"
          style={{
            backgroundColor: PAPER_THEME.frameOuter,
            borderColor: PAPER_THEME.frameInnerGold,
            color: PAPER_THEME.canvasBackground,
          }}
        >
          <Shuffle className="h-4 w-4" aria-hidden="true" />
          重新打亂
        </button>
      </footer>
    </div>
  )
}
