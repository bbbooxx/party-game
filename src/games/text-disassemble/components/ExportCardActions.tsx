import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Loader2,
} from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { PAPER_THEME } from '../../../platform/theme'
import { copyCardToClipboard, downloadCardAsPng } from '../exportCard'
import type { DifficultyLevel, LayoutResult } from '../types'
import { ExportCardPreview } from './ExportCardPreview'

export interface ExportCardActionsProps {
  layout: LayoutResult
  difficulty: DifficultyLevel
  colorByChar: boolean
  showCharCount: boolean
  charCount: number
}

type ExportStatus =
  | { kind: 'idle' }
  | { kind: 'loading'; action: 'download' | 'copy'; message: string }
  | { kind: 'success'; message: string }
  | { kind: 'warning'; message: string }
  | { kind: 'error'; message: string }

export function ExportCardActions({
  layout,
  difficulty,
  colorByChar,
  showCharCount,
  charCount,
}: ExportCardActionsProps) {
  const cardRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<ExportStatus>({ kind: 'idle' })

  const isExporting = status.kind === 'loading'

  const handleDownload = useCallback(async () => {
    const node = cardRef.current
    if (!node || isExporting) return

    setStatus({
      kind: 'loading',
      action: 'download',
      message: '正在產生 1:1 高解析度題目卡…',
    })
    try {
      await downloadCardAsPng(node, { difficulty, charCount })
      setStatus({
        kind: 'success',
        message: '已下載 1:1 高解析度 PNG 題目卡',
      })
    } catch {
      setStatus({
        kind: 'error',
        message: '下載題目卡失敗，請稍後再試',
      })
    }
  }, [charCount, difficulty, isExporting])

  const handleCopy = useCallback(async () => {
    const node = cardRef.current
    if (!node || isExporting) return

    setStatus({
      kind: 'loading',
      action: 'copy',
      message: '正在產生圖片並寫入剪貼簿…',
    })
    try {
      const result = await copyCardToClipboard(node)
      if (result.status === 'unsupported') {
        setStatus({
          kind: 'warning',
          message: result.reason,
        })
        return
      }
      setStatus({
        kind: 'success',
        message: '已複製 1:1 題目卡圖片至剪貼簿',
      })
    } catch {
      setStatus({
        kind: 'error',
        message: '複製圖片失敗，請改用「下載 PNG」儲存分享',
      })
    }
  }, [isExporting])

  return (
    <section
      aria-label="題目卡匯出"
      className="flex w-full flex-col items-center gap-2 rounded-2xl border p-3.5 shadow-sm"
      style={{
        backgroundColor: PAPER_THEME.canvasBackground,
        borderColor: PAPER_THEME.frameInnerGold,
      }}
    >
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <span
          className="text-xs tracking-wider"
          style={{ color: PAPER_THEME.inkMuted }}
        >
          1:1 題目卡匯出（不含解答）
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isExporting}
            onClick={handleDownload}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-sm tracking-wider transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              backgroundColor: PAPER_THEME.frameOuter,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.canvasBackground,
            }}
          >
            {status.kind === 'loading' && status.action === 'download' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4" aria-hidden="true" />
            )}
            下載 PNG
          </button>

          <button
            type="button"
            disabled={isExporting}
            onClick={handleCopy}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-sm tracking-wider transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          >
            {status.kind === 'loading' && status.action === 'copy' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
            複製圖片
          </button>
        </div>
      </div>

      {status.kind !== 'idle' && (
        <div
          role="status"
          aria-live="polite"
          className="flex w-full items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs"
          style={{
            backgroundColor: PAPER_THEME.pageBackground,
            color:
              status.kind === 'error'
                ? '#C53030'
                : status.kind === 'warning'
                  ? '#B7791F'
                  : status.kind === 'success'
                    ? '#2F855A'
                    : PAPER_THEME.inkMuted,
          }}
        >
          {status.kind === 'loading' && (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
          )}
          {status.kind === 'success' && (
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          {(status.kind === 'warning' || status.kind === 'error') && (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{status.message}</span>
        </div>
      )}

      {/* Off-screen pure 1:1 export card container: isolated from viewport to prevent flicker or layout shift */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 -left-[9999px] select-none"
      >
        <ExportCardPreview
          ref={cardRef}
          layout={layout}
          difficulty={difficulty}
          colorByChar={colorByChar}
          showCharCount={showCharCount}
          charCount={charCount}
        />
      </div>
    </section>
  )
}
