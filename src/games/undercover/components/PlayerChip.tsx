import { Check, X } from 'lucide-react'
import { TEAM_META } from '../../../platform/roomRoster'
import { PAPER_THEME } from '../../../platform/theme'
import { ROLE_LABEL } from '../engine'
import type { UcPublicPlayer, UcRole } from '../types'

const ROLE_COLOR: Record<UcRole, string> = {
  civilian: '#2F855A',
  undercover: '#C53030',
  whiteboard: '#5A6475',
}

/** One player on the stage or in the 出場代表 card. */
export function PlayerChip({
  player,
  index,
  marked,
  highlight,
  onRemove,
}: {
  player: UcPublicPlayer
  index?: number
  marked?: boolean
  highlight?: boolean
  onRemove?: () => void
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
      {onRemove && (
        <button
          type="button"
          aria-label={`移除 ${player.name}`}
          onClick={onRemove}
          className="shrink-0 cursor-pointer rounded-md p-0.5 hover:opacity-70"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </li>
  )
}
