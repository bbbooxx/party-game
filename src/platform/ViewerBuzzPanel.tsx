import { Check, Hand, Lock } from 'lucide-react'
import { PAPER_THEME } from './theme'

export interface ViewerBuzzPanelProps {
  enabled: boolean
  open: boolean
  /** `raised` only once the host confirmed it */
  hand: 'down' | 'raising' | 'raised'
  hasJoined: boolean
  onRaiseHand: () => void
}

/**
 * Shared viewer bottom buzz button bar.
 * Completely unmounted when buzz is disabled so pure tablet displays stay clean.
 */
export function ViewerBuzzPanel({
  enabled,
  open,
  hand,
  hasJoined,
  onRaiseHand,
}: ViewerBuzzPanelProps) {
  if (!enabled) return null

  const canPress = open && hand === 'down' && hasJoined

  return (
    <div
      role="region"
      aria-label="舉手搶答控制列"
      className="w-full shrink-0 border-t px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.08)]"
      style={{
        backgroundColor: PAPER_THEME.canvasBackground,
        borderColor: PAPER_THEME.frameInnerGold,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <div className="mx-auto flex w-full max-w-md flex-col gap-2">
        <button
          type="button"
          disabled={!canPress}
          onClick={onRaiseHand}
          className="flex min-h-13 w-full touch-manipulation cursor-pointer items-center justify-center gap-2 rounded-2xl text-lg font-medium tracking-[0.2em] shadow-md transition active:scale-[0.98] disabled:cursor-default disabled:opacity-70 landscape:min-h-11 landscape:text-base"
          style={{
            backgroundColor: hand === 'raised'
              ? '#2F855A'
              : open && hasJoined
                ? PAPER_THEME.frameOuter
                : PAPER_THEME.inkMuted,
            color: PAPER_THEME.canvasBackground,
          }}
        >
          {hand === 'raised' ? (
            <>
              <Check className="h-5 w-5" aria-hidden="true" />
              已舉手
            </>
          ) : hand === 'raising' ? (
            <>
              <Hand className="h-5 w-5" aria-hidden="true" />
              舉手中…
            </>
          ) : !hasJoined ? (
            <>
              <Hand className="h-5 w-5" aria-hidden="true" />
              請先加入房間
            </>
          ) : open ? (
            <>
              <Hand className="h-5 w-5" aria-hidden="true" />
              舉手搶答
            </>
          ) : (
            <>
              <Lock className="h-5 w-5" aria-hidden="true" />
              等待主持人開放…
            </>
          )}
        </button>
      </div>
    </div>
  )
}
