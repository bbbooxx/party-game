import { render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getCharColor, PAPER_THEME } from '../../../platform/theme'
import { decomposeWord } from '../idsDecomposer'
import { layoutParts } from '../layoutEngine'
import { PuzzleCanvas } from './PuzzleCanvas'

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
})

describe('PuzzleCanvas radical SVG rendering & dynamic coloring', () => {
  it('renders high-frequency radicals (氵, 冂, 丷, 亠) as currentColor SVGs and regular chars as text', () => {
    const decomposed = decomposeWord('江南京')
    const layout = layoutParts(decomposed.parts)

    render(<PuzzleCanvas layout={layout} />)

    const canvas = screen.getByRole('region', { name: '文字解體舞台' })
    const partElements = within(canvas).getAllByTestId('puzzle-part')

    const svgRadicals = new Set(['氵', '冂', '丷', '亠'])
    const regularChars = new Set(['工', '十', '干', '口', '小'])

    for (const el of partElements) {
      const text = el.textContent ?? ''
      const svg = el.querySelector('svg')

      if (svgRadicals.has(text)) {
        expect(svg, `expected SVG for radical ${text}`).not.toBeNull()
        expect(svg?.getAttribute('stroke')).toBe('currentColor')
        expect(svg?.querySelectorAll('path').length).toBeGreaterThan(0)
      } else if (regularChars.has(text)) {
        expect(svg, `expected font text (no SVG) for regular char ${text}`).toBeNull()
      }
    }
  })

  it('supports monochrome ink and color-by-char palette inheritance for SVG radicals', () => {
    const decomposed = decomposeWord('江京')
    const layout = layoutParts(decomposed.parts)

    const { rerender } = render(<PuzzleCanvas layout={layout} colorByChar={false} />)

    const canvas = screen.getByRole('region', { name: '文字解體舞台' })
    const getPartEl = (char: string) =>
      within(canvas)
        .getAllByTestId('puzzle-part')
        .find((el) => el.textContent === char)

    const shuiMono = getPartEl('氵')
    const touMono = getPartEl('亠')
    expect(shuiMono).toBeDefined()
    expect(touMono).toBeDefined()
    // jsdom normalizes hex colors to rgb(...), so compare via computed / element style
    const monoColor = shuiMono!.style.color
    expect(monoColor).not.toBe('')
    expect(touMono!.style.color).toBe(monoColor)

    rerender(<PuzzleCanvas layout={layout} colorByChar={true} />)

    const shuiColored = getPartEl('氵')
    const touColored = getPartEl('亠')
    expect(shuiColored!.style.color).not.toBe(touColored!.style.color)
    // Verify palette values match theme helper by checking against a temp element
    const probe0 = document.createElement('span')
    probe0.style.color = getCharColor(0)
    const probe1 = document.createElement('span')
    probe1.style.color = getCharColor(1)
    const probeMono = document.createElement('span')
    probeMono.style.color = PAPER_THEME.inkDefault

    expect(monoColor).toBe(probeMono.style.color)
    expect(shuiColored!.style.color).toBe(probe0.style.color)
    expect(touColored!.style.color).toBe(probe1.style.color)
  })

  it('renders ⺌ and the dedicated Ji top-left radical as currentColor SVGs with accessible label and color-by-char support', () => {
    const decomposed = decomposeWord('曾祭', { depth: 'fine' })
    const layout = layoutParts(decomposed.parts)

    const { rerender } = render(<PuzzleCanvas layout={layout} colorByChar={false} />)

    const canvas = screen.getByRole('region', { name: '文字解體舞台' })
    const parts = within(canvas).getAllByTestId('puzzle-part')

    const xiaoPart = parts.find((el) => el.textContent === '⺌')
    const jiTopLeftPart = parts.find((el) => el.textContent === '祭字頭左上部件')

    expect(xiaoPart, 'expected ⺌ part on canvas').toBeDefined()
    expect(jiTopLeftPart, 'expected 祭字頭左上部件 part on canvas').toBeDefined()

    const xiaoSvg = xiaoPart!.querySelector('svg')
    const jiSvg = jiTopLeftPart!.querySelector('svg')
    expect(xiaoSvg).not.toBeNull()
    expect(xiaoSvg?.getAttribute('stroke')).toBe('currentColor')
    expect(xiaoSvg?.querySelectorAll('path').length).toBe(3)

    expect(jiSvg).not.toBeNull()
    expect(jiSvg?.getAttribute('stroke')).toBe('currentColor')
    expect(jiSvg?.querySelectorAll('path').length).toBeGreaterThanOrEqual(4)

    // Monochrome mode: both inherit PAPER_THEME.inkDefault
    const probeMono = document.createElement('span')
    probeMono.style.color = PAPER_THEME.inkDefault
    expect(xiaoPart!.style.color).toBe(probeMono.style.color)
    expect(jiTopLeftPart!.style.color).toBe(probeMono.style.color)

    // Color-by-char mode: 曾 (charIndex 0) and 祭 (charIndex 1) get distinct palette colors
    rerender(<PuzzleCanvas layout={layout} colorByChar={true} />)
    const coloredParts = within(canvas).getAllByTestId('puzzle-part')
    const xiaoColored = coloredParts.find((el) => el.textContent === '⺌')
    const jiColored = coloredParts.find((el) => el.textContent === '祭字頭左上部件')

    const probe0 = document.createElement('span')
    probe0.style.color = getCharColor(0)
    const probe1 = document.createElement('span')
    probe1.style.color = getCharColor(1)

    expect(xiaoColored!.style.color).toBe(probe0.style.color)
    expect(jiColored!.style.color).toBe(probe1.style.color)
  })

  it('renders 龍、鳥、烏、馬 dedicated SVG radicals with currentColor and accessible labels without leaking raw PUA codepoints', () => {
    const decomposed = decomposeWord('龍鳥烏馬', { depth: 'standard' })
    const layout = layoutParts(decomposed.parts)

    render(<PuzzleCanvas layout={layout} colorByChar={true} />)

    const canvas = screen.getByRole('region', { name: '文字解體舞台' })
    const parts = within(canvas).getAllByTestId('puzzle-part')

    for (const rawPua of ['\uE003', '\uE004', '\uE005', '\uE006']) {
      expect(canvas.textContent).not.toContain(rawPua)
    }

    const expectedLabels = [
      '龍字右半部件',
      '鳥字上半部件',
      '烏字上半部件',
      '馬字上半部件',
    ]
    for (const label of expectedLabels) {
      const partEl = parts.find((el) => el.textContent === label)
      expect(partEl, `expected ${label} on canvas`).toBeDefined()
      const svg = partEl!.querySelector('svg')
      expect(svg, `expected SVG for ${label}`).not.toBeNull()
      expect(svg?.getAttribute('stroke')).toBe('currentColor')
      expect(svg?.querySelectorAll('path').length).toBeGreaterThanOrEqual(6)
    }
  })
})

