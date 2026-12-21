import { Check, Copy, ExternalLink, Tv } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { useWindowNotice } from './openNamedWindow'
import { WindowNoticeText } from './WindowNoticeText'
import { buildRoomScreenUrl } from './roomSync'
import { PAPER_THEME } from './theme'
import { openRoomProjectorWindow } from './useProjectorWindow'

export interface ScreenLinkPanelProps {
  roomId: string
}

const BTN_CLASS =
  'inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs tracking-wider whitespace-nowrap transition hover:opacity-90'

/**
 * 投影裝置：tablets / TVs open the pure `view=screen` projector (ADR 0005) —
 * no identity gate, never joins the roster, not counted as a viewer.
 */
export function ScreenLinkPanel({ roomId }: ScreenLinkPanelProps) {
  const { notice, report } = useWindowNotice()
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const screenUrl = buildRoomScreenUrl(roomId)

  useEffect(() => {
    let cancelled = false
    QRCode.toDataURL(screenUrl, {
      width: 240,
      margin: 1,
      color: { dark: PAPER_THEME.frameOuter, light: PAPER_THEME.canvasBackground },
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
  }, [screenUrl])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(screenUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard may be unavailable in insecure contexts
    }
  }

  return (
    <div
      role="region"
      aria-label="投影裝置"
      className="flex flex-col gap-2.5 rounded-xl border p-3"
      style={{ backgroundColor: PAPER_THEME.pageBackground, borderColor: PAPER_THEME.frameInnerGold }}
    >
      <div className="flex items-center gap-3">
        <div
          className="aspect-square w-24 shrink-0 overflow-hidden rounded-lg border p-1"
          style={{ backgroundColor: PAPER_THEME.canvasBackground, borderColor: PAPER_THEME.frameInnerGold }}
        >
          {qrDataUrl && (
            <img src={qrDataUrl} alt={`房間 ${roomId} 投影 QR Code`} className="h-full w-full" />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-col gap-0.5">
            <span className="inline-flex items-center gap-1.5 text-sm font-medium tracking-wider">
              <Tv className="h-4 w-4 shrink-0" style={{ color: PAPER_THEME.frameOuter }} aria-hidden="true" />
              投影裝置
            </span>
            <span className="text-xs leading-relaxed" style={{ color: PAPER_THEME.inkMuted }}>
              平板、電視掃碼即投影，不列入名單與計分
            </span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => report(openRoomProjectorWindow(roomId), '投影視窗')}
              className={BTN_CLASS}
              style={{ backgroundColor: PAPER_THEME.canvasBackground, borderColor: PAPER_THEME.frameInnerGold }}
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              開啟投影視窗
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className={BTN_CLASS}
              style={{ backgroundColor: PAPER_THEME.canvasBackground, borderColor: PAPER_THEME.frameInnerGold }}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copied ? '已複製' : '複製投影連結'}
            </button>
          </div>
        </div>
      </div>
      <WindowNoticeText notice={notice} />
    </div>
  )
}
