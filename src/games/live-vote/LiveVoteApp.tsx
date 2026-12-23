import {
  Check,
  CircleCheck,
  Copy,
  Dices,
  FileUp,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Vote,
  X,
} from 'lucide-react'
import {
  type ChangeEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { ActionButton } from '../../platform/ActionButton'
import { GamePageLayout } from '../../platform/GamePageLayout'
import { LIVE_VOTE_GAME_ID } from '../../platform/games'
import { getHostRoom, subscribeHostRoster, subscribeRoomOpened } from '../../platform/hostRoom'
import { ProjectorControlCard } from '../../platform/ProjectorControlCard'
import { ModeToggleBar } from '../../platform/ModeToggleBar'
import { getJoinedMembers, type JoinedMember } from '../../platform/roomRoster'
import { SwitchTrack } from '../../platform/SwitchTrack'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
  type SyncChannel,
} from '../../platform/syncChannel'
import { PAPER_THEME } from '../../platform/theme'
import { useCopyLink } from '../../platform/useCopyLink'
import { useFullscreen } from '../../platform/useFullscreen'
import { useProjectorWindow } from '../../platform/useProjectorWindow'
import { LiveVoteStage } from './components/LiveVoteStage'
import { QuestionBankList } from './components/QuestionBankList'
import { votePhone } from './phone'
import {
  loadQuestionBankText,
  MAX_OPTION_LENGTH,
  MAX_QUESTION_LENGTH,
  parseQuestionBank,
  saveQuestionBankText,
} from './questionBank'
import type {
  EliminationResult,
  LiveVoteProjectorState,
  QuizAward,
  QuizMode,
  QuizOption,
  QuizQuestion,
  VoteAction,
  VoterRecord,
} from './types'
import { CollapsibleCard } from '../../platform/CollapsibleCard'
import {
  canStartVote,
  computeAwards,
  getCorrectIds,
  getCorrectIndices,
  MAX_POINTS,
  MAX_VOTE_OPTIONS,
  MIN_POINTS,
  MIN_VOTE_OPTIONS,
  QUIZ_MODE_LABELS,
  recordVote,
  resolveElimination,
  sanitizeOptions,
  SPEED_BONUSES,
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

const ANSWER_SECONDS_OPTIONS = [
  { value: 0, label: '不限' },
  { value: 10, label: '10 秒' },
  { value: 20, label: '20 秒' },
  { value: 30, label: '30 秒' },
]
/** Answers tapped just before 0 are still in flight when the host's clock hits it. */
const LATE_VOTE_GRACE_MS = 1500

const BANK_TEMPLATE = `# 台灣最高的山是？ [3分]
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

const getPlayers = () => getJoinedMembers(getHostRoom()?.getRoster() ?? null)

export function LiveVoteApp({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
}: LiveVoteAppProps) {
  const [quizMode, setQuizMode] = useState<QuizMode>('score')
  const [eliminatedIds, setEliminatedIds] = useState<ReadonlySet<string>>(new Set())
  const [answerSeconds, setAnswerSeconds] = useState(0)
  const [speedBonus, setSpeedBonus] = useState(false)
  const [showVoterNames, setShowVoterNames] = useState(false)
  const [bankOpen, setBankOpen] = useState(false)
  const [customOpen, setCustomOpen] = useState(false)

  const template = useCopyLink(BANK_TEMPLATE)
  const [bankText, setBankText] = useState(loadQuestionBankText)
  const parsedBank = useMemo(() => parseQuestionBank(bankText), [bankText])
  // Applied questions; a saved bank is picked up again after a reload
  const [bank, setBank] = useState<QuizQuestion[]>(() =>
    parsedBank.errors.length === 0 ? parsedBank.questions : [],
  )
  /** Question in the editor; `bank.length` means the bank is used up. */
  const [bankIndex, setBankIndex] = useState(0)
  const [doneIndices, setDoneIndices] = useState<ReadonlySet<number>>(new Set())

  const [question, setQuestion] = useState(bank[0]?.question ?? '')
  const [rawOptions, setRawOptions] = useState<QuizOption[]>(
    bank[0]?.options ?? BLANK_OPTIONS,
  )
  const [points, setPoints] = useState(bank[0]?.points ?? 1)
  /** Time is up but answers may still be in flight: 截止並揭曉 waits for them. */
  const [isCollecting, setIsCollecting] = useState(false)
  const [stageState, setStageState] = useState<LiveVoteProjectorState>({
    mode: 'standby',
  })
  const [isProjecting, setIsProjecting] = useState(true)

  const channelRef = useRef<SyncChannel<LiveVoteProjectorState> | null>(null)
  const stageStateRef = useRef<LiveVoteProjectorState>(stageState)
  const isProjectingRef = useRef(isProjecting)
  const votesRef = useRef<Readonly<Record<string, VoterRecord>>>({})
  const showVoterNamesRef = useRef<boolean>(showVoterNames)
  const roundSeqRef = useRef(0)
  /** Answers of the open round, frozen at 開放投票 and kept off the wire until reveal. */
  const correctIndicesRef = useRef<number[]>([])
  /** Epoch ms when the open question closes; null = no limit, or paused. */
  const deadlineRef = useRef<number | null>(null)
  /** Time left while 同步投影 is off: nobody can see the question, so the clock stops. */
  const pausedMsRef = useRef<number | null>(null)
  /** Phones in the room at 開放投票; later joiners are not out for staying silent. */
  const openedWithRef = useRef<ReadonlySet<string>>(new Set())
  /** Member id → phone of everyone who took part since the last reset. */
  const matchRef = useRef<Map<string, string>>(new Map())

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
    if (next && pausedMsRef.current !== null) {
      deadlineRef.current = Date.now() + pausedMsRef.current
      pausedMsRef.current = null
    } else if (!next && deadlineRef.current !== null && deadlineRef.current > Date.now()) {
      pausedMsRef.current = deadlineRef.current - Date.now()
      deadlineRef.current = null
    }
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

  const castVote = useCallback(
    (player: JoinedMember, { roundId, optionIndex }: VoteAction) => {
      const current = stageStateRef.current
      if (current.mode !== 'voting' || current.roundId !== roundId) return
      if (
        deadlineRef.current !== null &&
        Date.now() > deadlineRef.current + LATE_VOTE_GRACE_MS
      ) {
        return
      }
      // Players who are out may still join plain polls
      if (current.hasAnswer && current.eliminatedIds?.includes(player.id)) return
      matchRef.current.set(player.id, player.clientId)
      const nextVotes = recordVote(
        votesRef.current,
        player,
        optionIndex,
        current.options.length,
      )
      votesRef.current = nextVotes
      const totalVotes = Object.keys(nextVotes).length
      if (totalVotes !== current.totalVotes) broadcastState({ ...current, totalVotes })
    },
    [broadcastState],
  )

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
      }
    })
    return () => {
      unsubscribe()
      channel.close()
      if (channelRef.current === channel) {
        channelRef.current = null
      }
    }
  }, [channelName])

  useEffect(
    () =>
      votePhone.subscribeActions(({ member, clientId, action }) =>
        castVote({ ...member, clientId }, action),
      ),
    [castVote],
  )

  const timedRoundId =
    stageState.mode === 'voting' && stageState.remainingSeconds !== undefined
      ? stageState.roundId
      : null
  useEffect(() => {
    if (timedRoundId === null) return
    // Derived from the deadline, so a throttled background tab still ends on time
    const timer = window.setInterval(() => {
      const current = stageStateRef.current
      if (current.mode !== 'voting' || deadlineRef.current === null) return
      const remainingSeconds = Math.max(
        0,
        Math.ceil((deadlineRef.current - Date.now()) / 1000),
      )
      if (remainingSeconds !== current.remainingSeconds) {
        broadcastState({ ...current, remainingSeconds })
      }
      if (remainingSeconds > 0) return
      const inGrace = Date.now() <= deadlineRef.current + LATE_VOTE_GRACE_MS
      setIsCollecting(inGrace)
      if (!inGrace) window.clearInterval(timer)
    }, 200)
    return () => {
      window.clearInterval(timer)
      setIsCollecting(false)
    }
  }, [broadcastState, timedRoundId])

  const resetElimination = useCallback(() => {
    setEliminatedIds(new Set())
    matchRef.current = new Map()
  }, [])

  // A phone that joins again under a new name stays the same player. A name that already took part
  // keeps its own record, whichever phone is on it now.
  useEffect(
    () =>
      subscribeHostRoster((roster) => {
        if (!roster) return
        const match = matchRef.current
        for (const { id, clientId } of getJoinedMembers(roster)) {
          if (match.has(id)) continue
          const oldId = [...match].findLast(([, phone]) => phone === clientId)?.[0]
          if (oldId === undefined) continue
          // A name typed on the phone leaves the roster with it, so nobody else can be that player
          const isOldGone = !roster.members.some((m) => m.id === oldId)
          const follow = (ids: Iterable<string>) => {
            const next = new Set(ids)
            if (next.has(oldId)) next.add(id)
            if (isOldGone) next.delete(oldId)
            return next
          }
          match.set(id, clientId)
          setEliminatedIds(follow)
          const current = stageStateRef.current
          if (current.mode !== 'standby' && current.eliminatedIds?.includes(oldId)) {
            broadcastState({ ...current, eliminatedIds: [...follow(current.eliminatedIds)] })
          }
          if (!isOldGone) continue
          match.delete(oldId)
          const { [oldId]: vote, ...others } = votesRef.current
          if (vote) votesRef.current = { ...others, [id]: vote }
        }
      }),
    [broadcastState],
  )

  // A new room is a new match: nobody carries an elimination or a vote into it
  useEffect(
    () =>
      subscribeRoomOpened(() => {
        resetElimination()
        openedWithRef.current = new Set()
        const current = stageStateRef.current
        if (current.mode === 'voting') {
          votesRef.current = {}
          broadcastState({
            ...current,
            totalVotes: 0,
            ...(current.eliminatedIds ? { eliminatedIds: [] } : {}),
          })
        }
      }),
    [broadcastState, resetElimination],
  )

  const buildRevealedState = useCallback(
    (
      base: {
        roundId: number
        question: string
        options: string[]
        eliminatedIds?: string[]
        elimination?: EliminationResult
        points?: number
        speedBonus?: boolean
        awards?: QuizAward[]
        correctIds?: string[]
      },
      includeVoters: boolean,
    ): LiveVoteProjectorState => {
      const result = tallyVotes(
        votesRef.current,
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
        votedIds: Object.keys(votesRef.current),
        correctIndices: correctIndicesRef.current,
        awards: base.awards,
        correctIds: base.correctIds,
        ...(base.points ? { points: base.points } : {}),
        ...(base.speedBonus ? { speedBonus: true } : {}),
        ...(base.eliminatedIds ? { eliminatedIds: base.eliminatedIds } : {}),
        ...(base.elimination ? { elimination: base.elimination } : {}),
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
    setPoints(next?.points ?? 1)
  }

  const handleOpenVote = () => {
    if (stageStateRef.current.mode !== 'standby') return
    const cleanedOptions = sanitizeOptions(rawOptions)
    if (cleanedOptions.length < MIN_VOTE_OPTIONS) return
    roundSeqRef.current += 1
    votesRef.current = {}
    correctIndicesRef.current = getCorrectIndices(cleanedOptions)
    const players = getPlayers()
    openedWithRef.current = new Set(players.map((p) => p.clientId))
    for (const p of players) matchRef.current.set(p.id, p.clientId)
    const limitMs = answerSeconds > 0 ? answerSeconds * 1000 : null
    const canStartClock = limitMs !== null && isProjectingRef.current
    deadlineRef.current = canStartClock ? Date.now() + limitMs : null
    pausedMsRef.current = canStartClock ? null : limitMs
    broadcastState({
      mode: 'voting',
      roundId: roundSeqRef.current,
      question: question.trim(),
      options: cleanedOptions.map((option) => option.text),
      totalVotes: 0,
      hasAnswer: correctIndicesRef.current.length > 0,
      ...(correctIndicesRef.current.length > 0 && points > 1 ? { points } : {}),
      ...(correctIndicesRef.current.length > 0 && speedBonus ? { speedBonus: true } : {}),
      ...(answerSeconds > 0 ? { remainingSeconds: answerSeconds } : {}),
      ...(quizMode === 'elimination' ? { eliminatedIds: [...eliminatedIds] } : {}),
    })
  }

  const handleRevealVote = () => {
    const current = stageStateRef.current
    if (current.mode !== 'voting' || isCollecting) return
    // Score and eliminate here only: this runs once per round, unlike rebuilding the revealed state
    const winners = getCorrectIds(
      votesRef.current,
      correctIndicesRef.current,
    )
    const players = getPlayers()
    for (const p of players) matchRef.current.set(p.id, p.clientId)
    const awards = computeAwards(
      // Not only those still on a phone: the points belong to the name that answered
      getHostRoom()?.getRoster()?.members ?? [],
      winners,
      current.points ?? 1,
      current.speedBonus ?? false,
    )
    // Points belong to a name, but surviving a question belongs to the phone: changing names
    // between answering and the reveal must neither save nor cost anyone
    const answers = Object.values(votesRef.current)
    const elimination =
      quizMode === 'elimination' && current.hasAnswer
        ? resolveElimination({
            players,
            eliminatedIds,
            correctIds: players
              .filter((p) =>
                answers.some(
                  (a) =>
                    a.clientId === p.clientId &&
                    correctIndicesRef.current.includes(a.optionIndex),
                ),
              )
              .map((p) => p.id),
            lateIds: players
              .filter(
                (p) =>
                  !openedWithRef.current.has(p.clientId) &&
                  !answers.some((a) => a.clientId === p.clientId),
              )
              .map((p) => p.id),
            matchSize: matchRef.current.size,
          })
        : null
    if (elimination) {
      const outPhones = new Set(elimination.outIds.map((id) => matchRef.current.get(id)))
      const nextOut = new Set(eliminatedIds)
      // Every name the phone has used, so going back to one does not help
      for (const [id, phone] of matchRef.current) if (outPhones.has(phone)) nextOut.add(id)
      setEliminatedIds(nextOut)
      broadcastState(
        buildRevealedState(
          { ...current, eliminatedIds: [...nextOut], elimination, awards, correctIds: winners },
          showVoterNamesRef.current,
        ),
      )
    } else {
      broadcastState(
        buildRevealedState(
          { ...current, awards, correctIds: winners },
          showVoterNamesRef.current,
        ),
      )
    }
    getHostRoom()?.applyRosterCommands(
      awards.map(({ id, points }) => ({
        action: 'adjust_member_score',
        memberId: id,
        delta: points,
      })),
    )
    // Load the next question now, so a scored question cannot be opened again
    setDoneIndices((prev) => new Set(prev).add(bankIndex))
    loadQuestion(bank, bankIndex + 1)
  }

  /** 下一題 after a reveal; 取消投票 while voting (question stays, nothing is scored). */
  const handleResetStandby = () => {
    votesRef.current = {}
    broadcastState({ mode: 'standby' })
  }

  const handleChangeQuizMode = (mode: QuizMode) => {
    // Clicking the active pill also fires onChange; it must not revive everyone
    if (mode === quizMode) return
    setQuizMode(mode)
    resetElimination()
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
    setDoneIndices(new Set())
    loadQuestion(parsedBank.questions, 0)
  }

  const handleClearBank = () => {
    handleBankTextChange('')
    setBank([])
    setDoneIndices(new Set())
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
      subtitle="預先出題或現場出題，觀眾用「裝置互動」手機作答，可選計分或淘汰制"
    >
      <LiveVoteStage state={stageState} variant="host" />

      {/* Primary action bar */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {stageState.mode === 'standby' && (
          <ActionButton
            variant="primary"
            disabled={!isReadyToOpen}
            onClick={handleOpenVote}
          >
            <Vote className="h-4 w-4" aria-hidden="true" />
            <span>開放投票</span>
          </ActionButton>
        )}
        {isVoting && (
          <>
            <ActionButton
              variant="primary"
              disabled={isCollecting}
              onClick={handleRevealVote}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{isCollecting ? '收票中…' : '截止並揭曉'}</span>
            </ActionButton>
            <ActionButton
              onClick={handleResetStandby}
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>取消投票</span>
            </ActionButton>
          </>
        )}
        {stageState.mode === 'revealed' && (
          <ActionButton
            variant="primary"
            onClick={handleResetStandby}
          >
            <Dices className="h-4 w-4" aria-hidden="true" />
            <span>下一題</span>
          </ActionButton>
        )}
      </div>

      {stageState.mode === 'voting' && !isProjecting && Boolean(stageState.remainingSeconds) && (
        <p role="note" className="text-center text-xs" style={{ color: PAPER_THEME.danger }}>
          「同步投影」已關閉，倒數暫停中
        </p>
      )}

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
                ? `${stageState.remainingSeconds === 0 ? '作答已截止' : '投票進行中'}・已收 ${stageState.totalVotes} 票`
                : `已揭曉・共 ${stageState.totalVotes} 票`
        }
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => void toggleFullscreen()}
        onOpenProjector={openProjector}
        windowNotice={windowNotice}
      />

      <section
        aria-label="投票設定"
        className="flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm"
        style={CARD_STYLE}
      >
        <ModeToggleBar
          label="玩法模式"
          value={quizMode}
          disabled={isVoting}
          onChange={handleChangeQuizMode}
          options={(['score', 'elimination'] as const).map((value) => ({
            value,
            label: QUIZ_MODE_LABELS[value],
          }))}
        />
        <p className="text-xs leading-relaxed" style={{ color: PAPER_THEME.inkMuted }}>
          {quizMode === 'score'
            ? '答對得分（預設 1 分，可每題設定），答錯不扣分。'
            : '答對得分並晉級；答錯或沒作答就淘汰，只能觀戰。沒有人答對時不淘汰。'}
        </p>
        {quizMode === 'elimination' && (
          <div className="flex items-center justify-between gap-2 text-sm tracking-wider">
            <span data-testid="quiz-eliminated-count">已淘汰 {eliminatedIds.size} 人</span>
            <ActionButton
              size="sm"
              disabled={isVoting || eliminatedIds.size === 0}
              onClick={resetElimination}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              全部復活
            </ActionButton>
          </div>
        )}
        <ModeToggleBar
          label="作答時間"
          value={answerSeconds}
          disabled={isVoting}
          onChange={setAnswerSeconds}
          options={ANSWER_SECONDS_OPTIONS}
        />
        <div
          className="grid gap-2.5 border-t pt-3"
          style={{ borderColor: PAPER_THEME.frameInnerGold }}
        >
          <label
            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm whitespace-nowrap transition ${
              isVoting ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:opacity-90'
            }`}
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <span>搶快加分（前三名 {SPEED_BONUSES.map((n) => `+${n}`).join('／')}）</span>
            <input
              type="checkbox"
              checked={speedBonus}
              disabled={isVoting}
              onChange={(e) => setSpeedBonus(e.target.checked)}
              className="peer sr-only"
            />
            <SwitchTrack checked={speedBonus} />
          </label>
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
        </div>
      </section>

      {/* Both cards below can show answers, so they start collapsed (ADR 0004) */}
      <CollapsibleCard
        title="題庫（含正解）"
        open={bankOpen}
        onToggle={() => setBankOpen((prev) => !prev)}
      >
        <textarea
          aria-label="題庫內容"
          rows={10}
          value={bankText}
          onChange={(e) => handleBankTextChange(e.target.value)}
          placeholder={BANK_TEMPLATE}
          className="w-full resize-y rounded-xl border px-3 py-2 font-mono text-sm outline-none"
          style={FIELD_STYLE}
        />
        <p className="text-xs leading-relaxed" style={{ color: PAPER_THEME.inkMuted }}>
          # 開頭是題目，遇到下一個 # 就是下一題（空行可有可無）。1. 開頭是選項，正解在數字後加 *（例如 4*.），沒標正解就是純投票。題目最後加 [3分] 可設定分數（1～10），沒寫就是 1 分。內容會自動存在這個瀏覽器。
        </p>
        {parsedBank.errors.length > 0 && (
          <ul role="alert" className="flex flex-col gap-1 text-xs" style={{ color: '#C53030' }}>
            {parsedBank.errors.map((error, idx) => (
              <li key={idx}>{error}</li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <ActionButton
            variant="primary"
            size="sm"
            disabled={!canApplyBank}
            onClick={handleApplyBank}
          >
            套用題庫（{parsedBank.questions.length} 題）
          </ActionButton>
          <label
            // A file input needs a <label>, so this copies ActionButton's secondary/sm look
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm tracking-wider whitespace-nowrap shadow-sm transition focus-within:ring-2 hover:opacity-90 active:scale-95"
            style={{ ...FIELD_STYLE, backgroundColor: PAPER_THEME.canvasBackground }}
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
          <ActionButton size="sm" onClick={() => void template.copy()}>
            {template.copied ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {template.copied ? '已複製' : '複製範本'}
          </ActionButton>
          <ActionButton
            size="sm"
            disabled={isVoting || (!bankText && bank.length === 0)}
            onClick={handleClearBank}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            清空題庫
          </ActionButton>
        </div>
        {template.failed && (
          <div className="flex flex-col gap-1.5">
            <p role="alert" className="text-xs" style={{ color: PAPER_THEME.inkMuted }}>
              瀏覽器不允許自動複製，請手動複製下方範本。
            </p>
            <textarea
              readOnly
              autoFocus
              aria-label="題庫範本"
              rows={8}
              value={BANK_TEMPLATE}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-xl border px-3 py-2 font-mono text-sm"
              style={FIELD_STYLE}
            />
          </div>
        )}
        {bank.length > 0 && (
          <QuestionBankList
            questions={bank}
            currentIndex={bankIndex}
            doneIndices={doneIndices}
            disabled={isVoting}
            onSelect={(idx) => loadQuestion(bank, idx)}
          />
        )}
      </CollapsibleCard>

      <CollapsibleCard
        title="自訂出題（含正解）"
        open={customOpen}
        onToggle={() => setCustomOpen((prev) => !prev)}
      >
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

          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="live-vote-points-input"
              className="text-xs tracking-wider"
              style={{ color: PAPER_THEME.inkMuted }}
            >
              答對得分（純投票不計分）
            </label>
            <select
              id="live-vote-points-input"
              value={points}
              onChange={(e) => setPoints(Number(e.target.value))}
              className="cursor-pointer rounded-xl border px-2.5 py-1.5 text-sm outline-none"
              style={FIELD_STYLE}
            >
              {Array.from({ length: MAX_POINTS - MIN_POINTS + 1 }, (_, i) => MIN_POINTS + i).map(
                (n) => (
                  <option key={n} value={n}>
                    {n} 分
                  </option>
                ),
              )}
            </select>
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
                <ActionButton
                  size="sm"
                  onClick={handleAddOption}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>新增選項</span>
                </ActionButton>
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
                  <ActionButton
                    variant={option.correct ? 'primary' : 'secondary'}
                    size="sm"
                    aria-label={`選項 ${letter} 為正解`}
                    aria-pressed={option.correct}
                    onClick={() => handleOptionChange(idx, { correct: !option.correct })}
                  >
                    <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    正解
                  </ActionButton>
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
      </CollapsibleCard>
    </GamePageLayout>
  )
}
