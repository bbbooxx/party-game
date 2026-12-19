import { toBlob, toPng } from 'html-to-image'
import { PAPER_THEME } from '../../platform/theme'
import type { DifficultyLevel } from './types'

export const EXPORT_CARD_SIZE = 540
export const EXPORT_PIXEL_RATIO = 2

export interface ExportFilenameOptions {
  date?: Date
  difficulty?: DifficultyLevel
  charCount?: number
}

export interface DownloadCardOptions extends ExportFilenameOptions {
  filename?: string
  pixelRatio?: number
  cardSize?: number
}

export interface DownloadCardResult {
  filename: string
  dataUrl: string
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function buildExportFilename(options: ExportFilenameOptions = {}): string {
  const date = options.date ?? new Date()
  const y = date.getFullYear()
  const m = pad2(date.getMonth() + 1)
  const d = pad2(date.getDate())
  const hh = pad2(date.getHours())
  const mm = pad2(date.getMinutes())
  const ss = pad2(date.getSeconds())

  const segments = ['text-disassemble', `${y}${m}${d}`, `${hh}${mm}${ss}`]
  if (options.difficulty) {
    segments.push(options.difficulty)
  }
  if (options.charCount && options.charCount > 0) {
    segments.push(`${options.charCount}c`)
  }
  return `${segments.join('-')}.png`
}

function buildRenderOptions(options?: { pixelRatio?: number; cardSize?: number }) {
  const pixelRatio = Math.max(EXPORT_PIXEL_RATIO, options?.pixelRatio ?? EXPORT_PIXEL_RATIO)
  const size = options?.cardSize ?? EXPORT_CARD_SIZE
  return {
    pixelRatio,
    width: size,
    height: size,
    cacheBust: true,
    backgroundColor: PAPER_THEME.pageBackground,
  }
}

export async function downloadCardAsPng(
  node: HTMLElement,
  options: DownloadCardOptions = {},
): Promise<DownloadCardResult> {
  const filename = options.filename ?? buildExportFilename(options)
  const dataUrl = await toPng(node, buildRenderOptions(options))

  const anchor = document.createElement('a')
  anchor.href = dataUrl
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  try {
    anchor.click()
  } finally {
    anchor.remove()
  }

  return { filename, dataUrl }
}

export interface CopyCardOptions {
  pixelRatio?: number
  cardSize?: number
}

export type CopyCardResult =
  | { status: 'copied' }
  | { status: 'unsupported'; reason: string }

export function canCopyImageToClipboard(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function' &&
    typeof ClipboardItem !== 'undefined'
  )
}

export async function copyCardToClipboard(
  node: HTMLElement,
  options: CopyCardOptions = {},
): Promise<CopyCardResult> {
  if (!canCopyImageToClipboard()) {
    return {
      status: 'unsupported',
      reason: '目前瀏覽器不支援直接複製圖片，請改用「下載 PNG」儲存分享',
    }
  }

  const blob = await toBlob(node, buildRenderOptions(options))
  if (!blob) {
    throw new Error('Failed to generate PNG blob from puzzle card')
  }

  const item = new ClipboardItem({ 'image/png': blob })
  await navigator.clipboard.write([item])
  return { status: 'copied' }
}
