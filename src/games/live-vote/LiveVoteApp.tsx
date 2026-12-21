import { Dices, Plus, Sparkles, Trash2, Vote } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { GamePageLayout } from '../../platform/GamePageLayout'
import { LIVE_VOTE_GAME_ID } from '../../platform/games'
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
import { LiveVoteStage } from './components/LiveVoteStage'
import type { LiveVoteProjectorState, VoterRecord, VoteRule } from './types'
import {
  canStartVote,
  MAX_VOTE_OPTIONS,
  MIN_VOTE_OPTIONS,
  recordClientVote,
  sanitizeOptions,
  tallyVotes,
  VOTE_OPTION_LABELS,
  VOTE_RULE_LABELS,
  VOTE_RULE_ORDER,
} from './voteEngine'

export interface LiveVoteAppProps {
  channelName?: string
}

export function LiveVoteApp({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
}: LiveVoteAppProps) {
  const [rule, setRule] = useState<VoteRule>('none')
  const [showVoterNames, setShowVoterNames] = useState(false)
  const [question, setQuestion] = useState('')
  const [rawOptions, setRawOptions] = useState<string[]>(['', ''])
  const [stageState, setStageState] = useState<LiveVoteProjectorState>({
    mode: 'standby',
  })
  const [isProjecting, setIsProjecting] = useState(true)

  const channelRef = useRef<SyncChannel<LiveVoteProjectorState> | null>(null)
  const stageStateRef = useRef<LiveVoteProjectorState>(stageState)
  const isProjectingRef = useRef(isProjecting)
  const votesByClientRef = useRef<Record<string, VoterRecord>>({})
  const showVoterNamesRef = useRef<boolean>(showVoterNames)
  const roundSeqRef = useRef(0)

  const { isFullscreen, toggleFullscreen } = useFullscreen(true)
  const { popupBlocked, openProjector } = useProjectorWindow(LIVE_VOTE_GAME_ID)

  const broadcastState = useCallback((next: LiveVoteProjectorState) => {
    stageStateRef.current = next
    setStageState(next)
    if (!isProjectingRef.current || next.mode === 'standby') {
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

  const handleToggleProjecting = useCallback(() => {
    const next = !isProjectingRef.current
    isProjectingRef.current = next
    setIsProjecting(next)
    if (!next || stageStateRef.current.mode === 'standby') {
      channelRef.current?.postMessage({
        type: 'SET_STANDBY',
        gameId: LIVE_VOTE_GAME_ID,
      })
    } else {
      channelRef.current?.postMessage({
        type: 'SYNC_STATE',
        gameId: LIVE_VOTE_GAME_ID,
        state: stageStateRef.current,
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
        if (!isProjectingRef.current || current.mode === 'standby') {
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
          message.name,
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

  const buildRevealedState = useCallback(
    (
      base: {
        roundId: number
        question: string
        options: string[]
      },
      targetRule: VoteRule,
      includeVoters: boolean,
    ): LiveVoteProjectorState => {
      const result = tallyVotes(
        votesByClientRef.current,
        base.options.length,
        targetRule,
      )
      return {
        mode: 'revealed',
        roundId: base.roundId,
        rule: targetRule,
        question: base.question,
        options: base.options,
        counts: result.counts,
        percentages: result.percentages,
        totalVotes: result.totalVotes,
        winnerIndices: result.winnerIndices,
        ...(includeVoters ? { votersByOption: result.votersByOption } : {}),
      }
    },
    [],
  )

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
    broadcastState(
      buildRevealedState(current, current.rule, showVoterNamesRef.current),
    )
  }, [broadcastState, buildRevealedState])

  const handleResetStandby = useCallback(() => {
    votesByClientRef.current = {}
    broadcastState({ mode: 'standby' })
  }, [broadcastState])

  const handleRuleChange = useCallback(
    (nextRule: VoteRule) => {
      setRule(nextRule)
      const current = stageStateRef.current
      if (current.mode === 'voting') {
        broadcastState({ ...current, rule: nextRule })
      } else if (current.mode === 'revealed') {
        broadcastState(
          buildRevealedState(current, nextRule, showVoterNamesRef.current),
        )
      }
    },
    [broadcastState, buildRevealedState],
  )

  const handleToggleShowVoterNames = useCallback(() => {
    const nextShow = !showVoterNamesRef.current
    showVoterNamesRef.current = nextShow
    setShowVoterNames(nextShow)
    const current = stageStateRef.current
    if (current.mode === 'revealed') {
      broadcastState(buildRevealedState(current, current.rule, nextShow))
    }
  }, [broadcastState, buildRevealedState])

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

      {/* Device projection controls */}
      <ProjectorControlCard
        isProjecting={isProjecting}
        onToggleProjecting={handleToggleProjecting}
        statusLabel={
          !isProjecting
            ? '待機中'
            : stageState.mode === 'standby'
              ? '待機中'
              : stageState.mode === 'voting'
                ? `投票進行中・已收 ${stageState.totalVotes} 票`
                : `已揭曉・共 ${stageState.totalVotes} 票`
        }
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => void toggleFullscreen()}
        onOpenProjector={openProjector}
        popupBlocked={popupBlocked}
      >
        <p
          className="text-xs leading-relaxed tracking-wider"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          提示：請開啟頁首「裝置互動」房間讓觀眾掃描 QR Code，開放投票後觀眾即可在手機輸入暱稱投票。
        </p>
      </ProjectorControlCard>

      {/* Custom question, 2-4 options, winner rule & public voter toggle */}
      <section
        aria-label="自訂投票題目與設定"
        className="flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
        }}
      >
        {/* Result mode (純統計 / 多數派勝出 / 少數派勝出) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="text-xs tracking-wider"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            揭曉標記
          </span>
          <div
            role="group"
            aria-label="揭曉標記"
            className="inline-flex items-center gap-1 rounded-xl border p-0.5"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            {VOTE_RULE_ORDER.map((item) => {
              const isSelected = rule === item
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleRuleChange(item)}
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
                  {VOTE_RULE_LABELS[item]}
                </button>
              )
            })}
          </div>
        </div>

        {/* Public voter names toggle */}
        <label
          className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm whitespace-nowrap transition hover:opacity-90"
          style={{
            backgroundColor: PAPER_THEME.pageBackground,
            borderColor: PAPER_THEME.frameInnerGold,
          }}
        >
          <span>揭曉時公開誰投什麼</span>
          <input
            type="checkbox"
            checked={showVoterNames}
            onChange={handleToggleShowVoterNames}
            className="peer sr-only"
          />
          <SwitchTrack checked={showVoterNames} />
        </label>

        {/* Question input */}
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

        {/* 2-4 custom options */}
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
