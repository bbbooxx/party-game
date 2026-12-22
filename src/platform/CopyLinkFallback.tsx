import { PAPER_THEME } from './theme'

/** Shown when the clipboard is unavailable: a preselected URL to copy by hand. */
export function CopyLinkFallback({ url, label }: { url: string; label: string }) {
  return (
    <div className="flex w-full flex-col gap-1.5">
      <p role="alert" className="text-xs leading-relaxed" style={{ color: PAPER_THEME.inkMuted }}>
        瀏覽器不允許自動複製，請手動複製下方網址。
      </p>
      <input
        type="text"
        readOnly
        autoFocus
        aria-label={label}
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        className="w-full rounded-lg border bg-white px-2.5 py-1.5 font-mono text-xs"
        style={{ borderColor: PAPER_THEME.frameInnerGold, color: PAPER_THEME.inkDefault }}
      />
    </div>
  )
}
