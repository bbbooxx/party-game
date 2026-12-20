import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { FullscreenButton } from './FullscreenButton'
import { buildRoomProjectorUrl } from './roomSync'
import { PAPER_THEME } from './theme'
import { useFullscreen } from './useFullscreen'

export interface QrDisplayWindowProps {
  roomId: string
}

/**
 * Pure standalone QR display window (?mode=qr&room=XXXXXX) that the host
 * can drag onto a projector or TV so everyone can scan and join at once.
 */
export function QrDisplayWindow({ roomId }: QrDisplayWindowProps) {
  const [qrDataUrl, setQrDataUrl] = useState('')
  const { isFullscreen, toggleFullscreen } = useFullscreen(true)
  const shareUrl = buildRoomProjectorUrl(roomId)

  useEffect(() => {
    let cancelled = false
    QRCode.toDataURL(shareUrl, {
      width: 512,
      margin: 2,
      color: {
        dark: PAPER_THEME.frameOuter,
        light: PAPER_THEME.canvasBackground,
      },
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
  }, [shareUrl])

  return (
    <div
      role="region"
      aria-label="QR Code 投影視窗"
      className="relative flex min-h-screen w-full flex-col items-center justify-center p-6 sm:p-10"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <div
        className="flex w-full max-w-lg flex-col items-center gap-6 rounded-3xl border-[10px] p-8 text-center shadow-xl sm:p-10"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameOuter,
          boxShadow: `inset 0 0 0 3px ${PAPER_THEME.frameInnerGold}`,
        }}
      >
        <div className="flex flex-col items-center gap-2">
          <h1 className="text-3xl tracking-[0.25em] sm:text-4xl">掃描加入</h1>
          <p className="text-sm tracking-widest sm:text-base" style={{ color: PAPER_THEME.inkMuted }}>
            房號：<strong className="tracking-[0.25em] tabular-nums" style={{ color: PAPER_THEME.inkDefault }}>{roomId}</strong>
          </p>
        </div>

        <div
          className="flex aspect-square w-full max-w-[min(68vw,360px)] items-center justify-center rounded-2xl border-2 p-3"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
          }}
        >
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`房間 ${roomId} 投影 QR Code`}
              className="h-full w-full rounded-lg"
            />
          ) : (
            <span className="text-sm" style={{ color: PAPER_THEME.inkMuted }}>
              產生 QR Code 中…
            </span>
          )}
        </div>
      </div>

      <FullscreenButton
        isFullscreen={isFullscreen}
        onToggle={() => void toggleFullscreen()}
        variant="floating"
      />
    </div>
  )
}
