import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ALL_BOPOMOFO_POOL,
  DEFAULT_TOPICS,
  INITIAL_BOPOMOFO_POOL,
} from './bopomofoEngine'
import { BopomofoPartyApp } from './BopomofoPartyApp'
import { fakePopup } from '../../test/fakePopup'

function getDisplayedSymbols(): string[] {
  const stage = screen.getByRole('region', { name: '注音搶答舞台' })
  return within(stage)
    .getAllByTestId('bopomofo-symbol')
    .map((el) => el.textContent ?? '')
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('BopomofoPartyApp', () => {
  it('starts behind a 準備好了嗎 cover, flips open on 翻開題目, and re-covers on 下一題', async () => {
    const user = userEvent.setup()
    render(<BopomofoPartyApp channelName="bopomofo-app-cover" />)

    const stage = screen.getByRole('region', { name: '注音搶答舞台' })
    expect(stage).toHaveAttribute('data-covered', 'true')
    expect(within(stage).queryAllByTestId('bopomofo-symbol')).toHaveLength(0)
    expect(screen.getByRole('button', { name: /換左邊/ })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: /翻開題目/ }))
    expect(stage).toHaveAttribute('data-covered', 'false')
    expect(getDisplayedSymbols()).toHaveLength(2)
    expect(screen.getByRole('button', { name: /換左邊/ })).toBeEnabled()

    const firstSymbols = getDisplayedSymbols()
    await user.click(screen.getByRole('button', { name: /下一題/ }))
    expect(stage).toHaveAttribute('data-covered', 'false')
    expect(getDisplayedSymbols()).toHaveLength(2)
    expect(getDisplayedSymbols().join('')).not.toBe(firstSymbols.join(''))
  })

  it('renders pair mode with two distinct Zhuyin symbols from the 24-symbol initial pool and updates on 下一題', async () => {
    const user = userEvent.setup()
    render(<BopomofoPartyApp channelName="bopomofo-app-pair" />)
    await user.click(screen.getByRole('button', { name: /翻開題目/ }))

    const stage = screen.getByRole('region', { name: '注音搶答舞台' })
    expect(stage).toHaveAttribute('data-mode', 'pair')

    const initialSymbols = getDisplayedSymbols()
    expect(initialSymbols).toHaveLength(2)
    expect(initialSymbols[0]).not.toBe(initialSymbols[1])
    for (const s of initialSymbols) {
      expect(INITIAL_BOPOMOFO_POOL).toContain(s)
    }

    await user.click(screen.getByRole('button', { name: /下一題/ }))
    const nextSymbols = getDisplayedSymbols()
    expect(nextSymbols).toHaveLength(2)
    expect(nextSymbols[0]).not.toBe(nextSymbols[1])
    expect(nextSymbols.join('')).not.toBe(initialSymbols.join(''))
  })

  it('supports rerolling only the left or right symbol in pair mode', async () => {
    const user = userEvent.setup()
    render(<BopomofoPartyApp channelName="bopomofo-app-reroll" />)
    await user.click(screen.getByRole('button', { name: /翻開題目/ }))

    const initial = getDisplayedSymbols()
    await user.click(screen.getByRole('button', { name: /換左邊/ }))
    const afterLeft = getDisplayedSymbols()
    expect(afterLeft[0]).not.toBe(initial[0])
    expect(afterLeft[1]).toBe(initial[1])
    expect(afterLeft[0]).not.toBe(afterLeft[1])

    await user.click(screen.getByRole('button', { name: /換右邊/ }))
    const afterRight = getDisplayedSymbols()
    expect(afterRight[0]).toBe(afterLeft[0])
    expect(afterRight[1]).not.toBe(afterLeft[1])
    expect(afterRight[1]).not.toBe(afterRight[0])
  })

  it('toggles allow duplicate and include all 37 Zhuyin switches', async () => {
    const user = userEvent.setup()
    render(<BopomofoPartyApp channelName="bopomofo-app-toggles" />)

    const allowDupSwitch = screen.getByRole('checkbox', {
      name: /允許重複注音/,
    })
    const includeAllSwitch = screen.getByRole('checkbox', {
      name: /含全部 37 個注音/,
    })

    expect(allowDupSwitch).not.toBeChecked()
    expect(includeAllSwitch).not.toBeChecked()

    await user.click(allowDupSwitch)
    expect(allowDupSwitch).toBeChecked()

    await user.click(includeAllSwitch)
    expect(includeAllSwitch).toBeChecked()

    // With deterministic random returning 0.999, next round picks from full 37 pool including 'ㄦ'
    await user.click(screen.getByRole('button', { name: /翻開題目/ }))
    vi.spyOn(Math, 'random').mockReturnValue(0.999)
    await user.click(screen.getByRole('button', { name: /下一題/ }))
    const symbols = getDisplayedSymbols()
    expect(symbols).toHaveLength(2)
    expect(ALL_BOPOMOFO_POOL).toContain(symbols[0])
    expect(symbols[0]).toBe('ㄦ')
    expect(symbols[1]).toBe('ㄦ')
  })

  it('switches to topic + single symbol mode, supports manual topic selection, and 換主題', async () => {
    const user = userEvent.setup()
    render(<BopomofoPartyApp channelName="bopomofo-app-topic" />)

    await user.click(screen.getByRole('button', { name: /主題＋單注音/ }))
    await user.click(screen.getByRole('button', { name: /翻開題目/ }))

    const stage = screen.getByRole('region', { name: '注音搶答舞台' })
    expect(stage).toHaveAttribute('data-mode', 'topic')
    expect(getDisplayedSymbols()).toHaveLength(1)

    const topicLabel = within(stage).getByTestId('bopomofo-topic')
    expect(DEFAULT_TOPICS).toContain(topicLabel.textContent)

    // Reroll buttons for pair mode should be hidden in topic mode
    expect(
      screen.queryByRole('button', { name: /換左邊/ }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /換右邊/ }),
    ).not.toBeInTheDocument()

    // Manually select a topic via chip selector
    await user.click(screen.getByRole('button', { name: /選擇主題/ }))
    await user.click(screen.getByRole('button', { name: '動物' }))
    expect(within(stage).getByTestId('bopomofo-topic')).toHaveTextContent(
      '動物',
    )

    // Switch back to random and click 換主題 -> symbol stays the same, topic changes
    await user.click(screen.getByRole('button', { name: '隨機' }))
    const symbolBefore = getDisplayedSymbols()[0]
    const topicBefore = within(stage).getByTestId('bopomofo-topic').textContent
    await user.click(screen.getByRole('button', { name: /換主題/ }))
    expect(getDisplayedSymbols()[0]).toBe(symbolBefore)
    expect(within(stage).getByTestId('bopomofo-topic').textContent).not.toBe(
      topicBefore,
    )

    // Click 換注音 -> topic stays the same, symbol changes
    const topicBeforeSymbolReroll =
      within(stage).getByTestId('bopomofo-topic').textContent
    const symbolBeforeReroll = getDisplayedSymbols()[0]
    await user.click(screen.getByRole('button', { name: /換注音/ }))
    expect(within(stage).getByTestId('bopomofo-topic').textContent).toBe(
      topicBeforeSymbolReroll,
    )
    expect(getDisplayedSymbols()[0]).not.toBe(symbolBeforeReroll)

    // Custom topic input updates the displayed topic live and survives 下一題 (never shows __custom__)
    await user.click(screen.getByRole('button', { name: '自訂主題' }))
    await user.type(
      screen.getByRole('textbox', { name: '自訂主題內容' }),
      '辦公室同事',
    )
    expect(within(stage).getByTestId('bopomofo-topic')).toHaveTextContent(
      '辦公室同事',
    )
    await user.click(screen.getByRole('button', { name: /下一題/ }))
    expect(within(stage).getByTestId('bopomofo-topic')).toHaveTextContent(
      '辦公室同事',
    )
    expect(within(stage).getByTestId('bopomofo-topic').textContent).not.toContain(
      '__custom__',
    )

    // Clicking 換主題 resets selected topic back to 隨機 so next round stays random
    await user.click(screen.getByRole('button', { name: /換主題/ }))
    expect(
      screen.getByRole('button', { name: '隨機' }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(within(stage).getByTestId('bopomofo-topic').textContent).not.toBe(
      '辦公室同事',
    )
  })

  it('opens projector window as a popup matching TextDisassembleApp (no noopener)', async () => {
    const user = userEvent.setup()
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null)

    render(<BopomofoPartyApp channelName="bopomofo-app-open" />)
    await user.click(screen.getByRole('button', { name: /開啟投影視窗/ }))

    expect(openSpy).toHaveBeenCalledTimes(1)
    const [, windowName, features] = openSpy.mock.calls[0]
    expect(windowName).toBe('party-game-projector')
    expect(String(features)).toContain('popup=yes')
    expect(String(features)).not.toContain('noopener')
    expect(screen.getByRole('alert')).toHaveTextContent(
      '瀏覽器阻擋了彈出視窗，請允許此網站開啟新視窗後再試一次。',
    )

    const popup = fakePopup()
    openSpy.mockReturnValue(popup)
    await user.click(screen.getByRole('button', { name: /開啟投影視窗/ }))
    expect(popup.location.href).toContain('game=bopomofo-party')
    expect(popup.location.href).toContain('mode=projector')
    expect(popup.focus).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('plays topic mode with 無主題: symbol only, no topic claimed, and stays that way on 下一題', async () => {
    const user = userEvent.setup()
    render(<BopomofoPartyApp channelName="bopomofo-no-topic" />)
    await user.click(screen.getByRole('button', { name: /主題＋單注音/ }))
    await user.click(screen.getByRole('button', { name: '無主題' }))
    expect(screen.getByRole('region', { name: '準備畫面' })).toHaveTextContent('單注音・下一題')
    expect(screen.getByRole('region', { name: '準備畫面' })).not.toHaveTextContent('主題')
    await user.click(screen.getByRole('button', { name: /翻開題目/ }))
    const [before] = getDisplayedSymbols()
    await user.click(screen.getByRole('button', { name: /下一題/ }))
    expect(getDisplayedSymbols()).toHaveLength(1)
    expect(getDisplayedSymbols()[0]).not.toBe(before)
    expect(screen.queryByTestId('bopomofo-topic')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /換主題/ })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: '隨機' }))
    expect(screen.getByTestId('bopomofo-topic')).toBeInTheDocument()
  })
})
