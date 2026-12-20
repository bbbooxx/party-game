import {
  ChevronDown,
  Dices,
  ExternalLink,
  Eye,
  RefreshCw,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { FullscreenButton } from '../../platform/FullscreenButton'
import { ENGLISH_WORD_CUE_GAME_ID } from '../../platform/games'
import { SwitchTrack } from '../../platform/SwitchTrack'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
  type SyncChannel,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { useProjectorWindow } from '../../platform/useProjectorWindow'
import { WordCueStage } from './components/WordCueStage'
import {
  DEFAULT_TOPICS,
  drawWordCueRound,
  RANDOM_TOPIC_OPTION,
  rerollBookendSlot,
  rerollTopicLetter,
} from './englishWordCueEngine'
import type {
  WordCueMode,
  WordCueProjectorState,
  WordCueRound,
} from './types'

export interface EnglishWordCueAppProps {
  channelName?: string
}

const CUSTOM_TOPIC_OPTION = '__custom__'

export function EnglishWordCueApp({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
}: EnglishWordCueAppProps) {
  const [mode, setMode] = useState<WordCueMode>('bookend')
  const [allowDuplicate, setAllowDuplicate] = useState(false)
  const [includeAllLetters, setIncludeAllLetters] = useState(false)
  const [selectedTopic, setSelectedTopic] = useState<string>(RANDOM_TOPIC_OPTION)
  const [customTopic, setCustomTopic] = useState('')
  const { popupBlocked, openProjector: handleOpenProjector } =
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
  const coveredRef = useRef(covered)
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
      syncChannelRef.current?.postMessage({
        type: 'SYNC_STATE',
        gameId: ENGLISH_WORD_CUE_GAME_ID,
        state: payload,
      })
    },
    [],
  )

  useEffect(() => {
    const channel = createSyncChannel<WordCueProjectorState>(channelName)
    syncChannelRef.current = channel

    const unsubscribe = channel.subscribe((message) => {
      if (
        message.type === 'PROJECTOR_READY' &&
        message.gameId === ENGLISH_WORD_CUE_GAME_ID
      ) {
        channel.postMessage({
          type: 'SYNC_STATE',
          gameId: ENGLISH_WORD_CUE_GAME_ID,
          state: stateRef.current,
        })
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

  const handleModeChange = (nextMode: WordCueMode) => {
    if (nextMode === mode) return
    setMode(nextMode)
    const nextRound = drawWordCueRound({
      mode: nextMode,
      allowDuplicate,
      includeAllLetters,
      selectedTopic,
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
    if (round.mode !== 'bookend') return
    const nextRound = rerollBookendSlot(round, slotIndex, {
      allowDuplicate,
      includeAllLetters,
    })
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
      const nextRound: WordCueRound = {
        roundId: round.roundId + 1,
        mode: 'topic',
        letters: [round.letters[0]],
        topic: trimmed,
        letterVersions: [round.letterVersions[0] ?? 1],
        topicVersion: (round.topicVersion ?? 0) + 1,
      }
      setRound(nextRound)
      broadcastState(nextRound)
      return
    }
    const nextRound: WordCueRound = {
      roundId: round.roundId + 1,
      mode: 'topic',
      letters: [round.letters[0]],
      topic: nextTopic,
      letterVersions: [round.letterVersions[0] ?? 1],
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
    const nextRound: WordCueRound = {
      roundId: round.roundId + 1,
      mode: 'topic',
      letters: [round.letters[0]],
      topic: trimmed,
      letterVersions: [round.letterVersions[0] ?? 1],
      topicVersion: (round.topicVersion ?? 0) + 1,
    }
    setRound(nextRound)
    broadcastState(nextRound)
  }

  const handleRerollTopicLetter = () => {
    if (round.mode !== 'topic') return
    const nextRound = rerollTopicLetter(round, { includeAllLetters })
    setRound(nextRound)
    broadcastState(nextRound)
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col items-center gap-5 px-4 py-6 sm:py-8">
      <header className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-3xl font-normal tracking-[0.2em] sm:text-4xl">
          頭尾拼字
        </h1>
        <p
          className="text-sm tracking-wider"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          {mode === 'bookend'
            ? '依開頭與結尾字母搶答英文單字（例如：C … R → CAR、CHAIR）'
            : '依主題與開頭字母搶答符合的英文單字（例如：食物／飲料 + P → Pizza）'}
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-center gap-3">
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
              { id: 'bookend', label: '開頭＋結尾' },
              { id: 'topic', label: '主題＋單字母' },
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
      </div>

      <WordCueStage round={round} variant="host" covered={covered} />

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

          {mode === 'bookend' ? (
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
                <span>換開頭</span>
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
                <span>換結尾</span>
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
                onClick={handleRerollTopicLetter}
                disabled={covered}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm tracking-wider shadow-sm transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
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

        {mode === 'topic' && selectedTopic === CUSTOM_TOPIC_OPTION && (
          <input
            type="text"
            aria-label="自訂主題內容"
            maxLength={20}
            value={customTopic}
            onChange={(e) => handleCustomTopicChange(e.target.value)}
            placeholder="輸入自訂主題（如：電影名稱、運動項目）"
            className="w-full max-w-sm rounded-xl border px-3.5 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#2F3B52]"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          />
        )}

        <div
          className="flex w-full flex-wrap items-center justify-center gap-3 rounded-xl border px-4 py-3 shadow-sm"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
          }}
        >
          {mode === 'bookend' && (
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
              <span>允許重複字母</span>
            </label>
          )}

          <label
            className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm tracking-wider whitespace-nowrap select-none"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <input
              type="checkbox"
              checked={includeAllLetters}
              onChange={(e) => setIncludeAllLetters(e.target.checked)}
              className="peer sr-only"
            />
            <SwitchTrack checked={includeAllLetters} />
            <span>含全部 26 個字母</span>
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
