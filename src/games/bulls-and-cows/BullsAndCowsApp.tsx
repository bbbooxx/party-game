import { ChevronDown, ChevronUp, Dices, Eye, RotateCcw, Send } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { GamePageLayout } from '../../platform/GamePageLayout'
import { BULLS_AND_COWS_GAME_ID } from '../../platform/games'
import { ModeToggleBar } from '../../platform/ModeToggleBar'
import { ProjectorControlCard } from '../../platform/ProjectorControlCard'
import {
  getActiveTeamIds,
  TEAM_META,
  type TeamId,
} from '../../platform/roomRoster'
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
import { BullsAndCowsStage } from './components/BullsAndCowsStage'
import { NotePalette } from './components/NotePalette'
import {
  createEmptyNotes,
  cycleNoteState,
  DIGIT_LENGTH_OPTIONS,
  evaluateGuess,
  generateSecret,
  isBetterHint,
  MAX_ATTEMPTS_OPTIONS,
  TURN_SECONDS_OPTIONS,
  validateGuess,
} from './engine'
import {
  getBacHostBridge,
  subscribeBacGuess,
  subscribeBacSyncRequest,
} from './raceBridge'
import {
  PLAY_MODE_LABELS,
  type BullsAndCowsProjectorState,
  type DigitLength,
  type GuessEntry,
  type GuessHint,
  type MaxAttemptsOption,
  type NoteState,
  type PlayMode,
  type RaceTeamProgress,
  type TurnSecondsOption,
} from './types'

export interface BullsAndCowsAppProps {
  channelName?: string
  startCovered?: boolean
}

