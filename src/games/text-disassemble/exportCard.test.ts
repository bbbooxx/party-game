import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildExportFilename,
  copyCardToClipboard,
  downloadCardAsPng,
  EXPORT_CARD_SIZE,
  EXPORT_PIXEL_RATIO,
} from './exportCard'

const { toPngMock, toBlobMock } = vi.hoisted(() => ({
  toPngMock: vi.fn(),
  toBlobMock: vi.fn(),
}))

vi.mock('html-to-image', () => ({
  toPng: toPngMock,
  toBlob: toBlobMock,
}))

describe('exportCard', () => {
  afterEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  describe('buildExportFilename', () => {
    it('builds a spoiler-free png filename containing date, difficulty, and char count', () => {
      const date = new Date(2026, 11, 19, 14, 5, 9)
      const filename = buildExportFilename({
        date,
        difficulty: 'hard',
        charCount: 4,
      })

      expect(filename).toBe('text-disassemble-20261219-140509-hard-4c.png')
      expect(filename.endsWith('.png')).toBe(true)
    })
  })

  describe('downloadCardAsPng', () => {
    it('renders a 1:1 high-resolution PNG (>= 2x pixelRatio) and triggers an anchor download', async () => {
      const fakeDataUrl = 'data:image/png;base64,iVBORw0KGgo='
      toPngMock.mockResolvedValueOnce(fakeDataUrl)

      const node = document.createElement('div')
      const clickSpy = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => {})

      let capturedHref = ''
      let capturedDownload = ''
      const origAppendChild = document.body.appendChild.bind(document.body)
      vi.spyOn(document.body, 'appendChild').mockImplementation((child) => {
        if (child instanceof HTMLAnchorElement) {
          capturedHref = child.href
          capturedDownload = child.download
        }
        return origAppendChild(child)
      })

      const result = await downloadCardAsPng(node, {
        filename: 'text-disassemble-20261219-normal-4c.png',
      })

      expect(toPngMock).toHaveBeenCalledTimes(1)
      const [calledNode, calledOptions] = toPngMock.mock.calls[0]
      expect(calledNode).toBe(node)
      expect(calledOptions.pixelRatio).toBeGreaterThanOrEqual(2)
      expect(calledOptions.pixelRatio).toBe(EXPORT_PIXEL_RATIO)
      expect(calledOptions.width).toBe(EXPORT_CARD_SIZE)
      expect(calledOptions.height).toBe(EXPORT_CARD_SIZE)

      expect(clickSpy).toHaveBeenCalledTimes(1)
      expect(capturedHref).toBe(fakeDataUrl)
      expect(capturedDownload).toBe('text-disassemble-20261219-normal-4c.png')
      expect(result).toEqual({
        filename: 'text-disassemble-20261219-normal-4c.png',
        dataUrl: fakeDataUrl,
      })
    })
  })

  describe('copyCardToClipboard', () => {
    const originalClipboard = navigator.clipboard
    const originalClipboardItem = globalThis.ClipboardItem

    afterEach(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: originalClipboard,
        configurable: true,
        writable: true,
      })
      Object.defineProperty(globalThis, 'ClipboardItem', {
        value: originalClipboardItem,
        configurable: true,
        writable: true,
      })
    })

    it('renders a 1:1 high-res PNG blob and writes it to the system clipboard when supported', async () => {
      const fakeBlob = new Blob(['png-bytes'], { type: 'image/png' })
      toBlobMock.mockResolvedValueOnce(fakeBlob)

      const writeMock = vi.fn().mockResolvedValue(undefined)
      Object.defineProperty(navigator, 'clipboard', {
        value: { write: writeMock },
        configurable: true,
        writable: true,
      })

      class FakeClipboardItem {
        readonly items: Record<string, Blob>
        constructor(items: Record<string, Blob>) {
          this.items = items
        }
      }
      Object.defineProperty(globalThis, 'ClipboardItem', {
        value: FakeClipboardItem,
        configurable: true,
        writable: true,
      })

      const node = document.createElement('div')
      const result = await copyCardToClipboard(node)

      expect(result).toEqual({ status: 'copied' })
      expect(toBlobMock).toHaveBeenCalledTimes(1)
      const [calledNode, calledOptions] = toBlobMock.mock.calls[0]
      expect(calledNode).toBe(node)
      expect(calledOptions.pixelRatio).toBeGreaterThanOrEqual(2)
      expect(calledOptions.width).toBe(EXPORT_CARD_SIZE)
      expect(calledOptions.height).toBe(EXPORT_CARD_SIZE)

      expect(writeMock).toHaveBeenCalledTimes(1)
      const [writtenItems] = writeMock.mock.calls[0]
      expect(writtenItems).toHaveLength(1)
      expect((writtenItems[0] as FakeClipboardItem).items['image/png']).toBe(fakeBlob)
    })

    it('returns an unsupported fallback result when Clipboard API is unavailable', async () => {
      Object.defineProperty(navigator, 'clipboard', {
        value: undefined,
        configurable: true,
        writable: true,
      })
      Object.defineProperty(globalThis, 'ClipboardItem', {
        value: undefined,
        configurable: true,
        writable: true,
      })

      const node = document.createElement('div')
      const result = await copyCardToClipboard(node)

      expect(result.status).toBe('unsupported')
      expect(toBlobMock).not.toHaveBeenCalled()
    })
  })
})
