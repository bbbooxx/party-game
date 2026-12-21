import { Check, Copy, ExternalLink, Hand, Power, QrCode, Users, X } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { buildRoomProjectorUrl, buildRoomQrWindowUrl, type RoomStatus } from './roomSync'
import { SwitchTrack } from './SwitchTrack'
import { PAPER_THEME } from './theme'

export interface RoomProjectionModalProps {
  open: boolean
  onClose: () => void
  roomId: string | null
  status: RoomStatus
  viewerCount: number
  isConfigured: boolean
  buzzEnabled: boolean
  buzzCount: number
  onOpenRoom: () => void
  onCloseRoom: () => void
  onToggleBuzz: (enabled: boolean) => void
  onClearBuzz: () => void
}

const STATUS_LABELS: Record<RoomStatus, string> = {
  idle: '未連線',
  connecting: '連線中…',
  connected: '已連線',
  error: '連線異常',
}

export function RoomProjectionModal({
  open,
  onClose,
  roomId,
  status,
  viewerCount,
  isConfigured,
  buzzEnabled,
  buzzCount,
  onOpenRoom,
  onCloseRoom,
  onToggleBuzz,
  onClearBuzz,
}: RoomProjectionModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('')
  const [copied, setCopied] = useState(false)
  const [joinCode, setJoinCode] = useState('')

  const shareUrl = roomId ? buildRoomProjectorUrl(roomId) : ''

  useEffect(() => {
    if (!open || !shareUrl) return
    let cancelled = false
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 1,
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
  }, [open, shareUrl])

  const visibleQrDataUrl = open && shareUrl ? qrDataUrl : ''

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  const handleCopy = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard may be unavailable in insecure contexts
    }
  }

  const handleOpenQrWindow = () => {
    if (!roomId) return
    const popup = window.open(
      buildRoomQrWindowUrl(roomId),
      'party-game-qr',
      'popup=yes,width=640,height=720',
    )
    popup?.focus?.()
  }

  const normalizedJoinCode = joinCode
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6)

  const handleJoinRoom = (event: React.FormEvent) => {
    event.preventDefault()
    if (normalizedJoinCode.length < 4) return
    if (typeof window !== 'undefined') {
      window.location.assign(buildRoomProjectorUrl(normalizedJoinCode))
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="裝置互動房間"
        className="w-full max-w-sm rounded-2xl border-2 p-5 shadow-xl"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
          color: PAPER_THEME.inkDefault,
          fontFamily: PAPER_THEME.fontFamily,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-lg tracking-wider">裝置互動</h2>
          </div>
          <button
            type="button"
            aria-label="關閉視窗"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 transition hover:opacity-70"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {!isConfigured && (
          <div
            role="note"
            className="mb-4 rounded-xl border px-3 py-2.5 text-xs leading-relaxed"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkMuted,
            }}
          >
            尚未設定 <code className="font-mono">VITE_SUPABASE_URL</code> 與{' '}
            <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>。填上{' '}
            <code className="font-mono">.env.local</code>（或 Vercel 環境變數）並重啟後即可跨裝置掃碼連線。
          </div>
        )}

        {!roomId ? (
          <div className="flex flex-col items-center gap-4 py-3 text-center">
            <p
              className="text-sm leading-relaxed tracking-wide"
              style={{ color: PAPER_THEME.inkMuted }}
            >
              開房後會產生 6 碼房號與 QR Code，讓現場平板或大家的手機掃碼同步看題目。換人當主持人只要重新開房即可。
            </p>
            <button
              type="button"
              disabled={!isConfigured}
              onClick={onOpenRoom}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium tracking-widest shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
              style={{
                backgroundColor: PAPER_THEME.frameOuter,
                color: PAPER_THEME.canvasBackground,
              }}
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              建立互動房間
            </button>

            <div className="flex w-full items-center gap-2 pt-1">
              <span
                className="h-px flex-1"
                style={{ backgroundColor: PAPER_THEME.frameInnerGold }}
              />
              <span
                className="text-xs tracking-wider"
                style={{ color: PAPER_THEME.inkMuted }}
              >
                或輸入房號加入
              </span>
              <span
                className="h-px flex-1"
                style={{ backgroundColor: PAPER_THEME.frameInnerGold }}
              />
            </div>

            <form
              onSubmit={handleJoinRoom}
              className="flex w-full items-center gap-2"
            >
              <input
                type="text"
                aria-label="輸入房間代碼"
                value={normalizedJoinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="輸入 6 碼房號"
                maxLength={6}
                autoCapitalize="characters"
                className="min-w-0 flex-1 rounded-xl border px-3 py-2.5 text-center font-mono text-sm tracking-[0.25em] uppercase outline-none"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              />
              <button
                type="submit"
                disabled={normalizedJoinCode.length < 4}
                className="shrink-0 cursor-pointer rounded-xl border px-4 py-2.5 text-sm tracking-wider whitespace-nowrap transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                加入房間
              </button>
            </form>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <div className="flex w-full items-center justify-between text-xs tracking-wider">
              <span
                className="rounded-full border px-2.5 py-0.5 tabular-nums"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                }}
              >
                房號：<strong className="tracking-[0.2em]">{roomId}</strong>
              </span>
              <span
                className="inline-flex items-center gap-1.5"
                style={{ color: PAPER_THEME.inkMuted }}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                {viewerCount} 台連線 · {STATUS_LABELS[status]}
              </span>
            </div>

            <div
              className="flex aspect-square w-52 items-center justify-center rounded-2xl border p-2 shadow-inner"
              style={{
                backgroundColor: PAPER_THEME.canvasBackground,
                borderColor: PAPER_THEME.frameInnerGold,
              }}
            >
              {visibleQrDataUrl ? (
                <img
                  src={visibleQrDataUrl}
                  alt={`房間 ${roomId} 投影 QR Code`}
                  className="h-full w-full rounded-lg"
                />
              ) : (
                <span className="text-xs" style={{ color: PAPER_THEME.inkMuted }}>
                  產生 QR Code 中…
                </span>
              )}
            </div>

            <div className="flex w-full flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleOpenQrWindow}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm tracking-wider transition hover:opacity-90"
                style={{
                  backgroundColor: PAPER_THEME.frameOuter,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.canvasBackground,
                }}
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                另開 QR 視窗
              </button>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm tracking-wider transition hover:opacity-90"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                }}
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    已複製
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    複製連結
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onCloseRoom}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm tracking-wider transition hover:opacity-90"
              style={{
                borderColor: '#C53030',
                color: '#C53030',
              }}
            >
              <Power className="h-4 w-4" aria-hidden="true" />
              關閉房間
            </button>

            <div
              className="flex w-full flex-col gap-2 rounded-xl border p-3"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
              }}
            >
              <label className="flex cursor-pointer items-center justify-between gap-2 text-sm tracking-wider">
                <span className="inline-flex items-center gap-1.5">
                  <Hand className="h-4 w-4" aria-hidden="true" />
                  開放舉手搶答
                </span>
                <input
                  type="checkbox"
                  checked={buzzEnabled}
                  onChange={(e) => onToggleBuzz(e.target.checked)}
                  className="peer sr-only"
                />
                <SwitchTrack checked={buzzEnabled} />
              </label>
              <p className="text-xs leading-relaxed" style={{ color: PAPER_THEME.inkMuted }}>
                關閉時（平板純投影）完全隱藏觀眾端按鈕；開啟時手機底部會出現大顆舉手鍵，並依主持人收到順序排序。
              </p>
              {buzzEnabled && (
                <button
                  type="button"
                  disabled={buzzCount === 0}
                  onClick={onClearBuzz}
                  className="mt-1 inline-flex w-full cursor-pointer items-center justify-center rounded-lg border px-3 py-1.5 text-xs tracking-wider transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                  style={{
                    backgroundColor: PAPER_THEME.canvasBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                  }}
                >
                  清空舉手順序（目前 {buzzCount} 人）
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
