import { Check, Hand, Lock } from 'lucide-react'
import { PAPER_THEME } from './theme'

export interface ViewerBuzzPanelProps {
  enabled: boolean
  open: boolean
  buzzed: boolean
  nickname?: string
  onBuzz: (name: string) => void
}

/**
 * Shared viewer bottom buzz button bar.
 * Completely unmounted when buzz is disabled so pure tablet displays stay clean.
 * Nickname always comes from the claimed room identity (no duplicate input field).
 */
export function ViewerBuzzPanel({
  enabled,
  open,
  buzzed,
  nickname = '',
  onBuzz,
}: ViewerBuzzPanelProps) {
  if (!enabled) return null

  const trimmedName = nickname.trim()
  const hasName = trimmedName.length > 0
  const canPress = open && !buzzed && hasName

  const handleBuzzClick = () => {
    if (!canPress) return
    onBuzz(trimmedName)
  }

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
          onClick={handleBuzzClick}
          className="flex min-h-13 w-full touch-manipulation cursor-pointer items-center justify-center gap-2 rounded-2xl text-lg font-medium tracking-[0.2em] shadow-md transition active:scale-[0.98] disabled:cursor-default disabled:opacity-70 landscape:min-h-11 landscape:text-base"
          style={{
            backgroundColor: buzzed
              ? '#2F855A'
              : open && hasName
                ? PAPER_THEME.frameOuter
                : PAPER_THEME.inkMuted,
            color: PAPER_THEME.canvasBackground,
          }}
        >
          {buzzed ? (
            <>
              <Check className="h-5 w-5" aria-hidden="true" />
              已舉手
            </>
          ) : !hasName ? (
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
