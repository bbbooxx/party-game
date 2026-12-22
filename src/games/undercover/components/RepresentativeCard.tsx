import { Dices, UserPlus, X } from 'lucide-react'
import { useState } from 'react'
import { ActionButton } from '../../../platform/ActionButton'
import { ModeToggleBar } from '../../../platform/ModeToggleBar'
import { TEAM_META } from '../../../platform/roomRoster'
import { PAPER_THEME } from '../../../platform/theme'
import type { RepGroup } from '../representatives'
import { PlayerChip } from './PlayerChip'

export interface RepresentativeCardProps {
  groups: readonly RepGroup[]
  signupIds: readonly string[]
  hasLineup: boolean
  count: number
  countOptions: readonly number[]
  /** What 重抽 would use; differs from `count` once more teams have joined */
  redrawCount: number
  canDraw: boolean
  canRefill: boolean
  isDrawShown: boolean
  onCountChange: (count: number) => void
  onDraw: () => void
  onRefill: () => void
  onCloseDraw: () => void
  onAdd: (memberId: string) => void
  onRemove: (memberId: string) => void
}

/** 出場代表: draw, then fix up by hand, before the words are dealt. */
export function RepresentativeCard({
  groups,
  signupIds,
  hasLineup,
  count,
  countOptions,
  redrawCount,
  canDraw,
  canRefill,
  isDrawShown,
  onCountChange,
  onDraw,
  onRefill,
  onCloseDraw,
  onAdd,
  onRemove,
}: RepresentativeCardProps) {
  const [isPicking, setIsPicking] = useState(false)

  return (
    <section
      aria-label="出場代表"
      className="flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm"
      style={{
        backgroundColor: PAPER_THEME.canvasBackground,
        borderColor: PAPER_THEME.frameInnerGold,
      }}
    >
      <ModeToggleBar
        label={groups[0]?.teamId ? '出場代表・每組人數' : '出場代表・人數'}
        value={count}
        options={countOptions.map((value) => ({ value, label: `${value}` }))}
        onChange={onCountChange}
      />

      {groups.map((group) => {
        const meta = group.teamId ? TEAM_META[group.teamId] : null
        const missing = count - group.picked.length
        const bench = group.pool.filter((m) => !group.picked.includes(m))
        return (
          <div key={group.teamId ?? 'all'} className="flex flex-col gap-1.5">
            <span className="text-xs tracking-wider" style={{ color: meta?.color ?? PAPER_THEME.inkMuted }}>
              {meta ? `${meta.label}：` : ''}
              報名 {group.pool.filter((m) => signupIds.includes(m.id)).length} / {group.pool.length} 人
              {hasLineup && missing > 0 ? `，還缺 ${missing} 人` : ''}
            </span>
            {group.picked.length > 0 && (
              <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {group.picked.map((m) => (
                  <PlayerChip
                    key={m.id}
                    player={{ id: m.id, name: m.name, teamId: m.teamId, alive: true, role: null }}
                    onRemove={() => onRemove(m.id)}
                  />
                ))}
              </ul>
            )}
            {isPicking && bench.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {bench.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-label={`指定 ${m.name} 上場`}
                    disabled={missing <= 0}
                    onClick={() => onAdd(m.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-dashed px-2 py-1 text-xs whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40"
                    style={{ borderColor: PAPER_THEME.frameInnerGold }}
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    {m.name}
                    {signupIds.includes(m.id) ? '（已報名）' : ''}
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      })}

      {hasLineup && redrawCount !== count && (
        <p className="text-xs" style={{ color: PAPER_THEME.danger }}>
          參加的組數變了，重抽會改成每組 {redrawCount} 人
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <ActionButton
          size="sm"
          variant={hasLineup ? 'secondary' : 'primary'}
          disabled={!canDraw}
          onClick={onDraw}
        >
          <Dices className="h-4 w-4" aria-hidden="true" />
          {hasLineup ? '重抽' : '抽出代表'}
        </ActionButton>
        {hasLineup && (
          <ActionButton size="sm" disabled={!canRefill} onClick={onRefill}>
            <Dices className="h-4 w-4" aria-hidden="true" />
            補抽
          </ActionButton>
        )}
        <ActionButton
          size="sm"
          aria-expanded={isPicking}
          onClick={() => setIsPicking((prev) => !prev)}
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          指定上場
        </ActionButton>
        {isDrawShown && (
          <ActionButton size="sm" variant="danger-outline" onClick={onCloseDraw}>
            <X className="h-4 w-4" aria-hidden="true" />
            結束抽人
          </ActionButton>
        )}
      </div>
    </section>
  )
}
