import type { WindowNotice } from './openNamedWindow'
import { PAPER_THEME } from './theme'

/** Explains the last popup attempt: blocked (alert) or already open (status). */
export function WindowNoticeText({ notice }: { notice: WindowNotice | null }) {
  if (!notice) return null
  const blocked = notice.result === 'blocked'
  return (
    <p
      role={blocked ? 'alert' : 'status'}
      className="w-full rounded-xl border px-3 py-2 text-xs tracking-wider"
      style={
        blocked
          ? { backgroundColor: '#FFF5F0', borderColor: '#C87556', color: '#8C3E26' }
          : {
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkMuted,
            }
      }
    >
      {blocked
        ? '瀏覽器阻擋了彈出視窗，請允許此網站開啟新視窗後再試一次。'
        : `${notice.label}已開啟，請切換到該視窗查看。`}
    </p>
  )
}
