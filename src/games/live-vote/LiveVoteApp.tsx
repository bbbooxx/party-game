import { Dices, Plus, Sparkles, Trash2, Vote } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { GamePageLayout } from '../../platform/GamePageLayout'
import { LIVE_VOTE_GAME_ID } from '../../platform/games'
import { ModeToggleBar } from '../../platform/ModeToggleBar'
import { ProjectorControlCard } from '../../platform/ProjectorControlCard'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
  type SyncChannel,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useFullscreen } from '../../platform/useFullscreen'
import { useProjectorWindow } from '../../platform/useProjectorWindow'
import { LiveVoteStage } from './components/LiveVoteStage'
import type { LiveVoteProjectorState, VoteRule } from './types'
import {
  canStartVote,
  MAX_VOTE_OPTIONS,
  MIN_VOTE_OPTIONS,
  recordClientVote,
  sanitizeOptions,
  tallyVotes,
  VOTE_OPTION_LABELS,
} from './voteEngine'

export interface LiveVoteAppProps {
  channelName?: string
}

export function LiveVoteApp({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
}: LiveVoteAppProps) {
  const [rule, setRule] = useState<VoteRule>('majority')
  const [question, setQuestion] = useState('')
  const [rawOptions, setRawOptions] = useState<string[]>(['', ''])
  const [stageState, setStageState] = useState<LiveVoteProjectorState>({
    mode: 'standby',
  })

  const channelRef = useRef<SyncChannel<LiveVoteProjectorState> | null>(null)
  const stageStateRef = useRef<LiveVoteProjectorState>(stageState)
  const votesByClientRef = useRef<Record<string, number>>({})
  const roundSeqRef = useRef(0)

  const { isFullscreen, toggleFullscreen } = useFullscreen(true)
  const { popupBlocked, openProjector } = useProjectorWindow(LIVE_VOTE_GAME_ID)

  const broadcastState = useCallback((next: LiveVoteProjectorState) => {
    stageStateRef.current = next
    setStageState(next)
    if (next.mode === 'standby') {
      channelRef.current?.postMessage({
        type: 'SET_STANDBY',
        gameId: LIVE_VOTE_GAME_ID,
      })
    } else {
      channelRef.current?.postMessage({
        type: 'SYNC_STATE',
        gameId: LIVE_VOTE_GAME_ID,
        state: next,
      })
    }
  }, [])

  useEffect(() => {
    const channel = createSyncChannel<LiveVoteProjectorState>(channelName)
    channelRef.current = channel
    const unsubscribe = channel.subscribe((message) => {
      if (message.gameId !== LIVE_VOTE_GAME_ID) return
      if (message.type === 'PROJECTOR_READY') {
        const current = stageStateRef.current
        if (current.mode === 'standby') {
          channel.postMessage({
            type: 'SET_STANDBY',
            gameId: LIVE_VOTE_GAME_ID,
          })
        } else {
          channel.postMessage({
            type: 'SYNC_STATE',
            gameId: LIVE_VOTE_GAME_ID,
            state: current,
          })
        }
      } else if (message.type === 'VOTE_CAST') {
        const current = stageStateRef.current
        if (current.mode !== 'voting' || current.roundId !== message.roundId) {
          return
        }
        const nextVotes = recordClientVote(
          votesByClientRef.current,
          message.clientId,
          message.optionIndex,
          current.options.length,
        )
        votesByClientRef.current = nextVotes
        const totalVotes = Object.keys(nextVotes).length
        if (totalVotes !== current.totalVotes) {
          broadcastState({
            ...current,
            totalVotes,
          })
        }
      }
    })
    return () => {
      unsubscribe()
      channel.close()
      if (channelRef.current === channel) {
        channelRef.current = null
      }
    }
  }, [broadcastState, channelName])

  const handleOpenVote = useCallback(() => {
    const cleanedOptions = sanitizeOptions(rawOptions)
    if (cleanedOptions.length < MIN_VOTE_OPTIONS) return
    roundSeqRef.current += 1
    votesByClientRef.current = {}
    broadcastState({
      mode: 'voting',
      roundId: roundSeqRef.current,
      rule,
      question: question.trim(),
      options: cleanedOptions,
      totalVotes: 0,
    })
  }, [broadcastState, question, rawOptions, rule])

  const handleRevealVote = useCallback(() => {
    const current = stageStateRef.current
    if (current.mode !== 'voting') return
    const result = tallyVotes(
      votesByClientRef.current,
      current.options.length,
      current.rule,
    )
    broadcastState({
      mode: 'revealed',
      roundId: current.roundId,
      rule: current.rule,
      question: current.question,
      options: current.options,
      counts: result.counts,
      percentages: result.percentages,
      totalVotes: result.totalVotes,
      winnerIndices: result.winnerIndices,
    })
  }, [broadcastState])

  const handleResetStandby = useCallback(() => {
    votesByClientRef.current = {}
    broadcastState({ mode: 'standby' })
  }, [broadcastState])

  const handleRuleChange = useCallback(
    (nextRule: VoteRule) => {
      setRule(nextRule)
      if (stageStateRef.current.mode !== 'standby') {
        votesByClientRef.current = {}
        broadcastState({ mode: 'standby' })
      }
    },
    [broadcastState],
  )

  const handleOptionChange = (index: number, value: string) => {
    setRawOptions((prev) => prev.map((item, i) => (i === index ? value : item)))
  }

  const handleAddOption = () => {
    setRawOptions((prev) =>
      prev.length >= MAX_VOTE_OPTIONS ? prev : [...prev, ''],
    )
  }

  const handleRemoveOption = (index: number) => {
    setRawOptions((prev) =>
      prev.length <= MIN_VOTE_OPTIONS
        ? prev
        : prev.filter((_, i) => i !== index),
    )
  }

  const isReadyToOpen = canStartVote(rawOptions)

  return (
    <GamePageLayout
      title="現場投票"
      subtitle="主持人自訂 2～4 個選項，觀眾用「裝置互動」手機即時投票揭曉比例"
    >
      <ModeToggleBar
        ariaLabel="勝負規則"
        value={rule}
        onChange={handleRuleChange}
        options={[
          { value: 'majority', label: '多數派勝出' },
          { value: 'minority', label: '少數派勝出' },
        ]}
      />

      <LiveVoteStage state={stageState} variant="host" />

      {/* Primary action bar */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {stageState.mode === 'voting' ? (
          <button
            type="button"
            onClick={handleRevealVote}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
            style={{
              backgroundColor: PAPER_THEME.frameOuter,
              color: PAPER_THEME.canvasBackground,
            }}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>截止並揭曉</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={!isReadyToOpen}
            onClick={handleOpenVote}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            style={{
              backgroundColor: PAPER_THEME.frameOuter,
              color: PAPER_THEME.canvasBackground,
            }}
          >
            <Vote className="h-4 w-4" aria-hidden="true" />
            <span>開放投票</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleResetStandby}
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
      </div>

      {/* Dual-window projector controls */}
      <ProjectorControlCard
        statusLabel={
          stageState.mode === 'standby'
            ? '雙視窗投影（目前待機中）'
            : stageState.mode === 'voting'
              ? `雙視窗投影（投票進行中・已收 ${stageState.totalVotes} 票）`
              : `雙視窗投影（已揭曉・共 ${stageState.totalVotes} 票）`
        }
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => void toggleFullscreen()}
        onOpenProjector={openProjector}
        onSetStandby={handleResetStandby}
        popupBlocked={popupBlocked}
      >
        <p
          className="text-xs leading-relaxed tracking-wider"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          提示：請開啟頁首「裝置互動」房間讓觀眾掃描 QR Code，開放投票後觀眾即可直接在手機上點選選項。
        </p>
      </ProjectorControlCard>

      {/* Custom question & 2-4 options editor */}
      <section
        aria-label="自訂投票題目與選項"
        className="flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
        }}
      >
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="live-vote-question-input"
            className="text-xs tracking-wider"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            題目（選填）
          </label>
          <input
            id="live-vote-question-input"
            type="text"
            aria-label="投票題目"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="例如：宵夜要吃哪一家？"
            maxLength={60}
            className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-xs tracking-wider"
              style={{ color: PAPER_THEME.inkMuted }}
            >
              自訂選項（{rawOptions.length} / {MAX_VOTE_OPTIONS}，至少填寫 2 個）
            </span>
            {rawOptions.length < MAX_VOTE_OPTIONS && (
              <button
                type="button"
                onClick={handleAddOption}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border px-3 py-1 text-sm tracking-wider whitespace-nowrap transition hover:opacity-90"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>新增選項</span>
              </button>
            )}
          </div>

          {rawOptions.map((val, idx) => {
            const letter = VOTE_OPTION_LABELS[idx] ?? String(idx + 1)
            return (
              <div key={letter} className="flex items-center gap-2">
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-semibold"
                  style={{
                    backgroundColor: PAPER_THEME.frameOuter,
                    color: PAPER_THEME.canvasBackground,
                  }}
                >
                  {letter}
                </span>
                <input
                  type="text"
                  aria-label={`選項 ${letter}`}
                  value={val}
                  onChange={(e) => handleOptionChange(idx, e.target.value)}
                  placeholder={`輸入選項 ${letter}`}
                  maxLength={32}
                  className="min-w-0 flex-1 rounded-xl border px-3 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: PAPER_THEME.inkDefault,
                  }}
                />
                {rawOptions.length > MIN_VOTE_OPTIONS && (
                  <button
                    type="button"
                    aria-label={`移除選項 ${letter}`}
                    onClick={() => handleRemoveOption(idx)}
                    className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition hover:opacity-80"
                    style={{
                      backgroundColor: PAPER_THEME.pageBackground,
                      borderColor: PAPER_THEME.frameInnerGold,
                      color: PAPER_THEME.inkMuted,
                    }}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </section>
    </GamePageLayout>
  )
}
