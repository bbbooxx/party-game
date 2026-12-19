import {
  Dices,
  Minus,
  Plus,
  RotateCcw,
  Send,
  Shuffle,
  Sparkles,
  Undo2,
} from 'lucide-react'
import { useCallback, useState } from 'react'
import { getCharColor, PAPER_THEME } from '../../platform/theme'
import { ExportCardActions } from './components/ExportCardActions'
import { PuzzleCanvas } from './components/PuzzleCanvas'
import {
  createSettingsForDifficulty,
  DIFFICULTY_LABELS,
} from './difficulty'
import {
  canCollapseCharTree,
  canExpandCharTree,
  collapseCharTreeOneLevel,
  decomposeWord,
  expandCharTreeOneLevel,
  MAX_PUZZLE_CHARS,
  sanitizeInput,
} from './idsDecomposer'
import { layoutParts } from './layoutEngine'
import {
  ALL_CATEGORIES,
  DEFAULT_PRESET,
  pickRandomPreset,
  PRESET_CATEGORIES,
} from './presets'
import type {
  CharTree,
  DifficultyLevel,
  GameSettings,
  LayoutResult,
  PartItem,
  PuzzlePhase,
  PuzzlePreset,
} from './types'

interface TextDisassembleAppProps {
  initialPreset?: PuzzlePreset
  colorByChar?: boolean
}

const DIFFICULTY_ORDER: readonly DifficultyLevel[] = ['easy', 'normal', 'hard']

function buildInitialTrees(
  preset: PuzzlePreset,
  fineDecompose: boolean,
): CharTree[] {
  const decomposed = decomposeWord(preset.answer, {
    depth: fineDecompose ? 'fine' : 'standard',
  })
  return decomposed.chars
}

function getPartsFromTrees(
  trees: CharTree[],
  fallbackParts: PartItem[],
): PartItem[] {
  if (trees.length === 0) return fallbackParts
  return trees.flatMap((t) => t.parts)
}

