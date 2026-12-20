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
 */
export function ViewerBuzzPanel({
  enabled,
  open,
  buzzed,
  onBuzz,
}: ViewerBuzzPanelProps) {
  const [nickname, setNickname] = useState<string>(loadSavedNickname)

  if (!enabled) return null

  const canPress = open && !buzzed

  const handleBuzzClick = () => {
    if (!canPress) return
    const trimmed = nickname.trim()
    saveNickname(trimmed)
    onBuzz(trimmed || '匿名玩家')
  }

  return (
    <div
      role="region"
      aria-label="舉手搶答控制列"
      className="fixed inset-x-0 bottom-0 z-40 border-t px-4 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(0,0,0,0.08)]"
      style={{
        backgroundColor: PAPER_THEME.canvasBackground,
        borderColor: PAPER_THEME.frameInnerGold,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <div className="mx-auto flex w-full max-w-md flex-col gap-2.5">
        <input
          type="text"
          aria-label="你的暱稱"
          maxLength={16}
          value={nickname}
          onChange={(e) => {
            setNickname(e.target.value)
            saveNickname(e.target.value)
          }}
          placeholder="輸入暱稱（選填，預設匿名玩家）"
          className="w-full rounded-xl border px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#2F3B52]"
          style={{
            backgroundColor: PAPER_THEME.pageBackground,
            borderColor: PAPER_THEME.frameInnerGold,
            color: PAPER_THEME.inkDefault,
          }}
        />
        <button
          type="button"
          disabled={!canPress}
          onClick={handleBuzzClick}
          className="flex min-h-14 w-full touch-manipulation cursor-pointer items-center justify-center gap-2 rounded-2xl text-lg font-medium tracking-[0.2em] shadow-md transition active:scale-[0.98] disabled:cursor-default disabled:opacity-70"
          style={{
            backgroundColor: buzzed
              ? '#2F855A'
              : open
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
