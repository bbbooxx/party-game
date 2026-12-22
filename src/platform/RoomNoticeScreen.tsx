import { goHome } from './goHome'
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
        <button
          type="button"
          onClick={goHome}
          className="inline-flex cursor-pointer items-center justify-center rounded-xl px-5 py-2.5 text-sm tracking-widest transition hover:opacity-90"
          style={{
            backgroundColor: PAPER_THEME.frameOuter,
            color: PAPER_THEME.canvasBackground,
          }}
        >
          回到首頁
        </button>
      </div>
    </div>
  )
}