describe('PuzzleCanvas controlled reveal animation & reduced motion', () => {
  it('reveals full answer characters when phase switches to revealed and hides them when reset to scrambled', () => {
    const decomposed = decomposeWord('好明')
    const layout = layoutParts(decomposed.parts)

    const { rerender } = render(
      <PuzzleCanvas
        layout={layout}
        answerChars={['好', '明']}
        phase="scrambled"
        revealRunId={0}
        skipColorPhase={false}
      />,
    )

    const canvas = screen.getByRole('region', { name: '文字解體舞台' })
    expect(canvas).toHaveAttribute('data-phase', 'scrambled')
    expect(within(canvas).queryByLabelText('揭曉答案')).not.toBeInTheDocument()

    rerender(
      <PuzzleCanvas
        layout={layout}
        answerChars={['好', '明']}
        phase="revealed"
        revealRunId={1}
        skipColorPhase={false}
      />,
    )

    expect(canvas).toHaveAttribute('data-phase', 'revealed')
    expect(canvas).toHaveAttribute('data-reveal-run', '1')
    expect(canvas).toHaveAttribute('data-skip-color-phase', 'false')
    expect(canvas).toHaveAttribute('data-motion-mode', 'full')

    const answerRegion = within(canvas).getByLabelText('揭曉答案')
    expect(answerRegion).toHaveTextContent('好明')

    // Replay increments revealRunId and remounts reveal run
    const firstRunAnswerNodes = within(answerRegion).getAllByTestId('answer-char')
    rerender(
      <PuzzleCanvas
        layout={layout}
        answerChars={['好', '明']}
        phase="revealed"
        revealRunId={2}
        skipColorPhase={true}
      />,
    )

    expect(canvas).toHaveAttribute('data-reveal-run', '2')
    expect(canvas).toHaveAttribute('data-skip-color-phase', 'true')
    const secondRunAnswerNodes = within(
      within(canvas).getByLabelText('揭曉答案'),
    ).getAllByTestId('answer-char')
    expect(secondRunAnswerNodes[0]).not.toBe(firstRunAnswerNodes[0])

    // Reset to scrambled removes revealed answer
    rerender(
      <PuzzleCanvas
        layout={layout}
        answerChars={['好', '明']}
        phase="scrambled"
        revealRunId={2}
        skipColorPhase={false}
      />,
    )

    expect(canvas).toHaveAttribute('data-phase', 'scrambled')
    expect(within(canvas).queryByLabelText('揭曉答案')).not.toBeInTheDocument()
  })

  it('switches to reduced motion mode when prefers-reduced-motion: reduce is active', () => {
    mockReducedMotion(true)

    const decomposed = decomposeWord('好')
    const layout = layoutParts(decomposed.parts)

    render(
      <PuzzleCanvas
        layout={layout}
        answerChars={['好']}
        phase="revealed"
        revealRunId={1}
        skipColorPhase={false}
      />,
    )

    const canvas = screen.getByRole('region', { name: '文字解體舞台' })
    expect(canvas).toHaveAttribute('data-motion-mode', 'reduced')
    expect(within(canvas).getByLabelText('揭曉答案')).toHaveTextContent('好')
  })

  it('allows motionPreference="full" to override system prefers-reduced-motion: reduce', () => {
    mockReducedMotion(true)

    const decomposed = decomposeWord('好')
    const layout = layoutParts(decomposed.parts)

    render(
      <PuzzleCanvas
        layout={layout}
        answerChars={['好']}
        phase="revealed"
        revealRunId={1}
        skipColorPhase={false}
        motionPreference="full"
      />,
    )

    const canvas = screen.getByRole('region', { name: '文字解體舞台' })
    expect(canvas).toHaveAttribute('data-motion-mode', 'full')
  })

  it('renders revealed parts with independent scaleX/scaleY transform for IDS spatial reveal', () => {
    const decomposed = decomposeWord('松京', { depth: 'fine' })
    const layout = layoutParts(decomposed.parts)

    render(
      <PuzzleCanvas
        layout={layout}
        answerChars={['松', '京']}
        phase="revealed"
        revealRunId={1}
        skipColorPhase={false}
        motionPreference="full"
      />,
    )

    const canvas = screen.getByRole('region', { name: '文字解體舞台' })
    const parts = within(canvas).getAllByTestId('puzzle-part')
    expect(parts).toHaveLength(decomposed.parts.length)
    for (const part of parts) {
      expect(part.style.transform).toMatch(/scaleX\(-?\d+(\.\d+)?\)\s+scaleY\(-?\d+(\.\d+)?\)/)
    }
    expect(within(canvas).getByLabelText('揭曉答案')).toHaveTextContent('松京')
  })
})
