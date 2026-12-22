import {
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Dices,
  FileUp,
  Plus,
  Sparkles,
  Trash2,
  Vote,
  X,
} from 'lucide-react'
import {
  type ChangeEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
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
import { getVoteHostBridge } from './bridge'
import {
  loadQuestionBankText,
  MAX_OPTION_LENGTH,
  MAX_QUESTION_LENGTH,
  parseQuestionBank,
  saveQuestionBankText,
} from './questionBank'
import type {
  LiveVoteProjectorState,
  QuizOption,
  QuizQuestion,
  VoterRecord,
} from './types'
import {
  canStartVote,
  getCorrectClientIds,
  getCorrectIndices,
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

const BLANK_OPTIONS: QuizOption[] = [
  { text: '', correct: false },
  { text: '', correct: false },
]

const BANK_PLACEHOLDER = `# 台灣最高的山是？
1. 雪山
2. 合歡山
3. 阿里山
4*. 玉山

# 宵夜要吃什麼？
1. 鹽酥雞
2. 滷味`

const CARD_STYLE = {
  backgroundColor: PAPER_THEME.canvasBackground,
  borderColor: PAPER_THEME.frameInnerGold,
}
const FIELD_STYLE = {
  backgroundColor: PAPER_THEME.pageBackground,
  borderColor: PAPER_THEME.frameInnerGold,
  color: PAPER_THEME.inkDefault,
}
const SMALL_BTN_CLASS =
  'inline-flex cursor-pointer items-center gap-1 rounded-xl border px-3 py-1.5 text-sm tracking-wider whitespace-nowrap transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40'

/** Both cards below can show answers, so they start collapsed (ADR 0004). */
function SpoilerCard({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const Chevron = open ? ChevronUp : ChevronDown
  return (
    <section
      aria-label={title}
      className="w-full rounded-2xl border p-4 shadow-sm"
      style={CARD_STYLE}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full cursor-pointer items-center justify-between text-xs tracking-wider"
        style={{ color: PAPER_THEME.inkMuted }}
      >
        <span>{title}</span>
        <Chevron className="h-4 w-4" aria-hidden="true" />
      </button>
      {open && <div className="mt-3 flex flex-col gap-3">{children}</div>}
    </section>
  )
}

const PRIMARY_BTN_CLASS =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40'
const PRIMARY_BTN_STYLE = {
  backgroundColor: PAPER_THEME.frameOuter,
  color: PAPER_THEME.canvasBackground,
}

export function LiveVoteApp({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
}: LiveVoteAppProps) {
  const [showVoterNames, setShowVoterNames] = useState(false)

  const [bankText, setBankText] = useState(loadQuestionBankText)
  const parsedBank = useMemo(() => parseQuestionBank(bankText), [bankText])
  // Applied questions; a saved bank is picked up again after a reload
  const [bank, setBank] = useState<QuizQuestion[]>(() =>
    parsedBank.errors.length === 0 ? parsedBank.questions : [],
  )
  /** Question in the editor; `bank.length` means the bank is used up. */
  const [bankIndex, setBankIndex] = useState(0)

  const [question, setQuestion] = useState(bank[0]?.question ?? '')
  const [rawOptions, setRawOptions] = useState<QuizOption[]>(
    bank[0]?.options ?? BLANK_OPTIONS,
  )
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
  /** Answers of the open round, frozen at 開放投票 and kept off the wire until reveal. */
  const correctIndicesRef = useRef<number[]>([])

  const { isFullscreen, toggleFullscreen } = useFullscreen(true)
  const { windowNotice, openProjector } = useProjectorWindow(LIVE_VOTE_GAME_ID)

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
      includeVoters: boolean,
    ): LiveVoteProjectorState => {
      const result = tallyVotes(
        votesByClientRef.current,
        base.options.length,
      )
      return {
        mode: 'revealed',
        roundId: base.roundId,
        question: base.question,
        options: base.options,
        counts: result.counts,
        percentages: result.percentages,
        totalVotes: result.totalVotes,
        correctIndices: correctIndicesRef.current,
        ...(includeVoters ? { votersByOption: result.votersByOption } : {}),
      }
    },
    [],
  )

  /** Puts bank question `index` in the editor, or a blank one past the end. */
  const loadQuestion = (questions: readonly QuizQuestion[], index: number) => {
    const next = questions[index]
    setBankIndex(Math.min(index, questions.length))
    setQuestion(next?.question ?? '')
    setRawOptions(next?.options ?? BLANK_OPTIONS)
  }

  const handleOpenVote = () => {
    if (stageStateRef.current.mode !== 'standby') return
    const cleanedOptions = sanitizeOptions(rawOptions)
    if (cleanedOptions.length < MIN_VOTE_OPTIONS) return
    roundSeqRef.current += 1
    votesByClientRef.current = {}
    correctIndicesRef.current = getCorrectIndices(cleanedOptions)
    broadcastState({
      mode: 'voting',
      roundId: roundSeqRef.current,
      question: question.trim(),
      options: cleanedOptions.map((option) => option.text),
      totalVotes: 0,
      hasAnswer: correctIndicesRef.current.length > 0,
    })
  }

  const handleRevealVote = () => {
    const current = stageStateRef.current
    if (current.mode !== 'voting') return
    broadcastState(buildRevealedState(current, showVoterNamesRef.current))
    // Score here only: this runs once per round, unlike rebuilding the revealed state
    const winners = getCorrectClientIds(
      votesByClientRef.current,
      correctIndicesRef.current,
    )
    if (winners.length > 0) getVoteHostBridge()?.awardPoints(winners)
    // Load the next question now, so a scored question cannot be opened again
    loadQuestion(bank, bankIndex + 1)
  }

  /** 下一題 after a reveal; 取消投票 while voting (question stays, nothing is scored). */
  const handleResetStandby = () => {
    votesByClientRef.current = {}
    broadcastState({ mode: 'standby' })
  }

  const handleBankTextChange = (text: string) => {
    setBankText(text)
    saveQuestionBankText(text)
  }

  const handleBankFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    const text = await file.text()
    input.value = '' // allow picking the same file again after editing it
    handleBankTextChange(text)
  }

  const handleApplyBank = () => {
    setBank(parsedBank.questions)
    loadQuestion(parsedBank.questions, 0)
  }

  const handleClearBank = () => {
    handleBankTextChange('')
    setBank([])
    loadQuestion([], 0)
  }

  const handleToggleShowVoterNames = useCallback(() => {
    const nextShow = !showVoterNamesRef.current
    showVoterNamesRef.current = nextShow
    setShowVoterNames(nextShow)
    const current = stageStateRef.current
    if (current.mode === 'revealed') {
      broadcastState(buildRevealedState(current, nextShow))
    }
  }, [broadcastState, buildRevealedState])

  const handleOptionChange = (index: number, patch: Partial<QuizOption>) => {
    setRawOptions((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    )
  }

  const handleAddOption = () => {
    setRawOptions((prev) =>
      prev.length >= MAX_VOTE_OPTIONS
        ? prev
        : [...prev, { text: '', correct: false }],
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
  const isVoting = stageState.mode === 'voting'
  const canApplyBank =
    !isVoting && parsedBank.questions.length > 0 && parsedBank.errors.length === 0

  return (
    <GamePageLayout
      title="選我正解"
      subtitle="預先出題或現場出題，觀眾用「裝置互動」手機作答，答對自動加 1 分"
    >
      <LiveVoteStage state={stageState} variant="host" />

      {/* Primary action bar */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {stageState.mode === 'standby' && (
          <button
            type="button"
            disabled={!isReadyToOpen}
            onClick={handleOpenVote}
            className={PRIMARY_BTN_CLASS}
            style={PRIMARY_BTN_STYLE}
          >
            <Vote className="h-4 w-4" aria-hidden="true" />
            <span>開放投票</span>
          </button>
        )}
        {isVoting && (
          <>
            <button
              type="button"
              onClick={handleRevealVote}
              className={PRIMARY_BTN_CLASS}
              style={PRIMARY_BTN_STYLE}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>截止並揭曉</span>
            </button>
            <button
              type="button"
              onClick={handleResetStandby}
              className={`${PRIMARY_BTN_CLASS} border`}
              style={{ ...CARD_STYLE, color: PAPER_THEME.inkDefault }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>取消投票</span>
            </button>
          </>
        )}
        {stageState.mode === 'revealed' && (
          <button
            type="button"
            onClick={handleResetStandby}
            className={PRIMARY_BTN_CLASS}
            style={PRIMARY_BTN_STYLE}
          >
            <Dices className="h-4 w-4" aria-hidden="true" />
            <span>下一題</span>
          </button>
        )}
      </div>

      {/* Spoiler-free progress: never shows the question or its answer */}
      {(bank.length > 0 || !isReadyToOpen) && !isVoting && (
        <p
          data-testid="quiz-progress"
          className="text-center text-xs tracking-wider"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          {bankIndex < bank.length
            ? `下一題：題庫第 ${bankIndex + 1} / 共 ${bank.length} 題`
            : bank.length > 0
              ? '題庫已全部出完，可到「題庫」跳題或自訂出題'
              : '請先在下方「題庫」或「自訂出題」準備題目'}
        </p>
      )}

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
        windowNotice={windowNotice}
      />

      <section
        aria-label="投票設定"
        className="w-full rounded-2xl border p-4 shadow-sm"
        style={CARD_STYLE}
      >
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

      </section>

      <SpoilerCard title="題庫（含正解）">
        <textarea
          aria-label="題庫內容"
          rows={10}
          value={bankText}
          onChange={(e) => handleBankTextChange(e.target.value)}
          placeholder={BANK_PLACEHOLDER}
          className="w-full resize-y rounded-xl border px-3 py-2 font-mono text-sm outline-none"
          style={FIELD_STYLE}
        />
        <p className="text-xs leading-relaxed" style={{ color: PAPER_THEME.inkMuted }}>
          # 開頭是題目，1. 開頭是選項，正解在數字後加 *（例如 4*.），沒標正解就是純投票。內容會自動存在這個瀏覽器。
        </p>
        {parsedBank.errors.length > 0 && (
          <ul role="alert" className="flex flex-col gap-1 text-xs" style={{ color: '#C53030' }}>
            {parsedBank.errors.map((error, idx) => (
              <li key={idx}>{error}</li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canApplyBank}
            onClick={handleApplyBank}
            className={SMALL_BTN_CLASS}
            style={PRIMARY_BTN_STYLE}
          >
            套用題庫（{parsedBank.questions.length} 題）
          </button>
          <label
            className={`${SMALL_BTN_CLASS} focus-within:ring-2`}
            style={FIELD_STYLE}
          >
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>選擇檔案</span>
            <input
              type="file"
              aria-label="選擇題庫檔案"
              accept=".md,.txt,text/markdown,text/plain"
              onChange={(e) => void handleBankFile(e)}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            disabled={isVoting || (!bankText && bank.length === 0)}
            onClick={handleClearBank}
            className={SMALL_BTN_CLASS}
            style={FIELD_STYLE}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            清空題庫
          </button>
        </div>
        {bank.length > 0 && (
          <ol aria-label="題庫列表" className="flex max-h-60 flex-col gap-1 overflow-y-auto">
            {bank.map((item, idx) => (
              <li key={idx}>
                <button
                  type="button"
                  disabled={isVoting}
                  aria-current={idx === bankIndex ? 'true' : undefined}
                  onClick={() => loadQuestion(bank, idx)}
                  className="w-full cursor-pointer truncate rounded-lg border px-3 py-1.5 text-left text-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                  style={idx === bankIndex ? { ...FIELD_STYLE, ...PRIMARY_BTN_STYLE } : FIELD_STYLE}
                >
                  {idx + 1}. {item.question}
                </button>
              </li>
            ))}
          </ol>
        )}
      </SpoilerCard>

      <SpoilerCard title="自訂出題（含正解）">
        <fieldset disabled={isVoting} className="flex min-w-0 flex-col gap-3">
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
              maxLength={MAX_QUESTION_LENGTH}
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

            {rawOptions.map((option, idx) => {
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
                    value={option.text}
                    onChange={(e) => handleOptionChange(idx, { text: e.target.value })}
                    placeholder={`輸入選項 ${letter}`}
                    maxLength={MAX_OPTION_LENGTH}
                    className="min-w-0 flex-1 rounded-xl border px-3 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: PAPER_THEME.pageBackground,
                      borderColor: PAPER_THEME.frameInnerGold,
                      color: PAPER_THEME.inkDefault,
                    }}
                  />
                  <button
                    type="button"
                    aria-label={`選項 ${letter} 為正解`}
                    aria-pressed={option.correct}
                    onClick={() => handleOptionChange(idx, { correct: !option.correct })}
                    className={SMALL_BTN_CLASS}
                    style={option.correct ? { ...FIELD_STYLE, ...PRIMARY_BTN_STYLE } : FIELD_STYLE}
                  >
                    <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    正解
                  </button>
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
        </fieldset>
      </SpoilerCard>
    </GamePageLayout>
  )
}
