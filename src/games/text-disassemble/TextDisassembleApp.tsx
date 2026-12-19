import { Shuffle } from 'lucide-react'
import { useCallback, useState } from 'react'
import { PAPER_THEME } from '../../platform/theme'
import { PuzzleCanvas } from './components/PuzzleCanvas'
import { layoutParts } from './layoutEngine'
import { DEFAULT_PRESET } from './presets'
import type { LayoutResult, PuzzlePreset } from './types'

interface TextDisassembleAppProps {
  initialPreset?: PuzzlePreset
  colorByChar?: boolean
}

export function TextDisassembleApp({
  initialPreset = DEFAULT_PRESET,
  colorByChar = false,
}: TextDisassembleAppProps) {
  const [preset] = useState<PuzzlePreset>(initialPreset)
  const [layout, setLayout] = useState<LayoutResult>(() =>
    layoutParts(initialPreset.parts),
  )

  const handleReshuffle = useCallback(() => {
    setLayout(layoutParts(preset.parts))
  }, [preset.parts])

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

      <main className="my-4 flex w-full flex-1 items-center justify-center">
        <PuzzleCanvas layout={layout} colorByChar={colorByChar} />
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
