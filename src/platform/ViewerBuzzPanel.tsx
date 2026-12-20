import { Check, Hand, Lock } from 'lucide-react'
import { useState } from 'react'
import { loadSavedNickname, saveNickname } from './roomSync'
import { PAPER_THEME } from './theme'

export interface ViewerBuzzPanelProps {
  enabled: boolean
  open: boolean
  buzzed: boolean
  onBuzz: (name: string) => void
}

/**
 * Large thumb-friendly buzz bar rendered on viewer phones ONLY when the host
 * enables 開放舉手搶答. Completely unmounted otherwise so tablets stay 100% pure.
 * Participates in normal flex-col layout (shrink-0) so the viewport never scrolls.
 */
export function ViewerBuzzPanel({
  enabled,
  open,
  buzzed,
  onBuzz,
}: ViewerBuzzPanelProps) {
  const [nickname, setNickname] = useState<string>(loadSavedNickname)

  if (!enabled) return null

  const trimmedName = nickname.trim()
  const hasName = trimmedName.length > 0
  const canPress = open && !buzzed && hasName

  const handleBuzzClick = () => {
    if (!canPress) return
    saveNickname(trimmedName)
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
        <div className="flex items-center gap-2">
          <input
            type="text"
            aria-label="你的暱稱"
            required
            maxLength={16}
            value={nickname}
            onChange={(e) => {
              setNickname(e.target.value)
              saveNickname(e.target.value)
            }}
            placeholder="輸入暱稱才能舉手搶答"
            className="min-w-0 flex-1 rounded-xl border px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#2F3B52]"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: hasName ? PAPER_THEME.frameInnerGold : '#C53030',
              color: PAPER_THEME.inkDefault,
            }}
          />
          {!hasName && (
            <span className="shrink-0 text-xs" style={{ color: '#C53030' }}>
              必填
            </span>
          )}
        </div>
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
              請先輸入暱稱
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
