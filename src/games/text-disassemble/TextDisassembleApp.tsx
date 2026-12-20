import {
  ChevronDown,
  ChevronUp,
  Dices,
  ExternalLink,
  Eye,
  Minus,
  Monitor,
  MonitorOff,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Undo2,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { FullscreenButton } from '../../platform/FullscreenButton'
import { GameHeader } from '../../platform/GameHeader'
import { TEXT_DISASSEMBLE_GAME_ID } from '../../platform/games'
import { ReadyCover } from '../../platform/ReadyCover'
import { StageFrame } from '../../platform/StageFrame'
import { SwitchTrack } from '../../platform/SwitchTrack'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
  type SyncChannel,
} from '../../platform/syncChannel'
import { getCharColor, PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { useProjectorWindow } from '../../platform/useProjectorWindow'
import {
  type AppViewMode,
  resolveInitialViewMode,
} from '../../platform/viewMode'
import { ExportCardActions } from './components/ExportCardActions'
import { PuzzleCanvas } from './components/PuzzleCanvas'
import { RadicalGlyph } from './components/RadicalGlyph'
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
  MotionPreference,
  PartItem,
  PuzzlePhase,
  PuzzlePreset,
  TextDisassembleProjectorState,
} from './types'

type ProjectedRecord =
  | { mode: 'standby' }
  | {
      mode: 'playing'
      answerChars: string[]
      layout: LayoutResult
      colorByChar: boolean
      showCharCount: boolean
      charCount: number
      phase: PuzzlePhase
      revealRunId: number
      skipColorPhase: boolean
      motionPreference: MotionPreference
    }

function toSafeProjectorState(
  record: ProjectedRecord,
): TextDisassembleProjectorState {
  if (record.mode === 'standby') {
    return { mode: 'standby' }
  }
  if (record.phase === 'revealed') {
    return {
      mode: 'playing',
      layout: record.layout,
      colorByChar: record.colorByChar,
      showCharCount: record.showCharCount,
      charCount: record.charCount,
      phase: record.phase,
      revealRunId: record.revealRunId,
      skipColorPhase: record.skipColorPhase,
      motionPreference: record.motionPreference,
      answerChars: record.answerChars,
    }
  }
  const safeItems = record.layout.items.map((item, idx) => {
    const safeItem: {
      id: string
      text: string
      x: number
      y: number
      fontSize: number
      rotation: number
      scale: number
      box: typeof item.box
      color?: string
    } = {
      id: `tile-${idx}`,
      text: item.text,
      x: item.x,
      y: item.y,
      fontSize: item.fontSize,
      rotation: item.rotation,
      scale: item.scale,
      box: item.box,
    }
    if (record.colorByChar) {
      safeItem.color = getCharColor(item.charIndex)
    }
    return safeItem
  })
  return {
    mode: 'playing',
    layout: {
      ...record.layout,
      items: safeItems,
    },
    colorByChar: record.colorByChar,
    showCharCount: record.showCharCount,
    charCount: record.charCount,
    phase: record.phase,
    revealRunId: record.revealRunId,
    skipColorPhase: record.skipColorPhase,
    motionPreference: record.motionPreference,
  }
}

