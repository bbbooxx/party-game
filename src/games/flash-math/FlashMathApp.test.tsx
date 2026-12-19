import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FlashMathApp } from './FlashMathApp'

beforeEach(() => {
  window.history.replaceState({}, '', '/')
})

afterEach(() => {
  window.history.replaceState({}, '', '/')
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('FlashMathApp', () => {
  it('defaults to solo spoiler-free mode and hides equation/answer previews', () => {
    render(<FlashMathApp channelName="fm-solo-default" />)

    expect(
      screen.getByRole('button', { name: /單機遊玩（防劇透）/ }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(
      screen.queryByTestId('host-equation-preview'),
    ).not.toBeInTheDocument()
    expect(screen.queryByTestId('host-answer-preview')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /開啟投影視窗/ }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: '閃卡心算舞台' })).toHaveAttribute(
      'data-phase',
      'standby',
    )
  })

  it('starts in host console when ?mode=host is provided and shows full equation preview', () => {
    window.history.replaceState({}, '', '/?game=flash-math&mode=host')
    render(<FlashMathApp channelName="fm-host-url" />)

    expect(
      screen.getByRole('button', { name: /主持人控制台/ }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('host-equation-preview')).toBeInTheDocument()
    expect(screen.getByTestId('host-answer-preview')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /開啟投影視窗/ }),
    ).toBeInTheDocument()
  })

  it('allows switching between solo and host modes and updating configuration controls', async () => {
    const user = userEvent.setup()
    render(<FlashMathApp channelName="fm-config" />)

    // Switch to host mode to verify config changes regenerate preview
    await user.click(screen.getByRole('button', { name: /主持人控制台/ }))
    const initialEquation =
      screen.getByTestId('host-equation-preview').textContent

    // Increase step count from 5 to 6
    await user.click(screen.getByRole('button', { name: '增加步驟數' }))
    expect(screen.getByRole('spinbutton', { name: /步驟數/ })).toHaveValue(6)
    expect(screen.getByTestId('host-equation-preview').textContent).not.toBe(
      initialEquation,
    )

    // Switch number range to 1～20
    const rangeGroup = screen.getByRole('group', { name: '數字範圍' })
    await user.click(within(rangeGroup).getByRole('button', { name: '1～20' }))
    expect(
      within(rangeGroup).getByRole('button', { name: '1～20' }),
    ).toHaveAttribute('aria-pressed', 'true')

    // Toggle all four operator switches
    for (const label of ['允許負數', '乘除 ×÷', '平方 x²', '開根號 √']) {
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
      /第 \d+ 個出現的是什麼？/,
    )
    expect(screen.getAllByTestId('running-total').length).toBeGreaterThan(0)
  })

  it('opens projector popup with popup=yes,width=1280,height=720 without noopener', async () => {
    const openSpy = vi.spyOn(window, 'open').mockReturnValue({
      focus: vi.fn(),
    } as unknown as Window)

    window.history.replaceState({}, '', '/?game=flash-math&mode=host')
    const user = userEvent.setup()
    render(<FlashMathApp channelName="fm-popup" />)

    await user.click(screen.getByRole('button', { name: /開啟投影視窗/ }))
    expect(openSpy).toHaveBeenCalledTimes(1)
    const [url, target, features] = openSpy.mock.calls[0]
    expect(url).toContain('game=flash-math')
    expect(url).toContain('mode=projector')
    expect(target).toBe('party-game-projector')
    expect(features).toBe('popup=yes,width=1280,height=720')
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
