import { ExternalLink } from 'lucide-react'
import type { ReactNode } from 'react'
import { FullscreenButton } from './FullscreenButton'
import { SwitchTrack } from './SwitchTrack'
import { PAPER_THEME } from './theme'

export interface ProjectorControlCardProps {
  /** Whether the audience projector mirrors the host in real time (ON) or shows standby (OFF) */
  isProjecting: boolean
  onToggleProjecting: () => void
  /** Optional custom status text inside the indicator pill (e.g. live vote count) */
  statusLabel?: string
  isFullscreen: boolean
  onToggleFullscreen: () => void
  onOpenProjector: () => void
  popupBlocked: boolean
  children?: ReactNode
}

/**
 * Shared device projection control card used across all 7 games (ADR 0003).
 * Provides a single 同步投影 switch: ON mirrors host live; OFF keeps viewers on standby.
 */
export function ProjectorControlCard({
  isProjecting,
  onToggleProjecting,
  statusLabel,
  isFullscreen,
  onToggleFullscreen,
  onOpenProjector,
  popupBlocked,
  children,
}: ProjectorControlCardProps) {
  const pillLabel = statusLabel ?? (isProjecting ? '投影中' : '待機中')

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
            data-status={isProjecting ? 'projecting' : 'standby'}
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs tracking-wider whitespace-nowrap"
            style={{
              backgroundColor: isProjecting
                ? '#F0FDF4'
                : PAPER_THEME.pageBackground,
              borderColor: isProjecting
                ? '#BBF7D0'
                : PAPER_THEME.frameInnerGold,
              color: isProjecting ? '#166534' : PAPER_THEME.inkMuted,
            }}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${isProjecting ? 'animate-pulse' : ''}`}
              style={{
                backgroundColor: isProjecting ? '#16A34A' : '#9CA3AF',
              }}
            />
            {pillLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenProjector}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>開啟投影視窗</span>
          </button>
          <FullscreenButton
            isFullscreen={isFullscreen}
            onToggle={onToggleFullscreen}
            variant="inline"
          />
        </div>
      </div>

      <label
        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm tracking-wider whitespace-nowrap transition hover:opacity-90"
        style={{
          backgroundColor: PAPER_THEME.pageBackground,
          borderColor: PAPER_THEME.frameInnerGold,
          color: PAPER_THEME.inkDefault,
        }}
      >
        <span>
          同步投影
          <span
            className="ml-2 text-xs"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            {isProjecting ? '與主持人即時一致' : '觀眾端待機中'}
          </span>
        </span>
        <input
          type="checkbox"
          aria-label="同步投影"
          checked={isProjecting}
          onChange={onToggleProjecting}
          className="peer sr-only"
        />
        <SwitchTrack checked={isProjecting} />
      </label>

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
