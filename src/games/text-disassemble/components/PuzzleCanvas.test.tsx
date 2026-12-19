import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { getCharColor, PAPER_THEME } from '../../../platform/theme'
import { decomposeWord } from '../idsDecomposer'
import { layoutParts } from '../layoutEngine'
import { PuzzleCanvas } from './PuzzleCanvas'

describe('PuzzleCanvas radical SVG rendering & dynamic coloring', () => {
  it('renders high-frequency radicals (氵, 冂, 丷, 亠) as currentColor SVGs and regular chars as text', () => {
    const decomposed = decomposeWord('江南京')
    const layout = layoutParts(decomposed.parts)

    render(<PuzzleCanvas layout={layout} />)

    const canvas = screen.getByRole('region', { name: '題目畫布' })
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

    const canvas = screen.getByRole('region', { name: '題目畫布' })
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
})
