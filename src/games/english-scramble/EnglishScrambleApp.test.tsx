import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EnglishScrambleApp } from './EnglishScrambleApp'
import type { ScramblePreset } from './types'

const TEST_PRESET: ScramblePreset = {
  id: 'test-ice-cream',
  answer: 'iCe CrEaM',
  category: '食物',
  hint: '夏天冰涼甜筒點心',
}

beforeEach(() => {
  window.history.replaceState({}, '', '/')
})

afterEach(() => {
  window.history.replaceState({}, '', '/')
  vi.restoreAllMocks()
})

describe('EnglishScrambleApp', () => {
  it('defaults to unified single-mode layout with collapsed custom input and answer preview', () => {
    render(
      <EnglishScrambleApp
        initialPreset={TEST_PRESET}
        channelName="es-app-solo"
      />,
    )

    expect(
      screen.queryByRole('button', { name: /單機遊玩/ }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /主持人控制台/ }),
    ).not.toBeInTheDocument()
    expect(screen.queryByLabelText('英文題目')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('中文提示（選填）')).not.toBeInTheDocument()
    expect(screen.queryByTestId('host-answer-preview')).not.toBeInTheDocument()
    expect(screen.queryByTestId('hint-text')).not.toBeInTheDocument()
    expect(screen.queryByText(TEST_PRESET.hint)).not.toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: '裝置投影控制' }),
    ).toBeInTheDocument()

    // Word length hint is enabled by default
    const wordHint = screen.getByTestId('hint-word-lengths')
    expect(within(wordHint).getAllByTestId('hint-underline-slot')).toHaveLength(
      8,
    )

    // Stage renders scrambled letters (default upper case)
    const cards = screen.getAllByTestId('scramble-letter-card')
    expect(cards).toHaveLength(8)
    const shownChars = cards.map((c) => c.getAttribute('data-char'))
    expect(shownChars.every((ch) => ch === ch?.toUpperCase())).toBe(true)
  })

  it('expands custom English input with optional hint and clears inputs on submit', () => {
    render(
      <EnglishScrambleApp
        initialPreset={TEST_PRESET}
        channelName="es-app-host"
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /展開自訂出題/ }))
    fireEvent.click(screen.getByRole('button', { name: /顯示答案預覽/ }))

    const input = screen.getByLabelText('英文題目')
    const hintInput = screen.getByLabelText('中文提示（選填）')
    fireEvent.change(input, { target: { value: '  Hot   Dog!! 99 ' } })
    fireEvent.change(hintInput, { target: { value: '夜市美食' } })
    fireEvent.click(screen.getByRole('button', { name: '出題' }))

    expect(input).toHaveValue('')
    expect(hintInput).toHaveValue('')
    expect(screen.getByTestId('host-answer-preview')).toHaveTextContent(
      'HOT DOG',
    )
    expect(screen.getByTestId('host-answer-preview')).toHaveTextContent(
      '夜市美食',
    )
    expect(screen.getAllByTestId('scramble-letter-card')).toHaveLength(6)
  })

  it('toggles layout mode (row <-> scatter) and all 4 case modes', () => {
    render(
      <EnglishScrambleApp
        initialPreset={TEST_PRESET}
        channelName="es-app-modes"
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /顯示答案預覽/ }))

    const stage = screen.getByRole('region', { name: '瞎拼英文舞台' })
    expect(stage).toHaveAttribute('data-layout', 'row')

    fireEvent.click(screen.getByRole('button', { name: /自由散落畫布/ }))
    expect(stage).toHaveAttribute('data-layout', 'scatter')

    // Case modes reflected in host preview and letter cards
    fireEvent.click(screen.getByRole('button', { name: '全小寫' }))
    expect(screen.getByTestId('host-answer-preview')).toHaveTextContent(
      'ice cream',
    )
    expect(
      screen
        .getAllByTestId('scramble-letter-card')
        .every(
          (el) =>
            el.getAttribute('data-char') ===
            el.getAttribute('data-char')?.toLowerCase(),
        ),
    ).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: '字首大寫' }))
    expect(screen.getByTestId('host-answer-preview')).toHaveTextContent(
      'Ice Cream',
    )

    fireEvent.click(screen.getByRole('button', { name: '依輸入原樣' }))
    expect(screen.getByTestId('host-answer-preview')).toHaveTextContent(
      'iCe CrEaM',
    )
  })

  it('always displays word lengths and controls first letter / Chinese hint switches independently', () => {
    render(
      <EnglishScrambleApp
        initialPreset={TEST_PRESET}
        channelName="es-app-hints"
      />,
    )

    // Word lengths are always shown (no toggle)
    expect(
      screen.queryByRole('checkbox', { name: '顯示底線字數' }),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId('hint-word-lengths')).toBeInTheDocument()

    // Turn on first letter hint (shown inside word length slots)
    fireEvent.click(screen.getByRole('checkbox', { name: '提示首字母' }))
    const firstSlots = screen.getAllByTestId('hint-first-letter-slot')
    expect(firstSlots.map((el) => el.textContent)).toEqual(['I', 'C'])

    // Turn on Chinese hint
    fireEvent.click(screen.getByRole('checkbox', { name: '顯示中文提示' }))
    expect(screen.getByTestId('hint-text')).toHaveTextContent(TEST_PRESET.hint)
  })

  it('reveals answer, replays animation, and restores scrambled state', () => {
    render(
      <EnglishScrambleApp
        initialPreset={TEST_PRESET}
        channelName="es-app-reveal"
      />,
    )

    const stage = screen.getByRole('region', { name: '瞎拼英文舞台' })
    expect(stage).toHaveAttribute('data-phase', 'scrambled')

    fireEvent.click(screen.getByRole('button', { name: /公布解答/ }))
    expect(stage).toHaveAttribute('data-phase', 'revealed')
    expect(screen.getByTestId('scramble-revealed-answer')).toHaveTextContent(
      'ICE CREAM',
    )
    expect(
      screen.getByRole('button', { name: /重播動畫/ }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /復原打亂/ }))
    expect(stage).toHaveAttribute('data-phase', 'scrambled')
    expect(
      screen.queryByTestId('scramble-revealed-answer'),
    ).not.toBeInTheDocument()
  })

  it('draws a random preset directly in solo mode and reshuffles cleanly', () => {
    render(
      <EnglishScrambleApp
        initialPreset={TEST_PRESET}
        channelName="es-app-draw"
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /隨機抽題/ }))
    expect(screen.queryByRole('region', { name: '準備畫面' })).not.toBeInTheDocument()
    expect(screen.getAllByTestId('scramble-letter-card').length).toBeGreaterThan(
      0,
    )
    fireEvent.click(screen.getByRole('button', { name: /重新打亂/ }))
    expect(
      screen.getByRole('region', { name: '瞎拼英文舞台' }),
    ).toHaveAttribute('data-phase', 'scrambled')
  })

  it('shows popupBlocked alert when window.open returns null', () => {
    window.history.replaceState({}, '', '/?mode=host')
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null)

    render(
      <EnglishScrambleApp
        initialPreset={TEST_PRESET}
        channelName="es-app-popup"
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /開啟投影視窗/ }))
    expect(openSpy).toHaveBeenCalledWith(
      expect.stringContaining('mode=projector'),
      'party-game-projector',
      'popup=yes,width=1280,height=720',
    )
    expect(screen.getByRole('alert')).toHaveTextContent('阻擋了彈出視窗')
  })

  it('shows pure 準備畫面 cover when startCovered is true and opens via 翻開題目 or 下一題', () => {
    const { unmount } = render(
      <EnglishScrambleApp
        initialPreset={TEST_PRESET}
        channelName="es-app-cover-1"
        startCovered
      />,
    )

    const cover = screen.getByRole('region', { name: '準備畫面' })
    expect(cover).toHaveTextContent('瞎拼英文')
    expect(cover.querySelectorAll('button')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: /翻開題目/ }))
    expect(screen.queryByRole('region', { name: '準備畫面' })).not.toBeInTheDocument()
    unmount()

    render(
      <EnglishScrambleApp
        initialPreset={TEST_PRESET}
        channelName="es-app-cover-2"
        startCovered
      />,
    )
    expect(screen.getByRole('region', { name: '準備畫面' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /下一題/ }))
    expect(screen.queryByRole('region', { name: '準備畫面' })).not.toBeInTheDocument()
  })
})
