import { ExternalLink, Monitor, MonitorOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { FullscreenButton } from './FullscreenButton'
import { PAPER_THEME } from './theme'

interface StatusVisual {
  label: string
  dotColor: string
  bgColor: string
  textColor: string
  borderColor: string
  pulse: boolean
}

function getStatusVisual(
  projectedMode: 'standby' | 'playing' | undefined,
  isDraftSynced: boolean,
  customLabel?: string,
): StatusVisual {
  if (projectedMode === 'playing' && isDraftSynced) {
    return {
      label: customLabel ?? '投影中・已同步',
      dotColor: '#16A34A',
      bgColor: '#F0FDF4',
      textColor: '#166534',
      borderColor: '#BBF7D0',
      pulse: true,
    }
  }
  if (projectedMode === 'playing' && !isDraftSynced) {
    return {
      label: customLabel ?? '草稿未推送',
      dotColor: '#D97706',
      bgColor: '#FFFBEB',
      textColor: '#92400E',
      borderColor: '#FDE68A',
      pulse: false,
    }
  }
  return {
    label: customLabel ?? '待機中',
    dotColor: '#9CA3AF',
    bgColor: PAPER_THEME.pageBackground,
    textColor: PAPER_THEME.inkMuted,
    borderColor: PAPER_THEME.frameInnerGold,
    pulse: false,
  }
}

export interface ProjectorControlCardProps {
  statusLabel?: string
  projectedMode?: 'standby' | 'playing'
  isDraftSynced?: boolean
  isFullscreen: boolean
  onToggleFullscreen: () => void
  onOpenProjector: () => void
  onPushToProjector?: () => void
  onSetStandby: () => void
  popupBlocked: boolean
  children?: ReactNode
}

/**
 * Shared dual-window projector control card used by all Host Console games.
 * Shows a color-coded status indicator pill and disables 回到待機 while already in standby.
 */
export function ProjectorControlCard({
  statusLabel,
  projectedMode,
  isDraftSynced = false,
  isFullscreen,
  onToggleFullscreen,
  onOpenProjector,
  onPushToProjector,
  onSetStandby,
  popupBlocked,
  children,
}: ProjectorControlCardProps) {
  const visual = getStatusVisual(projectedMode, isDraftSynced, statusLabel)
  const isStandby = projectedMode === 'standby'
  const isSynced = projectedMode === 'playing' && isDraftSynced

  return (
    <section
      aria-label="裝置投影控制"
      className="flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm"
      style={{
        backgroundColor: PAPER_THEME.canvasBackground,
        borderColor: PAPER_THEME.frameInnerGold,
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="text-xs tracking-wider"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            裝置投影
          </span>
          <span
            data-testid="projector-status-badge"
            data-status={
              isStandby
                ? 'standby'
                : isDraftSynced
                  ? 'synced'
                  : 'unsynced'
            }
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs tracking-wider"
            style={{
              backgroundColor: visual.bgColor,
              borderColor: visual.borderColor,
              color: visual.textColor,
            }}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${visual.pulse ? 'animate-pulse' : ''}`}
              style={{ backgroundColor: visual.dotColor }}
            />
            {visual.label}
          </span>
        </div>
        <FullscreenButton
          isFullscreen={isFullscreen}
          onToggle={onToggleFullscreen}
          variant="inline"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onOpenProjector}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
          style={{
            backgroundColor: PAPER_THEME.pageBackground,
            borderColor: PAPER_THEME.frameInnerGold,
            color: PAPER_THEME.inkDefault,
          }}
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          <span>開啟投影視窗</span>
        </button>

        {onPushToProjector && (
          <button
            type="button"
            disabled={isSynced}
            onClick={onPushToProjector}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            style={{
              backgroundColor: PAPER_THEME.frameOuter,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.canvasBackground,
            }}
          >
            <Monitor className="h-4 w-4" aria-hidden="true" />
            <span>推送目前草稿</span>
          </button>
        )}

        <button
          type="button"
          disabled={isStandby}
          onClick={onSetStandby}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          style={{
            backgroundColor: PAPER_THEME.pageBackground,
            borderColor: PAPER_THEME.frameInnerGold,
            color: PAPER_THEME.inkDefault,
          }}
        >
          <MonitorOff className="h-4 w-4" aria-hidden="true" />
          <span>回到待機</span>
        </button>
      </div>

      {popupBlocked && (
        <p
          role="alert"
          className="rounded-xl border px-3 py-2 text-xs tracking-wider"
          style={{
            backgroundColor: '#FFF5F0',
            borderColor: '#C87556',
            color: '#8C3E26',
          }}
        >
          瀏覽器阻擋了彈出視窗，請允許此網站開啟新視窗後再試一次。
        </p>
      )}

      {children}
    </section>
  )
}
