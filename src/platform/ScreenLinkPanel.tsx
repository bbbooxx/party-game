import { Check, ChevronDown, ChevronUp, Copy, Tv } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { buildRoomScreenUrl } from './roomSync'
import { PAPER_THEME } from './theme'

export interface ScreenLinkPanelProps {
  roomId: string
  /** Start collapsed so the audience-facing modal never shows two QR codes at once. */
  collapsible?: boolean
}

/**
 * 大螢幕專用連結：tablets / TVs that cannot be extended from the host computer open the
 * pure `view=screen` projector (ADR 0005) — no identity gate, never joins the roster,
 * never counted as a viewer, so it is excluded from scoring, teams and games.
 */
export function ScreenLinkPanel({ roomId, collapsible = false }: ScreenLinkPanelProps) {
  const [expanded, setExpanded] = useState(!collapsible)
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const screenUrl = buildRoomScreenUrl(roomId)

  useEffect(() => {
    if (!expanded) return
    let cancelled = false
    QRCode.toDataURL(screenUrl, {
      width: 200,
      margin: 1,
      color: { dark: PAPER_THEME.inkDefault, light: PAPER_THEME.canvasBackground },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url)
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('')
      })
    return () => {
      cancelled = true
    }
  }, [expanded, screenUrl])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(screenUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard may be unavailable in insecure contexts
    }
  }

  const title = (
    <span className="inline-flex items-center gap-1.5">
      <Tv className="h-4 w-4 shrink-0" aria-hidden="true" />
      大螢幕專用連結
    </span>
  )

  return (
    <div
      role="region"
      aria-label="大螢幕專用連結"
      className="flex w-full flex-col gap-2.5 rounded-xl border border-dashed p-3 text-sm"
      style={{ backgroundColor: PAPER_THEME.pageBackground, borderColor: PAPER_THEME.frameInnerGold }}
    >
      {collapsible ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full cursor-pointer items-center justify-between tracking-wider"
        >
          {title}
          {expanded ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      ) : (
        <span className="tracking-wider">{title}</span>
      )}

      {expanded && (
        <div className="flex items-center gap-3">
          <div
            className="flex aspect-square w-24 shrink-0 items-center justify-center rounded-lg border bg-white p-1"
            style={{ borderColor: PAPER_THEME.frameInnerGold }}
          >
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`房間 ${roomId} 大螢幕專用 QR Code`}
                className="h-full w-full"
              />
            ) : (
              <span className="text-[10px]" style={{ color: PAPER_THEME.inkMuted }}>
                產生中…
              </span>
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="text-xs leading-relaxed" style={{ color: PAPER_THEME.inkMuted }}>
              給平板、電視等純投影裝置使用：不需選名字、不加入名單，不列入人數、計分與分組。請勿給觀眾掃描。
            </p>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 self-start rounded-xl border px-3 py-1.5 text-xs tracking-wider whitespace-nowrap transition hover:opacity-90"
              style={{ backgroundColor: PAPER_THEME.canvasBackground, borderColor: PAPER_THEME.frameInnerGold }}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  已複製
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  複製大螢幕連結
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