export function TextDisassembleApp({
  initialPreset = DEFAULT_PRESET,
  colorByChar,
}: TextDisassembleAppProps) {
  const [settings, setSettings] = useState<GameSettings>(() => {
    const base = createSettingsForDifficulty('normal')
    return colorByChar === undefined ? base : { ...base, colorByChar }
  })
  const [activeWord, setActiveWord] = useState<string>(initialPreset.answer)
  const [activePresetId, setActivePresetId] = useState<string | null>(
    initialPreset.id,
  )
  const [selectedCategory, setSelectedCategory] =
    useState<string>(ALL_CATEGORIES)
  const [charTrees, setCharTrees] = useState<CharTree[]>(() =>
    buildInitialTrees(initialPreset, false),
  )
  const [layout, setLayout] = useState<LayoutResult>(() => {
    const initialTrees = buildInitialTrees(initialPreset, false)
    const parts = getPartsFromTrees(initialTrees, initialPreset.parts)
    return layoutParts(parts, { enableTransform: false })
  })
  const [rawInput, setRawInput] = useState('')
  const [phase, setPhase] = useState<PuzzlePhase>('scrambled')
  const [revealRunId, setRevealRunId] = useState(0)
  const [skipColorPhase, setSkipColorPhase] = useState(false)

  const activeParts = getPartsFromTrees(charTrees, initialPreset.parts)
  const answerChars = Array.from(activeWord)
  const activeCharCount =
    charTrees.length > 0 ? charTrees.length : answerChars.length

  const sanitizedPreview = sanitizeInput(rawInput, MAX_PUZZLE_CHARS)
  const inputCharCount = Array.from(sanitizedPreview).length

  const handleReveal = useCallback(() => {
    setSkipColorPhase(settings.colorByChar)
    setPhase('revealed')
    setRevealRunId((id) => id + 1)
  }, [settings.colorByChar])

  const handleReplayReveal = useCallback(() => {
    setSkipColorPhase(settings.colorByChar)
    setPhase('revealed')
    setRevealRunId((id) => id + 1)
  }, [settings.colorByChar])

  const handleRestoreScrambled = useCallback(() => {
    setPhase('scrambled')
  }, [])

  const handleReshuffle = useCallback(() => {
    setPhase('scrambled')
    setLayout(
      layoutParts(activeParts, { enableTransform: settings.enableTransform }),
    )
  }, [activeParts, settings.enableTransform])

  const handleSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const result = decomposeWord(rawInput, {
        depth: settings.fineDecompose ? 'fine' : 'standard',
      })
      if (result.parts.length === 0) return
      setPhase('scrambled')
      setActiveWord(result.sanitized)
      setActivePresetId(null)
      setCharTrees(result.chars)
      setLayout(
        layoutParts(result.parts, {
          enableTransform: settings.enableTransform,
        }),
      )
    },
    [rawInput, settings.enableTransform, settings.fineDecompose],
  )

  const handleSelectDifficulty = useCallback(
    (level: DifficultyLevel) => {
      const nextSettings = createSettingsForDifficulty(level)
      setSettings(nextSettings)
      setPhase('scrambled')

      const result = decomposeWord(activeWord, {
        depth: nextSettings.fineDecompose ? 'fine' : 'standard',
      })
      const nextTrees = result.chars
      const nextParts = getPartsFromTrees(nextTrees, initialPreset.parts)
      setCharTrees(nextTrees)
      setLayout(
        layoutParts(nextParts, {
          enableTransform: nextSettings.enableTransform,
        }),
      )
    },
    [activeWord, initialPreset.parts],
  )

  const handleToggleSetting = useCallback(
    (
      key: 'colorByChar' | 'showCharCount' | 'fineDecompose' | 'enableTransform',
    ) => {
      setSettings((prev) => {
        const nextValue = !prev[key]
        const nextSettings: GameSettings = { ...prev, [key]: nextValue }

        if (key === 'fineDecompose') {
          setPhase('scrambled')
          const result = decomposeWord(activeWord, {
            depth: nextValue ? 'fine' : 'standard',
          })
          const nextTrees = result.chars
          const nextParts = getPartsFromTrees(nextTrees, initialPreset.parts)
          setCharTrees(nextTrees)
          setLayout(
            layoutParts(nextParts, {
              enableTransform: nextSettings.enableTransform,
            }),
          )
        } else if (key === 'enableTransform') {
          setPhase('scrambled')
          setLayout(
            layoutParts(activeParts, {
              enableTransform: nextValue,
            }),
          )
        }

        return nextSettings
      })
    },
    [activeParts, activeWord, initialPreset.parts],
  )

  const handleTweakChar = useCallback(
    (charIndex: number, action: 'expand' | 'collapse') => {
      setPhase('scrambled')
      setCharTrees((prevTrees) => {
        const nextTrees = prevTrees.map((tree) => {
          if (tree.charIndex !== charIndex) return tree
          return action === 'expand'
            ? expandCharTreeOneLevel(tree)
            : collapseCharTreeOneLevel(tree)
        })
        const nextParts = nextTrees.flatMap((t) => t.parts)
        setLayout(
          layoutParts(nextParts, {
            enableTransform: settings.enableTransform,
          }),
        )
        return nextTrees
      })
    },
    [settings.enableTransform],
  )

  const handleDrawRandomPreset = useCallback(() => {
    const picked = pickRandomPreset({
      category: selectedCategory,
      excludeId: activePresetId ?? undefined,
    })
    const result = decomposeWord(picked.answer, {
      depth: settings.fineDecompose ? 'fine' : 'standard',
    })
    setPhase('scrambled')
    setActiveWord(picked.answer)
    setActivePresetId(picked.id)
    setCharTrees(result.chars)
    setLayout(
      layoutParts(result.parts, {
        enableTransform: settings.enableTransform,
      }),
    )
  }, [
    activePresetId,
    selectedCategory,
    settings.enableTransform,
    settings.fineDecompose,
  ])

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

      <main className="my-4 flex w-full max-w-[min(92vw,560px)] flex-1 flex-col items-center justify-center gap-4">
        <PuzzleCanvas
          layout={layout}
          answerChars={answerChars}
          colorByChar={settings.colorByChar}
          showCharCount={settings.showCharCount}
          charCount={activeCharCount}
          phase={phase}
          revealRunId={revealRunId}
          skipColorPhase={skipColorPhase}
        />

        {/* Difficulty presets + 4 independent switches */}
        <section
          aria-label="難度與提示設定"
          className="flex w-full flex-col gap-3 rounded-2xl border p-3.5 shadow-sm"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className="text-xs tracking-wider"
              style={{ color: PAPER_THEME.inkMuted }}
            >
              難度預設
            </span>
            <div className="flex items-center gap-1.5" role="group" aria-label="難度分級">
              {DIFFICULTY_ORDER.map((level) => {
                const isActive = settings.difficulty === level
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleSelectDifficulty(level)}
                    className="cursor-pointer rounded-xl border px-3.5 py-1.5 text-sm tracking-wider transition hover:opacity-90 active:scale-95"
                    style={{
                      backgroundColor: isActive
                        ? PAPER_THEME.frameOuter
                        : PAPER_THEME.pageBackground,
                      borderColor: isActive
                        ? PAPER_THEME.frameInnerGold
                        : PAPER_THEME.frameInnerGold,
                      color: isActive
                        ? PAPER_THEME.canvasBackground
                        : PAPER_THEME.inkDefault,
                    }}
                  >
                    {DIFFICULTY_LABELS[level]}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                ['colorByChar', '同字同色'],
                ['showCharCount', '字數提示'],
                ['fineDecompose', '進階細拆'],
                ['enableTransform', '比例變形'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-xs sm:text-sm"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                }}
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={settings[key]}
                  onChange={() => handleToggleSetting(key)}
                  className="h-4 w-4 cursor-pointer accent-[#2F3B52]"
                />
              </label>
            ))}
          </div>
        </section>

        {/* Custom word input + preset bank random draw */}
        <section
          aria-label="出題與示範題庫"
          className="flex w-full flex-col gap-2.5"
        >
          <form
            onSubmit={handleSubmit}
            className="flex w-full items-center gap-2 rounded-2xl border px-3 py-2 shadow-sm"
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
              {inputCharCount} / {MAX_PUZZLE_CHARS}
            </span>
            <button
              type="submit"
              disabled={inputCharCount === 0}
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

          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 shadow-sm"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <div className="flex items-center gap-2">
              <label
                htmlFor="preset-category-select"
                className="text-xs tracking-wider"
                style={{ color: PAPER_THEME.inkMuted }}
              >
                示範題庫
              </label>
              <select
                id="preset-category-select"
                aria-label="題庫分類"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="cursor-pointer rounded-xl border px-2.5 py-1 text-sm outline-none"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <option value={ALL_CATEGORIES}>{ALL_CATEGORIES}</option>
                {PRESET_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleDrawRandomPreset}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-sm tracking-wider transition hover:opacity-90 active:scale-95"
              style={{
                backgroundColor: PAPER_THEME.frameOuter,
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.canvasBackground,
              }}
            >
              <Dices className="h-4 w-4" aria-hidden="true" />
              隨機抽題
            </button>
          </div>
        </section>

        {/* Per-character tree tweaking controls */}
        {charTrees.length > 0 && (
          <section
            aria-label="單字拆解微調"
            className="flex w-full flex-col gap-2 rounded-2xl border p-3.5 shadow-sm"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <span
              className="text-xs tracking-wider"
              style={{ color: PAPER_THEME.inkMuted }}
            >
              單字拆解微調（免打字）
            </span>
            <div className="flex flex-col gap-1.5">
              {charTrees.map((tree) => {
                const expandable = canExpandCharTree(tree)
                const collapsible = canCollapseCharTree(tree)
                const partPreview = tree.parts.map((p) => p.text).join('・')
                return (
                  <div
                    key={`${tree.charIndex}-${tree.char}`}
                    className="flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5"
                    style={{
                      backgroundColor: PAPER_THEME.pageBackground,
                      borderColor: PAPER_THEME.frameInnerGold,
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="text-base font-medium"
                        style={{
                          color: settings.colorByChar
                            ? getCharColor(tree.charIndex)
                            : PAPER_THEME.inkDefault,
                        }}
                      >
                        {tree.char}
                      </span>
                      <span
                        className="truncate text-xs"
                        style={{ color: PAPER_THEME.inkMuted }}
                      >
                        {partPreview}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`再拆一層：${tree.char}`}
                        disabled={!expandable}
                        onClick={() =>
                          handleTweakChar(tree.charIndex, 'expand')
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-xs transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                        style={{
                          backgroundColor: PAPER_THEME.canvasBackground,
                          borderColor: PAPER_THEME.frameInnerGold,
                          color: PAPER_THEME.inkDefault,
                        }}
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        再拆一層
                      </button>
                      <button
                        type="button"
                        aria-label={`合併回上一層：${tree.char}`}
                        disabled={!collapsible}
                        onClick={() =>
                          handleTweakChar(tree.charIndex, 'collapse')
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-xs transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                        style={{
                          backgroundColor: PAPER_THEME.canvasBackground,
                          borderColor: PAPER_THEME.frameInnerGold,
                          color: PAPER_THEME.inkDefault,
                        }}
                      >
                        <Minus className="h-3 w-3" aria-hidden="true" />
                        合併
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        <ExportCardActions
          layout={layout}
          difficulty={settings.difficulty}
          colorByChar={settings.colorByChar}
          showCharCount={settings.showCharCount}
          charCount={activeCharCount}
        />
      </main>

      <footer className="flex flex-wrap items-center justify-center gap-3">
        {phase === 'scrambled' ? (
          <>
            <button
              type="button"
              onClick={handleReveal}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border-2 px-6 py-2.5 text-base tracking-wider shadow-sm transition hover:opacity-90 active:scale-95"
              style={{
                backgroundColor: PAPER_THEME.frameOuter,
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.canvasBackground,
              }}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              公布解答
            </button>
            <button
              type="button"
              onClick={handleReshuffle}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border-2 px-5 py-2.5 text-base tracking-wider shadow-sm transition hover:opacity-90 active:scale-95"
              style={{
                backgroundColor: PAPER_THEME.canvasBackground,
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.inkDefault,
              }}
            >
              <Shuffle className="h-4 w-4" aria-hidden="true" />
              重新打亂
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={handleReplayReveal}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border-2 px-6 py-2.5 text-base tracking-wider shadow-sm transition hover:opacity-90 active:scale-95"
              style={{
                backgroundColor: PAPER_THEME.frameOuter,
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.canvasBackground,
              }}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              重播組裝動畫
            </button>
            <button
              type="button"
              onClick={handleRestoreScrambled}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border-2 px-5 py-2.5 text-base tracking-wider shadow-sm transition hover:opacity-90 active:scale-95"
              style={{
                backgroundColor: PAPER_THEME.canvasBackground,
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.inkDefault,
              }}
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              一鍵復原打亂
            </button>
          </>
        )}
      </footer>
    </div>
  )
}
