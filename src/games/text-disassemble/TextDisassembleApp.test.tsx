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
})
