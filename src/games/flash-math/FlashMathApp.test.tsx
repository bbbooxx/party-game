import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FlashMathApp } from './FlashMathApp'
import { fakePopup } from '../../test/fakePopup'

beforeEach(() => {
  window.history.replaceState({}, '', '/')
})

afterEach(() => {
  window.history.replaceState({}, '', '/')
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('FlashMathApp', () => {
  it('defaults to unified single-mode layout with collapsed answer preview and visible projection card', () => {
    render(<FlashMathApp channelName="fm-solo-default" />)

    expect(
      screen.queryByRole('button', { name: /單機遊玩/ }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /主持人控制台/ }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('host-equation-preview'),
    ).not.toBeInTheDocument()
    expect(screen.queryByTestId('host-answer-preview')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /開啟投影視窗/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '閃卡心算舞台' })).toHaveAttribute(
      'data-phase',
      'standby',
    )
  })

  it('expands and collapses 答案預覽 card cleanly on click', async () => {
    const user = userEvent.setup()
    render(<FlashMathApp channelName="fm-host-url" />)

    expect(
      screen.queryByTestId('host-equation-preview'),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /顯示答案預覽/ }))
    expect(screen.getByTestId('host-equation-preview')).toBeInTheDocument()
    expect(screen.getByTestId('host-answer-preview')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /隱藏答案預覽/ }))
    expect(
      screen.queryByTestId('host-equation-preview'),
    ).not.toBeInTheDocument()
  })

  it('updates configuration controls and regenerates the preview equation', async () => {
    const user = userEvent.setup()
    render(<FlashMathApp channelName="fm-config" />)

    // Expand answer preview to verify config changes regenerate preview
    await user.click(screen.getByRole('button', { name: /顯示答案預覽/ }))
    const initialEquation =
      screen.getByTestId('host-equation-preview').textContent

    // Increase step count from 5 to 6 via range slider
    const stepSlider = screen.getByRole('slider', { name: /步驟數/ })
    expect(stepSlider).toHaveValue('5')
    fireEvent.change(stepSlider, { target: { value: '6' } })
    expect(stepSlider).toHaveValue('6')
    expect(screen.getByTestId('host-equation-preview').textContent).not.toBe(
      initialEquation,
    )

    // Number range selector is removed (fixed to 1~9)
    expect(
      screen.queryByRole('group', { name: '數字範圍' }),
    ).not.toBeInTheDocument()

    // Toggle all four operator switches
    for (const label of ['答案允許負數', '乘除 ×÷', '平方 x²', '開根號 √']) {
      const checkbox = screen.getByRole('checkbox', { name: label })
      expect(checkbox).not.toBeChecked()
      await user.click(checkbox)
      expect(checkbox).toBeChecked()
    }

    // Question modes are flattened as direct buttons (no manual dropdown)
    expect(screen.queryByLabelText('選擇手動題型')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '最終答案' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '第 k 張' }))
    expect(screen.getByTestId('host-question-preview').textContent).toMatch(
      /(?:倒數)?第 \d+ 個出現的是什麼？/,
    )
    expect(screen.getAllByTestId('running-total').length).toBeGreaterThan(0)
  })

  it('opens projector popup with popup=yes,width=1280,height=800 without noopener', async () => {
    const popup = fakePopup()
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(popup)

    window.history.replaceState({}, '', '/?game=flash-math&mode=host')
    const user = userEvent.setup()
    render(<FlashMathApp channelName="fm-popup" />)

    await user.click(screen.getByRole('button', { name: /開啟投影視窗/ }))
    expect(openSpy).toHaveBeenCalledTimes(1)
    const [, target, features] = openSpy.mock.calls[0]
    expect(popup.location.href).toContain('game=flash-math')
    expect(popup.location.href).toContain('mode=projector')
    expect(target).toBe('party-game-projector')
    expect(features).toBe('popup=yes,width=1280,height=800')
    expect(features).not.toContain('noopener')
  })

  it('plays countdown -> cards -> question -> reveal and supports replay', () => {
    vi.useFakeTimers()
    render(
      <FlashMathApp
        channelName="fm-playback"
        initialConfig={{
          stepCount: 3,
          intervalSeconds: 0.5,
          numberRange: '1-9',
          allowNegative: false,
          allowMulDiv: false,
          allowSquare: false,
          allowSqrt: false,
          questionMode: 'sum',
          manualQuestionType: 'sum',
        }}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /開始播放/ }))

    // Countdown 3 -> 2 -> 1 (must NOT be inside white flashcard container)
    expect(screen.getByRole('region', { name: '準備倒數' })).toBeInTheDocument()
    expect(screen.getByTestId('countdown-ring')).toHaveTextContent('3')

    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByTestId('countdown-ring')).toHaveTextContent('2')

    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByTestId('countdown-ring')).toHaveTextContent('1')

    // Card 1 / 3
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByTestId('flash-math-card-value')).toBeInTheDocument()
    expect(screen.getByText('1 / 3')).toBeInTheDocument()

    // Card 2 / 3
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(screen.getByText('2 / 3')).toBeInTheDocument()

    // Card 3 / 3
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(screen.getByText('3 / 3')).toBeInTheDocument()

    // Question card
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(screen.getByTestId('flash-math-question-prompt')).toHaveTextContent(
      '= ?',
    )

    // Reveal answer
    fireEvent.click(screen.getByRole('button', { name: /公布解答/ }))
    expect(screen.getByTestId('flash-math-answer')).toBeInTheDocument()
    expect(screen.getByTestId('flash-math-equation')).toBeInTheDocument()

    // Replay returns to countdown 3
    fireEvent.click(screen.getByRole('button', { name: /重播題目/ }))
    expect(screen.getByTestId('countdown-ring')).toHaveTextContent('3')
  })
})
