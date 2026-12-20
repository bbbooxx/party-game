import {
  ChevronDown,
  Dices,
  ExternalLink,
  Eye,
  RefreshCw,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { FullscreenButton } from '../../platform/FullscreenButton'
import { BOPOMOFO_PARTY_GAME_ID } from '../../platform/games'
import { SwitchTrack } from '../../platform/SwitchTrack'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
  type SyncChannel,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { useProjectorWindow } from '../../platform/useProjectorWindow'
import {
  DEFAULT_TOPICS,
  drawBopomofoRound,
  RANDOM_TOPIC_OPTION,
  rerollPairSlot,
  rerollTopicSymbol,
} from './bopomofoEngine'
import { BopomofoStage } from './components/BopomofoStage'
import type {
  BopomofoMode,
  BopomofoProjectorState,
  BopomofoRound,
} from './types'

export interface BopomofoPartyAppProps {
  channelName?: string
}

const CUSTOM_TOPIC_OPTION = '__custom__'

export function BopomofoPartyApp({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
}: BopomofoPartyAppProps) {
  const [mode, setMode] = useState<BopomofoMode>('pair')
  const [allowDuplicate, setAllowDuplicate] = useState(false)
  const [includeAllZhuyin, setIncludeAllZhuyin] = useState(false)
  const [selectedTopic, setSelectedTopic] = useState<string>(RANDOM_TOPIC_OPTION)
  const [customTopic, setCustomTopic] = useState('')
  const { popupBlocked, openProjector: handleOpenProjector } =
    useProjectorWindow(BOPOMOFO_PARTY_GAME_ID)
  const [round, setRound] = useState<BopomofoRound>(() =>
    drawBopomofoRound({
      mode: 'pair',
      allowDuplicate: false,
      includeAllZhuyin: false,
      selectedTopic: RANDOM_TOPIC_OPTION,
    }),
  )

  const syncChannelRef = useRef<SyncChannel<BopomofoProjectorState> | null>(null)
  // Each new round starts behind a 「準備好了嗎？」 cover until the host flips it open
  const [covered, setCovered] = useState(true)
  const coveredRef = useRef(covered)
  const stateRef = useRef<BopomofoProjectorState>({ mode, round, covered })
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  useEffect(() => {
    stateRef.current = { mode, round, covered }
    coveredRef.current = covered
  }, [mode, round, covered])

  const broadcastState = useCallback(
    (nextRound: BopomofoRound, nextCovered = coveredRef.current) => {
      const payload: BopomofoProjectorState = {
        mode: nextRound.mode,
        round: nextRound,
        covered: nextCovered,
      }
      stateRef.current = payload
      coveredRef.current = nextCovered
      syncChannelRef.current?.postMessage({
        type: 'SYNC_STATE',
        gameId: BOPOMOFO_PARTY_GAME_ID,
        state: payload,
      })
    },
    [],
  )

  useEffect(() => {
    const channel = createSyncChannel<BopomofoProjectorState>(channelName)
    syncChannelRef.current = channel

    const unsubscribe = channel.subscribe((message) => {
      if (
        message.type === 'PROJECTOR_READY' &&
        message.gameId === BOPOMOFO_PARTY_GAME_ID
      ) {
        channel.postMessage({
          type: 'SYNC_STATE',
          gameId: BOPOMOFO_PARTY_GAME_ID,
          state: stateRef.current,
        })
      }
    })

    // Sync initial state on mount so an already-open projector switches right away
    channel.postMessage({
      type: 'SYNC_STATE',
      gameId: BOPOMOFO_PARTY_GAME_ID,
      state: stateRef.current,
    })

    return () => {
      unsubscribe()
      channel.close()
      if (syncChannelRef.current === channel) {
        syncChannelRef.current = null
      }
    }
  }, [channelName])

  const handleModeChange = (nextMode: BopomofoMode) => {
    if (nextMode === mode) return
    setMode(nextMode)
    const nextRound = drawBopomofoRound({
      mode: nextMode,
      allowDuplicate,
      includeAllZhuyin,
      selectedTopic,
      previousRound: round,
    })
    setRound(nextRound)
    setCovered(true)
    broadcastState(nextRound, true)
  }

  const handleNextRound = () => {
    const nextRound = drawBopomofoRound({
      mode,
      allowDuplicate,
      includeAllZhuyin,
      selectedTopic,
      previousRound: round,
    })
    setRound(nextRound)
    setCovered(true)
    broadcastState(nextRound, true)
  }

  const handleFlipOpen = () => {
    setCovered(false)
    broadcastState(round, false)
  }

  const handleRerollSlot = (slotIndex: 0 | 1) => {
    if (round.mode !== 'pair') return
    const nextRound = rerollPairSlot(round, slotIndex, {
      allowDuplicate,
      includeAllZhuyin,
    })
    setRound(nextRound)
    broadcastState(nextRound)
  }

  const handleRerollTopic = () => {
    if (mode !== 'topic') return
    const nextRound = drawBopomofoRound({
      mode: 'topic',
      allowDuplicate,
      includeAllZhuyin,
      selectedTopic: RANDOM_TOPIC_OPTION,
      previousRound: round,
      keepSymbolFromPrevious: true,
    })
    setRound(nextRound)
    broadcastState(nextRound)
  }

  const handleTopicSelect = (nextTopic: string) => {
    setSelectedTopic(nextTopic)
    if (mode !== 'topic') return
    if (nextTopic === RANDOM_TOPIC_OPTION) {
      handleRerollTopic()
      return
    }
    if (nextTopic === CUSTOM_TOPIC_OPTION) {
      const trimmed = customTopic.trim()
      if (!trimmed) return
      const nextRound: BopomofoRound = {
        roundId: round.roundId + 1,
        mode: 'topic',
        symbols: [round.symbols[0]],
        topic: trimmed,
        symbolVersions: [round.symbolVersions?.[0] ?? 1],
        topicVersion: (round.topicVersion ?? 0) + 1,
      }
      setRound(nextRound)
      broadcastState(nextRound)
      return
    }
    const nextRound: BopomofoRound = {
      roundId: round.roundId + 1,
      mode: 'topic',
      symbols: [round.symbols[0]],
      topic: nextTopic,
      symbolVersions: [round.symbolVersions?.[0] ?? 1],
      topicVersion: (round.topicVersion ?? 0) + 1,
    }
    setRound(nextRound)
    broadcastState(nextRound)
  }

  const handleCustomTopicChange = (value: string) => {
    setCustomTopic(value)
    if (mode !== 'topic' || selectedTopic !== CUSTOM_TOPIC_OPTION) return
    const trimmed = value.trim()
    if (!trimmed) return
    const nextRound: BopomofoRound = {
      roundId: round.roundId + 1,
      mode: 'topic',
      symbols: [round.symbols[0]],
      topic: trimmed,
      symbolVersions: [round.symbolVersions?.[0] ?? 1],
      topicVersion: (round.topicVersion ?? 0) + 1,
    }
    setRound(nextRound)
    broadcastState(nextRound)
  }

  const handleRerollTopicSymbol = () => {
    if (round.mode !== 'topic') return
    const nextRound = rerollTopicSymbol(round, { includeAllZhuyin })
    setRound(nextRound)
    broadcastState(nextRound)
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col items-center gap-5 px-4 py-6 sm:py-8">
      <header className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-3xl font-normal tracking-[0.2em] sm:text-4xl">
          詞擅團體
        </h1>
        <p
          className="text-sm tracking-wider"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          {mode === 'pair'
            ? '依兩個注音符號搶答造詞（例如：ㄇㄆ → 門票）'
            : '依主題與單一注音符號搶答說出符合的詞彙'}
        </p>
      </header>

      <div
        role="group"
        aria-label="玩法模式切換"
        className="inline-flex rounded-xl border p-1 shadow-sm"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
        }}
      >
        {(
          [
            { id: 'pair', label: '雙注音' },
            { id: 'topic', label: '主題＋單注音' },
          ] as const
        ).map((item) => {
          const isActive = mode === item.id
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => handleModeChange(item.id)}
              className="cursor-pointer rounded-lg px-4 py-1.5 text-sm tracking-wider transition"
              style={{
                backgroundColor: isActive
                  ? PAPER_THEME.frameOuter
                  : 'transparent',
                color: isActive
                  ? PAPER_THEME.canvasBackground
                  : PAPER_THEME.inkDefault,
              }}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      <BopomofoStage round={round} variant="host" covered={covered} />

      <div className="flex w-full max-w-[min(92vw,560px)] flex-col items-center gap-4">
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={covered ? handleFlipOpen : handleNextRound}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl px-6 py-2.5 text-base tracking-widest shadow-sm transition hover:opacity-90"
            style={{
              backgroundColor: PAPER_THEME.frameOuter,
              color: PAPER_THEME.canvasBackground,
            }}
          >
            {covered ? (
              <Eye className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Dices className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{covered ? '翻開題目' : '下一題'}</span>
          </button>

          {mode === 'pair' ? (
            <>
              <button
                type="button"
                onClick={() => handleRerollSlot(0)}
                disabled={covered}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm tracking-wider shadow-sm transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
                style={{
                  backgroundColor: PAPER_THEME.canvasBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>換左邊</span>
              </button>
              <button
                type="button"
                onClick={() => handleRerollSlot(1)}
                disabled={covered}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm tracking-wider shadow-sm transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
                style={{
                  backgroundColor: PAPER_THEME.canvasBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>換右邊</span>
              </button>
            </>
          ) : (
            <>
              <label className="relative inline-flex items-center">
                <span className="sr-only">主題選擇</span>
                <select
                  aria-label="主題選擇"
                  value={selectedTopic}
                  onChange={(e) => handleTopicSelect(e.target.value)}
                  className="cursor-pointer appearance-none rounded-xl border py-2.5 pr-9 pl-4 text-sm tracking-wider shadow-sm transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[#2F3B52] focus-visible:ring-offset-1 focus-visible:outline-none"
                  style={{
                    backgroundColor: PAPER_THEME.canvasBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: PAPER_THEME.inkDefault,
                  }}
                >
                  <option value={RANDOM_TOPIC_OPTION}>
                    {RANDOM_TOPIC_OPTION}
                  </option>
                  {DEFAULT_TOPICS.map((topic) => (
                    <option key={topic} value={topic}>
                      {topic}
                    </option>
                  ))}
                  <option value={CUSTOM_TOPIC_OPTION}>自訂主題…</option>
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 h-4 w-4 opacity-70"
                  aria-hidden="true"
                  style={{ color: PAPER_THEME.inkDefault }}
                />
              </label>
              <button
                type="button"
                onClick={handleRerollTopic}
                disabled={covered}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm tracking-wider shadow-sm transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
                style={{
                  backgroundColor: PAPER_THEME.canvasBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>換主題</span>
              </button>
              <button
                type="button"
                onClick={handleRerollTopicSymbol}
                disabled={covered}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm tracking-wider shadow-sm transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
                style={{
                  backgroundColor: PAPER_THEME.canvasBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>換注音</span>
              </button>
            </>
          )}
        </div>

        {mode === 'topic' && selectedTopic === CUSTOM_TOPIC_OPTION && (
          <input
            type="text"
            aria-label="自訂主題內容"
            maxLength={20}
            value={customTopic}
            onChange={(e) => handleCustomTopicChange(e.target.value)}
            placeholder="輸入自訂主題（如：辦公室同事、早餐店）"
            className="w-full max-w-sm rounded-xl border px-3.5 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#2F3B52]"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          />
        )}

        <div
          className="flex w-full flex-wrap items-center justify-center gap-x-6 gap-y-3 rounded-xl border px-5 py-3 shadow-sm"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
          }}
        >
          <label
            className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm tracking-wider whitespace-nowrap select-none"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <input
              type="checkbox"
              checked={allowDuplicate}
              onChange={(e) => setAllowDuplicate(e.target.checked)}
              className="peer sr-only"
            />
            <SwitchTrack checked={allowDuplicate} />
            <span>允許重複注音</span>
          </label>

          <label
            className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm tracking-wider whitespace-nowrap select-none"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <input
              type="checkbox"
              checked={includeAllZhuyin}
              onChange={(e) => setIncludeAllZhuyin(e.target.checked)}
              className="peer sr-only"
            />
            <SwitchTrack checked={includeAllZhuyin} />
            <span>含全部 37 個注音</span>
          </label>
        </div>

        <div
          className="flex w-full flex-wrap items-center justify-center gap-2.5 rounded-xl border px-5 py-3 shadow-sm"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
          }}
        >
          <button
            type="button"
            onClick={handleOpenProjector}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider shadow-sm transition hover:opacity-85"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span>開啟投影視窗</span>
          </button>

          <FullscreenButton
            isFullscreen={isFullscreen}
            onToggle={() => void toggleFullscreen()}
            variant="inline"
          />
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
      </div>
    </main>
  )
}
