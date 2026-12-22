import { Maximize2, Minimize2 } from 'lucide-react'
import { ActionButton } from './ActionButton'
import { PAPER_THEME } from './theme'

export interface FullscreenButtonProps {
  isFullscreen: boolean
  onToggle: () => void
  variant?: 'floating' | 'inline'
  className?: string
}

export function FullscreenButton({
  isFullscreen,
  onToggle,
  variant = 'floating',
  className = '',
}: FullscreenButtonProps) {
  const Icon = isFullscreen ? Minimize2 : Maximize2
  const shared = {
    onClick: onToggle,
    'aria-label': isFullscreen ? '結束全螢幕' : '進入全螢幕',
    title: '切換全螢幕（快捷鍵 F）',
  }
  const content = (
    <>
      <Icon className={variant === 'inline' ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
      <span>{isFullscreen ? '結束全螢幕' : '全螢幕'}</span>
    </>
  )

  if (variant === 'inline') {
    return (
      <ActionButton size="sm" className={className} {...shared}>
        {content}
      </ActionButton>
    )
  }

  return (
    <button
      type="button"
      data-floating-fullscreen="true"
      className={`fixed top-4 right-4 z-30 inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-2 text-xs tracking-wider opacity-50 shadow-sm transition hover:opacity-100 focus-visible:opacity-100 ${className}`.trim()}
      style={{
        backgroundColor: PAPER_THEME.canvasBackground,
        borderColor: PAPER_THEME.frameInnerGold,
        color: PAPER_THEME.inkDefault,
      }}
      {...shared}
    >
      {content}
    </button>
  )
}
