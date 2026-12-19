import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EnglishWordCueApp } from './EnglishWordCueApp'
import { DEFAULT_TOPICS } from './englishWordCueEngine'

describe('EnglishWordCueApp', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders bookend mode by default with 開頭/結尾 labels and supports case switching', async () => {
    const user = userEvent.setup()
    render(<EnglishWordCueApp channelName="word-cue-app-test-1" />)

    const stage = screen.getByRole('region', { name: '英文聯想搶答舞台' })
    expect(stage).toHaveAttribute('data-mode', 'bookend')
    expect(within(stage).getByText('開頭')).toBeInTheDocument()
    expect(within(stage).getByText('結尾')).toBeInTheDocument()

    const initialLetters = within(stage)
      .getAllByTestId('word-cue-letter')
      .map((el) => el.textContent ?? '')
    expect(initialLetters).toHaveLength(2)
    expect(initialLetters[0]).toMatch(/^[A-Z]$/)
    expect(initialLetters[1]).toMatch(/^[A-Z]$/)

    // Switch to lowercase
    await user.click(screen.getByRole('button', { name: '全小寫' }))
    const lowerLetters = within(stage)
      .getAllByTestId('word-cue-letter')
      .map((el) => el.textContent ?? '')
    expect(lowerLetters).toEqual(initialLetters.map((l) => l.toLowerCase()))

    // Switch back to uppercase
    await user.click(screen.getByRole('button', { name: '全大寫' }))
    const upperLetters = within(stage)
      .getAllByTestId('word-cue-letter')
      .map((el) => el.textContent ?? '')
    expect(upperLetters).toEqual(initialLetters)
  })

  it('rerolls only the targeted bookend side when clicking 換開頭 or 換結尾', async () => {
    const user = userEvent.setup()
    render(<EnglishWordCueApp channelName="word-cue-app-test-2" />)

    const getLetters = () =>
      within(screen.getByRole('region', { name: '英文聯想搶答舞台' }))
        .getAllByTestId('word-cue-letter')
        .map((el) => el.textContent)

    const before = getLetters()
    await user.click(screen.getByRole('button', { name: /換開頭/ }))
    const afterStart = getLetters()
    expect(afterStart[1]).toBe(before[1])
    expect(afterStart[0]).not.toBe(before[0])

    await user.click(screen.getByRole('button', { name: /換結尾/ }))
    const afterEnd = getLetters()
    expect(afterEnd[0]).toBe(afterStart[0])
    expect(afterEnd[1]).not.toBe(afterStart[1])
  })

  it('switches to topic mode, allows manual topic selection, 換主題, and 換字母', async () => {
    const user = userEvent.setup()
    render(<EnglishWordCueApp channelName="word-cue-app-test-3" />)

    await user.click(screen.getByRole('button', { name: '主題＋單字母' }))

    const stage = screen.getByRole('region', { name: '英文聯想搶答舞台' })
    expect(stage).toHaveAttribute('data-mode', 'topic')
    expect(within(stage).getAllByTestId('word-cue-letter')).toHaveLength(1)
    expect(within(stage).getByText('開頭')).toBeInTheDocument()

    const topicEl = () => within(stage).getByTestId('word-cue-topic').textContent
    const letterEl = () =>
      within(stage).getByTestId('word-cue-letter').textContent

    expect(DEFAULT_TOPICS).toContain(topicEl())

    // Manual select topic
    const targetTopic = DEFAULT_TOPICS[2]
    await user.selectOptions(
      screen.getByRole('combobox', { name: '主題選擇' }),
      targetTopic,
    )
    expect(topicEl()).toBe(targetTopic)

    // Reroll letter keeps topic unchanged
    const beforeLetter = letterEl()
    await user.click(screen.getByRole('button', { name: /換字母/ }))
    expect(topicEl()).toBe(targetTopic)
    expect(letterEl()).not.toBe(beforeLetter)

    // Reroll topic keeps letter unchanged
    const keptLetter = letterEl()
    await user.click(screen.getByRole('button', { name: /換主題/ }))
    expect(letterEl()).toBe(keptLetter)
    expect(topicEl()).not.toBe(targetTopic)
  })

  it('shows popupBlocked alert when window.open returns null and focuses popup when allowed', async () => {
    const user = userEvent.setup()
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null)
    render(<EnglishWordCueApp channelName="word-cue-app-test-4" />)

    await user.click(screen.getByRole('button', { name: /開啟投影視窗/ }))
    expect(openSpy).toHaveBeenCalledWith(
      expect.stringContaining('game=english-word-cue'),
      'party-game-projector',
      'popup=yes,width=1280,height=720',
    )
    expect(screen.getByRole('alert')).toHaveTextContent(/阻擋/)

    const focusSpy = vi.fn()
    openSpy.mockReturnValue({ focus: focusSpy } as unknown as Window)
    await user.click(screen.getByRole('button', { name: /開啟投影視窗/ }))
    expect(focusSpy).toHaveBeenCalled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
