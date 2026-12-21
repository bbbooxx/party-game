import { Dices, Eye, Monitor, Pause, Play } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { GamePageLayout } from '../../platform/GamePageLayout'
import { STROOP_COLOR_GAME_ID } from '../../platform/games'
import { SoloHostModeToggle } from '../../platform/ModeToggleBar'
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
import {
  type AppViewMode,
  resolveInitialViewMode,
} from '../../platform/viewMode'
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
  const [viewMode, setViewMode] = useState<AppViewMode>(resolveInitialViewMode)
  const [config, setConfig] = useState<StroopConfig>(DEFAULT_STROOP_CONFIG)
  const [card, setCard] = useState<StroopCard>(() =>
    drawStroopCard(DEFAULT_STROOP_CONFIG),
  )
  const [isCovered, setIsCovered] = useState(startCovered)
  const [autoPlaying, setAutoPlaying] = useState(false)
  const [projectedMode, setProjectedMode] = useState<'standby' | 'playing'>(
    'standby',
  )
  const [isDraftSynced, setIsDraftSynced] = useState(false)

  const channelRef = useRef<SyncChannel<StroopProjectorState> | null>(null)
  const projectedRef = useRef<StroopProjectorState>({ mode: 'standby' })
  const viewModeRef = useRef<AppViewMode>(viewMode)
  const configRef = useRef<StroopConfig>(config)
  const cardRef = useRef<StroopCard>(card)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    viewModeRef.current = viewMode
  }, [viewMode])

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
    setProjectedMode(next.mode)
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
    if (
      viewModeRef.current === 'host' &&
      projectedRef.current.mode === 'playing'
    ) {
      broadcastProjected({
        ...projectedRef.current,
        autoPlaying: false,
      })
    }
  }, [broadcastProjected, clearAutoTimer])

  const handleSetStandby = useCallback(() => {
    clearAutoTimer()
    setAutoPlaying(false)
    setIsDraftSynced(false)
    broadcastProjected({ mode: 'standby' })
  }, [broadcastProjected, clearAutoTimer])

  const handlePushToProjector = useCallback(() => {
    setIsCovered(false)
    setIsDraftSynced(true)
    broadcastProjected({
      mode: 'playing',
      card: toSafeStroopCard(cardRef.current),
      autoPlaying,
    })
  }, [autoPlaying, broadcastProjected])

  const handleSelectViewMode = useCallback(
    (nextMode: AppViewMode) => {
      if (nextMode === viewMode) return
      clearAutoTimer()
      setAutoPlaying(false)
      setViewMode(nextMode)
      viewModeRef.current = nextMode
      if (nextMode === 'solo') {
        setIsCovered(true)
        setIsDraftSynced(false)
      } else {
        setIsCovered(false)
      }
    },
    [clearAutoTimer, viewMode],
  )

  const handleDrawDraft = useCallback(() => {
    clearAutoTimer()
    setAutoPlaying(false)
    const nextCard = drawStroopCard(configRef.current, cardRef.current)
    cardRef.current = nextCard
    setCard(nextCard)
    setIsCovered(false)
    setIsDraftSynced(false)
  }, [clearAutoTimer])

  const handleNextAndPush = useCallback(() => {
    clearAutoTimer()
    setAutoPlaying(false)
    const nextCard = drawStroopCard(configRef.current, cardRef.current)
    cardRef.current = nextCard
    setCard(nextCard)
    setIsCovered(false)
    setIsDraftSynced(true)
    broadcastProjected({
      mode: 'playing',
      card: toSafeStroopCard(nextCard),
      autoPlaying: false,
    })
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

    if (viewModeRef.current === 'host') {
      setIsDraftSynced(true)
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
      if (viewModeRef.current === 'host') {
        setIsDraftSynced(true)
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
          if (viewModeRef.current === 'host') {
            setIsDraftSynced(true)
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
        setIsDraftSynced(false)
      }
    },
    [autoPlaying, broadcastProjected, clearAutoTimer],
  )

  const isStageCovered = viewMode === 'solo' && isCovered
  const isHostUnsynced =
    viewMode === 'host' && (!isDraftSynced || projectedMode === 'standby')

  useSpaceShortcut(() => {
    if (autoPlaying) {
      stopAutoPlay()
      return
    }
    if (isStageCovered) {
      setIsCovered(false)
      return
    }
    if (viewMode === 'host') {
      if (isHostUnsynced) {
        handlePushToProjector()
      } else {
        handleNextAndPush()
      }
      return
    }
    handleDrawDraft()
  })

  return (
    <GamePageLayout
      title="不可以色色"
      subtitle="色字干擾大考驗 · 依指令唸出「顏色」或「文字」，支援手動與自動輪播"
    >
      <SoloHostModeToggle value={viewMode} onChange={handleSelectViewMode} />

      <StroopStage
        card={toSafeStroopCard(card)}
        covered={isStageCovered}
        autoPlaying={autoPlaying}
        variant="host"
      />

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
              <span>翻開題目</span>
            </button>
            <button
              type="button"
              onClick={handleDrawDraft}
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
        ) : viewMode === 'host' ? (
          <>
            {isHostUnsynced ? (
              <button
                type="button"
                onClick={handlePushToProjector}
                className="inline-flex min-w-[136px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.frameOuter,
                  color: PAPER_THEME.canvasBackground,
                }}
              >
                <Monitor className="h-4 w-4" aria-hidden="true" />
                <span>推送題目</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNextAndPush}
                className="inline-flex min-w-[136px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.frameOuter,
                  color: PAPER_THEME.canvasBackground,
                }}
              >
                <Dices className="h-4 w-4" aria-hidden="true" />
                <span>下一題並推送</span>
              </button>
            )}

            {isHostUnsynced && (
              <button
                type="button"
                onClick={handleNextAndPush}
                className="inline-flex min-w-[136px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
                style={{
                  backgroundColor: PAPER_THEME.canvasBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <Dices className="h-4 w-4" aria-hidden="true" />
                <span>下一題並推送</span>
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={handleDrawDraft}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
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

      {/* Dual-window projector controls (Host Console only) */}
      {viewMode === 'host' && (
        <ProjectorControlCard
          projectedMode={projectedMode}
          isDraftSynced={isDraftSynced}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => void toggleFullscreen()}
          onOpenProjector={openProjector}
          onSetStandby={handleSetStandby}
          popupBlocked={popupBlocked}
        >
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
        </ProjectorControlCard>
      )}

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

        {/* Auto-play interval slider */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="stroop-interval-slider"
              className="text-xs tracking-wider"
              style={{ color: PAPER_THEME.inkMuted }}
            >
              自動輪播間隔（{config.intervalSeconds.toFixed(1)} 秒）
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

        {/* Interference switch */}
        <label
          className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm whitespace-nowrap transition hover:opacity-90"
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
      </section>
    </GamePageLayout>
  )
}
