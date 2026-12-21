import { Dices, Eye, EyeOff, Pause, Play } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { GamePageLayout } from '../../platform/GamePageLayout'
import { STROOP_COLOR_GAME_ID } from '../../platform/games'
import { ProjectorControlCard } from '../../platform/ProjectorControlCard'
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
import { StroopStage } from './components/StroopStage'
import {
  DEFAULT_STROOP_CONFIG,
  drawStroopCard,
  MAX_STROOP_INTERVAL,
  MIN_STROOP_INTERVAL,
  STROOP_LANGUAGE_LABELS,
  STROOP_PROMPT_LABELS,
  STROOP_PROMPT_MODE_LABELS,
  toSafeStroopCard,
} from './stroopEngine'
import type {
  StroopCard,
  StroopConfig,
  StroopLanguageMode,
  StroopPromptMode,
  StroopProjectorState,
} from './types'

export interface StroopColorAppProps {
  channelName?: string
  startCovered?: boolean
}

const LANGUAGE_ORDER: readonly StroopLanguageMode[] = ['zh', 'en', 'mixed']
const PROMPT_MODE_ORDER: readonly StroopPromptMode[] = ['ink', 'word', 'random']

export function StroopColorApp({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  startCovered = true,
}: StroopColorAppProps) {
  const [config, setConfig] = useState<StroopConfig>(DEFAULT_STROOP_CONFIG)
  const [card, setCard] = useState<StroopCard>(() =>
    drawStroopCard(DEFAULT_STROOP_CONFIG),
  )
  const [isCovered, setIsCovered] = useState(startCovered)
  const [showAnswer, setShowAnswer] = useState(false)
  const [autoPlaying, setAutoPlaying] = useState(false)
  const [isProjecting, setIsProjecting] = useState(false)

  const channelRef = useRef<SyncChannel<StroopProjectorState> | null>(null)
  const projectedRef = useRef<StroopProjectorState>({ mode: 'standby' })
  const configRef = useRef<StroopConfig>(config)
  const cardRef = useRef<StroopCard>(card)
  const isProjectingRef = useRef(isProjecting)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    isProjectingRef.current = isProjecting
  }, [isProjecting])

  useEffect(() => {
    configRef.current = config
  }, [config])

  useEffect(() => {
    cardRef.current = card
  }, [card])

  const { isFullscreen, toggleFullscreen } = useFullscreen(true)
  const { popupBlocked, openProjector } =
    useProjectorWindow(STROOP_COLOR_GAME_ID)

  const clearAutoTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const broadcastProjected = useCallback((next: StroopProjectorState) => {
    projectedRef.current = next
    if (next.mode === 'standby') {
      channelRef.current?.postMessage({
        type: 'SET_STANDBY',
        gameId: STROOP_COLOR_GAME_ID,
      })
    } else {
      channelRef.current?.postMessage({
        type: 'SYNC_STATE',
        gameId: STROOP_COLOR_GAME_ID,
        state: next,
      })
    }
  }, [])

  useEffect(() => {
    const channel = createSyncChannel<StroopProjectorState>(channelName)
    channelRef.current = channel
    const unsubscribe = channel.subscribe((message) => {
      if (
        message.type === 'PROJECTOR_READY' &&
        message.gameId === STROOP_COLOR_GAME_ID
      ) {
        const current = projectedRef.current
        if (current.mode === 'playing') {
          channel.postMessage({
            type: 'SYNC_STATE',
            gameId: STROOP_COLOR_GAME_ID,
            state: current,
          })
        } else {
          channel.postMessage({
            type: 'SET_STANDBY',
            gameId: STROOP_COLOR_GAME_ID,
          })
        }
      }
    })
    return () => {
      clearAutoTimer()
      unsubscribe()
      channel.close()
      if (channelRef.current === channel) {
        channelRef.current = null
      }
    }
  }, [channelName, clearAutoTimer])

  const stopAutoPlay = useCallback(() => {
    clearAutoTimer()
    setAutoPlaying(false)
    if (isProjectingRef.current && projectedRef.current.mode === 'playing') {
      broadcastProjected({
        ...projectedRef.current,
        autoPlaying: false,
      })
    }
  }, [broadcastProjected, clearAutoTimer])

  const handleToggleProjecting = useCallback(() => {
    const next = !isProjectingRef.current
    isProjectingRef.current = next
    setIsProjecting(next)
    if (!next) {
      broadcastProjected({ mode: 'standby' })
      return
    }
    setIsCovered(false)
    broadcastProjected({
      mode: 'playing',
      card: toSafeStroopCard(cardRef.current),
      autoPlaying,
    })
  }, [autoPlaying, broadcastProjected])

  const handleUncover = useCallback(() => {
    setIsCovered(false)
    if (isProjectingRef.current) {
      broadcastProjected({
        mode: 'playing',
        card: toSafeStroopCard(cardRef.current),
        autoPlaying: false,
      })
    }
  }, [broadcastProjected])

  const handleNext = useCallback(() => {
    clearAutoTimer()
    setAutoPlaying(false)
    const nextCard = drawStroopCard(configRef.current, cardRef.current)
    cardRef.current = nextCard
    setCard(nextCard)
    setIsCovered(false)
    if (isProjectingRef.current) {
      broadcastProjected({
        mode: 'playing',
        card: toSafeStroopCard(nextCard),
        autoPlaying: false,
      })
    }
  }, [broadcastProjected, clearAutoTimer])

  const startAutoPlay = useCallback(() => {
    clearAutoTimer()
    const firstCard = isCovered
      ? cardRef.current
      : drawStroopCard(configRef.current, cardRef.current)
    cardRef.current = firstCard
    setCard(firstCard)
    setIsCovered(false)
    setAutoPlaying(true)

    if (isProjectingRef.current) {
      broadcastProjected({
        mode: 'playing',
        card: toSafeStroopCard(firstCard),
        autoPlaying: true,
      })
    }

    const delayMs = Math.round(configRef.current.intervalSeconds * 1000)
    timerRef.current = window.setInterval(() => {
      const nextCard = drawStroopCard(configRef.current, cardRef.current)
      cardRef.current = nextCard
      setCard(nextCard)
      if (isProjectingRef.current) {
        broadcastProjected({
          mode: 'playing',
          card: toSafeStroopCard(nextCard),
          autoPlaying: true,
        })
      }
    }, delayMs)
  }, [broadcastProjected, clearAutoTimer, isCovered])

  const updateConfig = useCallback(
    (patch: Partial<StroopConfig>) => {
      const nextConfig: StroopConfig = { ...configRef.current, ...patch }
      configRef.current = nextConfig
      setConfig(nextConfig)

      // Restart interval cleanly if currently auto-playing and interval changed
      if (autoPlaying && patch.intervalSeconds !== undefined) {
        clearAutoTimer()
        const delayMs = Math.round(nextConfig.intervalSeconds * 1000)
        timerRef.current = window.setInterval(() => {
          const nextCard = drawStroopCard(configRef.current, cardRef.current)
          cardRef.current = nextCard
          setCard(nextCard)
          if (isProjectingRef.current) {
            broadcastProjected({
              mode: 'playing',
              card: toSafeStroopCard(nextCard),
              autoPlaying: true,
            })
          }
        }, delayMs)
        return
      }

      if (!autoPlaying) {
        const nextCard = drawStroopCard(nextConfig, cardRef.current)
        cardRef.current = nextCard
        setCard(nextCard)
        if (isProjectingRef.current) {
          broadcastProjected({
            mode: 'playing',
            card: toSafeStroopCard(nextCard),
            autoPlaying: false,
          })
        }
      }
    },
    [autoPlaying, broadcastProjected, clearAutoTimer],
  )

  useSpaceShortcut(() => {
    if (autoPlaying) {
      stopAutoPlay()
      return
    }
    if (isCovered) {
      handleUncover()
      return
    }
    handleNext()
  })

  return (
    <GamePageLayout
      title="不可以色色"
      subtitle="色字干擾大考驗 · 依指令唸出「顏色」或「文字」，支援手動與自動輪播"
    >
      <StroopStage
        card={toSafeStroopCard(card)}
        covered={isCovered}
        autoPlaying={autoPlaying}
        variant="host"
      />

      {/* Primary action bar (1-click flow + Space shortcut) */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {isCovered ? (
          <>
            <button
              type="button"
              onClick={handleUncover}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
              style={{
                backgroundColor: PAPER_THEME.frameOuter,
                color: PAPER_THEME.canvasBackground,
              }}
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>翻開題目</span>
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
              style={{
                backgroundColor: PAPER_THEME.canvasBackground,
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.inkDefault,
              }}
            >
              <Dices className="h-4 w-4" aria-hidden="true" />
              <span>下一題</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex min-w-[136px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
            style={{
              backgroundColor: PAPER_THEME.frameOuter,
              color: PAPER_THEME.canvasBackground,
            }}
          >
            <Dices className="h-4 w-4" aria-hidden="true" />
            <span>下一題</span>
          </button>
        )}

        <button
          type="button"
          onClick={autoPlaying ? stopAutoPlay : startAutoPlay}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95 ${
            autoPlaying ? '' : 'border'
          }`}
          style={
            autoPlaying
              ? {
                  backgroundColor: '#B91C1C',
                  color: PAPER_THEME.canvasBackground,
                }
              : {
                  backgroundColor: PAPER_THEME.canvasBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }
          }
        >
          {autoPlaying ? (
            <>
              <Pause className="h-4 w-4" aria-hidden="true" />
              <span>暫停輪播</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>自動輪播</span>
            </>
          )}
        </button>
      </div>

      {/* Device projection controls */}
      <ProjectorControlCard
        isProjecting={isProjecting}
        onToggleProjecting={handleToggleProjecting}
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => void toggleFullscreen()}
        onOpenProjector={openProjector}
        popupBlocked={popupBlocked}
      />

      {/* Collapsible answer check card (collapsed by default to avoid spoiling solo players) */}
      <section
        aria-label="當下正解核對"
        className="flex w-full flex-col gap-2.5 rounded-2xl border p-4 shadow-sm"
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
            答案核對
          </span>
          <button
            type="button"
            aria-expanded={showAnswer}
            onClick={() => setShowAnswer((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs tracking-wider whitespace-nowrap transition hover:opacity-90 active:scale-95"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          >
            {showAnswer ? (
              <>
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>隱藏正解</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>顯示正解</span>
              </>
            )}
          </button>
        </div>

        {showAnswer && (
          <div
            data-testid="stroop-host-answer"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <span>
              <span style={{ color: PAPER_THEME.inkMuted }}>
                當下正解（{STROOP_PROMPT_LABELS[card.prompt]}）：
              </span>
              <strong className="tracking-wider font-normal">
                {card.answerZh}（{card.answerEn}）
              </strong>
            </span>
            <span style={{ color: PAPER_THEME.inkMuted }}>
              字面：{card.displayText}
            </span>
          </div>
        )}
      </section>

      {/* Game settings card */}
      <section
        aria-label="遊戲設定"
        className="flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
        }}
      >
        {/* Language 3-way selector */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="text-xs tracking-wider"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            語言版本
          </span>
          <div
            role="group"
            aria-label="語言版本"
            className="inline-flex items-center gap-1 rounded-xl border p-0.5"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            {LANGUAGE_ORDER.map((lang) => {
              const isSelected = config.language === lang
              return (
                <button
                  key={lang}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => updateConfig({ language: lang })}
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
                  {STROOP_LANGUAGE_LABELS[lang]}
                </button>
              )
            })}
          </div>
        </div>

        {/* Prompt mode 3-way selector (唸顏色 / 唸文字 / 隨機) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="text-xs tracking-wider"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            指令模式
          </span>
          <div
            role="group"
            aria-label="指令模式"
            className="inline-flex items-center gap-1 rounded-xl border p-0.5"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            {PROMPT_MODE_ORDER.map((mode) => {
              const isSelected = config.promptMode === mode
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => updateConfig({ promptMode: mode })}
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
                  {STROOP_PROMPT_MODE_LABELS[mode]}
                </button>
              )
            })}
          </div>
        </div>

        {/* Auto-play interval slider + interference switch in one compact row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-[200px] flex-1 flex-col gap-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor="stroop-interval-slider"
                className="text-xs tracking-wider"
                style={{ color: PAPER_THEME.inkMuted }}
              >
                自動輪播間隔
              </label>
              <span
                className="text-sm tabular-nums"
                style={{ color: PAPER_THEME.inkDefault }}
              >
                {config.intervalSeconds.toFixed(1)}s
              </span>
            </div>
            <input
              id="stroop-interval-slider"
              aria-label="自動輪播間隔"
              type="range"
              min={MIN_STROOP_INTERVAL}
              max={MAX_STROOP_INTERVAL}
              step={0.1}
              value={config.intervalSeconds}
              onChange={(e) =>
                updateConfig({ intervalSeconds: Number(e.target.value) })
              }
              className="w-full cursor-pointer accent-[#2F3B52]"
            />
          </div>

          <label
            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm whitespace-nowrap transition hover:opacity-90"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <span>必定色字不符</span>
            <input
              type="checkbox"
              checked={config.forceMismatch}
              onChange={() =>
                updateConfig({ forceMismatch: !config.forceMismatch })
              }
              className="peer sr-only"
            />
            <SwitchTrack checked={config.forceMismatch} />
          </label>
        </div>
      </section>
    </GamePageLayout>
  )
}