export function BullsAndCowsApp({
  channelName = DEFAULT_SYNC_CHANNEL_NAME,
  startCovered = true,
}: BullsAndCowsAppProps) {
  const [digitLength, setDigitLength] = useState<DigitLength>(4)
  const [playMode, setPlayMode] = useState<PlayMode>('relay')
  const [maxAttempts, setMaxAttempts] = useState<MaxAttemptsOption>(0)
  const [turnSeconds, setTurnSeconds] = useState<TurnSecondsOption>(0)
  const [allowNotes, setAllowNotes] = useState(true)

  const [phase, setPhase] = useState<'standby' | 'playing' | 'revealed'>(
    startCovered ? 'standby' : 'playing',
  )
  const [secret, setSecret] = useState<string>(() => generateSecret(4))
  const [guesses, setGuesses] = useState<GuessEntry[]>([])
  const [notes, setNotes] = useState<Record<string, NoteState>>(createEmptyNotes)
  const [guessInput, setGuessInput] = useState('')
  const [inputError, setInputError] = useState<string | null>(null)
  const [winnerLabel, setWinnerLabel] = useState<string | null>(null)
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null)
  const [raceTeamGuesses, setRaceTeamGuesses] = useState<
    Partial<Record<TeamId, GuessEntry[]>>
  >({})
  const [raceProgress, setRaceProgress] = useState<RaceTeamProgress[]>([])
  const raceStartedAtRef = useRef<number | null>(null)
  const raceTeamGuessesRef = useRef<Partial<Record<TeamId, GuessEntry[]>>>({})
  const raceProgressRef = useRef<RaceTeamProgress[]>([])
  const phaseRef = useRef(phase)
  const playModeRef = useRef(playMode)
  const digitLengthRef = useRef(digitLength)
  const maxAttemptsRef = useRef(maxAttempts)
  const secretRef = useRef(secret)

  useEffect(() => {
    phaseRef.current = phase
    playModeRef.current = playMode
    digitLengthRef.current = digitLength
    maxAttemptsRef.current = maxAttempts
    secretRef.current = secret
    raceTeamGuessesRef.current = raceTeamGuesses
    raceProgressRef.current = raceProgress
  }, [
    digitLength,
    maxAttempts,
    phase,
    playMode,
    raceProgress,
    raceTeamGuesses,
    secret,
  ])

  const [customOpen, setCustomOpen] = useState(false)
  const [customSecretInput, setCustomSecretInput] = useState('')
  const [customError, setCustomError] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)

  const [isProjecting, setIsProjecting] = useState(false)
  const isProjectingRef = useRef(isProjecting)
  const syncChannelRef = useRef<SyncChannel<BullsAndCowsProjectorState> | null>(
    null,
  )
  const { windowNotice, openProjector } = useProjectorWindow(
    BULLS_AND_COWS_GAME_ID,
  )
  const { isFullscreen, toggleFullscreen } = useFullscreen(false)

  const buildProjectorPayload = useCallback((): BullsAndCowsProjectorState => ({
    phase,
    playMode,
    digitLength,
    maxAttempts,
    turnSeconds,
    allowNotes,
    remainingSeconds,
    guesses,
    raceProgress,
    revealedSecret: phase === 'revealed' ? secret : null,
    winnerLabel,
  }), [
    allowNotes,
    digitLength,
    guesses,
    maxAttempts,
    phase,
    playMode,
    raceProgress,
    remainingSeconds,
    secret,
    turnSeconds,
    winnerLabel,
  ])

  const stateRef = useRef<BullsAndCowsProjectorState>(buildProjectorPayload())

  useEffect(() => {
    const next = buildProjectorPayload()
    stateRef.current = next
    if (isProjectingRef.current) {
      syncChannelRef.current?.postMessage({
        type: 'SYNC_STATE',
        gameId: BULLS_AND_COWS_GAME_ID,
        state: next,
      })
    }
  }, [buildProjectorPayload])

  useEffect(() => {
    const channel = createSyncChannel<BullsAndCowsProjectorState>(channelName)
    syncChannelRef.current = channel
    const unsubscribe = channel.subscribe((message) => {
      if (
        message.type === 'PROJECTOR_READY' &&
        message.gameId === BULLS_AND_COWS_GAME_ID
      ) {
        if (!isProjectingRef.current) {
          channel.postMessage({
            type: 'SET_STANDBY',
            gameId: BULLS_AND_COWS_GAME_ID,
          })
        } else {
          channel.postMessage({
            type: 'SYNC_STATE',
            gameId: BULLS_AND_COWS_GAME_ID,
            state: stateRef.current,
          })
        }
      }
    })
    return () => {
      unsubscribe()
      channel.close()
      if (syncChannelRef.current === channel) {
        syncChannelRef.current = null
      }
    }
  }, [channelName])

  // Per-turn countdown in relay mode
  useEffect(() => {
    if (phase !== 'playing' || playMode !== 'relay' || turnSeconds === 0) {
      return
    }
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev === null) return turnSeconds
        if (prev <= 1) return 0
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [phase, playMode, turnSeconds])

  // Authoritative Host handler for captain guesses during `race` mode
  useEffect(() => {
    return subscribeBacGuess(({ clientId, guess }) => {
      const bridge = getBacHostBridge()
      if (!bridge) return
      const roster = bridge.getRoster()
      if (!roster || !roster.teamsEnabled) return
      const member = roster.members.find((m) => m.claimedByClientId === clientId)
      if (!member || !member.teamId) return
      const teamId = member.teamId
      const existingGuesses = raceTeamGuessesRef.current[teamId] ?? []
      const reject = (reason: string) => {
        bridge.sendTeamSync({
          teamId,
          guesses: existingGuesses,
          rejected: { clientId, reason },
        })
      }

      if (phaseRef.current !== 'playing' || playModeRef.current !== 'race') {
        reject('目前非競速進行中')
        return
      }
      if (!member.isCaptain) {
        reject('只有本組隊長可以送出猜測')
        return
      }
      const existingTeamProg = raceProgressRef.current.find(
        (p) => p.teamId === teamId,
      )
      if (existingTeamProg?.solved) return
      if (
        maxAttemptsRef.current > 0 &&
        existingGuesses.length >= maxAttemptsRef.current
      ) {
        reject(`已達 ${maxAttemptsRef.current} 次上限`)
        return
      }

      const validation = validateGuess(guess, digitLengthRef.current)
      if (!validation.ok) {
        reject(validation.reason)
        return
      }

      const hint = evaluateGuess(secretRef.current, validation.value)
      const entry: GuessEntry = {
        id: `${teamId}-${Date.now()}-${existingGuesses.length + 1}`,
        guess: validation.value,
        hint,
        timestamp: Date.now(),
        teamLabel: TEAM_META[teamId].label,
        teamColor: TEAM_META[teamId].color,
      }
      const nextGuesses = [...existingGuesses, entry]
      const nextAllTeamGuesses = {
        ...raceTeamGuessesRef.current,
        [teamId]: nextGuesses,
      }
      raceTeamGuessesRef.current = nextAllTeamGuesses
      setRaceTeamGuesses(nextAllTeamGuesses)

      const bestHint = nextGuesses.reduce<GuessHint | null>(
        (best, item) => (isBetterHint(item.hint, best) ? item.hint : best),
        null,
      )
      const solved = hint.a === digitLengthRef.current
      const startedAt = raceStartedAtRef.current ?? Date.now()
      const elapsedSeconds = Math.max(
        1,
        Math.round((Date.now() - startedAt) / 1000),
      )
      const updatedRaw = raceProgressRef.current.map((p) => {
        if (p.teamId !== teamId) return p
        return {
          ...p,
          attempts: nextGuesses.length,
          bestHint,
          solved,
          elapsedSeconds: solved ? elapsedSeconds : null,
          rank: null as number | null,
        }
      })

      // Rank solved teams by fewest attempts first, then shortest elapsed time
      const solvedSorted = updatedRaw
        .filter((p) => p.solved)
        .sort((a, b) => {
          if (a.attempts !== b.attempts) return a.attempts - b.attempts
          return (a.elapsedSeconds ?? Infinity) - (b.elapsedSeconds ?? Infinity)
        })
      const rankByTeam = new Map<string, number>()
      let currentRank = 0
      solvedSorted.forEach((item, idx) => {
        const prev = solvedSorted[idx - 1]
        if (
          !prev ||
          item.attempts !== prev.attempts ||
          item.elapsedSeconds !== prev.elapsedSeconds
        ) {
          currentRank = idx + 1
        }
        rankByTeam.set(item.teamId, currentRank)
      })

      const nextProgress = updatedRaw.map((p) => ({
        ...p,
        rank: rankByTeam.get(p.teamId) ?? null,
      }))
      raceProgressRef.current = nextProgress
      setRaceProgress(nextProgress)

      bridge.sendTeamSync({ teamId, guesses: nextGuesses })

      if (solvedSorted.length > 0) {
        const leader = solvedSorted[0]
        setWinnerLabel(
          `${leader.teamLabel}（${leader.attempts} 次 · ${leader.elapsedSeconds ?? 0}s）`,
        )
      }
      // Auto-reveal only when all active teams have solved
      if (nextProgress.length > 0 && nextProgress.every((p) => p.solved)) {
        setPhase('revealed')
      }
    })
  }, [])

  const handleToggleProjecting = useCallback(() => {
    const next = !isProjectingRef.current
    isProjectingRef.current = next
    setIsProjecting(next)
    if (!next) {
      syncChannelRef.current?.postMessage({
        type: 'SET_STANDBY',
        gameId: BULLS_AND_COWS_GAME_ID,
      })
    } else {
      syncChannelRef.current?.postMessage({
        type: 'SYNC_STATE',
        gameId: BULLS_AND_COWS_GAME_ID,
        state: stateRef.current,
      })
    }
  }, [])

  // Resend each team's private guess history when a viewer joins/reconnects mid-round
  useEffect(() => {
    return subscribeBacSyncRequest(() => {
      if (playModeRef.current !== 'race') return
      const bridge = getBacHostBridge()
      if (!bridge) return
      for (const [teamId, teamGuesses] of Object.entries(
        raceTeamGuessesRef.current,
      )) {
        if (teamGuesses) {
          bridge.sendTeamSync({
            teamId: teamId as TeamId,
            guesses: teamGuesses,
          })
        }
      }
    })
  }, [])

  const initRaceState = useCallback(() => {
    const bridge = getBacHostBridge()
    const roster = bridge?.getRoster()
    if (!roster || !roster.teamsEnabled) {
      setRaceTeamGuesses({})
      setRaceProgress([])
      return
    }
    const activeTeams = getActiveTeamIds(roster.teamCount)
    const emptyGuesses: Partial<Record<TeamId, GuessEntry[]>> = {}
    const initialProgress: RaceTeamProgress[] = activeTeams.map((teamId) => {
      emptyGuesses[teamId] = []
      bridge?.sendTeamSync({ teamId, guesses: [] })
      return {
        teamId,
        teamLabel: TEAM_META[teamId].label,
        teamColor: TEAM_META[teamId].color,
        attempts: 0,
        bestHint: null,
        solved: false,
        elapsedSeconds: null,
        rank: null,
      }
    })
    raceStartedAtRef.current = Date.now()
    raceTeamGuessesRef.current = emptyGuesses
    raceProgressRef.current = initialProgress
    setRaceTeamGuesses(emptyGuesses)
    setRaceProgress(initialProgress)
  }, [])

  const startNewRound = (
    nextLength: DigitLength,
    options?: { customValue?: string; keepRevealed?: boolean; mode?: PlayMode },
  ) => {
    const nextMode = options?.mode ?? playMode
    const nextSecret = options?.customValue ?? generateSecret(nextLength)
    setDigitLength(nextLength)
    setSecret(nextSecret)
    setGuesses([])
    setNotes(createEmptyNotes())
    setGuessInput('')
    setInputError(null)
    setWinnerLabel(null)
    if (options?.keepRevealed) {
      setPhase('playing')
      setRemainingSeconds(
        nextMode === 'relay' && turnSeconds > 0 ? turnSeconds : null,
      )
      if (nextMode === 'race') {
        initRaceState()
      } else {
        setRaceTeamGuesses({})
        setRaceProgress([])
        raceStartedAtRef.current = null
      }
    } else {
      setRemainingSeconds(
        nextMode === 'relay' && turnSeconds > 0 ? turnSeconds : null,
      )
      setRaceTeamGuesses({})
      setRaceProgress([])
      raceStartedAtRef.current = null
      setPhase('standby')
    }
  }

  const handleStartPlay = () => {
    setPhase('playing')
    setRemainingSeconds(
      playMode === 'relay' && turnSeconds > 0 ? turnSeconds : null,
    )
    if (playMode === 'race') {
      initRaceState()
    }
  }

  const handleRevealAnswer = () => {
    setPhase('revealed')
    setRemainingSeconds(null)
  }

  const handleChangePlayMode = (nextMode: PlayMode) => {
    if (nextMode === playMode) return
    setPlayMode(nextMode)
    // Cover-first on mode switch per ADR 0001
    startNewRound(digitLength, { keepRevealed: false, mode: nextMode })
  }

  const handleChangeDigitLength = (len: DigitLength) => {
    if (len === digitLength) return
    startNewRound(len, { keepRevealed: phase !== 'standby' })
  }

  // Space shortcut per ADR 0001: flips cover open or advances to next round
  useSpaceShortcut(() => {
    if (phase === 'standby') {
      handleStartPlay()
    } else {
      startNewRound(digitLength, { keepRevealed: true })
    }
  })

  const handleSubmitGuess = (event: React.FormEvent) => {
    event.preventDefault()
    if (phase !== 'playing') return
    if (maxAttempts > 0 && guesses.length >= maxAttempts) {
      setInputError(`已達 ${maxAttempts} 次上限，請揭曉答案或開下一題`)
      return
    }
    const result = validateGuess(guessInput, digitLength)
    if (!result.ok) {
      setInputError(result.reason)
      return
    }
    const hint = evaluateGuess(secret, result.value)
    const entry: GuessEntry = {
      id: `${Date.now()}-${guesses.length + 1}`,
      guess: result.value,
      hint,
      timestamp: Date.now(),
    }
    const nextGuesses = [...guesses, entry]
    setGuesses(nextGuesses)
    setGuessInput('')
    setInputError(null)
    if (turnSeconds > 0) setRemainingSeconds(turnSeconds)

    if (hint.a === digitLength) {
      setWinnerLabel(`第 ${nextGuesses.length} 次`)
      setPhase('revealed')
      setRemainingSeconds(null)
    } else if (maxAttempts > 0 && nextGuesses.length >= maxAttempts) {
      setWinnerLabel('次數已用盡')
      setPhase('revealed')
      setRemainingSeconds(null)
    }
  }

  const handleApplyCustomSecret = (event: React.FormEvent) => {
    event.preventDefault()
    const result = validateGuess(customSecretInput, digitLength)
    if (!result.ok) {
      setCustomError(result.reason)
      return
    }
    setCustomError(null)
    setCustomSecretInput('')
    setCustomOpen(false)
    startNewRound(digitLength, {
      customValue: result.value,
      keepRevealed: false,
    })
  }

  const handleToggleNote = (digit: string) => {
    setNotes((prev) => ({
      ...prev,
      [digit]: cycleNoteState(prev[digit] ?? 'none'),
    }))
  }

  const stageState = buildProjectorPayload()

  return (
    <GamePageLayout
      title="1A2B"
      subtitle="猜出不重複的秘密數字，A 對位、B 對數"
    >
      {/* Layer 2: Stage */}
      <BullsAndCowsStage state={stageState} variant="host" />

      {/* Layer 3: Primary actions directly under stage (ADR 0001 / 0002) */}
      <div className="flex w-full flex-col gap-3">
        <div className="flex w-full flex-wrap items-center justify-center gap-2">
          {phase === 'standby' ? (
            <button
              type="button"
              onClick={handleStartPlay}
              className="inline-flex min-w-[136px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium tracking-wider whitespace-nowrap text-white shadow-sm transition hover:opacity-90"
              style={{ backgroundColor: PAPER_THEME.frameOuter }}
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              翻開題目
            </button>
          ) : phase === 'playing' ? (
            <>
              {turnSeconds > 0 && playMode === 'relay' && (
                <button
                  type="button"
                  onClick={() => setRemainingSeconds(turnSeconds)}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-85"
                  style={{
                    backgroundColor: PAPER_THEME.canvasBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                  }}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  重置倒數
                </button>
              )}
              <button
                type="button"
                onClick={handleRevealAnswer}
                className="inline-flex min-w-[136px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-85"
                style={{
                  backgroundColor: '#FAF3E6',
                  borderColor: '#B7791F',
                  color: '#8C5B12',
                }}
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                公布解答
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={() => startNewRound(digitLength, { keepRevealed: phase !== 'standby' })}
            className="inline-flex min-w-[136px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-85"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          >
            <Dices className="h-4 w-4" aria-hidden="true" />
            下一題
          </button>
        </div>

        {phase === 'playing' && playMode === 'relay' && (
          <form
            onSubmit={handleSubmitGuess}
            className="flex w-full flex-col gap-2.5 rounded-2xl border p-3 shadow-sm"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                aria-label="輸入猜測數字"
                maxLength={digitLength}
                value={guessInput}
                onChange={(e) => {
                  const digits = e.target.value
                    .replace(/\D/g, '')
                    .slice(0, digitLength)
                  setGuessInput(digits)
                  setInputError(null)
                }}
                placeholder={`輸入 ${digitLength} 位不重複數字`}
                className="min-w-0 flex-1 rounded-xl border bg-transparent px-3 py-2 text-center font-mono text-lg tracking-[0.25em] outline-none"
                style={{
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              />
              <button
                type="submit"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium tracking-wider text-white transition hover:opacity-90"
                style={{ backgroundColor: PAPER_THEME.frameOuter }}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                送出
              </button>
            </div>
            {inputError && (
              <p
                role="alert"
                className="text-center text-xs"
                style={{ color: '#C53030' }}
              >
                {inputError}
              </p>
            )}
            {allowNotes && (
              <div className="border-t border-black/10 pt-2">
                <NotePalette
                  notes={notes}
                  onToggleDigit={handleToggleNote}
                  compact
                />
              </div>
            )}
          </form>
        )}
      </div>

      {/* Layer 4: Projector control card (ADR 0003) */}
      <ProjectorControlCard
        isProjecting={isProjecting}
        onToggleProjecting={handleToggleProjecting}
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => void toggleFullscreen()}
        onOpenProjector={() => void openProjector()}
        windowNotice={windowNotice}
      />

      {/* Layer 5: Game settings */}
      <section
        aria-label="遊戲設定"
        className="flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
        }}
      >
        <ModeToggleBar<PlayMode>
          label="對戰模式"
          value={playMode}
          onChange={handleChangePlayMode}
          options={[
            { value: 'relay', label: PLAY_MODE_LABELS.relay },
            { value: 'race', label: PLAY_MODE_LABELS.race },
          ]}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="text-xs tracking-wider whitespace-nowrap"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            位數長度
          </span>
          <div className="inline-flex items-center gap-1">
            {DIGIT_LENGTH_OPTIONS.map((len) => {
              const active = digitLength === len
              return (
                <button
                  key={len}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleChangeDigitLength(len)}
                  className="cursor-pointer rounded-lg border px-3 py-1 text-sm tabular-nums whitespace-nowrap transition"
                  style={{
                    backgroundColor: active
                      ? PAPER_THEME.frameOuter
                      : PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: active
                      ? PAPER_THEME.canvasBackground
                      : PAPER_THEME.inkDefault,
                  }}
                >
                  {len} 位
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="text-xs tracking-wider whitespace-nowrap"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            次數上限
          </span>
          <div className="inline-flex flex-wrap items-center gap-1">
            {MAX_ATTEMPTS_OPTIONS.map((opt) => {
              const active = maxAttempts === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMaxAttempts(opt.value)}
                  className="cursor-pointer rounded-lg border px-2.5 py-1 text-sm tabular-nums whitespace-nowrap transition"
                  style={{
                    backgroundColor: active
                      ? PAPER_THEME.frameOuter
                      : PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: active
                      ? PAPER_THEME.canvasBackground
                      : PAPER_THEME.inkDefault,
                  }}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="text-xs tracking-wider whitespace-nowrap"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            單回合倒數（輪流接力用）
          </span>
          <div className="inline-flex flex-wrap items-center gap-1">
            {TURN_SECONDS_OPTIONS.map((opt) => {
              const active = turnSeconds === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setTurnSeconds(opt.value)
                    if (phase === 'playing' && playMode === 'relay') {
                      setRemainingSeconds(opt.value > 0 ? opt.value : null)
                    }
                  }}
                  className="cursor-pointer rounded-lg border px-2.5 py-1 text-sm tabular-nums whitespace-nowrap transition"
                  style={{
                    backgroundColor: active
                      ? PAPER_THEME.frameOuter
                      : PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: active
                      ? PAPER_THEME.canvasBackground
                      : PAPER_THEME.inkDefault,
                  }}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>

        <label
          className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm tracking-wider whitespace-nowrap"
          style={{
            backgroundColor: PAPER_THEME.pageBackground,
            borderColor: PAPER_THEME.frameInnerGold,
          }}
        >
          <span>開放推理筆記（0–9 排除／確定）</span>
          <input
            type="checkbox"
            aria-label="開放推理筆記"
            checked={allowNotes}
            onChange={(e) => setAllowNotes(e.target.checked)}
            className="peer sr-only"
          />
          <SwitchTrack checked={allowNotes} />
        </label>
      </section>

      {/* Layer 6: Collapsible host-only cards (ADR 0004: collapsed by default) */}
      <section
        aria-label="自訂謎底"
        className="w-full rounded-2xl border p-4 shadow-sm"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
        }}
      >
        <button
          type="button"
          aria-expanded={customOpen}
          onClick={() => setCustomOpen((o) => !o)}
          className="flex w-full cursor-pointer items-center justify-between text-xs tracking-wider"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          <span>自訂謎底</span>
          {customOpen ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
        {customOpen && (
          <form
            onSubmit={handleApplyCustomSecret}
            className="mt-3 flex flex-col gap-2"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                aria-label="自訂謎底數字"
                maxLength={digitLength}
                value={customSecretInput}
                onChange={(e) => {
                  setCustomSecretInput(
                    e.target.value.replace(/\D/g, '').slice(0, digitLength),
                  )
                  setCustomError(null)
                }}
                placeholder={`輸入 ${digitLength} 位不重複數字`}
                className="min-w-0 flex-1 rounded-xl border bg-transparent px-3 py-1.5 text-center font-mono text-sm tracking-[0.25em] outline-none"
                style={{
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              />
              <button
                type="submit"
                className="cursor-pointer rounded-xl px-4 py-1.5 text-xs font-medium tracking-wider text-white transition hover:opacity-90"
                style={{ backgroundColor: PAPER_THEME.frameOuter }}
              >
                設定謎底
              </button>
            </div>
            {customError && (
              <p role="alert" className="text-xs" style={{ color: '#C53030' }}>
                {customError}
              </p>
            )}
          </form>
        )}
      </section>

      <section
        aria-label="答案預覽"
        className="w-full rounded-2xl border p-4 shadow-sm"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
        }}
      >
        <button
          type="button"
          aria-expanded={previewOpen}
          onClick={() => setPreviewOpen((o) => !o)}
          className="flex w-full cursor-pointer items-center justify-between text-xs tracking-wider"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          <span>答案預覽</span>
          {previewOpen ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
        {previewOpen && (
          <div className="mt-3 flex items-center justify-center rounded-xl border py-2 font-mono text-2xl font-bold tracking-[0.35em] tabular-nums"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.frameOuter,
            }}
          >
            {secret}
          </div>
        )}
      </section>
    </GamePageLayout>
  )
}
