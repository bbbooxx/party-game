import { Maximize2, Minimize2 } from 'lucide-react'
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
  const variantClasses =
    variant === 'floating'
      ? 'fixed right-4 z-30 rounded-full px-3 py-2 text-xs opacity-50 shadow-sm hover:opacity-100 focus-visible:opacity-100'
      : 'rounded-xl px-4 py-2 text-sm shadow-sm hover:opacity-85'

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isFullscreen ? '結束全螢幕' : '進入全螢幕'}
      title="切換全螢幕（快捷鍵 F）"
      className={`inline-flex cursor-pointer items-center gap-1.5 border tracking-wider transition ${variantClasses} ${className}`.trim()}
      style={{
        ...(variant === 'floating'
          ? { top: 'calc(0.75rem + var(--viewer-bar-offset, 0px))' }
          : {}),
        backgroundColor:
          variant === 'floating'
            ? PAPER_THEME.canvasBackground
            : PAPER_THEME.pageBackground,
        borderColor: PAPER_THEME.frameInnerGold,
        color: PAPER_THEME.inkDefault,
      }}
    >
      {isFullscreen ? (
        <Minimize2 className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Maximize2 className="h-4 w-4" aria-hidden="true" />
      )}
      <span>{isFullscreen ? '結束全螢幕' : '全螢幕'}</span>
    </button>
  )
}
