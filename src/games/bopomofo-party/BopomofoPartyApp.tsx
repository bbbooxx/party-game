import { Dices, Eye, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { GamePageLayout } from '../../platform/GamePageLayout'
import { BOPOMOFO_PARTY_GAME_ID } from '../../platform/games'
import { ModeToggleBar } from '../../platform/ModeToggleBar'
import { ProjectorControlCard } from '../../platform/ProjectorControlCard'
import { SwitchTrack } from '../../platform/SwitchTrack'
import {
  CUSTOM_TOPIC_OPTION,
  NO_TOPIC_OPTION,
  TopicSelector,
} from '../../platform/TopicSelector'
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
  DEFAULT_TOPICS,
  drawBopomofoRound,
  RANDOM_TOPIC_OPTION,
  rerollPairSlot,
  rerollTopicSymbol,
} from './bopomofoEngine'
import { BopomofoStage } from './components/BopomofoStage'
import {
  BOPOMOFO_MODE_LABELS,
  type BopomofoMode,
  type BopomofoProjectorState,
  type BopomofoRound,
} from './types'

const MODE_OPTIONS = [
  { value: 'pair', label: BOPOMOFO_MODE_LABELS.pair },
  { value: 'topic', label: BOPOMOFO_MODE_LABELS.topic },
] as const

export interface BopomofoPartyAppProps {
  channelName?: string
}

