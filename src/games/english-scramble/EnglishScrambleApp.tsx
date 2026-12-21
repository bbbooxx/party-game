import {
  Dices,
  Eye,
  LayoutGrid,
  Monitor,
  RotateCcw,
  Rows3,
  Send,
  Shuffle,
  Sparkles,
  Undo2,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { GamePageLayout } from '../../platform/GamePageLayout'
import { ENGLISH_SCRAMBLE_GAME_ID } from '../../platform/games'
import { SoloHostModeToggle } from '../../platform/ModeToggleBar'
import { ProjectorControlCard } from '../../platform/ProjectorControlCard'
import { ReadyCover } from '../../platform/ReadyCover'
import { StageFrame } from '../../platform/StageFrame'
import { SwitchTrack } from '../../platform/SwitchTrack'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
  type SyncChannel,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { useProjectorWindow } from '../../platform/useProjectorWindow'
import { useSpaceShortcut } from '../../platform/useSpaceShortcut'
import {
  type AppViewMode,
  resolveInitialViewMode,
} from '../../platform/viewMode'
import { EnglishScrambleStage } from './components/EnglishScrambleStage'
import {
  applyCaseMode,
  computeAnswerRowLayout,
  computeFirstLetters,
  computeLetterLayout,
  createScramblePuzzle,
  MAX_ENGLISH_LETTERS,
  sanitizeEnglishInput,
} from './englishScrambleEngine'
import {
  ALL_CATEGORIES,
  DEFAULT_PRESET,
  pickRandomPreset,
  PRESET_CATEGORIES,
} from './presets'
import type {
  CaseMode,
  EnglishScrambleProjectorState,
  LayoutMode,
  MotionPreference,
  ProjectedPlacedLetter,
  ProjectedScrambleLayout,
  ScrambleLayout,
  ScramblePhase,
  ScramblePreset,
  ScramblePuzzle,
} from './types'

type ProjectedRecord =
  | { mode: 'standby' }
  | {
      mode: 'playing'
      answer: string
      puzzleKey: string
      layoutMode: LayoutMode
      caseMode: CaseMode
      layout: ScrambleLayout
      wordLengths: number[]
      showWordLengths: boolean
      showFirstLetter: boolean
      showHintText: boolean
      hintText: string
      meaning?: string
      phase: ScramblePhase
      revealRunId: number
      motionPreference: MotionPreference
    }

function toProjectedPlacedLetter(
  item: ScrambleLayout['items'][number],
  opaqueId: string,
): ProjectedPlacedLetter {
  return {
    id: opaqueId,
    displayChar: item.displayChar,
    x: item.x,
    y: item.y,
    width: item.width,
    height: item.height,
    fontSize: item.fontSize,
    rotation: item.rotation,
  }
}

function toSafeProjectorState(
  record: ProjectedRecord,
): EnglishScrambleProjectorState {
  if (record.mode === 'standby') {
    return { phase: 'standby' }
  }

  const opaqueIdByOriginalId = new Map<string, string>()
  const safeLayout: ProjectedScrambleLayout = {
    canvasSize: record.layout.canvasSize,
    scaleFactor: record.layout.scaleFactor,
    items: record.layout.items.map((item, scrambledIndex) => {
      const opaqueId = `tile-${scrambledIndex}`
      opaqueIdByOriginalId.set(item.id, opaqueId)
      return toProjectedPlacedLetter(item, opaqueId)
    }),
  }

  const base: EnglishScrambleProjectorState = {
    phase: record.phase,
    layoutMode: record.layoutMode,
    caseMode: record.caseMode,
    layout: safeLayout,
    showWordLengths: record.showWordLengths,
    showFirstLetter: record.showFirstLetter,
    showHintText: record.showHintText,
    revealRunId: record.revealRunId,
    motionPreference: record.motionPreference,
  }

  if (record.showWordLengths) {
    base.wordLengths = record.wordLengths
  }
  if (record.showFirstLetter) {
    base.firstLetters = computeFirstLetters(record.answer, record.caseMode)
  }
  if (record.showHintText && record.hintText.trim()) {
    base.hintText = record.hintText.trim()
  }
  if (record.phase === 'revealed') {
    base.answer = applyCaseMode(record.answer, record.caseMode)
    if (record.meaning?.trim()) {
      base.meaning = record.meaning.trim()
    }
    const rawAnswerLayout = computeAnswerRowLayout(
      record.answer,
      record.caseMode,
      record.layout.canvasSize,
      record.puzzleKey,
    )
    base.answerLayout = {
      canvasSize: rawAnswerLayout.canvasSize,
      scaleFactor: rawAnswerLayout.scaleFactor,
      items: rawAnswerLayout.items.map((item, idx) =>
        toProjectedPlacedLetter(
          item,
          opaqueIdByOriginalId.get(item.id) ?? `tile-${idx}`,
        ),
      ),
    }
  }

  return base
}

const CASE_MODE_OPTIONS: ReadonlyArray<{ mode: CaseMode; label: string }> = [
  { mode: 'upper', label: '全大寫' },
  { mode: 'lower', label: '全小寫' },
  { mode: 'title', label: '字首大寫' },
  { mode: 'preserve', label: '依輸入原樣' },
]

export interface EnglishScrambleAppProps {
  initialPreset?: ScramblePreset
  channelName?: string
  /** Start solo play behind the 「準備好了嗎？」 cover (used when arriving via top nav) */
  startCovered?: boolean
}

export function EnglishScrambleApp({
  initialPreset = DEFAULT_PRESET,
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  startCovered = false,
}: EnglishScrambleAppProps) {
  const [viewMode, setViewMode] = useState<AppViewMode>(resolveInitialViewMode)
  // Cover shown on initial load, nav/mode switch, and random draw to prevent spoilers
  const [isCovered, setIsCovered] = useState(startCovered)
  const [caseMode, setCaseMode] = useState<CaseMode>('upper')
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('row')
  const [selectedCategory, setSelectedCategory] =
    useState<string>(ALL_CATEGORIES)

  const [rawInput, setRawInput] = useState('')
  const [rawHintInput, setRawHintInput] = useState('')

  const [activePresetId, setActivePresetId] = useState<string | null>(
    initialPreset.id,
  )
  const [activeHintText, setActiveHintText] = useState<string>(
    initialPreset.hint,
  )
  const [activeMeaning, setActiveMeaning] = useState<string>(
    initialPreset.meaning ?? '',
  )
  const [puzzleKey, setPuzzleKey] = useState<string>(initialPreset.id)
  const [{ puzzle, layout }, setBoard] = useState<{
    puzzle: ScramblePuzzle
    layout: ScrambleLayout
  }>(() => {
    const initialPuzzle = createScramblePuzzle(initialPreset.answer, {
      puzzleKey: initialPreset.id,
    })
    return {
      puzzle: initialPuzzle,
      layout: computeLetterLayout(initialPuzzle, 'row', 'upper'),
    }
  })

  const [showFirstLetter, setShowFirstLetter] = useState(false)
  const [showHintText, setShowHintText] = useState(false)
  const [phase, setPhase] = useState<ScramblePhase>('scrambled')
  const [revealRunId, setRevealRunId] = useState(0)
  const [enableRevealAnimation, setEnableRevealAnimation] = useState(true)
  const motionPreference: MotionPreference = enableRevealAnimation
    ? 'full'
    : 'reduced'

  const [projectedMode, setProjectedMode] = useState<'standby' | 'playing'>(
    'standby',
  )
  const [isDraftSynced, setIsDraftSynced] = useState(false)
  const { popupBlocked, openProjector: handleOpenProjector } =
    useProjectorWindow(ENGLISH_SCRAMBLE_GAME_ID)
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  const syncChannelRef =
    useRef<SyncChannel<EnglishScrambleProjectorState> | null>(null)
  const projectedRef = useRef<ProjectedRecord>({ mode: 'standby' })
  const isDraftSyncedRef = useRef(false)
  const nextPuzzleSeqRef = useRef(1)

  useEffect(() => {
    const channel = createSyncChannel<EnglishScrambleProjectorState>(channelName)
    syncChannelRef.current = channel

    const unsubscribe = channel.subscribe((message) => {
      if (
        message.type === 'PROJECTOR_READY' &&
        message.gameId === ENGLISH_SCRAMBLE_GAME_ID
      ) {
        channel.postMessage({
          type: 'SYNC_STATE',
          gameId: ENGLISH_SCRAMBLE_GAME_ID,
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
        gameId: ENGLISH_SCRAMBLE_GAME_ID,
      })
    } else {
      channel.postMessage({
        type: 'SYNC_STATE',
        gameId: ENGLISH_SCRAMBLE_GAME_ID,
        state: toSafeProjectorState(next),
      })
    }
  }, [])

  const markDraftUnsynced = useCallback(() => {
    isDraftSyncedRef.current = false
    setIsDraftSynced(false)
  }, [])

  const sanitizedPreview = sanitizeEnglishInput(rawInput, MAX_ENGLISH_LETTERS)
  const inputLetterCount = sanitizedPreview.replaceAll(' ', '').length

  const stageState: EnglishScrambleProjectorState = toSafeProjectorState({
    mode: 'playing',
    answer: puzzle.answer,
    puzzleKey,
    layoutMode,
    caseMode,
    layout,
    wordLengths: puzzle.wordLengths,
    showWordLengths: true,
    showFirstLetter,
    showHintText,
    hintText: activeHintText,
    meaning: activeMeaning,
    phase,
    revealRunId,
    motionPreference,
  })

  const handlePushToProjector = useCallback(() => {
    const next: ProjectedRecord = {
      mode: 'playing',
      answer: puzzle.answer,
      puzzleKey,
      layoutMode,
      caseMode,
      layout,
      wordLengths: puzzle.wordLengths,
      showWordLengths: true,
      showFirstLetter,
      showHintText,
      hintText: activeHintText,
      meaning: activeMeaning,
      phase: 'scrambled',
      revealRunId,
      motionPreference,
    }
    setPhase('scrambled')
    setIsCovered(false)
    isDraftSyncedRef.current = true
    setIsDraftSynced(true)
    broadcastProjected(next)
  }, [
    activeHintText,
    activeMeaning,
    broadcastProjected,
    caseMode,
    layout,
    layoutMode,
    motionPreference,
    puzzle.answer,
    puzzle.wordLengths,
    puzzleKey,
    revealRunId,
    showFirstLetter,
    showHintText,
  ])

  const handleSetStandby = useCallback(() => {
    isDraftSyncedRef.current = false
    setIsDraftSynced(false)
    broadcastProjected({ mode: 'standby' })
  }, [broadcastProjected])

  const handleReveal = useCallback(() => {
    const nextRunId = revealRunId + 1
    setPhase('revealed')
    setRevealRunId(nextRunId)

    const current = projectedRef.current
    if (current.mode === 'playing' && isDraftSyncedRef.current) {
      broadcastProjected({
        ...current,
        phase: 'revealed',
        revealRunId: current.revealRunId + 1,
      })
    }
  }, [broadcastProjected, revealRunId])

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
    const nextKey = `p-${nextPuzzleSeqRef.current++}`
    const nextPuzzle = createScramblePuzzle(puzzle.answer, {
      puzzleKey: nextKey,
    })
    const nextLayout = computeLetterLayout(nextPuzzle, layoutMode, caseMode)
    setPuzzleKey(nextKey)
    setPhase('scrambled')
    setBoard({ puzzle: nextPuzzle, layout: nextLayout })

    const current = projectedRef.current
    if (current.mode === 'playing' && isDraftSyncedRef.current) {
      broadcastProjected({
        ...current,
        puzzleKey: nextKey,
        layout: nextLayout,
        phase: 'scrambled',
      })
    }
  }, [broadcastProjected, caseMode, layoutMode, puzzle.answer])

  const handleSelectCaseMode = useCallback(
    (nextCase: CaseMode) => {
      setCaseMode(nextCase)
      const nextLayout = computeLetterLayout(puzzle, layoutMode, nextCase)
      setBoard((prev) => ({ ...prev, layout: nextLayout }))

      const current = projectedRef.current
      if (current.mode === 'playing' && isDraftSyncedRef.current) {
        broadcastProjected({
          ...current,
          caseMode: nextCase,
          layout: nextLayout,
        })
      }
    },
    [broadcastProjected, layoutMode, puzzle],
  )

  const handleSelectLayoutMode = useCallback(
    (nextLayoutMode: LayoutMode) => {
      setLayoutMode(nextLayoutMode)
      const nextLayout = computeLetterLayout(puzzle, nextLayoutMode, caseMode)
      setBoard((prev) => ({ ...prev, layout: nextLayout }))

      const current = projectedRef.current
      if (current.mode === 'playing' && isDraftSyncedRef.current) {
        broadcastProjected({
          ...current,
          layoutMode: nextLayoutMode,
          layout: nextLayout,
        })
      }
    },
    [broadcastProjected, caseMode, puzzle],
  )

  const handleToggleHint = useCallback(
    (key: 'showFirstLetter' | 'showHintText') => {
      const nextFirst =
        key === 'showFirstLetter' ? !showFirstLetter : showFirstLetter
      const nextText = key === 'showHintText' ? !showHintText : showHintText

      if (key === 'showFirstLetter') setShowFirstLetter(nextFirst)
      if (key === 'showHintText') setShowHintText(nextText)

      const current = projectedRef.current
      if (current.mode === 'playing' && isDraftSyncedRef.current) {
        broadcastProjected({
          ...current,
          showFirstLetter: nextFirst,
          showHintText: nextText,
        })
      }
    },
    [broadcastProjected, showFirstLetter, showHintText],
  )

  const handleToggleRevealAnimation = useCallback(() => {
    const nextEnabled = !enableRevealAnimation
    setEnableRevealAnimation(nextEnabled)
    const nextPref: MotionPreference = nextEnabled ? 'full' : 'reduced'
    const current = projectedRef.current
    if (current.mode === 'playing' && isDraftSyncedRef.current) {
      broadcastProjected({
        ...current,
        motionPreference: nextPref,
      })
    }
  }, [broadcastProjected, enableRevealAnimation])

  const handleSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const sanitized = sanitizeEnglishInput(rawInput, MAX_ENGLISH_LETTERS)
      if (!sanitized) return

      const nextKey = `p-${nextPuzzleSeqRef.current++}`
      const nextPuzzle = createScramblePuzzle(sanitized, {
        puzzleKey: nextKey,
      })
      const nextLayout = computeLetterLayout(nextPuzzle, layoutMode, caseMode)

      markDraftUnsynced()
      setIsCovered(false)
      setPuzzleKey(nextKey)
      setActivePresetId(null)
      setActiveHintText(rawHintInput.trim())
      setActiveMeaning('')
      setPhase('scrambled')
      setBoard({ puzzle: nextPuzzle, layout: nextLayout })
    },
    [caseMode, layoutMode, markDraftUnsynced, rawHintInput, rawInput],
  )

  const handleDrawRandomPreset = useCallback(() => {
    const picked = pickRandomPreset({
      category: selectedCategory,
      excludeId: activePresetId ?? undefined,
    })
    const nextKey = `p-${nextPuzzleSeqRef.current++}`
    const nextPuzzle = createScramblePuzzle(picked.answer, {
      puzzleKey: nextKey,
    })
    const nextLayout = computeLetterLayout(nextPuzzle, layoutMode, caseMode)

    markDraftUnsynced()
    setIsCovered(false)
    setPuzzleKey(nextKey)
    setActivePresetId(picked.id)
    setActiveHintText(picked.hint)
    setActiveMeaning(picked.meaning ?? '')
    setPhase('scrambled')
    setBoard({ puzzle: nextPuzzle, layout: nextLayout })
  }, [activePresetId, caseMode, layoutMode, markDraftUnsynced, selectedCategory])

  const handleNextAndPush = useCallback(() => {
    const picked = pickRandomPreset({
      category: selectedCategory,
      excludeId: activePresetId ?? undefined,
    })
    const nextKey = `p-${nextPuzzleSeqRef.current++}`
    const nextPuzzle = createScramblePuzzle(picked.answer, {
      puzzleKey: nextKey,
    })
    const nextLayout = computeLetterLayout(nextPuzzle, layoutMode, caseMode)

    setIsCovered(false)
    setPuzzleKey(nextKey)
    setActivePresetId(picked.id)
    setActiveHintText(picked.hint)
    setActiveMeaning(picked.meaning ?? '')
    setPhase('scrambled')
    setBoard({ puzzle: nextPuzzle, layout: nextLayout })
    isDraftSyncedRef.current = true
    setIsDraftSynced(true)
    broadcastProjected({
      mode: 'playing',
      answer: nextPuzzle.answer,
      puzzleKey: nextKey,
      layoutMode,
      caseMode,
      layout: nextLayout,
      wordLengths: nextPuzzle.wordLengths,
      showWordLengths: true,
      showFirstLetter,
      showHintText,
      hintText: picked.hint,
      meaning: picked.meaning ?? '',
      phase: 'scrambled',
      revealRunId,
      motionPreference,
    })
  }, [
    activePresetId,
    broadcastProjected,
    caseMode,
    layoutMode,
    motionPreference,
    revealRunId,
    selectedCategory,
    showFirstLetter,
    showHintText,
  ])

  const isStageCovered = viewMode === 'solo' && isCovered
  const isHostUnsynced =
    viewMode === 'host' && (!isDraftSynced || projectedMode === 'standby')

  useSpaceShortcut(() => {
    if (isStageCovered) {
      setIsCovered(false)
      return
    }
    if (viewMode === 'host') {
      if (isHostUnsynced) {
        handlePushToProjector()
      } else if (phase === 'scrambled') {
        handleReveal()
      } else {
        handleNextAndPush()
      }
      return
    }
    if (phase === 'scrambled') {
      handleReveal()
    } else {
      handleDrawRandomPreset()
    }
  })

  return (
    <GamePageLayout
      title="瞎拼英文"
      subtitle="重組打亂的英文字母，猜出原本的單字或片語"
    >
      {/* Top segmented mode toggle: Solo (spoiler-free) vs Host Console */}
      <SoloHostModeToggle
        value={viewMode}
        onChange={(nextMode) => {
          if (nextMode === viewMode) return
          if (nextMode === 'solo') {
            setIsCovered(true)
            // Decouple solo play from projector / 裝置互動 pushes
            isDraftSyncedRef.current = false
            setIsDraftSynced(false)
            if (caseMode === 'preserve') {
              handleSelectCaseMode('upper')
            }
          } else {
            setIsCovered(false)
          }
          setViewMode(nextMode)
        }}
      />

        {/* Central puzzle stage */}
        {isStageCovered ? (
          <StageFrame variant="host">
            <ReadyCover title="瞎拼英文" subtitle="準備好重組字母了嗎？" />
          </StageFrame>
        ) : (
          <EnglishScrambleStage state={stageState} variant="host" />
        )}

        {/* Primary action bar (1-click flow + Space shortcut) */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {isStageCovered ? (
            <>
              <button
                type="button"
                onClick={() => setIsCovered(false)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.frameOuter,
                  color: PAPER_THEME.canvasBackground,
                }}
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                翻開題目
              </button>
              <button
                type="button"
                onClick={handleDrawRandomPreset}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.canvasBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <Dices className="h-4 w-4" aria-hidden="true" />
                下一題
              </button>
            </>
          ) : viewMode === 'host' ? (
            <>
              {isHostUnsynced ? (
                <button
                  type="button"
                  onClick={handlePushToProjector}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                  style={{
                    backgroundColor: PAPER_THEME.frameOuter,
                    color: PAPER_THEME.canvasBackground,
                  }}
                >
                  <Monitor className="h-4 w-4" aria-hidden="true" />
                  推送題目
                </button>
              ) : phase === 'scrambled' ? (
                <button
                  type="button"
                  onClick={handleReveal}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                  style={{
                    backgroundColor: PAPER_THEME.frameOuter,
                    color: PAPER_THEME.canvasBackground,
                  }}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  公布解答
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleNextAndPush}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                  style={{
                    backgroundColor: PAPER_THEME.frameOuter,
                    color: PAPER_THEME.canvasBackground,
                  }}
                >
                  <Dices className="h-4 w-4" aria-hidden="true" />
                  下一題並推送
                </button>
              )}

              {phase === 'scrambled' ? (
                isHostUnsynced && (
                  <button
                    type="button"
                    onClick={handleReveal}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                    style={{
                      backgroundColor: PAPER_THEME.canvasBackground,
                      borderColor: PAPER_THEME.frameInnerGold,
                      color: PAPER_THEME.inkDefault,
                    }}
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    公布解答
                  </button>
                )
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleReveal}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                    style={{
                      backgroundColor: PAPER_THEME.canvasBackground,
                      borderColor: PAPER_THEME.frameInnerGold,
                      color: PAPER_THEME.inkDefault,
                    }}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    重播動畫
                  </button>
                  <button
                    type="button"
                    onClick={handleRestoreScrambled}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                    style={{
                      backgroundColor: PAPER_THEME.canvasBackground,
                      borderColor: PAPER_THEME.frameInnerGold,
                      color: PAPER_THEME.inkDefault,
                    }}
                  >
                    <Undo2 className="h-4 w-4" aria-hidden="true" />
                    復原打亂
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={handleReshuffle}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.canvasBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <Shuffle className="h-4 w-4" aria-hidden="true" />
                重新打亂
              </button>

              {(isHostUnsynced || phase === 'scrambled') && (
                <button
                  type="button"
                  onClick={handleNextAndPush}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                  style={{
                    backgroundColor: PAPER_THEME.canvasBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: PAPER_THEME.inkDefault,
                  }}
                >
                  <Dices className="h-4 w-4" aria-hidden="true" />
                  下一題並推送
                </button>
              )}

              <button
                type="button"
                onClick={handleDrawRandomPreset}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.canvasBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <Dices className="h-4 w-4" aria-hidden="true" />
                抽草稿
              </button>
            </>
          ) : (
            <>
              {phase === 'scrambled' ? (
                <button
                  type="button"
                  onClick={handleReveal}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                  style={{
                    backgroundColor: PAPER_THEME.frameOuter,
                    color: PAPER_THEME.canvasBackground,
                  }}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  公布解答
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleDrawRandomPreset}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                    style={{
                      backgroundColor: PAPER_THEME.frameOuter,
                      color: PAPER_THEME.canvasBackground,
                    }}
                  >
                    <Dices className="h-4 w-4" aria-hidden="true" />
                    下一題
                  </button>
                  <button
                    type="button"
                    onClick={handleReveal}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                    style={{
                      backgroundColor: PAPER_THEME.canvasBackground,
                      borderColor: PAPER_THEME.frameInnerGold,
                      color: PAPER_THEME.inkDefault,
                    }}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    重播動畫
                  </button>
                  <button
                    type="button"
                    onClick={handleRestoreScrambled}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                    style={{
                      backgroundColor: PAPER_THEME.canvasBackground,
                      borderColor: PAPER_THEME.frameInnerGold,
                      color: PAPER_THEME.inkDefault,
                    }}
                  >
                    <Undo2 className="h-4 w-4" aria-hidden="true" />
                    復原打亂
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={handleReshuffle}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.canvasBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <Shuffle className="h-4 w-4" aria-hidden="true" />
                重新打亂
              </button>

              {phase === 'scrambled' && (
                <button
                  type="button"
                  onClick={handleDrawRandomPreset}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                  style={{
                    backgroundColor: PAPER_THEME.canvasBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: PAPER_THEME.inkDefault,
                  }}
                >
                  <Dices className="h-4 w-4" aria-hidden="true" />
                  下一題
                </button>
              )}
            </>
          )}
        </div>

        {/* Dual-window projector controls (Host only, room/window level actions) */}
        {viewMode === 'host' && (
          <ProjectorControlCard
            projectedMode={projectedMode}
            isDraftSynced={isDraftSynced}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => void toggleFullscreen()}
            onOpenProjector={handleOpenProjector}
            onSetStandby={handleSetStandby}
            popupBlocked={popupBlocked}
          >
            {/* Host-only answer preview */}
            <div
              data-testid="host-answer-preview"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
              }}
            >
              <span>
                <span style={{ color: PAPER_THEME.inkMuted }}>答案預覽：</span>
                <strong className="tracking-wider font-normal">
                  {applyCaseMode(puzzle.answer, caseMode)}
                </strong>
              </span>
              {activeHintText && (
                <span style={{ color: PAPER_THEME.inkMuted }}>
                  提示：{activeHintText}
                </span>
              )}
            </div>
          </ProjectorControlCard>
        )}

        {/* Layout mode & Case mode controls */}
        <section
          aria-label="排列與大小寫設定"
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
              排列模式
            </span>
            <div
              role="group"
              aria-label="排列模式"
              className="inline-flex items-center gap-1 rounded-xl border p-0.5"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
              }}
            >
              <button
                type="button"
                aria-pressed={layoutMode === 'row'}
                onClick={() => handleSelectLayoutMode('row')}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-sm tracking-wider whitespace-nowrap transition"
                style={{
                  backgroundColor:
                    layoutMode === 'row'
                      ? PAPER_THEME.frameOuter
                      : 'transparent',
                  color:
                    layoutMode === 'row'
                      ? PAPER_THEME.canvasBackground
                      : PAPER_THEME.inkDefault,
                }}
              >
                <Rows3 className="h-3.5 w-3.5" aria-hidden="true" />
                水平拼字卡
              </button>
              <button
                type="button"
                aria-pressed={layoutMode === 'scatter'}
                onClick={() => handleSelectLayoutMode('scatter')}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-sm tracking-wider whitespace-nowrap transition"
                style={{
                  backgroundColor:
                    layoutMode === 'scatter'
                      ? PAPER_THEME.frameOuter
                      : 'transparent',
                  color:
                    layoutMode === 'scatter'
                      ? PAPER_THEME.canvasBackground
                      : PAPER_THEME.inkDefault,
                }}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                自由散落畫布
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className="text-xs tracking-wider"
              style={{ color: PAPER_THEME.inkMuted }}
            >
              大小寫模式
            </span>
            <div
              role="group"
              aria-label="大小寫模式"
              className="flex flex-wrap items-center gap-1 rounded-xl border p-0.5"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
              }}
            >
              {(viewMode === 'solo'
                ? CASE_MODE_OPTIONS.filter((opt) => opt.mode !== 'preserve')
                : CASE_MODE_OPTIONS
              ).map((option) => {
                const isSelected = caseMode === option.mode
                return (
                  <button
                    key={option.mode}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectCaseMode(option.mode)}
                    className="cursor-pointer rounded-lg px-3 py-1.5 text-sm tracking-wider whitespace-nowrap transition"
                    style={{
                      backgroundColor: isSelected
                        ? PAPER_THEME.frameOuter
                        : 'transparent',
                      color: isSelected
                        ? PAPER_THEME.canvasBackground
                        : PAPER_THEME.inkDefault,
                    }}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* 2 hint switches using shared SwitchTrack + animation switch (word lengths always shown) */}
          <div
            className="grid grid-cols-1 gap-2.5 border-t pt-3 sm:grid-cols-3"
            style={{ borderColor: PAPER_THEME.frameInnerGold }}
          >
            <label
              className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm tracking-wider whitespace-nowrap"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
              }}
            >
              <span>提示首字母</span>
              <input
                type="checkbox"
                checked={showFirstLetter}
                onChange={() => handleToggleHint('showFirstLetter')}
                className="peer sr-only"
              />
              <SwitchTrack checked={showFirstLetter} />
            </label>

            <label
              className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm tracking-wider whitespace-nowrap"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
              }}
            >
              <span>顯示中文提示</span>
              <input
                type="checkbox"
                checked={showHintText}
                onChange={() => handleToggleHint('showHintText')}
                className="peer sr-only"
              />
              <SwitchTrack checked={showHintText} />
            </label>

            <label
              className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm tracking-wider whitespace-nowrap"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
              }}
            >
              <span>揭曉歸位動畫</span>
              <input
                type="checkbox"
                checked={enableRevealAnimation}
                onChange={handleToggleRevealAnimation}
                className="peer sr-only"
              />
              <SwitchTrack checked={enableRevealAnimation} />
            </label>
          </div>
        </section>

        {/* Custom English input (Host only) + preset bank random draw */}
        <section
          aria-label="出題與示範題庫"
          className="flex w-full flex-col gap-4"
        >
          {viewMode === 'host' && (
            <form
              onSubmit={handleSubmit}
              className="flex w-full flex-col gap-2 rounded-2xl border p-4 shadow-sm"
              style={{
                backgroundColor: PAPER_THEME.canvasBackground,
                borderColor: PAPER_THEME.frameInnerGold,
              }}
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="英文題目"
                  value={rawInput}
                  onChange={(e) => setRawInput(e.target.value)}
                  placeholder="輸入英文單字或片語（如 ICE CREAM）"
                  className="min-w-0 flex-1 rounded-xl border bg-transparent px-3 py-1.5 text-sm outline-none"
                  style={{
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: PAPER_THEME.inkDefault,
                  }}
                />
                <span
                  className="shrink-0 text-xs tabular-nums"
                  style={{ color: PAPER_THEME.inkMuted }}
                >
                  {inputLetterCount} / {MAX_ENGLISH_LETTERS}
                </span>
                <button
                  type="submit"
                  disabled={inputLetterCount === 0}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-4 py-1.5 text-sm tracking-wider transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                  style={{
                    backgroundColor: PAPER_THEME.frameOuter,
                    color: PAPER_THEME.canvasBackground,
                  }}
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  出題
                </button>
              </div>

              <input
                type="text"
                aria-label="中文提示（選填）"
                value={rawHintInput}
                onChange={(e) => setRawHintInput(e.target.value)}
                placeholder="選填中文提示（開啟「顯示中文提示」時才會出現）"
                className="w-full rounded-xl border bg-transparent px-3 py-1.5 text-xs outline-none"
                style={{
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              />
            </form>
          )}

          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-4 shadow-sm"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <div className="flex items-center gap-2">
              <label
                htmlFor="english-preset-category-select"
                className="text-xs tracking-wider"
                style={{ color: PAPER_THEME.inkMuted }}
              >
                示範題庫
              </label>
              <select
                id="english-preset-category-select"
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
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap transition hover:opacity-90 active:scale-95"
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
    </GamePageLayout>
  )
}