interface TextDisassembleAppProps {
  initialPreset?: PuzzlePreset
  colorByChar?: boolean
  channelName?: string
  /** Start solo play behind the 「準備好了嗎？」 cover (used when arriving via top nav) */
  startCovered?: boolean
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
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  startCovered = false,
}: TextDisassembleAppProps) {
  const [viewMode, setViewMode] = useState<AppViewMode>(resolveInitialViewMode)
  const [isTweakExpanded, setIsTweakExpanded] = useState(true)
  // Cover shown after leaving Host Console so solo players are not spoiled
  const [isSoloCovered, setIsSoloCovered] = useState(startCovered)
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
  const [{ trees: charTrees, layout }, setPuzzleBoard] = useState<{
    trees: CharTree[]
    layout: LayoutResult
  }>(() => {
    const initialTrees = buildInitialTrees(initialPreset, false)
    const parts = getPartsFromTrees(initialTrees, initialPreset.parts)
    return {
      trees: initialTrees,
      layout: layoutParts(parts, { enableTransform: false }),
    }
  })
  const [rawInput, setRawInput] = useState('')
  const [phase, setPhase] = useState<PuzzlePhase>('scrambled')
  const [revealRunId, setRevealRunId] = useState(0)
  const [skipColorPhase, setSkipColorPhase] = useState(false)
  const [enableRevealAnimation, setEnableRevealAnimation] = useState(true)
  const motionPreference: MotionPreference = enableRevealAnimation
    ? 'full'
    : 'reduced'
  const [projectedMode, setProjectedMode] = useState<'standby' | 'playing'>(
    'standby',
  )
  const [isDraftSynced, setIsDraftSynced] = useState(false)
  const { popupBlocked, openProjector: handleOpenProjector } =
    useProjectorWindow(TEXT_DISASSEMBLE_GAME_ID)

  const syncChannelRef = useRef<SyncChannel<TextDisassembleProjectorState> | null>(
    null,
  )
  const projectedRef = useRef<ProjectedRecord>({ mode: 'standby' })
  const isDraftSyncedRef = useRef(false)
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  useEffect(() => {
    const channel = createSyncChannel<TextDisassembleProjectorState>(channelName)
    syncChannelRef.current = channel

    const unsubscribe = channel.subscribe((message) => {
      if (
        message.type === 'PROJECTOR_READY' &&
        message.gameId === TEXT_DISASSEMBLE_GAME_ID
      ) {
        channel.postMessage({
          type: 'SYNC_STATE',
          gameId: TEXT_DISASSEMBLE_GAME_ID,
          state: toSafeProjectorState(projectedRef.current),
        })
      }
    })

    return () => {
      unsubscribe()
      channel.close()
      if (syncChannelRef.current === channel) {
        syncChannelRef.current = null
      }
    }
  }, [channelName])

  const broadcastProjected = useCallback((next: ProjectedRecord) => {
    projectedRef.current = next
    setProjectedMode(next.mode)
    const channel = syncChannelRef.current
    if (!channel) return
    if (next.mode === 'standby') {
      channel.postMessage({
        type: 'SET_STANDBY',
        gameId: TEXT_DISASSEMBLE_GAME_ID,
      })
    } else {
      channel.postMessage({
        type: 'SYNC_STATE',
        gameId: TEXT_DISASSEMBLE_GAME_ID,
        state: toSafeProjectorState(next),
      })
    }
  }, [])

  const markDraftUnsynced = useCallback(() => {
    isDraftSyncedRef.current = false
    setIsDraftSynced(false)
  }, [])

  const activeParts = getPartsFromTrees(charTrees, initialPreset.parts)
  const answerChars = Array.from(activeWord)
  const activeCharCount =
    charTrees.length > 0 ? charTrees.length : answerChars.length

  const sanitizedPreview = sanitizeInput(rawInput, MAX_PUZZLE_CHARS)
  const inputCharCount = Array.from(sanitizedPreview).length

  const isCovered = isSoloCovered

  const handleSelectViewMode = useCallback((nextMode: AppViewMode) => {
    if (nextMode === viewMode) return
    setViewMode(nextMode)
    setIsSoloCovered(true)
    if (nextMode === 'solo') {
      setIsTweakExpanded(false)
      // Decouple solo play from projector / 裝置互動 pushes
      isDraftSyncedRef.current = false
      setIsDraftSynced(false)
    }
  }, [viewMode])

  const handlePushToProjector = useCallback(() => {
    const next: ProjectedRecord = {
      mode: 'playing',
      answerChars: Array.from(activeWord),
      layout,
      colorByChar: settings.colorByChar,
      showCharCount: settings.showCharCount,
      charCount: activeCharCount,
      phase: 'scrambled',
      revealRunId,
      skipColorPhase,
      motionPreference,
    }
    setPhase('scrambled')
    setIsSoloCovered(false)
    isDraftSyncedRef.current = true
    setIsDraftSynced(true)
    broadcastProjected(next)
  }, [
    activeCharCount,
    activeWord,
    broadcastProjected,
    layout,
    motionPreference,
    revealRunId,
    settings.colorByChar,
    settings.showCharCount,
    skipColorPhase,
  ])

  const handleToggleRevealAnimation = useCallback(() => {
    setEnableRevealAnimation((prev) => {
      const nextEnabled = !prev
      const nextPref: MotionPreference = nextEnabled ? 'full' : 'reduced'
      const current = projectedRef.current
      if (isDraftSyncedRef.current && current.mode === 'playing') {
        broadcastProjected({
          ...current,
          motionPreference: nextPref,
        })
      }
      return nextEnabled
    })
  }, [broadcastProjected])

  const handleSetStandby = useCallback(() => {
    isDraftSyncedRef.current = false
    setIsDraftSynced(false)
    broadcastProjected({ mode: 'standby' })
  }, [broadcastProjected])

  const handleReveal = useCallback(() => {
    setSkipColorPhase(settings.colorByChar)
    setPhase('revealed')
    setRevealRunId((id) => id + 1)

    const current = projectedRef.current
    if (current.mode === 'playing' && isDraftSyncedRef.current) {
      broadcastProjected({
        ...current,
        phase: 'revealed',
        revealRunId: current.revealRunId + 1,
        skipColorPhase: current.colorByChar,
      })
    }
  }, [broadcastProjected, settings.colorByChar])

  const handleRestoreScrambled = useCallback(() => {
    setPhase('scrambled')

    const current = projectedRef.current
    if (current.mode === 'playing' && isDraftSyncedRef.current) {
      broadcastProjected({
        ...current,
        phase: 'scrambled',
      })
    }
  }, [broadcastProjected])

  const handleReshuffle = useCallback(() => {
    const nextLayout = layoutParts(activeParts, {
      enableTransform: settings.enableTransform,
    })
    setPhase('scrambled')
    setPuzzleBoard((prev) => ({ ...prev, layout: nextLayout }))

    const current = projectedRef.current
    if (current.mode === 'playing' && isDraftSyncedRef.current) {
      broadcastProjected({
        ...current,
        layout: nextLayout,
        phase: 'scrambled',
      })
    }
  }, [activeParts, broadcastProjected, settings.enableTransform])

  const handleSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const result = decomposeWord(rawInput, {
        depth: settings.fineDecompose ? 'fine' : 'standard',
      })
      if (result.parts.length === 0) return
      markDraftUnsynced()
      setIsSoloCovered(false)
      setPhase('scrambled')
      setActiveWord(result.sanitized)
      setActivePresetId(null)
      setPuzzleBoard({
        trees: result.chars,
        layout: layoutParts(result.parts, {
          enableTransform: settings.enableTransform,
        }),
      })
    },
    [
      markDraftUnsynced,
      rawInput,
      settings.enableTransform,
      settings.fineDecompose,
    ],
  )

  const handleSelectDifficulty = useCallback(
    (level: DifficultyLevel) => {
      const nextSettings = createSettingsForDifficulty(level)
      markDraftUnsynced()
      setSettings(nextSettings)
      setPhase('scrambled')

      const result = decomposeWord(activeWord, {
        depth: nextSettings.fineDecompose ? 'fine' : 'standard',
      })
      const nextTrees = result.chars
      const nextParts = getPartsFromTrees(nextTrees, initialPreset.parts)
      setPuzzleBoard({
        trees: nextTrees,
        layout: layoutParts(nextParts, {
          enableTransform: nextSettings.enableTransform,
        }),
      })
    },
    [activeWord, initialPreset.parts, markDraftUnsynced],
  )

  const handleToggleSetting = useCallback(
    (
      key: 'colorByChar' | 'showCharCount' | 'fineDecompose' | 'enableTransform',
    ) => {
      const nextValue = !settings[key]
      const nextSettings: GameSettings = { ...settings, [key]: nextValue }
      setSettings(nextSettings)

      if (key === 'fineDecompose') {
        markDraftUnsynced()
        setPhase('scrambled')
        const result = decomposeWord(activeWord, {
          depth: nextValue ? 'fine' : 'standard',
        })
        const nextTrees = result.chars
        const nextParts = getPartsFromTrees(nextTrees, initialPreset.parts)
        setPuzzleBoard({
          trees: nextTrees,
          layout: layoutParts(nextParts, {
            enableTransform: nextSettings.enableTransform,
          }),
        })
      } else if (key === 'enableTransform') {
        markDraftUnsynced()
        setPhase('scrambled')
        const nextLayout = layoutParts(activeParts, {
          enableTransform: nextValue,
        })
        setPuzzleBoard((prev) => ({ ...prev, layout: nextLayout }))
      } else if (key === 'colorByChar' || key === 'showCharCount') {
        const current = projectedRef.current
        if (current.mode === 'playing' && isDraftSyncedRef.current) {
          broadcastProjected({
            ...current,
            [key]: nextValue,
          })
        }
      }
    },
    [
      activeParts,
      activeWord,
      broadcastProjected,
      initialPreset.parts,
      markDraftUnsynced,
      settings,
    ],
  )

  const handleTweakChar = useCallback(
    (charIndex: number, action: 'expand' | 'collapse') => {
      markDraftUnsynced()
      setPhase('scrambled')
      const nextTrees = charTrees.map((tree) => {
        if (tree.charIndex !== charIndex) return tree
        return action === 'expand'
          ? expandCharTreeOneLevel(tree)
          : collapseCharTreeOneLevel(tree)
      })
      const nextParts = nextTrees.flatMap((t) => t.parts)
      const nextLayout = layoutParts(nextParts, {
        enableTransform: settings.enableTransform,
      })
      setPuzzleBoard({
        trees: nextTrees,
        layout: nextLayout,
      })
    },
    [charTrees, markDraftUnsynced, settings.enableTransform],
  )

  const handleDrawRandomPreset = useCallback(() => {
    const picked = pickRandomPreset({
      category: selectedCategory,
      excludeId: activePresetId ?? undefined,
    })
    const result = decomposeWord(picked.answer, {
      depth: settings.fineDecompose ? 'fine' : 'standard',
    })
    markDraftUnsynced()
    setIsSoloCovered(true)
    setPhase('scrambled')
    setActiveWord(picked.answer)
    setActivePresetId(picked.id)
    setPuzzleBoard({
      trees: result.chars,
      layout: layoutParts(result.parts, {
        enableTransform: settings.enableTransform,
      }),
    })
  }, [
    activePresetId,
    markDraftUnsynced,
    selectedCategory,
    settings.enableTransform,
    settings.fineDecompose,
  ])

  const handleNextRound = useCallback(() => {
    handleDrawRandomPreset()
    if (viewMode === 'host' && projectedRef.current.mode === 'playing') {
      handleSetStandby()
    }
  }, [handleDrawRandomPreset, handleSetStandby, viewMode])

  return (
    <div
      className="flex min-h-screen flex-col items-center justify-start px-4 py-6 sm:py-8"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <GameHeader
        title="文字解體"
        subtitle="觀察散落的偏旁部件，拼出原本的詞彙"
      />

      <main className="my-4 flex w-full max-w-[min(92vw,560px)] flex-col items-center justify-start gap-4">
        {/* Top segmented mode toggle: Solo (spoiler-free) vs Host Console */}
        <div
          role="group"
          aria-label="遊玩模式"
          className="inline-flex w-full items-center rounded-2xl border p-1 shadow-sm"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
          }}
        >
          <button
            type="button"
            aria-pressed={viewMode === 'solo'}
            onClick={() => handleSelectViewMode('solo')}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm tracking-wider whitespace-nowrap transition hover:opacity-90 active:scale-[0.99]"
            style={{
              backgroundColor:
                viewMode === 'solo' ? PAPER_THEME.frameOuter : 'transparent',
              color:
                viewMode === 'solo'
                  ? PAPER_THEME.canvasBackground
                  : PAPER_THEME.inkDefault,
            }}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            單機遊玩
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'host'}
            onClick={() => handleSelectViewMode('host')}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm tracking-wider whitespace-nowrap transition hover:opacity-90 active:scale-[0.99]"
            style={{
              backgroundColor:
                viewMode === 'host' ? PAPER_THEME.frameOuter : 'transparent',
              color:
                viewMode === 'host'
                  ? PAPER_THEME.canvasBackground
                  : PAPER_THEME.inkDefault,
            }}
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
            主持人控制台
          </button>
        </div>

        {isCovered ? (
          <StageFrame variant="host">
            <ReadyCover title="文字解體" subtitle="準備好拼字了嗎？" />
          </StageFrame>
        ) : (
          <PuzzleCanvas
            layout={layout}
            answerChars={answerChars}
            colorByChar={settings.colorByChar}
            showCharCount={settings.showCharCount}
            charCount={activeCharCount}
            phase={phase}
            revealRunId={revealRunId}
            skipColorPhase={skipColorPhase}
            motionPreference={motionPreference}
          />
        )}

        {/* Primary action bar directly below stage (matches all other games) */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {isCovered ? (
            viewMode === 'host' ? (
              <button
                type="button"
                onClick={() => setIsSoloCovered(false)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider shadow-sm transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.canvasBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                預覽題目
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsSoloCovered(false)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider shadow-sm transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.frameOuter,
                  color: PAPER_THEME.canvasBackground,
                }}
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                翻開題目
              </button>
            )
          ) : phase === 'scrambled' ? (
            <>
              <button
                type="button"
                onClick={handleReveal}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider shadow-sm transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.frameOuter,
                  color: PAPER_THEME.canvasBackground,
                }}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                公布解答
              </button>
              <button
                type="button"
                onClick={handleReshuffle}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider shadow-sm transition hover:opacity-90 active:scale-95"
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
                onClick={handleReveal}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider shadow-sm transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.frameOuter,
                  color: PAPER_THEME.canvasBackground,
                }}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                重播組裝動畫
              </button>
              <button
                type="button"
                onClick={handleRestoreScrambled}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider shadow-sm transition hover:opacity-90 active:scale-95"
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
          <button
            type="button"
            onClick={handleNextRound}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider shadow-sm transition hover:opacity-90 active:scale-95"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          >
            <Dices className="h-4 w-4" aria-hidden="true" />
            下一題
          </button>
          <label
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          >
            <span>組裝動畫</span>
            <input
              type="checkbox"
              checked={enableRevealAnimation}
              onChange={handleToggleRevealAnimation}
              className="peer sr-only"
            />
            <SwitchTrack checked={enableRevealAnimation} />
          </label>
        </div>

        {/* Dual-window projector controls (Host Console only, placed below canvas to prevent layout shift) */}
        {viewMode === 'host' && (
          <section
            aria-label="投影與雙視窗控制"
            className="flex w-full flex-col gap-2.5 rounded-2xl border p-4 shadow-sm"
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
                雙視窗投影（
                {projectedMode === 'standby'
                  ? '目前待機中'
                  : isDraftSynced
                    ? '已同步至投影'
                    : '草稿尚未推送'}
                ）
              </span>
              <FullscreenButton
                isFullscreen={isFullscreen}
                onToggle={() => void toggleFullscreen()}
                variant="inline"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleOpenProjector}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm tracking-wider transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                開啟投影視窗
              </button>

              <button
                type="button"
                onClick={handlePushToProjector}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-sm tracking-wider transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.frameOuter,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.canvasBackground,
                }}
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                推送題目
              </button>

              <button
                type="button"
                onClick={handleSetStandby}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm tracking-wider transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <MonitorOff className="h-3.5 w-3.5" aria-hidden="true" />
                回到待機
              </button>
            </div>

            {popupBlocked && (
              <p
                role="alert"
                className="text-center text-xs tracking-wider"
                style={{ color: '#C53030' }}
              >
                瀏覽器阻擋了彈出視窗，請允許此網站開啟新視窗後再試一次。
              </p>
            )}
          </section>
        )}

        {/* Difficulty presets + 4 independent switches */}
        <section
          aria-label="難度與提示設定"
          className="flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm"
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
                      borderColor: PAPER_THEME.frameInnerGold,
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
                className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm whitespace-nowrap transition hover:opacity-90"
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
                  className="peer sr-only"
                />
                <SwitchTrack checked={settings[key]} />
              </label>
            ))}
          </div>
        </section>

        {/* Custom word input (Host only) + preset bank random draw */}
        <section
          aria-label="出題與示範題庫"
          className="flex w-full flex-col gap-4"
        >
          {viewMode === 'host' && (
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
          )}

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

        {/* Per-character tree tweaking controls (Host Console only, expanded by default) */}
        {viewMode === 'host' && charTrees.length > 0 && (
          <section
            aria-label="單字拆解微調"
            className="flex w-full flex-col gap-2 rounded-2xl border p-4 shadow-sm"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-xs tracking-wider"
                style={{ color: PAPER_THEME.inkMuted }}
              >
                單字拆解微調
              </span>
              <button
                type="button"
                aria-expanded={isTweakExpanded}
                onClick={() => setIsTweakExpanded((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border px-3 py-1 text-xs tracking-wider transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                {isTweakExpanded ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    收起拆解微調
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    展開拆解微調
                  </>
                )}
              </button>
            </div>
            {isTweakExpanded && (
              <div className="flex flex-col gap-1.5">
                {charTrees.map((tree) => {
                  const expandable = canExpandCharTree(tree)
                  const collapsible = canCollapseCharTree(tree)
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
                          className="shrink-0 text-base font-medium"
                          style={{
                            color: settings.colorByChar
                              ? getCharColor(tree.charIndex)
                              : PAPER_THEME.inkDefault,
                          }}
                        >
                          {tree.char}
                        </span>
                        <div
                          className="flex min-w-0 flex-wrap items-center gap-0.5 text-sm leading-none"
                          style={{ color: PAPER_THEME.inkMuted }}
                        >
                          {tree.parts.map((part, idx) => (
                            <span
                              key={part.id}
                              className="inline-flex items-center"
                            >
                              {idx > 0 && (
                                <span
                                  aria-hidden="true"
                                  className="mx-0.5 opacity-60"
                                >
                                  ·
                                </span>
                              )}
                              <span className="inline-flex h-[1.15em] min-w-[1em] items-center justify-center">
                                <RadicalGlyph text={part.text} />
                              </span>
                            </span>
                          ))}
                        </div>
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
            )}
          </section>
        )}

        {!isCovered && (
          <ExportCardActions
            layout={layout}
            difficulty={settings.difficulty}
            colorByChar={settings.colorByChar}
            showCharCount={settings.showCharCount}
            charCount={activeCharCount}
          />
        )}
      </main>
    </div>
  )
}