export function BopomofoPartyApp({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
}: BopomofoPartyAppProps) {
  const [mode, setMode] = useState<BopomofoMode>('pair')
  const [allowDuplicate, setAllowDuplicate] = useState(false)
  const [includeAllZhuyin, setIncludeAllZhuyin] = useState(false)
  const [selectedTopic, setSelectedTopic] = useState<string>(RANDOM_TOPIC_OPTION)
  const [customTopic, setCustomTopic] = useState('')
  const { windowNotice, openProjector: handleOpenProjector } =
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
  const [isProjecting, setIsProjecting] = useState(true)
  const coveredRef = useRef(covered)
  const isProjectingRef = useRef(isProjecting)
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
      if (!isProjectingRef.current) return
      syncChannelRef.current?.postMessage({
        type: 'SYNC_STATE',
        gameId: BOPOMOFO_PARTY_GAME_ID,
        state: payload,
      })
    },
    [],
  )

  const handleToggleProjecting = useCallback(() => {
    const next = !isProjectingRef.current
    isProjectingRef.current = next
    setIsProjecting(next)
    if (!next) {
      syncChannelRef.current?.postMessage({
        type: 'SET_STANDBY',
        gameId: BOPOMOFO_PARTY_GAME_ID,
      })
    } else {
      syncChannelRef.current?.postMessage({
        type: 'SYNC_STATE',
        gameId: BOPOMOFO_PARTY_GAME_ID,
        state: stateRef.current,
      })
    }
  }, [])

  useEffect(() => {
    const channel = createSyncChannel<BopomofoProjectorState>(channelName)
    syncChannelRef.current = channel

    const unsubscribe = channel.subscribe((message) => {
      if (
        message.type === 'PROJECTOR_READY' &&
        message.gameId === BOPOMOFO_PARTY_GAME_ID
      ) {
        if (!isProjectingRef.current) {
          channel.postMessage({
            type: 'SET_STANDBY',
            gameId: BOPOMOFO_PARTY_GAME_ID,
          })
        } else {
          channel.postMessage({
            type: 'SYNC_STATE',
            gameId: BOPOMOFO_PARTY_GAME_ID,
            state: stateRef.current,
          })
        }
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

  const resolveEffectiveTopic = () =>
    selectedTopic === CUSTOM_TOPIC_OPTION
      ? customTopic.trim() || RANDOM_TOPIC_OPTION
      : selectedTopic

  const handleModeChange = (nextMode: BopomofoMode) => {
    if (nextMode === mode) return
    setMode(nextMode)
    const nextRound = drawBopomofoRound({
      mode: nextMode,
      allowDuplicate,
      includeAllZhuyin,
      selectedTopic: resolveEffectiveTopic(),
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
      selectedTopic: resolveEffectiveTopic(),
      previousRound: round,
    })
    setRound(nextRound)
    setCovered(false)
    broadcastState(nextRound, false)
  }

  const handleFlipOpen = () => {
    setCovered(false)
    broadcastState(round, false)
  }

  useSpaceShortcut(() => {
    if (covered) {
      handleFlipOpen()
    } else {
      handleNextRound()
    }
  })

  const handleRerollSlot = (slotIndex: 0 | 1) => {
    if (round.mode !== 'pair') return
    const nextRound = rerollPairSlot(round, slotIndex, {
      allowDuplicate,
      includeAllZhuyin,
    })
    setRound(nextRound)
    broadcastState(nextRound)
  }

  const applyFixedTopic = (topic: string) => {
    const nextRound: BopomofoRound = {
      roundId: round.roundId + 1,
      mode: 'topic',
      symbols: [round.symbols[0]],
      topic: topic === NO_TOPIC_OPTION ? undefined : topic,
      symbolVersions: [round.symbolVersions?.[0] ?? 1],
      topicVersion: (round.topicVersion ?? 0) + 1,
    }
    setRound(nextRound)
    broadcastState(nextRound)
  }

  const handleRerollTopic = () => {
    if (mode !== 'topic') return
    setSelectedTopic(RANDOM_TOPIC_OPTION)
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
      applyFixedTopic(trimmed)
      return
    }
    applyFixedTopic(nextTopic)
  }

  const handleCustomTopicChange = (value: string) => {
    setCustomTopic(value)
    if (mode !== 'topic' || selectedTopic !== CUSTOM_TOPIC_OPTION) return
    const trimmed = value.trim()
    if (!trimmed) return
    applyFixedTopic(trimmed)
  }

  const handleRerollTopicSymbol = () => {
    if (round.mode !== 'topic') return
    const nextRound = rerollTopicSymbol(round, { includeAllZhuyin })
    setRound(nextRound)
    broadcastState(nextRound)
  }

  return (
    <GamePageLayout
      title="詞擅團體"
      subtitle={
        mode === 'pair'
          ? '依兩個注音符號搶答造詞（例如：ㄇㄆ → 門票）'
          : selectedTopic === NO_TOPIC_OPTION
            ? '依單一注音符號搶答造詞'
            : '依主題與單一注音符號搶答說出符合的詞彙'
      }
    >
      <BopomofoStage round={round} variant="host" covered={covered} />

      <div className="flex w-full flex-col items-center gap-4">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={covered ? handleFlipOpen : handleNextRound}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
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
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider shadow-sm transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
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
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider shadow-sm transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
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
              <button
                type="button"
                onClick={handleRerollTopic}
                disabled={covered || selectedTopic === NO_TOPIC_OPTION}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider shadow-sm transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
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
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider shadow-sm transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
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

        <ProjectorControlCard
          isProjecting={isProjecting}
          onToggleProjecting={handleToggleProjecting}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => void toggleFullscreen()}
          onOpenProjector={handleOpenProjector}
          windowNotice={windowNotice}
        />

        <section
          aria-label="注音規則設定"
          className="flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
          }}
        >
          <ModeToggleBar
            label="玩法模式"
            value={mode}
            onChange={handleModeChange}
            options={MODE_OPTIONS}
          />
          <div
            className="grid grid-cols-1 gap-2.5 border-t pt-3 sm:grid-cols-2"
            style={{ borderColor: PAPER_THEME.frameInnerGold }}
          >
            <label
              className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm tracking-wider whitespace-nowrap"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
              }}
            >
              <span>允許重複注音</span>
              <input
                type="checkbox"
                checked={allowDuplicate}
                onChange={(e) => setAllowDuplicate(e.target.checked)}
                className="peer sr-only"
              />
              <SwitchTrack checked={allowDuplicate} />
            </label>

            <label
              className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm tracking-wider whitespace-nowrap"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
              }}
            >
              <span>含全部 37 個注音</span>
              <input
                type="checkbox"
                checked={includeAllZhuyin}
                onChange={(e) => setIncludeAllZhuyin(e.target.checked)}
                className="peer sr-only"
              />
              <SwitchTrack checked={includeAllZhuyin} />
            </label>
          </div>
        </section>

        {mode === 'topic' && (
          <TopicSelector
            topics={DEFAULT_TOPICS}
            randomOption={RANDOM_TOPIC_OPTION}
            selectedTopic={selectedTopic}
            customTopic={customTopic}
            customPlaceholder="輸入自訂主題（如：辦公室同事、早餐店）"
            onSelectTopic={handleTopicSelect}
            onChangeCustomTopic={handleCustomTopicChange}
          />
        )}
      </div>
    </GamePageLayout>
  )
}
