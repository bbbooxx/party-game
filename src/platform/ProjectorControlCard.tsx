import { ExternalLink, Monitor, MonitorOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { FullscreenButton } from './FullscreenButton'
import { PAPER_THEME } from './theme'

export interface ProjectorControlCardProps {
  statusLabel?: string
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
 * Standardizes card padding, button sizing, fullscreen placement, and popup-blocked alerts.
 */
export function ProjectorControlCard({
  statusLabel = '雙視窗投影',
  isFullscreen,
  onToggleFullscreen,
  onOpenProjector,
  onPushToProjector,
  onSetStandby,
  popupBlocked,
  children,
}: ProjectorControlCardProps) {
  return (
    <section
      aria-label="雙視窗投影控制"
      className="flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm"
      style={{
        backgroundColor: PAPER_THEME.canvasBackground,
        borderColor: PAPER_THEME.frameInnerGold,
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className="text-xs tracking-wider"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          {statusLabel}
        </span>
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
            onClick={onPushToProjector}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
            style={{
              backgroundColor: PAPER_THEME.frameOuter,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.canvasBackground,
            }}
          >
            <Monitor className="h-4 w-4" aria-hidden="true" />
            <span>推送題目</span>
          </button>
        )}

        <button
          type="button"
          onClick={onSetStandby}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm tracking-wider whitespace-nowrap shadow-sm transition hover:opacity-90 active:scale-95"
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
