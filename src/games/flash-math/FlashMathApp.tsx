import {
  ExternalLink,
  Eye,
  Maximize2,
  Minimize2,
  Minus,
  MonitorOff,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  SlidersHorizontal,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { FLASH_MATH_GAME_ID } from '../../platform/games'
import { buildProjectorUrl } from '../../platform/projectorUrl'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
  type SyncChannel,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { EquationChips, FlashMathStage } from './components/FlashMathStage'
import {
  ALL_QUESTION_TYPES,
  DEFAULT_FLASH_MATH_CONFIG,
  generateFlashMathRound,
  MAX_INTERVAL_SECONDS,
  MAX_STEP_COUNT,
  MIN_INTERVAL_SECONDS,
  MIN_STEP_COUNT,
  NUMBER_RANGE_LIMITS,
  QUESTION_TYPE_LABELS,
} from './flashMathEngine'
import type {
  FlashMathConfig,
  FlashMathProjectorState,
  FlashMathRound,
  FlashMathStagePhase,
  NumberRange,
  QuestionType,
} from './types'

type AppViewMode = 'solo' | 'host'

function resolveInitialViewMode(): AppViewMode {
  if (typeof window === 'undefined') return 'solo'
  const params = new URLSearchParams(window.location.search)
  return params.get('mode') === 'host' ? 'host' : 'solo'
}

const COUNTDOWN_TICK_MS = 1000
const NUMBER_RANGES: readonly NumberRange[] = ['1-9', '1-20', '1-99']
const FLAT_QUESTION_OPTIONS: readonly (
  | { id: 'sum'; label: string; mode: 'sum'; type: 'sum' }
  | { id: 'random'; label: string; mode: 'random' }
  | { id: QuestionType; label: string; mode: 'manual'; type: QuestionType }
)[] = [
  { id: 'sum', label: '最終答案', mode: 'sum', type: 'sum' },
  { id: 'random', label: '隨機問法', mode: 'random' },
  ...ALL_QUESTION_TYPES.filter((t) => t !== 'sum').map((type) => ({
    id: type,
    label: QUESTION_TYPE_LABELS[type],
    mode: 'manual' as const,
    type,
  })),
]

function SwitchTrack({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-[#2F3B52] peer-focus-visible:ring-offset-1"
      style={{
        backgroundColor: checked ? PAPER_THEME.frameOuter : '#D8D1C2',
        borderColor: checked
          ? PAPER_THEME.frameOuter
          : PAPER_THEME.frameInnerGold,
      }}
    >
      <span
        className={`h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </span>
  )
}

interface PlaybackSnapshot {
  phase: FlashMathStagePhase
  countdownValue: 3 | 2 | 1
  currentStepIndex: number
  playRunId: number
  round: FlashMathRound
}

function toSafeProjectorState(
  snapshot: PlaybackSnapshot,
): FlashMathProjectorState {
  const { phase, countdownValue, currentStepIndex, playRunId, round } = snapshot
  if (phase === 'standby') {
    return { phase: 'standby' }
  }
  if (phase === 'countdown') {
    return {
      phase: 'countdown',
      countdownValue,
      stepCount: round.steps.length,
    }
  }
  if (phase === 'playing') {
    const step = round.steps[currentStepIndex] ?? round.steps[0]
    return {
      phase: 'playing',
      stepCount: round.steps.length,
      currentStepIndex: step.index,
      currentStep: {
        index: step.index,
        operator: step.operator,
        displayText: step.displayText,
      },
      playRunId,
    }
  }
  if (phase === 'question') {
    return {
      phase: 'question',
      stepCount: round.steps.length,
      questionType: round.question.type,
      promptText: round.question.promptText,
    }
  }
  return {
    phase: 'revealed',
    stepCount: round.steps.length,
    questionType: round.question.type,
    promptText: round.question.promptText,
    answerText: round.question.answerText,
    explanation: round.question.explanation,
    fullEquation: round.fullEquation,
    steps: round.steps,
    finalResult: round.finalResult,
  }
}

export interface FlashMathAppProps {
  channelName?: string
  initialConfig?: FlashMathConfig
}

export function FlashMathApp({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  initialConfig = DEFAULT_FLASH_MATH_CONFIG,
}: FlashMathAppProps) {
  const [viewMode, setViewMode] = useState<AppViewMode>(resolveInitialViewMode)
  const [config, setConfig] = useState<FlashMathConfig>(initialConfig)
  const [round, setRound] = useState<FlashMathRound>(() =>
    generateFlashMathRound(initialConfig),
  )
  const [phase, setPhase] = useState<FlashMathStagePhase>('standby')
  const [countdownValue, setCountdownValue] = useState<3 | 2 | 1>(3)
  const [currentStepIndex, setCurrentStepIndex] = useState(0)
  const [playRunId, setPlayRunId] = useState(0)
  const [popupBlocked, setPopupBlocked] = useState(false)

  const timerRef = useRef<number | null>(null)
  const channelRef = useRef<SyncChannel<FlashMathProjectorState> | null>(null)
  const latestSafeStateRef = useRef<FlashMathProjectorState>({
    phase: 'standby',
  })

  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  const clearScheduledTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const pushState = useCallback((snapshot: PlaybackSnapshot) => {
    const safeState = toSafeProjectorState(snapshot)
    latestSafeStateRef.current = safeState
    channelRef.current?.postMessage({
      type: 'SYNC_STATE',
      gameId: FLASH_MATH_GAME_ID,
      state: safeState,
    })
  }, [])

  const applyAndPushState = useCallback(
    (snapshot: PlaybackSnapshot) => {
      setRound(snapshot.round)
      setPhase(snapshot.phase)
      setCountdownValue(snapshot.countdownValue)
      setCurrentStepIndex(snapshot.currentStepIndex)
      setPlayRunId(snapshot.playRunId)
      pushState(snapshot)
    },
    [pushState],
  )

  useEffect(() => {
    const channel = createSyncChannel<FlashMathProjectorState>(channelName)
    channelRef.current = channel
    const unsubscribe = channel.subscribe((message) => {
      if (
        message.type === 'PROJECTOR_READY' &&
        message.gameId === FLASH_MATH_GAME_ID
      ) {
        channel.postMessage({
          type: 'SYNC_STATE',
          gameId: FLASH_MATH_GAME_ID,
          state: latestSafeStateRef.current,
        })
      }
    })

    // Immediately sync standby state if projector is already open on switch
    channel.postMessage({
      type: 'SYNC_STATE',
      gameId: FLASH_MATH_GAME_ID,
      state: latestSafeStateRef.current,
    })

    return () => {
      clearScheduledTimer()
      unsubscribe()
      channel.close()
      if (channelRef.current === channel) {
        channelRef.current = null
      }
    }
  }, [channelName, clearScheduledTimer])

  const startPlaybackForRound = useCallback(
    (targetRound: FlashMathRound, nextRunId: number) => {
      clearScheduledTimer()
      const stepDelayMs = Math.round(targetRound.config.intervalSeconds * 1000)

      const showStep = (stepIdx: number) => {
        applyAndPushState({
          phase: 'playing',
          countdownValue: 1,
          currentStepIndex: stepIdx,
          playRunId: nextRunId,
          round: targetRound,
        })

        timerRef.current = window.setTimeout(() => {
          if (stepIdx + 1 < targetRound.steps.length) {
            showStep(stepIdx + 1)
          } else {
            timerRef.current = null
            applyAndPushState({
              phase: 'question',
              countdownValue: 1,
              currentStepIndex: stepIdx,
              playRunId: nextRunId,
              round: targetRound,
            })
          }
        }, stepDelayMs)
      }

      const showCountdown = (count: 3 | 2 | 1) => {
        applyAndPushState({
          phase: 'countdown',
          countdownValue: count,
          currentStepIndex: 0,
          playRunId: nextRunId,
          round: targetRound,
        })

        timerRef.current = window.setTimeout(() => {
          if (count > 1) {
            showCountdown((count - 1) as 2 | 1)
          } else {
            showStep(0)
          }
        }, COUNTDOWN_TICK_MS)
      }

      showCountdown(3)
    },
    [applyAndPushState, clearScheduledTimer],
  )

  const handleStart = () => {
    startPlaybackForRound(round, playRunId + 1)
  }

  const handleReplay = () => {
    startPlaybackForRound(round, playRunId + 1)
  }

  const handleReveal = () => {
    clearScheduledTimer()
    applyAndPushState({
      phase: 'revealed',
      countdownValue: 1,
      currentStepIndex: round.steps.length - 1,
      playRunId,
      round,
    })
  }

  const handleStandby = () => {
    clearScheduledTimer()
    applyAndPushState({
      phase: 'standby',
      countdownValue: 3,
      currentStepIndex: 0,
      playRunId,
      round,
    })
  }

  const handleNextRound = (autoPlay = false) => {
    clearScheduledTimer()
    const nextRound = generateFlashMathRound(config)
    if (autoPlay) {
      startPlaybackForRound(nextRound, playRunId + 1)
    } else {
      applyAndPushState({
        phase: 'standby',
        countdownValue: 3,
        currentStepIndex: 0,
        playRunId,
        round: nextRound,
      })
    }
  }

  const updateConfig = (patch: Partial<FlashMathConfig>) => {
    const nextConfig: FlashMathConfig = { ...config, ...patch }
    setConfig(nextConfig)
    clearScheduledTimer()
    const nextRound = generateFlashMathRound(nextConfig)
    applyAndPushState({
      phase: 'standby',
      countdownValue: 3,
      currentStepIndex: 0,
      playRunId,
      round: nextRound,
    })
  }

  const handleOpenProjector = () => {
    const projectorUrl = buildProjectorUrl(undefined, FLASH_MATH_GAME_ID)
    const opened = window.open(
      projectorUrl,
      'party-game-projector',
      'popup=yes,width=1280,height=720',
    )
    if (!opened) {
      setPopupBlocked(true)
    } else {
      setPopupBlocked(false)
      opened.focus?.()
    }
  }

  const currentStageState = toSafeProjectorState({
    phase,
    countdownValue,
    currentStepIndex,
    playRunId,
    round,
  })

  const isPlayingOrCountdown = phase === 'countdown' || phase === 'playing'

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8">
      {/* Header & Mode Switch */}
      <header className="flex flex-col items-center gap-3 text-center">
        <h1 className="text-3xl font-normal tracking-[0.22em] sm:text-4xl">
          算什麼東西
        </h1>
        <p
          className="text-sm tracking-wider"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          閃卡心算搶答 · 由左至右依序計算，保證全程整數
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <div
            role="group"
            aria-label="顯示模式"
            className="inline-flex rounded-full border p-1 shadow-xs"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <button
              type="button"
              aria-pressed={viewMode === 'solo'}
              onClick={() => setViewMode('solo')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs tracking-wider transition sm:text-sm"
              style={{
                backgroundColor:
                  viewMode === 'solo' ? PAPER_THEME.frameOuter : 'transparent',
                color:
                  viewMode === 'solo'
                    ? PAPER_THEME.canvasBackground
                    : PAPER_THEME.inkDefault,
              }}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>單機遊玩（防劇透）</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'host'}
              onClick={() => setViewMode('host')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs tracking-wider transition sm:text-sm"
              style={{
                backgroundColor:
                  viewMode === 'host' ? PAPER_THEME.frameOuter : 'transparent',
                color:
                  viewMode === 'host'
                    ? PAPER_THEME.canvasBackground
                    : PAPER_THEME.inkDefault,
              }}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>主持人控制台</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? '結束全螢幕' : '進入全螢幕'}
            title="切換全螢幕（快捷鍵 F）"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs tracking-wider transition hover:opacity-85"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isFullscreen ? '結束全螢幕' : '全螢幕'}</span>
          </button>
        </div>
      </header>

      {/* Stage Area */}
      <section className="flex w-full justify-center">
        <FlashMathStage state={currentStageState} variant="host" />
      </section>

      {/* Primary Action Bar */}
      <section className="flex flex-wrap items-center justify-center gap-2.5">
        {phase === 'standby' && (
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-medium tracking-widest shadow-sm transition hover:opacity-90 sm:text-base"
            style={{
              backgroundColor: PAPER_THEME.frameOuter,
              borderColor: PAPER_THEME.frameOuter,
              color: PAPER_THEME.canvasBackground,
            }}
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>開始播放</span>
          </button>
        )}

        {(phase === 'question' || isPlayingOrCountdown) && (
          <button
            type="button"
            onClick={handleReveal}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-medium tracking-widest shadow-sm transition hover:opacity-90 sm:text-base"
            style={{
              backgroundColor: '#2F855A',
              borderColor: '#2F855A',
              color: '#FFFFFF',
            }}
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            <span>公布解答</span>
          </button>
        )}

        {phase !== 'standby' && (
          <button
            type="button"
            onClick={handleReplay}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm tracking-wider transition hover:opacity-90"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>重播題目</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => handleNextRound(false)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm tracking-wider transition hover:opacity-90"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
            color: PAPER_THEME.inkDefault,
          }}
        >
          <SkipForward className="h-4 w-4" aria-hidden="true" />
          <span>下一題</span>
        </button>

        {viewMode === 'host' && (
          <>
            <button
              type="button"
              onClick={handleStandby}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm tracking-wider transition hover:opacity-90"
              style={{
                backgroundColor: PAPER_THEME.canvasBackground,
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.inkDefault,
              }}
            >
              <MonitorOff className="h-4 w-4" aria-hidden="true" />
              <span>回到待機</span>
            </button>
            <button
              type="button"
              onClick={handleOpenProjector}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm tracking-wider transition hover:opacity-90"
              style={{
                backgroundColor: PAPER_THEME.canvasBackground,
                borderColor: PAPER_THEME.frameOuter,
                color: PAPER_THEME.frameOuter,
              }}
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>開啟投影視窗</span>
            </button>
          </>
        )}
      </section>

      {popupBlocked && (
        <p
          role="alert"
          className="text-center text-xs tracking-wider"
          style={{ color: '#C53030' }}
        >
          瀏覽器阻擋了彈出視窗，請允許此網站開啟新視窗後再試一次。
        </p>
      )}

      {/* Host-only Answer & Sequence Preview */}
      {viewMode === 'host' && (
        <section
          aria-label="主持人題目預覽"
          className="rounded-2xl border p-4 shadow-xs sm:p-5"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
          }}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2
              className="text-sm font-medium tracking-widest"
              style={{ color: PAPER_THEME.frameOuter }}
            >
              主持人預覽
            </h2>
            <span
              className="rounded-full border px-2.5 py-0.5 text-xs tracking-wider"
              style={{
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.inkMuted,
              }}
            >
              {QUESTION_TYPE_LABELS[round.question.type]}
            </span>
          </div>
          <div className="flex flex-col gap-3 text-sm sm:text-base">
            <div
              data-testid="host-equation-preview"
              aria-label={round.fullEquation}
              className="flex flex-col items-start gap-2"
            >
              <span className="text-xs tracking-wider" style={{ color: PAPER_THEME.inkMuted }}>
                完整算式（下方淡字為累積結果）：
              </span>
              <EquationChips
                steps={round.steps}
                finalResult={round.finalResult}
                showRunningTotals
                size="sm"
              />
            </div>
            <p data-testid="host-question-preview" className="tracking-wider">
              <span style={{ color: PAPER_THEME.inkMuted }}>本次提問：</span>
              <span>{round.question.promptText}</span>
            </p>
            <p data-testid="host-answer-preview" className="tracking-wider">
              <span style={{ color: PAPER_THEME.inkMuted }}>正解：</span>
              <span
                className="font-semibold"
                style={{ color: '#2F855A' }}
              >
                {round.question.answerText}
              </span>
            </p>
          </div>
        </section>
      )}

      {/* Game Configuration Panel */}
      <section
        aria-label="題目設定"
        className="flex flex-col gap-5 rounded-2xl border p-4 shadow-xs sm:p-5"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
        }}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Step Count */}
          <div className="flex flex-col gap-2">
            <label
              htmlFor="flash-math-step-count"
              className="text-xs tracking-widest sm:text-sm"
              style={{ color: PAPER_THEME.inkMuted }}
            >
              步驟數（{MIN_STEP_COUNT}～{MAX_STEP_COUNT} 張）
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="減少步驟數"
                disabled={config.stepCount <= MIN_STEP_COUNT}
                onClick={() =>
                  updateConfig({ stepCount: Math.max(MIN_STEP_COUNT, config.stepCount - 1) })
                }
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border disabled:cursor-not-allowed disabled:opacity-40"
                style={{
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <input
                id="flash-math-step-count"
                type="number"
                min={MIN_STEP_COUNT}
                max={MAX_STEP_COUNT}
                step={1}
                value={config.stepCount}
                onChange={(e) => {
                  const val = Number(e.target.value)
                  if (Number.isFinite(val)) {
                    updateConfig({
                      stepCount: Math.min(
                        MAX_STEP_COUNT,
                        Math.max(MIN_STEP_COUNT, Math.round(val)),
                      ),
                    })
                  }
                }}
                className="h-9 w-20 rounded-lg border text-center text-sm"
                style={{
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              />
              <button
                type="button"
                aria-label="增加步驟數"
                disabled={config.stepCount >= MAX_STEP_COUNT}
                onClick={() =>
                  updateConfig({ stepCount: Math.min(MAX_STEP_COUNT, config.stepCount + 1) })
                }
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border disabled:cursor-not-allowed disabled:opacity-40"
                style={{
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Interval Seconds */}
          <div className="flex flex-col gap-2">
            <label
              htmlFor="flash-math-interval"
              className="text-xs tracking-widest sm:text-sm"
              style={{ color: PAPER_THEME.inkMuted }}
            >
              間隔秒數（{config.intervalSeconds.toFixed(1)} 秒）
            </label>
            <div className="flex items-center gap-3">
              <input
                id="flash-math-interval"
                type="range"
                min={MIN_INTERVAL_SECONDS}
                max={MAX_INTERVAL_SECONDS}
                step={0.1}
                value={config.intervalSeconds}
                onChange={(e) =>
                  updateConfig({
                    intervalSeconds: Math.round(Number(e.target.value) * 10) / 10,
                  })
                }
                className="h-2 flex-1 cursor-pointer accent-[#2F3B52]"
              />
              <span className="w-12 text-right text-sm tabular-nums">
                {config.intervalSeconds.toFixed(1)}s
              </span>
            </div>
          </div>
        </div>

        {/* Number Range */}
        <div className="flex flex-col gap-2">
          <span
            className="text-xs tracking-widest sm:text-sm"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            數字範圍
          </span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="數字範圍">
            {NUMBER_RANGES.map((range) => {
              const isSelected = config.numberRange === range
              return (
                <button
                  key={range}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => updateConfig({ numberRange: range })}
                  className="cursor-pointer rounded-xl border px-4 py-1.5 text-sm tracking-wider transition hover:opacity-90"
                  style={{
                    backgroundColor: isSelected
                      ? PAPER_THEME.frameOuter
                      : PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: isSelected
                      ? PAPER_THEME.canvasBackground
                      : PAPER_THEME.inkDefault,
                  }}
                >
                  {NUMBER_RANGE_LIMITS[range].label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Operator Switches */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm" style={{ borderColor: PAPER_THEME.frameInnerGold }}>
            <span>允許負數</span>
            <input
              type="checkbox"
              className="peer sr-only"
              checked={config.allowNegative}
              onChange={(e) => updateConfig({ allowNegative: e.target.checked })}
            />
            <SwitchTrack checked={config.allowNegative} />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm" style={{ borderColor: PAPER_THEME.frameInnerGold }}>
            <span>乘除 ×÷</span>
            <input
              type="checkbox"
              className="peer sr-only"
              checked={config.allowMulDiv}
              onChange={(e) => updateConfig({ allowMulDiv: e.target.checked })}
            />
            <SwitchTrack checked={config.allowMulDiv} />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm" style={{ borderColor: PAPER_THEME.frameInnerGold }}>
            <span>平方 x²</span>
            <input
              type="checkbox"
              className="peer sr-only"
              checked={config.allowSquare}
              onChange={(e) => updateConfig({ allowSquare: e.target.checked })}
            />
            <SwitchTrack checked={config.allowSquare} />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm" style={{ borderColor: PAPER_THEME.frameInnerGold }}>
            <span>開根號 √</span>
            <input
              type="checkbox"
              className="peer sr-only"
              checked={config.allowSqrt}
              onChange={(e) => updateConfig({ allowSqrt: e.target.checked })}
            />
            <SwitchTrack checked={config.allowSqrt} />
          </label>
        </div>

        {/* Question Mode */}
        <div className="flex flex-col gap-2">
          <span
            className="text-xs tracking-widest sm:text-sm"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            問法模式
          </span>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="問法模式">
            {FLAT_QUESTION_OPTIONS.map((option) => {
              const isSelected =
                option.mode === 'sum'
                  ? config.questionMode === 'sum'
                  : option.mode === 'random'
                    ? config.questionMode === 'random'
                    : config.questionMode === 'manual' &&
                      config.manualQuestionType === option.type
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() =>
                    updateConfig(
                      option.mode === 'random'
                        ? { questionMode: 'random' }
                        : {
                            questionMode: option.mode,
                            manualQuestionType: option.type,
                          },
                    )
                  }
                  className="cursor-pointer rounded-xl border px-3.5 py-1.5 text-sm tracking-wider transition hover:opacity-90"
                  style={{
                    backgroundColor: isSelected
                      ? PAPER_THEME.frameOuter
                      : PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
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
      </section>
    </main>
  )
}
