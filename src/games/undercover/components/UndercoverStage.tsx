import type { ReactNode } from 'react'
import { Check, Mic, Trophy, Vote } from 'lucide-react'
import { ReadyCover } from '../../../platform/ReadyCover'
import { TEAM_META } from '../../../platform/roomRoster'
import { StageFrame } from '../../../platform/StageFrame'
import { PAPER_THEME } from '../../../platform/theme'
import { ROLE_LABEL, WINNER_LABEL } from '../engine'
import type { UcPublicPlayer, UcRole, UndercoverProjectorState } from '../types'

export interface UndercoverStageProps {
  state: UndercoverProjectorState
  variant?: 'host' | 'projector'
  /** Host-only lobby subtitle (e.g. joined count / room hint). */
  lobbySubtitle?: string
}

const ROLE_COLOR: Record<UcRole, string> = {
  civilian: '#2F855A',
  undercover: '#C53030',
  whiteboard: '#5A6475',
}

function Pill({ children }: { children: ReactNode }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs tabular-nums"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        borderColor: PAPER_THEME.frameInnerGold,
        color: PAPER_THEME.inkMuted,
      }}
    >
      {children}
    </span>
  )
}

function PlayerChip({
  player,
  index,
  marked,
  highlight,
}: {
  player: UcPublicPlayer
  index?: number
  marked?: boolean
  highlight?: boolean
}) {
  const teamColor = player.teamId ? TEAM_META[player.teamId].color : null
  return (
    <li
      className={`flex min-w-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-sm ${
        player.alive ? '' : 'opacity-50'
      }`}
      style={{
        backgroundColor: highlight ? '#FAF3E6' : PAPER_THEME.pageBackground,
        borderColor: highlight ? '#B7791F' : PAPER_THEME.frameInnerGold,
      }}
    >
      {index !== undefined && (
        <span className="w-5 shrink-0 text-xs tabular-nums" style={{ color: PAPER_THEME.inkMuted }}>
          {index}.
        </span>
      )}
      {teamColor && (
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: teamColor }}
        />
      )}
      <span className={`min-w-0 flex-1 truncate ${player.alive ? '' : 'line-through'}`}>
        {player.name}
      </span>
      {player.role && (
        <span
          className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] text-white"
          style={{ backgroundColor: ROLE_COLOR[player.role] }}
        >
          {ROLE_LABEL[player.role]}
        </span>
      )}
      {marked && (
        <Check
          className="h-4 w-4 shrink-0"
          style={{ color: '#2F855A' }}
          aria-label="已完成"
        />
      )}
    </li>
  )
}

function ResultBanner({ state }: { state: UndercoverProjectorState }) {
  const result = state.lastResult
  if (!result) return null
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? '？'
  let text: string
  if (result.type === 'eliminated') {
    const role = state.players.find((p) => p.id === result.playerId)?.role
    text = `${nameOf(result.playerId)} ${result.manual ? '被主持人淘汰' : '被投票淘汰'}${
      role ? `（${ROLE_LABEL[role]}）` : ''
    }`
  } else if (result.type === 'pk') {
    text = `平票！${result.candidateIds.map(nameOf).join('、')} 進入 PK 加賽`
  } else {
    text = '平票未分勝負，本輪無人淘汰'
  }
  const tallyEntries = Object.entries(result.tally).sort((a, b) => b[1] - a[1])
  return (
    <div
      role="status"
      className="flex shrink-0 flex-col gap-1 rounded-2xl border-2 px-3 py-2 text-center"
      style={{ backgroundColor: '#FAF3E6', borderColor: '#B7791F', color: '#8C5B12' }}
    >
      <span className="text-sm tracking-wider">{text}</span>
      {tallyEntries.length > 0 && (
        <span className="text-xs tabular-nums opacity-80">
          {tallyEntries.map(([id, n]) => `${nameOf(id)} ${n} 票`).join(' · ')}
        </span>
      )}
    </div>
  )
}

