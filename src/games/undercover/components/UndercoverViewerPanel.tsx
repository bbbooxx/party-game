import { Eye, EyeOff, Send } from 'lucide-react'
import { useState } from 'react'
import { PAPER_THEME } from '../../../platform/theme'
import type { UcAssignment, UndercoverProjectorState } from '../types'

export interface UndercoverViewerPanelProps {
  state: UndercoverProjectorState
  memberId: string
  /** This phone's own word for the current deal (null until synced). */
  assignment: UcAssignment | null
  onAck: () => void
  onVote: (targetId: string, voteRound: number) => void
  onGuess: (guess: string) => void
}

const primaryBtn =
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium tracking-wider text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50'

/**
 * Audience phone panel for 誰是臥底: private word card (tap to reveal),
 * "我記好了" ack, vote ballot, and the eliminated whiteboard's last guess.
 */
export function UndercoverViewerPanel({
  state,
  memberId,
  assignment,
  onAck,
  onVote,
  onGuess,
}: UndercoverViewerPanelProps) {
  const [showWord, setShowWord] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [sentVoteRound, setSentVoteRound] = useState<number | null>(null)
  const [ackSentDeal, setAckSentDeal] = useState<number | null>(null)
  const [guess, setGuess] = useState('')
  const [guessSent, setGuessSent] = useState(false)

  const me = state.players.find((p) => p.id === memberId)
  if (!me) {
    return (
      <section
        aria-label="誰是臥底 手機面板"
        className="w-full shrink-0 border-t px-3 py-3 text-center text-sm"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
          color: PAPER_THEME.inkMuted,
        }}
      >
        本局進行中，下一局再加入
      </section>
    )
  }

  const acked = state.ackedIds.includes(memberId) || ackSentDeal === state.dealId
  const voted = state.votedIds.includes(memberId) || sentVoteRound === state.voteRound
  const candidates = state.players.filter(
    (p) =>
      p.alive &&
      p.id !== memberId &&
      (!state.pkCandidateIds || state.pkCandidateIds.includes(p.id)),
  )
  const isGuesser =
    state.phase === 'whiteboard_guess' && state.whiteboardGuesserId === memberId

  return (
    <section
      aria-label="誰是臥底 手機面板"
      className="flex max-h-[50dvh] w-full shrink-0 flex-col gap-2 overflow-y-auto border-t px-3 py-2.5"
      style={{
        backgroundColor: PAPER_THEME.canvasBackground,
        borderColor: PAPER_THEME.frameInnerGold,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <button
        type="button"
        aria-pressed={showWord}
        onClick={() => setShowWord((v) => !v)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border-2 px-3 py-2.5"
        style={{
          backgroundColor: PAPER_THEME.pageBackground,
          borderColor: PAPER_THEME.frameOuter,
        }}
      >
        <span className="text-xs" style={{ color: PAPER_THEME.inkMuted }}>
          我的詞語
        </span>
        <span className="flex-1 text-center text-2xl tracking-[0.2em]">
          {!showWord
            ? '點我查看'
            : !assignment
              ? '等待同步…'
              : assignment.isWhiteboard
                ? '你是白板'
                : assignment.word}
        </span>
        {showWord ? (
          <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
      </button>
      {showWord && assignment?.isWhiteboard && (
        <p className="text-center text-xs" style={{ color: PAPER_THEME.inkMuted }}>
          你沒有詞，聽大家的描述猜出平民詞並偽裝下去！
        </p>
      )}

      {state.phase === 'dealing' && (
        <button
          type="button"
          disabled={acked || !assignment}
          onClick={() => {
            setAckSentDeal(state.dealId)
            setShowWord(false)
            onAck()
          }}
          className={primaryBtn}
          style={{ backgroundColor: PAPER_THEME.frameOuter }}
        >
          {acked ? '已確認，等待開始' : '我記好了'}
        </button>
      )}

      {!me.alive && state.phase !== 'finished' && !isGuesser && (
        <p className="text-center text-sm" style={{ color: PAPER_THEME.inkMuted }}>
          你已出局，請繼續觀戰
        </p>
      )}

      {state.phase === 'voting' && me.alive && (
        voted ? (
          <p className="text-center text-sm" style={{ color: PAPER_THEME.inkMuted }}>
            已投票，等待結算…
          </p>
        ) : (
          <div role="group" aria-label="投票對象" className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-1.5">
              {candidates.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={selected === p.id}
                  onClick={() => setSelected(p.id)}
                  className="cursor-pointer truncate rounded-xl border px-2 py-2 text-sm transition"
                  style={{
                    backgroundColor:
                      selected === p.id ? PAPER_THEME.frameOuter : PAPER_THEME.pageBackground,
                    color:
                      selected === p.id ? PAPER_THEME.canvasBackground : PAPER_THEME.inkDefault,
                    borderColor: PAPER_THEME.frameInnerGold,
                  }}
                >
                  {p.name}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={!selected || !candidates.some((p) => p.id === selected)}
              onClick={() => {
                if (!selected) return
                setSentVoteRound(state.voteRound)
                setSelected(null)
                onVote(selected, state.voteRound)
              }}
              className={primaryBtn}
              style={{ backgroundColor: PAPER_THEME.frameOuter }}
            >
              送出投票
            </button>
          </div>
        )
      )}

      {isGuesser && (
        state.whiteboardGuess !== null || guessSent ? (
          <p className="text-center text-sm" style={{ color: PAPER_THEME.inkMuted }}>
            已送出猜測，等待主持人判定
          </p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!guess.trim()) return
              setGuessSent(true)
              onGuess(guess.trim())
            }}
            className="flex flex-col gap-1.5"
          >
            <p className="text-center text-xs" style={{ color: PAPER_THEME.inkMuted }}>
              你被淘汰了！猜中平民詞即可反敗為勝（1 次機會）
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                aria-label="猜測平民詞"
                maxLength={20}
                value={guess}
                onChange={(e) => setGuess(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border bg-transparent px-3 py-2 text-center text-base outline-none"
                style={{ borderColor: PAPER_THEME.frameInnerGold }}
              />
              <button
                type="submit"
                className={primaryBtn}
                style={{ backgroundColor: PAPER_THEME.frameOuter }}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                送出
              </button>
            </div>
          </form>
        )
      )}
    </section>
  )
}
