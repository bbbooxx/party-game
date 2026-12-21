import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installMockBroadcastChannel } from '../../test/mockBroadcastChannel'
import { BullsAndCowsApp } from './BullsAndCowsApp'
import { RaceViewerPanel } from './components/RaceViewerPanel'

let restoreBroadcastChannel: (() => void) | null = null

beforeEach(() => {
  restoreBroadcastChannel = installMockBroadcastChannel()
})

afterEach(() => {
  restoreBroadcastChannel?.()
  restoreBroadcastChannel = null
})

describe('BullsAndCowsApp', () => {
  it('follows ADR 0001/0002/0004 cover flow, ModeToggleBar, and collapsed host tools', async () => {
    const user = userEvent.setup()
    render(<BullsAndCowsApp channelName="bac-test-1" startCovered />)

    // Starts covered with ReadyCover and external flip button
    expect(screen.getByRole('region', { name: '準備畫面' })).toBeInTheDocument()
    expect(
      screen.getByRole('group', { name: '對戰模式' }),
    ).toBeInTheDocument()

    // Host tools start collapsed (ADR 0004)
    expect(
      screen.getByRole('button', { name: '自訂謎底' }),
    ).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.getByRole('button', { name: '答案預覽' }),
    ).toHaveAttribute('aria-expanded', 'false')

    // Flip open -> next round stays uncovered (ADR 0001)
    await user.click(screen.getByRole('button', { name: '翻開題目' }))
    expect(screen.queryByRole('region', { name: '準備畫面' })).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: '輸入猜測數字' })).toBeInTheDocument()

    // Rejects duplicate digits
    await user.type(screen.getByRole('textbox', { name: '輸入猜測數字' }), '1123')
    await user.click(screen.getByRole('button', { name: '送出' }))
    expect(screen.getByRole('alert')).toHaveTextContent('數字不可重複')

    // Accepts valid unique digits
    await user.clear(screen.getByRole('textbox', { name: '輸入猜測數字' }))
    await user.type(screen.getByRole('textbox', { name: '輸入猜測數字' }), '0123')
    await user.click(screen.getByRole('button', { name: '送出' }))
    expect(screen.getAllByText('0123').length).toBeGreaterThanOrEqual(1)

    // Next round keeps stage uncovered
    await user.click(screen.getByRole('button', { name: '下一題' }))
    expect(screen.queryByRole('region', { name: '準備畫面' })).not.toBeInTheDocument()

    // Switching playMode re-covers stage
    await user.click(screen.getByRole('button', { name: '各組競速' }))
    expect(screen.getByRole('region', { name: '準備畫面' })).toBeInTheDocument()
  })

  it('shows guess input only to team captain in RaceViewerPanel', () => {
    const { rerender } = render(
      <RaceViewerPanel
        teamId="A"
        isCaptain={false}
        digitLength={4}
        maxAttempts={7}
        allowNotes
        guesses={[]}
        error={null}
        solved={false}
        onSubmitGuess={() => {}}
      />,
    )
    expect(screen.getByText('由本組隊長代表送出')).toBeInTheDocument()
    expect(
      screen.queryByRole('textbox', { name: '隊長輸入猜測數字' }),
    ).not.toBeInTheDocument()

    rerender(
      <RaceViewerPanel
        teamId="A"
        isCaptain
        digitLength={4}
        maxAttempts={7}
        allowNotes
        guesses={[]}
        error={null}
        solved={false}
        onSubmitGuess={() => {}}
      />,
    )
    expect(
      screen.getByRole('textbox', { name: '隊長輸入猜測數字' }),
    ).toBeInTheDocument()
  })
})
