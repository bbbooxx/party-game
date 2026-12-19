import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { layoutParts } from '../layoutEngine'
import { TextDisassembleApp } from '../TextDisassembleApp'
import type { PartItem } from '../types'
import { ExportCardActions } from './ExportCardActions'
import { ExportCardPreview } from './ExportCardPreview'

const { toPngMock, toBlobMock } = vi.hoisted(() => ({
  toPngMock: vi.fn(),
  toBlobMock: vi.fn(),
}))

vi.mock('html-to-image', () => ({
  toPng: toPngMock,
  toBlob: toBlobMock,
}))

const SAMPLE_PARTS: PartItem[] = [
  { id: 'p-0', text: '氵', charIndex: 0 },
  { id: 'p-1', text: '工', charIndex: 0 },
  { id: 'p-2', text: '木', charIndex: 1 },
  { id: 'p-3', text: '公', charIndex: 1 },
]

describe('ExportCardPreview', () => {
  it('renders a 1:1 square pure puzzle card with difficulty badge, char count placeholders, glyphs, brand footer, and no controls', () => {
    const layout = layoutParts(SAMPLE_PARTS, { rng: () => 0.5 })
    const { container } = render(
      <ExportCardPreview
        layout={layout}
        difficulty="hard"
        colorByChar={true}
        showCharCount={true}
        charCount={2}
      />,
    )

    const card = container.firstElementChild as HTMLElement
    expect(card).not.toBeNull()
    expect(card.style.width).toBe('540px')
    expect(card.style.height).toBe('540px')

    expect(within(card).getByText(/困難/)).toBeInTheDocument()
    expect(within(card).getByText('文字解體')).toBeInTheDocument()

    // Char count placeholders (2 chars -> ○ ○)
    const charHint = within(card).getByLabelText('匯出卡片字數提示')
    expect(charHint.textContent?.match(/○/g)).toHaveLength(2)

    // Renders both SVG radical (氵) and text parts (工, 木, 公)
    expect(card.querySelector('svg')).not.toBeNull()
    expect(within(card).getByText('工')).toBeInTheDocument()
    expect(within(card).getByText('木')).toBeInTheDocument()
    expect(within(card).getByText('公')).toBeInTheDocument()

    // Never contains interactive control buttons or inputs
    expect(card.querySelectorAll('button')).toHaveLength(0)
    expect(card.querySelectorAll('input')).toHaveLength(0)
    // Never leaks the original answer 「江松」
    expect(card.textContent).not.toContain('江')
    expect(card.textContent).not.toContain('松')
  })

  it('hides char count placeholders when showCharCount is false', () => {
    const layout = layoutParts(SAMPLE_PARTS, { rng: () => 0.5 })
    const { container } = render(
      <ExportCardPreview
        layout={layout}
        difficulty="normal"
        colorByChar={false}
        showCharCount={false}
        charCount={2}
      />,
    )

    const card = container.firstElementChild as HTMLElement
    expect(within(card).getByText(/普通/)).toBeInTheDocument()
    expect(within(card).queryByLabelText('匯出卡片字數提示')).not.toBeInTheDocument()
  })
})

describe('ExportCardActions', () => {
  const originalClipboard = navigator.clipboard
  const originalClipboardItem = globalThis.ClipboardItem

  afterEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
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

  it('shows loading state while downloading PNG, renders the pure 1:1 card, and displays completion feedback', async () => {
    const user = userEvent.setup()
    let resolvePng!: (value: string) => void
    toPngMock.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          resolvePng = resolve
        }),
    )
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})

    const layout = layoutParts(SAMPLE_PARTS, { rng: () => 0.5 })
    render(
      <ExportCardActions
        layout={layout}
        difficulty="easy"
        colorByChar={true}
        showCharCount={true}
        charCount={2}
      />,
    )

    const downloadBtn = screen.getByRole('button', { name: /下載 PNG/ })
    const copyBtn = screen.getByRole('button', { name: /複製圖片/ })

    await user.click(downloadBtn)

    // Loading state: buttons disabled and feedback visible
    expect(downloadBtn).toBeDisabled()
    expect(copyBtn).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent(/產生/)

    // Verify the exported node is the pure 1:1 card without buttons
    expect(toPngMock).toHaveBeenCalledTimes(1)
    const exportedNode = toPngMock.mock.calls[0][0] as HTMLElement
    expect(exportedNode.style.width).toBe('540px')
    expect(exportedNode.style.height).toBe('540px')
    expect(exportedNode.querySelectorAll('button')).toHaveLength(0)

    resolvePng('data:image/png;base64,iVBORw0KGgo=')

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/已下載/)
    })
    expect(clickSpy).toHaveBeenCalledTimes(1)
    expect(downloadBtn).toBeEnabled()
    expect(copyBtn).toBeEnabled()
  })

  it('copies the PNG card to clipboard and displays success feedback when supported', async () => {
    const user = userEvent.setup()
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

    const layout = layoutParts(SAMPLE_PARTS, { rng: () => 0.5 })
    render(
      <ExportCardActions
        layout={layout}
        difficulty="normal"
        colorByChar={false}
        showCharCount={true}
        charCount={2}
      />,
    )

    await user.click(screen.getByRole('button', { name: /複製圖片/ }))

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/已複製/)
    })
    expect(writeMock).toHaveBeenCalledTimes(1)
  })

  it('shows a clear fallback guidance message when Clipboard API is unsupported', async () => {
    const user = userEvent.setup()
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

    const layout = layoutParts(SAMPLE_PARTS, { rng: () => 0.5 })
    render(
      <ExportCardActions
        layout={layout}
        difficulty="normal"
        colorByChar={false}
        showCharCount={true}
        charCount={2}
      />,
    )

    await user.click(screen.getByRole('button', { name: /複製圖片/ }))

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/不支援.*下載 PNG/)
    })
    expect(toBlobMock).not.toHaveBeenCalled()
  })

  it('integrates with TextDisassembleApp and exports current puzzle state without leaking the answer', async () => {
    const user = userEvent.setup()
    toPngMock.mockResolvedValueOnce('data:image/png;base64,iVBORw0KGgo=')
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    let capturedFilename = ''
    const origAppendChild = document.body.appendChild.bind(document.body)
    vi.spyOn(document.body, 'appendChild').mockImplementation((child) => {
      if (child instanceof HTMLAnchorElement) {
        capturedFilename = child.download
      }
      return origAppendChild(child)
    })

    render(<TextDisassembleApp />)
    await user.click(screen.getByRole('button', { name: /主持人控制台/ }))

    const input = screen.getByRole('textbox', { name: /題目詞彙/ })
    await user.type(input, '好明')
    await user.click(screen.getByRole('button', { name: /出題/ }))
    await user.click(screen.getByRole('button', { name: '困難' }))

    await user.click(screen.getByRole('button', { name: /下載 PNG/ }))

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/已下載/)
    })

    expect(toPngMock).toHaveBeenCalledTimes(1)
    const exportedNode = toPngMock.mock.calls[0][0] as HTMLElement
    expect(exportedNode.textContent).toContain('困難')
    expect(exportedNode.textContent).toContain('文字解體')
    expect(exportedNode.textContent).not.toContain('好')
    expect(exportedNode.textContent).not.toContain('明')
    expect(exportedNode.querySelectorAll('button')).toHaveLength(0)
    expect(within(exportedNode).queryByLabelText('匯出卡片字數提示')).not.toBeInTheDocument()

    expect(capturedFilename).toMatch(/^text-disassemble-.*-hard-2c\.png$/)
    expect(capturedFilename).not.toContain('好')
    expect(capturedFilename).not.toContain('明')
  })
})