export function UndercoverStage({
  state,
  variant = 'host',
  lobbySubtitle,
}: UndercoverStageProps) {
  const isProjector = variant === 'projector'
  const byId = new Map(state.players.map((p) => [p.id, p]))
  const alive = state.players.filter((p) => p.alive)
  const out = state.players.filter((p) => !p.alive)

  if (state.phase === 'lobby') {
    return (
      <StageFrame variant={variant} role="region" ariaLabel="誰是臥底舞台">
        <ReadyCover
          title="誰是臥底"
          subtitle={isProjector ? '等待主持人發詞' : (lobbySubtitle ?? '準備好了嗎？')}
          size={variant}
        />
      </StageFrame>
    )
  }

  return (
    <StageFrame variant={variant} role="region" ariaLabel="誰是臥底舞台">
      <div className="flex h-full w-full flex-col gap-2.5 overflow-y-auto p-3 sm:p-4">
        {state.phase === 'dealing' && (
          <>
            <div className="flex shrink-0 flex-col items-center gap-1 py-2 text-center">
              <span className="text-xl tracking-[0.2em] sm:text-2xl">請查看手機上的詞語</span>
              <Pill>
                已確認 {state.ackedIds.length} / {state.players.length} 人
              </Pill>
            </div>
            <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {state.players.map((p) => (
                <PlayerChip key={p.id} player={p} marked={state.ackedIds.includes(p.id)} />
              ))}
            </ul>
          </>
        )}

        {state.phase === 'describing' && (
          <>
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-base tracking-wider">
                <Mic className="h-4 w-4" aria-hidden="true" />
                {state.pkCandidateIds ? '平票 PK 加賽 · 描述' : `第 ${state.round} 輪 · 輪流描述`}
              </span>
              <Pill>存活 {alive.length} 人</Pill>
            </div>
            <ResultBanner state={state} />
            <ol aria-label="發言順序" className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {state.speakingOrder
                .map((id) => byId.get(id))
                .filter((p): p is UcPublicPlayer => Boolean(p?.alive))
                .map((p, i) => (
                  <PlayerChip key={p.id} player={p} index={i + 1} />
                ))}
            </ol>
          </>
        )}

        {state.phase === 'voting' && (
          <>
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-base tracking-wider">
                <Vote className="h-4 w-4" aria-hidden="true" />
                {state.pkCandidateIds ? 'PK 投票中' : `第 ${state.round} 輪 · 投票中`}
              </span>
              <Pill>
                已投票 {state.votedIds.length} / {alive.length}
              </Pill>
            </div>
            {state.pkCandidateIds && (
              <p className="shrink-0 text-center text-xs" style={{ color: PAPER_THEME.inkMuted }}>
                只能投給：
                {state.pkCandidateIds.map((id) => byId.get(id)?.name).join('、')}
              </p>
            )}
            <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {alive.map((p) => (
                <PlayerChip
                  key={p.id}
                  player={p}
                  marked={state.votedIds.includes(p.id)}
                  highlight={state.pkCandidateIds?.includes(p.id)}
                />
              ))}
            </ul>
          </>
        )}

        {state.phase === 'whiteboard_guess' && (
          <div className="my-auto flex flex-col items-center gap-3 text-center">
            <ResultBanner state={state} />
            <span className="text-lg tracking-widest">
              白板 {byId.get(state.whiteboardGuesserId ?? '')?.name} 的遺言猜詞
            </span>
            <span
              className="min-w-[8rem] rounded-2xl border-2 px-5 py-3 text-3xl tracking-[0.2em]"
              style={{ borderColor: PAPER_THEME.frameOuter, backgroundColor: PAPER_THEME.pageBackground }}
            >
              {state.whiteboardGuess ?? '思考中…'}
            </span>
          </div>
        )}

        {state.phase === 'finished' && (
          <>
            <div
              className="flex shrink-0 flex-col items-center gap-1.5 rounded-2xl border-2 px-4 py-3 text-center"
              style={{ backgroundColor: '#FAF3E6', borderColor: '#B7791F' }}
            >
              <span className="inline-flex items-center gap-1.5 text-lg tracking-widest text-[#8C5B12]">
                <Trophy className="h-5 w-5" aria-hidden="true" />
                {state.winner ? WINNER_LABEL[state.winner] : '主持人提前揭曉'}
              </span>
              {state.reveal && (
                <span className="text-base tracking-wider">
                  平民詞「<b>{state.reveal.civilian}</b>」· 臥底詞「<b>{state.reveal.undercover}</b>」
                </span>
              )}
              {state.whiteboardGuess && (
                <span className="text-xs" style={{ color: PAPER_THEME.inkMuted }}>
                  白板猜：{state.whiteboardGuess}
                </span>
              )}
            </div>
            <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {state.players.map((p) => (
                <PlayerChip key={p.id} player={p} />
              ))}
            </ul>
          </>
        )}

        {out.length > 0 && state.phase !== 'finished' && state.phase !== 'dealing' && (
          <div className="mt-auto flex shrink-0 flex-wrap items-center gap-1.5 border-t border-black/10 pt-2 text-xs">
            <span style={{ color: PAPER_THEME.inkMuted }}>已淘汰：</span>
            {out.map((p) => (
              <span key={p.id} className="line-through opacity-70">
                {p.name}
                {p.role ? `（${ROLE_LABEL[p.role]}）` : ''}
              </span>
            ))}
          </div>
        )}
      </div>
    </StageFrame>
  )
}
