import { goHome } from './goHome'
import { ActionButton } from './ActionButton'
import { PAPER_THEME } from './theme'

/** Full-page end state for viewers and screens: room closed, or link to a room that is gone. */
export function RoomNoticeScreen({
  label,
  title,
  message,
}: {
  label: string
  title: string
  message: string
}) {
  return (
    <div
      role="region"
      aria-label={label}
      className="flex h-dvh w-full flex-col items-center justify-center overflow-hidden overscroll-none p-6 text-center"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <div
        className="flex w-full max-w-sm flex-col items-center gap-5 rounded-3xl border-[8px] p-8 shadow-lg"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameOuter,
          boxShadow: `inset 0 0 0 2px ${PAPER_THEME.frameInnerGold}`,
        }}
      >
        <h1 className="text-2xl tracking-[0.2em]">{title}</h1>
        <p className="text-sm leading-relaxed" style={{ color: PAPER_THEME.inkMuted }}>
          {message}
        </p>
        <ActionButton
          variant="primary"
          onClick={goHome}
        >
          回到首頁
        </ActionButton>
      </div>
    </div>
  )
}
