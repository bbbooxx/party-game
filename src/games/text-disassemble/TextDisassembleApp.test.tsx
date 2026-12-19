import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { TextDisassembleApp } from './TextDisassembleApp'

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

    const input = screen.getByRole('textbox', { name: /題目詞彙/ })
    const submitBtn = screen.getByRole('button', { name: /出題/ })

    expect(submitBtn).toBeDisabled()

    await user.type(input, '  ！？ 123 abc ')
    expect(submitBtn).toBeDisabled()
  })
})
