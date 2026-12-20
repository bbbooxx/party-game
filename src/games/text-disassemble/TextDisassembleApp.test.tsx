import { StrictMode } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { JI_TOP_LEFT_RADICAL, LIU_TOP_LEFT_RADICAL } from './data/radicalSvgs'
import { TextDisassembleApp } from './TextDisassembleApp'

function mockReducedMotion(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)' ? matches : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

afterEach(() => {
  vi.restoreAllMocks()
  mockReducedMotion(false)
  window.history.replaceState({}, '', '/')
})

async function switchToHostMode(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /主持人控制台/ }))
}

async function expandTweakPanel(user: ReturnType<typeof userEvent.setup>) {
  const expandBtn = screen.queryByRole('button', { name: /展開拆解微調/ })
  if (expandBtn) {
    await user.click(expandBtn)
  }
}

describe('TextDisassembleApp', () => {
  it('renders the default preset parts inside a square puzzle canvas with a reshuffle button', () => {
    render(<TextDisassembleApp />)

    const canvas = screen.getByRole('region', { name: '題目畫布' })
    expect(canvas).toBeInTheDocument()

    // Default demo puzzle: 「松江南京」
    const expectedParts = ['木', '公', '氵', '工', '十', '冂', '干', '亠', '口', '小']
    for (const part of expectedParts) {
      expect(within(canvas).getByText(part)).toBeInTheDocument()
    }

    expect(screen.getByRole('button', { name: /重新打亂/ })).toBeInTheDocument()
  })

  it('rescatter part positions immediately when clicking 重新打亂', async () => {
    const user = userEvent.setup()
    render(<TextDisassembleApp />)

    const canvas = screen.getByRole('region', { name: '題目畫布' })
    const getPositions = () =>
      within(canvas)
        .getAllByTestId('puzzle-part')
        .map((el) => `${el.style.left},${el.style.top}`)

    const before = getPositions()
    expect(before.length).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: /重新打亂/ }))

    const after = getPositions()
    expect(after).toHaveLength(before.length)
    expect(after).not.toEqual(before)
  })

  it('decomposes user-entered Chinese word and updates the puzzle canvas immediately on submit', async () => {
    const user = userEvent.setup()
    render(<TextDisassembleApp />)
    await switchToHostMode(user)

    const input = screen.getByRole('textbox', { name: /題目詞彙/ })
    await user.type(input, '好')
    await user.click(screen.getByRole('button', { name: /出題/ }))

    const canvas = screen.getByRole('region', { name: '題目畫布' })
    const renderedTexts = within(canvas)
      .getAllByTestId('puzzle-part')
      .map((el) => el.textContent)

    expect(renderedTexts).toEqual(['女', '子'])
  })

  it('filters whitespace/punctuation and limits custom input to 6 Chinese characters', async () => {
    const user = userEvent.setup()
    render(<TextDisassembleApp />)
    await switchToHostMode(user)

    const input = screen.getByRole('textbox', { name: /題目詞彙/ })
    // 7 Chinese chars mixed with spaces & punctuation -> sanitized to "好明松江南京" (6 chars)
    await user.type(input, ' 「好，　明！松江南京台」 ')
    await user.click(screen.getByRole('button', { name: /出題/ }))

    const canvas = screen.getByRole('region', { name: '題目畫布' })
    const renderedTexts = within(canvas)
      .getAllByTestId('puzzle-part')
      .map((el) => el.textContent)

    // Includes parts from 好(女,子), 明(日,月), 松(木,公), 江(氵,工), 京(亠,口,小)
    for (const part of ['女', '子', '日', '月', '木', '公', '氵', '工', '亠', '口', '小']) {
      expect(renderedTexts).toContain(part)
    }
    // 7th character 台 (厶, 口) must be truncated away
    expect(renderedTexts).not.toContain('厶')
  })

  it('disables submit when input contains no valid Chinese characters', async () => {
    const user = userEvent.setup()
    render(<TextDisassembleApp />)
    await switchToHostMode(user)

    const input = screen.getByRole('textbox', { name: /題目詞彙/ })
    const submitBtn = screen.getByRole('button', { name: /出題/ })

    expect(submitBtn).toBeDisabled()

    await user.type(input, '  ！？ 123 abc ')
    expect(submitBtn).toBeDisabled()
  })

  it('switches between 簡單 / 普通 / 困難 difficulty presets and updates toggles and canvas immediately', async () => {
    const user = userEvent.setup()
    render(<TextDisassembleApp />)
    await switchToHostMode(user)

    // Enter 「想」 so standard (相, 心) vs fine (木, 目, 心) is clearly observable
    const input = screen.getByRole('textbox', { name: /題目詞彙/ })
    await user.type(input, '想')
    await user.click(screen.getByRole('button', { name: /出題/ }))

    const canvas = screen.getByRole('region', { name: '題目畫布' })
    const colorSwitch = screen.getByRole('checkbox', { name: '同字同色' })
    const charCountSwitch = screen.getByRole('checkbox', { name: '字數提示' })
    const fineSwitch = screen.getByRole('checkbox', { name: '進階細拆' })
    const transformSwitch = screen.getByRole('checkbox', { name: '比例變形' })

    // Switch to 簡單: colorByChar=true, showCharCount=true, fineDecompose=false, enableTransform=false
    await user.click(screen.getByRole('button', { name: '簡單' }))
    expect(colorSwitch).toBeChecked()
    expect(charCountSwitch).toBeChecked()
    expect(fineSwitch).not.toBeChecked()
    expect(transformSwitch).not.toBeChecked()
    expect(within(canvas).getByLabelText('字數提示')).toHaveTextContent('○')
    expect(
      within(canvas)
        .getAllByTestId('puzzle-part')
        .map((el) => el.textContent),
    ).toEqual(['相', '心'])

    // Switch to 困難: colorByChar=false, showCharCount=false, fineDecompose=true, enableTransform=true
    await user.click(screen.getByRole('button', { name: '困難' }))
    expect(colorSwitch).not.toBeChecked()
    expect(charCountSwitch).not.toBeChecked()
    expect(fineSwitch).toBeChecked()
    expect(transformSwitch).toBeChecked()
    expect(within(canvas).queryByLabelText('字數提示')).not.toBeInTheDocument()

    const hardParts = within(canvas).getAllByTestId('puzzle-part')
    expect(hardParts.map((el) => el.textContent)).toEqual(['木', '目', '心'])

    // Verify rotation (±20°~25°) and scale (0.75~1.25) in rendered transform styles
    for (const partEl of hardParts) {
      const match = partEl.style.transform.match(
        /rotate\((-?\d+(?:\.\d+)?)deg\)\s+scale\((\d+(?:\.\d+)?)\)/,
      )
      expect(match).not.toBeNull()
      const rotation = Math.abs(Number(match![1]))
      const scale = Number(match![2])
      expect(rotation).toBeGreaterThanOrEqual(20)
      expect(rotation).toBeLessThanOrEqual(25)
      expect(scale).toBeGreaterThanOrEqual(0.75)
      expect(scale).toBeLessThanOrEqual(1.25)
    }

    // Switch to 普通: colorByChar=false, showCharCount=true, fineDecompose=false, enableTransform=false
    await user.click(screen.getByRole('button', { name: '普通' }))
    expect(colorSwitch).not.toBeChecked()
    expect(charCountSwitch).toBeChecked()
    expect(fineSwitch).not.toBeChecked()
    expect(transformSwitch).not.toBeChecked()
    expect(within(canvas).getByLabelText('字數提示')).toHaveTextContent('○')
    expect(
      within(canvas)
        .getAllByTestId('puzzle-part')
        .map((el) => el.textContent),
    ).toEqual(['相', '心'])
  })

  it('allows independently toggling each of the four custom switches and updates the canvas live', async () => {
    const user = userEvent.setup()
    render(<TextDisassembleApp />)

    const canvas = screen.getByRole('region', { name: '題目畫布' })

    // Default preset 「松江南京」 has 4 chars -> ○ ○ ○ ○
    const charCountHint = within(canvas).getByLabelText('字數提示')
    expect(charCountHint.textContent?.match(/○/g)).toHaveLength(4)

    // Toggle off 字數提示
    await user.click(screen.getByRole('checkbox', { name: '字數提示' }))
    expect(within(canvas).queryByLabelText('字數提示')).not.toBeInTheDocument()

    // Toggle on 同字同色 -> parts of different chars get distinct colors
    await user.click(screen.getByRole('checkbox', { name: '同字同色' }))
    const coloredParts = within(canvas).getAllByTestId('puzzle-part')
    const uniqueColors = new Set(coloredParts.map((el) => el.style.color))
    expect(uniqueColors.size).toBeGreaterThan(1)

    // Toggle on 比例變形 -> all parts get hard-mode rotation/scale
    await user.click(screen.getByRole('checkbox', { name: '比例變形' }))
    for (const partEl of within(canvas).getAllByTestId('puzzle-part')) {
      const match = partEl.style.transform.match(
        /rotate\((-?\d+(?:\.\d+)?)deg\)\s+scale\((\d+(?:\.\d+)?)\)/,
      )
      expect(match).not.toBeNull()
      expect(Math.abs(Number(match![1]))).toBeGreaterThanOrEqual(20)
      expect(Math.abs(Number(match![1]))).toBeLessThanOrEqual(25)
      expect(Number(match![2])).toBeGreaterThanOrEqual(0.75)
      expect(Number(match![2])).toBeLessThanOrEqual(1.25)
    }

    // Enter 「想」 and toggle on 進階細拆 independently
    await switchToHostMode(user)
    const input = screen.getByRole('textbox', { name: /題目詞彙/ })
    await user.type(input, '想')
    await user.click(screen.getByRole('button', { name: /出題/ }))
    const freshCanvas = screen.getByRole('region', { name: '題目畫布' })
    expect(
      within(freshCanvas)
        .getAllByTestId('puzzle-part')
        .map((el) => el.textContent),
    ).toEqual(['相', '心'])

    await user.click(screen.getByRole('checkbox', { name: '進階細拆' }))
    expect(
      within(freshCanvas)
        .getAllByTestId('puzzle-part')
        .map((el) => el.textContent),
    ).toEqual(['木', '目', '心'])
  })

  it('provides per-character 再拆一層 and 合併回上一層 buttons that tweak parts on the canvas without typing', async () => {
    const user = userEvent.setup()
    render(<TextDisassembleApp />)
    await switchToHostMode(user)

    const input = screen.getByRole('textbox', { name: /題目詞彙/ })
    await user.type(input, '想')
    await user.click(screen.getByRole('button', { name: /出題/ }))
    await expandTweakPanel(user)

    const canvas = screen.getByRole('region', { name: '題目畫布' })
    const getCanvasParts = () =>
      within(canvas)
        .getAllByTestId('puzzle-part')
        .map((el) => el.textContent)

    expect(getCanvasParts()).toEqual(['相', '心'])

    // Expand one level -> 木, 目, 心
    await user.click(screen.getByRole('button', { name: /再拆一層.*想/ }))
    expect(getCanvasParts()).toEqual(['木', '目', '心'])

    // Collapse one level -> 相, 心
    await user.click(screen.getByRole('button', { name: /合併回上一層.*想/ }))
    expect(getCanvasParts()).toEqual(['相', '心'])

    // Collapse again -> 想 (root)
    await user.click(screen.getByRole('button', { name: /合併回上一層.*想/ }))
    expect(getCanvasParts()).toEqual(['想'])
    expect(screen.getByRole('button', { name: /合併回上一層.*想/ })).toBeDisabled()
  })

  it('supports drawing random presets by category or across all categories', async () => {
    const user = userEvent.setup()
    render(<TextDisassembleApp />)

    const categorySelect = screen.getByRole('combobox', { name: '題庫分類' })
    const drawButton = screen.getByRole('button', { name: /隨機抽題/ })
    const canvas = screen.getByRole('region', { name: '題目畫布' })

    const initialParts = within(canvas)
      .getAllByTestId('puzzle-part')
      .map((el) => el.textContent)

    // Switch category to 台灣小吃 and draw a puzzle (solo mode covers first)
    await user.selectOptions(categorySelect, '台灣小吃')
    await user.click(drawButton)

    const cover = screen.getByRole('region', { name: '準備畫面' })
    expect(within(cover).queryAllByRole('button')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: /翻開題目/ }))
    const revealedCanvas = screen.getByRole('region', { name: '題目畫布' })
    const drawnParts = within(revealedCanvas)
      .getAllByTestId('puzzle-part')
      .map((el) => el.textContent)

    expect(drawnParts.length).toBeGreaterThan(0)
    expect(drawnParts).not.toEqual(initialParts)
  })

  it('reveals answer on 公布解答, replays animation on 重播組裝動畫, and restores exact scrambled layout on 一鍵復原打亂', async () => {
    const user = userEvent.setup()
    render(<TextDisassembleApp />)

    const canvas = screen.getByRole('region', { name: '題目畫布' })
    const getPositions = () =>
      within(canvas)
        .getAllByTestId('puzzle-part')
        .map((el) => `${el.style.left},${el.style.top}`)

    const originalPositions = getPositions()

    expect(canvas).toHaveAttribute('data-phase', 'scrambled')
    expect(
      screen.queryByRole('button', { name: /重播組裝動畫/ }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /一鍵復原打亂/ }),
    ).not.toBeInTheDocument()

    // Reveal in default monochrome mode
    await user.click(screen.getByRole('button', { name: /公布解答/ }))

    expect(canvas).toHaveAttribute('data-phase', 'revealed')
    expect(canvas).toHaveAttribute('data-reveal-run', '1')
    expect(canvas).toHaveAttribute('data-skip-color-phase', 'false')
    expect(within(canvas).getByLabelText('揭曉答案')).toHaveTextContent('松江南京')

    // Replay reveal animation
    await user.click(screen.getByRole('button', { name: /重播組裝動畫/ }))
    expect(canvas).toHaveAttribute('data-phase', 'revealed')
    expect(canvas).toHaveAttribute('data-reveal-run', '2')
    expect(within(canvas).getByLabelText('揭曉答案')).toHaveTextContent('松江南京')

    // Restore original scrambled positions without reshuffling
    await user.click(screen.getByRole('button', { name: /一鍵復原打亂/ }))
    expect(canvas).toHaveAttribute('data-phase', 'scrambled')
    expect(within(canvas).queryByLabelText('揭曉答案')).not.toBeInTheDocument()
    expect(getPositions()).toEqual(originalPositions)
    expect(screen.getByRole('button', { name: /公布解答/ })).toBeInTheDocument()
  })

  it('skips color grouping phase when 同字同色 is enabled before 公布解答, and resets phase on new puzzle', async () => {
    const user = userEvent.setup()
    render(<TextDisassembleApp />)

    const canvas = screen.getByRole('region', { name: '題目畫布' })

    await user.click(screen.getByRole('checkbox', { name: '同字同色' }))
    await user.click(screen.getByRole('button', { name: /公布解答/ }))

    expect(canvas).toHaveAttribute('data-phase', 'revealed')
    expect(canvas).toHaveAttribute('data-skip-color-phase', 'true')

    // Submitting a new puzzle automatically resets back to scrambled
    await switchToHostMode(user)
    const input = screen.getByRole('textbox', { name: /題目詞彙/ })
    await user.type(input, '好')
    await user.click(screen.getByRole('button', { name: /出題/ }))

    const nextCanvas = screen.getByRole('region', { name: '題目畫布' })
    expect(nextCanvas).toHaveAttribute('data-phase', 'scrambled')
    expect(within(nextCanvas).queryByLabelText('揭曉答案')).not.toBeInTheDocument()
  })

  it('allows toggling 組裝動畫 to override system prefers-reduced-motion or switch to reduced motion mode', async () => {
    mockReducedMotion(true)
    const user = userEvent.setup()
    render(<TextDisassembleApp />)

    const canvas = screen.getByRole('region', { name: '題目畫布' })
    const animationToggle = screen.getByRole('checkbox', { name: '組裝動畫' })
    expect(animationToggle).toBeChecked()
    expect(canvas).toHaveAttribute('data-motion-mode', 'full')

    await user.click(animationToggle)
    expect(animationToggle).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: /公布解答/ }))

    expect(canvas).toHaveAttribute('data-phase', 'revealed')
    expect(canvas).toHaveAttribute('data-motion-mode', 'reduced')
    expect(within(canvas).getByLabelText('揭曉答案')).toHaveTextContent('松江南京')
  })

  it('keeps per-character expand/collapse pure and warning-free under React StrictMode', async () => {
    const user = userEvent.setup()
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <StrictMode>
        <TextDisassembleApp />
      </StrictMode>,
    )
    await switchToHostMode(user)

    const input = screen.getByRole('textbox', { name: /題目詞彙/ })
    await user.type(input, '想')
    await user.click(screen.getByRole('button', { name: /出題/ }))
    await expandTweakPanel(user)

    const canvas = screen.getByRole('region', { name: '題目畫布' })
    const getCanvasParts = () =>
      within(canvas)
        .getAllByTestId('puzzle-part')
        .map((el) => el.textContent)

    expect(getCanvasParts()).toEqual(['相', '心'])
    await user.click(screen.getByRole('button', { name: /再拆一層.*想/ }))
    expect(getCanvasParts()).toEqual(['木', '目', '心'])
    await user.click(screen.getByRole('button', { name: /合併回上一層.*想/ }))
    expect(getCanvasParts()).toEqual(['相', '心'])

    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('renders dedicated SVG radicals via RadicalGlyph in 單字拆解微調 panel without leaking raw PUA codepoints (蔡 & 劉)', async () => {
    const user = userEvent.setup()
    render(<TextDisassembleApp />)
    await switchToHostMode(user)

    const input = screen.getByRole('textbox', { name: /題目詞彙/ })
    await user.type(input, '蔡劉')
    await user.click(screen.getByRole('button', { name: /出題/ }))
    await expandTweakPanel(user)

    // Expand 「蔡」 one level so 祭 unfolds to JI_TOP_LEFT_RADICAL + 又 + 示
    await user.click(screen.getByRole('button', { name: /再拆一層：蔡/ }))

    const tweakPanel = screen.getByRole('region', { name: '單字拆解微調' })
    expect(tweakPanel.textContent).not.toContain(JI_TOP_LEFT_RADICAL)
    expect(tweakPanel.textContent).not.toContain(LIU_TOP_LEFT_RADICAL)
    expect(within(tweakPanel).getByText('祭字頭左上部件')).toBeInTheDocument()
    expect(within(tweakPanel).getByText('留字頭左上部件')).toBeInTheDocument()
    expect(tweakPanel.querySelectorAll('svg').length).toBeGreaterThanOrEqual(3)

    const canvas = screen.getByRole('region', { name: '題目畫布' })
    expect(canvas.textContent).not.toContain(JI_TOP_LEFT_RADICAL)
    expect(canvas.textContent).not.toContain(LIU_TOP_LEFT_RADICAL)
    expect(within(canvas).getByText('祭字頭左上部件')).toBeInTheDocument()
    expect(within(canvas).getByText('留字頭左上部件')).toBeInTheDocument()
  })

  it('expands only 韋 and keeps 王 intact when tweaking 瑋 in the UI', async () => {
    const user = userEvent.setup()
    render(<TextDisassembleApp />)
    await switchToHostMode(user)

    const input = screen.getByRole('textbox', { name: /題目詞彙/ })
    await user.type(input, '瑋')
    await user.click(screen.getByRole('button', { name: /出題/ }))
    await expandTweakPanel(user)

    const canvas = screen.getByRole('region', { name: '題目畫布' })
    const tweakPanel = screen.getByRole('region', { name: '單字拆解微調' })

    expect(
      within(canvas)
        .getAllByTestId('puzzle-part')
        .map((el) => el.textContent),
    ).toEqual(['王', '韋'])

    const expandBtn = screen.getByRole('button', { name: /再拆一層：瑋/ })
    await user.click(expandBtn)

    // 韋 unfolds into 韋字頭 (𫝀), 口, 韋字底 (㐄); 王 stays intact and button disables
    expect(
      within(canvas)
        .getAllByTestId('puzzle-part')
        .map((el) => el.textContent),
    ).toEqual(['王', '韋字頭', '口', '韋字底'])
    expect(expandBtn).toBeDisabled()
    expect(within(tweakPanel).getByText('韋字頭')).toBeInTheDocument()
    expect(within(tweakPanel).getByText('韋字底')).toBeInTheDocument()
  })

  it('defaults to 單機遊玩 mode with zero answer spoilers in the DOM while keeping solo play controls', () => {
    const { container } = render(<TextDisassembleApp />)

    const modeGroup = screen.getByRole('group', { name: '遊玩模式' })
    const soloBtn = within(modeGroup).getByRole('button', {
      name: /單機遊玩/,
    })
    const hostBtn = within(modeGroup).getByRole('button', {
      name: /主持人控制台/,
    })
    expect(soloBtn).toHaveAttribute('aria-pressed', 'true')
    expect(hostBtn).toHaveAttribute('aria-pressed', 'false')

    // Zero spoiler guarantee: default preset 「松江南京」 and every single answer char must be absent from DOM
    const fullText = container.textContent ?? ''
    expect(fullText).not.toContain('松江南京')
    for (const ch of ['松', '江', '南', '京']) {
      expect(fullText, `solo mode leaked answer char ${ch}`).not.toContain(ch)
    }

    // Host-only controls must not be rendered in solo mode
    expect(
      screen.queryByRole('region', { name: '投影與雙視窗控制' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('textbox', { name: /題目詞彙/ }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('region', { name: '單字拆解微調' }),
    ).not.toBeInTheDocument()

    // Solo play controls remain available
    expect(screen.getByRole('region', { name: '題目畫布' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '難度與提示設定' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: '題庫分類' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /隨機抽題/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /下載 PNG/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /公布解答/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /重新打亂/ })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: '組裝動畫' })).toBeInTheDocument()
  })

  it('switches to 主持人控制台 with 單字拆解微調 expanded by default and auto-collapses when returning to 單機遊玩', async () => {
    const user = userEvent.setup()
    const { container } = render(<TextDisassembleApp />)

    await user.click(screen.getByRole('button', { name: /主持人控制台/ }))

    expect(
      screen.getByRole('region', { name: '投影與雙視窗控制' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /題目詞彙/ })).toBeInTheDocument()

    // Tweak panel is expanded by default
    const collapseTweakBtn = screen.getByRole('button', {
      name: /收起拆解微調/,
    })
    expect(collapseTweakBtn).toHaveAttribute('aria-expanded', 'true')
    expect(
      screen.getByRole('button', { name: /再拆一層：松/ }),
    ).toBeInTheDocument()

    // Collapse tweak panel -> hides per-character controls
    await user.click(collapseTweakBtn)
    const expandTweakBtn = screen.getByRole('button', {
      name: /展開拆解微調/,
    })
    expect(expandTweakBtn).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.queryByRole('button', { name: /再拆一層：松/ }),
    ).not.toBeInTheDocument()
    for (const ch of ['松', '江', '南', '京']) {
      expect(container.textContent).not.toContain(ch)
    }

    // Expand again before switching back to solo
    await user.click(expandTweakBtn)
    expect(
      screen.getByRole('button', { name: /再拆一層：松/ }),
    ).toBeInTheDocument()

    // Switching back to solo hides host panel & auto-collapses tweak panel
    await user.click(screen.getByRole('button', { name: /單機遊玩/ }))
    expect(
      screen.queryByRole('region', { name: '單字拆解微調' }),
    ).not.toBeInTheDocument()
    for (const ch of ['松', '江', '南', '京']) {
      expect(container.textContent).not.toContain(ch)
    }

    // Returning to host after solo auto-collapse starts collapsed
    await user.click(screen.getByRole('button', { name: /主持人控制台/ }))
    expect(
      screen.getByRole('button', { name: /展開拆解微調/ }),
    ).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.queryByRole('button', { name: /再拆一層：松/ }),
    ).not.toBeInTheDocument()
  })

  it('covers the canvas after returning from 主持人控制台 to 單機遊玩, with pure ReadyCover and external 翻開題目 / 下一題', async () => {
    const user = userEvent.setup()
    render(<TextDisassembleApp />)

    // Fresh solo load is not covered
    expect(screen.getByRole('region', { name: '題目畫布' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /主持人控制台/ }))
    await user.click(screen.getByRole('button', { name: /單機遊玩/ }))
    const cover = screen.getByRole('region', { name: '準備畫面' })
    expect(cover).toBeInTheDocument()
    expect(within(cover).queryAllByRole('button')).toHaveLength(0)
    expect(screen.queryByRole('region', { name: '題目畫布' })).not.toBeInTheDocument()

    // External 翻開題目 keeps the host-prepared puzzle
    await user.click(screen.getByRole('button', { name: /翻開題目/ }))
    expect(screen.getByRole('region', { name: '題目畫布' })).toBeInTheDocument()

    // Cover again, then external 下一題 draws a new puzzle and stays covered until 翻開題目
    await user.click(screen.getByRole('button', { name: /主持人控制台/ }))
    await user.click(screen.getByRole('button', { name: /單機遊玩/ }))
    await user.click(screen.getByRole('button', { name: /下一題/ }))
    expect(screen.getByRole('region', { name: '準備畫面' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /翻開題目/ }))
    expect(screen.queryByRole('region', { name: '準備畫面' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: '題目畫布' })).toBeInTheDocument()
  })

  it('defaults to 主持人控制台 when URL contains ?mode=host', () => {
    window.history.replaceState({}, '', '/?mode=host')
    render(<TextDisassembleApp />)

    expect(
      screen.getByRole('button', { name: /主持人控制台/ }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(
      screen.getByRole('region', { name: '投影與雙視窗控制' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /題目詞彙/ })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /收起拆解微調/ }),
    ).toHaveAttribute('aria-expanded', 'true')
  })

  it('shows popup blocked alert when window.open returns null and clears it when popup opens', async () => {
    const user = userEvent.setup()
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null)

    render(<TextDisassembleApp />)
    await switchToHostMode(user)
    await user.click(screen.getByRole('button', { name: /開啟投影視窗/ }))

    expect(openSpy).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('alert')).toHaveTextContent(
      '瀏覽器阻擋了彈出視窗，請允許此網站開啟新視窗後再試一次。',
    )

    const mockFocus = vi.fn()
    openSpy.mockReturnValue({ focus: mockFocus } as unknown as Window)
    await user.click(screen.getByRole('button', { name: /開啟投影視窗/ }))
    expect(mockFocus).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
