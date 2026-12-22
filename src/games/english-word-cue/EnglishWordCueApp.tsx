import { Dices, Eye, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { GamePageLayout } from '../../platform/GamePageLayout'
import { ENGLISH_WORD_CUE_GAME_ID } from '../../platform/games'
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
import { WordCueStage } from './components/WordCueStage'
import {
  DEFAULT_TOPICS,
  drawWordCueRound,
  RANDOM_TOPIC_OPTION,
  rerollBookendSlot,
  rerollTopicLetter,
} from './englishWordCueEngine'
import {
  WORD_CUE_MODE_LABELS,
  type WordCueMode,
  type WordCueProjectorState,
  type WordCueRound,
} from './types'

const MODE_OPTIONS = [
  { value: 'bookend', label: WORD_CUE_MODE_LABELS.bookend },
  { value: 'topic', label: WORD_CUE_MODE_LABELS.topic },
] as const

export interface EnglishWordCueAppProps {
  channelName?: string
}

export function EnglishWordCueApp({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
}: EnglishWordCueAppProps) {
  const [mode, setMode] = useState<WordCueMode>('bookend')
  const [allowDuplicate, setAllowDuplicate] = useState(false)
  const [includeAllLetters, setIncludeAllLetters] = useState(false)
  const [selectedTopic, setSelectedTopic] = useState<string>(RANDOM_TOPIC_OPTION)
  const [customTopic, setCustomTopic] = useState('')
  const { windowNotice, openProjector: handleOpenProjector } =
    useProjectorWindow(ENGLISH_WORD_CUE_GAME_ID)
  const [round, setRound] = useState<WordCueRound>(() =>
    drawWordCueRound({
      mode: 'bookend',
      allowDuplicate: false,
      includeAllLetters: false,
      selectedTopic: RANDOM_TOPIC_OPTION,
    }),
  )

  const syncChannelRef = useRef<SyncChannel<WordCueProjectorState> | null>(null)
  // Each new round starts behind a 「準備好了嗎？」 cover until the host flips it open
  const [covered, setCovered] = useState(true)
  const [isProjecting, setIsProjecting] = useState(true)
  const coveredRef = useRef(covered)
  const isProjectingRef = useRef(isProjecting)
  const stateRef = useRef<WordCueProjectorState>({
    mode,
    round,
    covered,
  })
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)

  useEffect(() => {
    stateRef.current = { mode, round, covered }
    coveredRef.current = covered
  }, [mode, round, covered])

  const broadcastState = useCallback(
    (nextRound: WordCueRound, nextCovered = coveredRef.current) => {
      const payload: WordCueProjectorState = {
        mode: nextRound.mode,
        round: nextRound,
        covered: nextCovered,
      }
      stateRef.current = payload
      coveredRef.current = nextCovered
      if (!isProjectingRef.current) return
      syncChannelRef.current?.postMessage({
        type: 'SYNC_STATE',
        gameId: ENGLISH_WORD_CUE_GAME_ID,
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
        gameId: ENGLISH_WORD_CUE_GAME_ID,
      })
    } else {
      syncChannelRef.current?.postMessage({
        type: 'SYNC_STATE',
        gameId: ENGLISH_WORD_CUE_GAME_ID,
        state: stateRef.current,
      })
    }
  }, [])

  useEffect(() => {
    const channel = createSyncChannel<WordCueProjectorState>(channelName)
    syncChannelRef.current = channel

    const unsubscribe = channel.subscribe((message) => {
      if (
        message.type === 'PROJECTOR_READY' &&
        message.gameId === ENGLISH_WORD_CUE_GAME_ID
      ) {
        if (!isProjectingRef.current) {
          channel.postMessage({
            type: 'SET_STANDBY',
            gameId: ENGLISH_WORD_CUE_GAME_ID,
          })
        } else {
          channel.postMessage({
            type: 'SYNC_STATE',
            gameId: ENGLISH_WORD_CUE_GAME_ID,
            state: stateRef.current,
          })
        }
      }
    })

    // Sync initial state on mount so an already-open projector switches right away
    channel.postMessage({
      type: 'SYNC_STATE',
      gameId: ENGLISH_WORD_CUE_GAME_ID,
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

  const handleModeChange = (nextMode: WordCueMode) => {
    if (nextMode === mode) return
    setMode(nextMode)
    const nextRound = drawWordCueRound({
      mode: nextMode,
      allowDuplicate,
      includeAllLetters,
      selectedTopic: resolveEffectiveTopic(),
      previousRound: round,
    })
    setRound(nextRound)
    setCovered(true)
    broadcastState(nextRound, true)
  }

  const handleNextRound = () => {
    const nextRound = drawWordCueRound({
      mode,
      allowDuplicate,
      includeAllLetters,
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
    if (round.mode !== 'bookend') return
    const nextRound = rerollBookendSlot(round, slotIndex, {
      allowDuplicate,
      includeAllLetters,
    })
    setRound(nextRound)
    broadcastState(nextRound)
  }

  const applyFixedTopic = (topic: string) => {
    const nextRound: WordCueRound = {
      roundId: round.roundId + 1,
      mode: 'topic',
      letters: [round.letters[0]],
      topic: topic === NO_TOPIC_OPTION ? undefined : topic,
      letterVersions: [round.letterVersions[0] ?? 1],
      topicVersion: (round.topicVersion ?? 0) + 1,
    }
    setRound(nextRound)
    broadcastState(nextRound)
  }

  const handleRerollTopic = () => {
    if (mode !== 'topic') return
    setSelectedTopic(RANDOM_TOPIC_OPTION)
    const nextRound = drawWordCueRound({
      mode: 'topic',
      allowDuplicate,
      includeAllLetters,
      selectedTopic: RANDOM_TOPIC_OPTION,
      previousRound: round,
      keepLetterFromPrevious: true,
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

  const handleRerollTopicLetter = () => {
    if (round.mode !== 'topic') return
    const nextRound = rerollTopicLetter(round, { includeAllLetters })
    setRound(nextRound)
    broadcastState(nextRound)
  }

  return (
    <GamePageLayout
      title="頭尾拼字"
      subtitle={
        mode === 'bookend'
          ? '依開頭與結尾字母搶答英文單字（例如：C … R → CAR、CHAIR）'
          : selectedTopic === NO_TOPIC_OPTION
            ? '依開頭字母搶答英文單字（例如：P → Pizza）'
            : '依主題與開頭字母搶答符合的英文單字（例如：食物／飲料 + P → Pizza）'
      }
    >
      <WordCueStage round={round} variant="host" covered={covered} />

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

          {mode === 'bookend' ? (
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
                <span>換開頭</span>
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
                <span>換結尾</span>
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
                onClick={handleRerollTopicLetter}
                disabled={covered}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider shadow-sm transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
                style={{
                  backgroundColor: PAPER_THEME.canvasBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>換字母</span>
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
          aria-label="字母規則設定"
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
            className={`grid grid-cols-1 gap-2.5 border-t pt-3 ${
              mode === 'bookend' ? 'sm:grid-cols-2' : ''
            }`}
            style={{ borderColor: PAPER_THEME.frameInnerGold }}
          >
            {mode === 'bookend' && (
              <label
                className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm tracking-wider whitespace-nowrap"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                }}
              >
                <span>允許重複字母</span>
                <input
                  type="checkbox"
                  checked={allowDuplicate}
                  onChange={(e) => setAllowDuplicate(e.target.checked)}
                  className="peer sr-only"
                />
                <SwitchTrack checked={allowDuplicate} />
              </label>
            )}

            <label
              className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm tracking-wider whitespace-nowrap"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
              }}
            >
              <span>含全部 26 個字母</span>
              <input
                type="checkbox"
                checked={includeAllLetters}
                onChange={(e) => setIncludeAllLetters(e.target.checked)}
                className="peer sr-only"
              />
              <SwitchTrack checked={includeAllLetters} />
            </label>
          </div>
        </section>

        {mode === 'topic' && (
          <TopicSelector
            topics={DEFAULT_TOPICS}
            randomOption={RANDOM_TOPIC_OPTION}
            selectedTopic={selectedTopic}
            customTopic={customTopic}
            customPlaceholder="輸入自訂主題（如：電影名稱、運動項目）"
            onSelectTopic={handleTopicSelect}
            onChangeCustomTopic={handleCustomTopicChange}
          />
        )}
      </div>
    </GamePageLayout>
  )
}
