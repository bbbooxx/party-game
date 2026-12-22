import { Check, Copy, ExternalLink, Power, QrCode, Users, X } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import type { RosterConfig, TeamCount } from './roomRoster'
import {
  ROOM_CODE_LENGTH,
  buildRoomProjectorUrl,
  buildRoomQrWindowUrl,
  buildRoomRosterUrl,
  type RoomStatus,
} from './roomSync'
import { CopyLinkFallback } from './CopyLinkFallback'
import { useCopyLink } from './useCopyLink'
import { openNamedWindow, useWindowNotice } from './openNamedWindow'
import { WindowNoticeText } from './WindowNoticeText'
import { SwitchTrack } from './SwitchTrack'
import { PAPER_THEME } from './theme'
import { ActionButton } from './ActionButton'
import { PillGroup } from './ModeToggleBar'
import { openRoomProjectorWindow } from './useProjectorWindow'

const TEAM_COUNT_OPTIONS: readonly TeamCount[] = [2, 3, 4, 5]

export interface RoomProjectionModalProps {
  open: boolean
  onClose: () => void
  roomId: string | null
  status: RoomStatus
  viewerCount: number
  /** Count of currently claimed roster members (used with viewerCount to guard close-room) */
  claimedCount?: number
  isConfigured: boolean
  onOpenRoom: (config: RosterConfig) => void
  onCloseRoom: () => void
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
  claimedCount = 0,
  isConfigured,
  onOpenRoom,
  onCloseRoom,
}: RoomProjectionModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('')
  const [joinCode, setJoinCode] = useState('')
  const [teamsEnabled, setTeamsEnabled] = useState(false)
  const [teamCount, setTeamCount] = useState<TeamCount>(2)
  const [rawNamesText, setRawNamesText] = useState('')
  const [confirmingClose, setConfirmingClose] = useState(false)
  const { notice: windowNotice, report: reportWindow } = useWindowNotice()

  const shareUrl = roomId ? buildRoomProjectorUrl(roomId) : ''
  const { copied, failed: copyFailed, copy, reset: resetCopy } = useCopyLink(shareUrl)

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

  // The dialog stays mounted while closed; don't replay an old copy failure on reopen
  useEffect(() => {
    if (open) return resetCopy
  }, [open, resetCopy])

  if (!open) return null

  const handleOpenQrWindow = () => {
    if (!roomId) return
    reportWindow(
      openNamedWindow(buildRoomQrWindowUrl(roomId), 'party-game-qr', 'popup=yes,width=640,height=720'),
      'QR 視窗',
    )
  }

  const handleOpenRosterWindow = () => {
    if (!roomId) return
    reportWindow(
      openNamedWindow(buildRoomRosterUrl(roomId), 'party-game-roster', 'popup=yes,width=1400,height=860'),
      '主控台',
    )
  }

  const handleOpenProjectorWindow = () => {
    if (!roomId) return
    reportWindow(openRoomProjectorWindow(roomId), '投影視窗')
  }

  const normalizedJoinCode = joinCode
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH)

  const handleJoinRoom = (event: React.FormEvent) => {
    event.preventDefault()
    if (normalizedJoinCode.length < ROOM_CODE_LENGTH) return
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
          <div className="flex flex-col items-center gap-3 py-2 text-center">
            {/* Optional team & preset roster setup */}
            <div
              className="flex w-full flex-col gap-2.5 rounded-xl border p-3 text-left"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
              }}
            >
              <label className="flex cursor-pointer items-center justify-between gap-2 text-sm tracking-wider">
                <span>啟用分組</span>
                <input
                  type="checkbox"
                  aria-label="啟用分組"
                  checked={teamsEnabled}
                  onChange={(e) => setTeamsEnabled(e.target.checked)}
                  className="peer sr-only"
                />
                <SwitchTrack checked={teamsEnabled} />
              </label>

              {teamsEnabled && (
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-xs tracking-wider"
                    style={{ color: PAPER_THEME.inkMuted }}
                  >
                    組數（A～{['A', 'B', 'C', 'D', 'E'][teamCount - 1]}）
                  </span>
                  <PillGroup
                    label="組數"
                    value={teamCount}
                    onChange={setTeamCount}
                    options={TEAM_COUNT_OPTIONS.map((value) => ({ value, label: String(value) }))}
                  />
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="room-preset-names"
                  className="text-xs tracking-wider"
                  style={{ color: PAPER_THEME.inkMuted }}
                >
                  {teamsEnabled
                    ? '預建名單（選填，一行一個，可寫「王小明,a」或「王小明,1」）'
                    : '預建名單（選填，一行一個，不分組只需填姓名）'}
                </label>
                <textarea
                  id="room-preset-names"
                  rows={3}
                  value={rawNamesText}
                  onChange={(e) => setRawNamesText(e.target.value)}
                  placeholder={
                    teamsEnabled ? '王小明,A\n李小華,2\n陳大文' : '王小明\n李小華\n陳大文'
                  }
                  className="w-full resize-none rounded-lg border bg-white px-2.5 py-1.5 text-xs outline-none"
                  style={{
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: PAPER_THEME.inkDefault,
                  }}
                />
              </div>
            </div>

            <ActionButton
              variant="primary"
              className="w-full"
              disabled={!isConfigured}
              onClick={() =>
                onOpenRoom({ teamsEnabled, teamCount, rawNamesText })
              }
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              建立互動房間
            </ActionButton>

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
                aria-label="輸入房號"
                value={normalizedJoinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder={`輸入 ${ROOM_CODE_LENGTH} 碼房號`}
                maxLength={ROOM_CODE_LENGTH}
                autoCapitalize="characters"
                className="min-w-0 flex-1 rounded-xl border px-3 py-2 text-center font-mono text-sm tracking-[0.25em] uppercase outline-none"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              />
              <ActionButton
                type="submit"
                disabled={normalizedJoinCode.length < ROOM_CODE_LENGTH}
              >
                加入房間
              </ActionButton>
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
                {claimedCount} 人加入 · {viewerCount} 台連線 · {STATUS_LABELS[status]}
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
                  alt={`房間 ${roomId} 加入 QR Code`}
                  className="h-full w-full rounded-lg"
                />
              ) : (
                <span className="text-xs" style={{ color: PAPER_THEME.inkMuted }}>
                  產生 QR Code 中…
                </span>
              )}
            </div>

            <div className="grid w-full grid-cols-2 gap-2">
              <ActionButton
                variant="primary"
                size="sm"
                onClick={handleOpenQrWindow}
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                開啟 QR 視窗
              </ActionButton>
              <ActionButton
                size="sm"
                onClick={() => void copy()}
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    已複製
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    複製加入連結
                  </>
                )}
              </ActionButton>
            </div>

            {copyFailed && <CopyLinkFallback url={shareUrl} label="加入連結" />}

            <div className="grid w-full grid-cols-2 gap-2">
              <ActionButton
                size="sm"
                onClick={handleOpenRosterWindow}
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                開啟主控台
              </ActionButton>
              <ActionButton
                size="sm"
                onClick={handleOpenProjectorWindow}
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                開啟投影視窗
              </ActionButton>
            </div>

            <WindowNoticeText notice={windowNotice} />

            {confirmingClose ? (
              <div
                role="alertdialog"
                aria-label="確認關閉房間"
                className="flex w-full flex-col gap-2 rounded-xl border p-3 text-center"
                style={{
                  backgroundColor: '#FFF5F0',
                  borderColor: PAPER_THEME.danger,
                }}
              >
                <p className="text-xs tracking-wider" style={{ color: '#8C3E26' }}>
                  {claimedCount > 0
                    ? `目前有 ${claimedCount} 人加入`
                    : `目前有 ${viewerCount} 台裝置連線`}
                  ，確定要關閉房間並中斷連線嗎？
                </p>
                <div className="flex items-center gap-2">
                  <ActionButton
                    size="sm"
                    className="flex-1"
                    onClick={() => setConfirmingClose(false)}
                  >
                    取消
                  </ActionButton>
                  <ActionButton
                    variant="danger"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      setConfirmingClose(false)
                      onCloseRoom()
                    }}
                  >
                    確定關閉
                  </ActionButton>
                </div>
              </div>
            ) : (
              <ActionButton
                variant="danger-outline"
                size="sm"
                className="w-full"
                onClick={() => {
                  if (viewerCount > 0 || claimedCount > 0) {
                    setConfirmingClose(true)
                  } else {
                    onCloseRoom()
                  }
                }}
              >
                <Power className="h-4 w-4" aria-hidden="true" />
                關閉房間
              </ActionButton>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
