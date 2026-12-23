import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EnglishWordCueApp } from './EnglishWordCueApp'
import {
  DEFAULT_TOPICS,
  RANDOM_TOPIC_OPTION,
} from './englishWordCueEngine'
import { fakePopup } from '../../test/fakePopup'

describe('EnglishWordCueApp', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('starts behind a 準備好了嗎 cover, flips open on 翻開題目, and re-covers on 下一題', async () => {
    const user = userEvent.setup()
    render(<EnglishWordCueApp channelName="word-cue-app-test-cover" />)

    const stage = screen.getByRole('region', { name: '英文聯想搶答舞台' })
    expect(stage).toHaveAttribute('data-covered', 'true')
    expect(within(stage).queryAllByTestId('word-cue-letter')).toHaveLength(0)
    expect(screen.getByRole('button', { name: /換開頭/ })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: /翻開題目/ }))
    expect(stage).toHaveAttribute('data-covered', 'false')
    expect(within(stage).getAllByTestId('word-cue-letter')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /換開頭/ })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: /下一題/ }))
    expect(stage).toHaveAttribute('data-covered', 'false')
    expect(within(stage).getAllByTestId('word-cue-letter')).toHaveLength(2)
  })

  it('renders bookend mode by default with uppercase letters and 開頭/結尾 labels (no case toggle)', async () => {
    const user = userEvent.setup()
    render(<EnglishWordCueApp channelName="word-cue-app-test-1" />)
    await user.click(screen.getByRole('button', { name: /翻開題目/ }))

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

    expect(
      screen.queryByRole('group', { name: '大小寫切換' }),
    ).not.toBeInTheDocument()
  })

  it('rerolls only the targeted bookend side when clicking 換開頭 or 換結尾', async () => {
    const user = userEvent.setup()
    render(<EnglishWordCueApp channelName="word-cue-app-test-2" />)
    await user.click(screen.getByRole('button', { name: /翻開題目/ }))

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
    await user.click(screen.getByRole('button', { name: /翻開題目/ }))

    const stage = screen.getByRole('region', { name: '英文聯想搶答舞台' })
    expect(stage).toHaveAttribute('data-mode', 'topic')
    expect(within(stage).getAllByTestId('word-cue-letter')).toHaveLength(1)
    expect(within(stage).getByText('開頭')).toBeInTheDocument()

    const topicEl = () => within(stage).getByTestId('word-cue-topic').textContent
    const letterEl = () =>
      within(stage).getByTestId('word-cue-letter').textContent

    expect(DEFAULT_TOPICS).toContain(topicEl())

    // Manual select topic via chip selector
    const targetTopic = DEFAULT_TOPICS[2]
    await user.click(screen.getByRole('button', { name: /選擇主題/ }))
    await user.click(screen.getByRole('button', { name: targetTopic }))
    expect(topicEl()).toBe(targetTopic)

    // Reroll letter keeps topic unchanged
    const beforeLetter = letterEl()
    await user.click(screen.getByRole('button', { name: /換字母/ }))
    expect(topicEl()).toBe(targetTopic)
    expect(letterEl()).not.toBe(beforeLetter)

    // Reroll topic keeps letter unchanged and resets selectedTopic back to 隨機
    const keptLetter = letterEl()
    await user.click(screen.getByRole('button', { name: /換主題/ }))
    expect(letterEl()).toBe(keptLetter)
    expect(topicEl()).not.toBe(targetTopic)
    expect(screen.getByRole('button', { name: RANDOM_TOPIC_OPTION })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    // Next round after 換主題 stays on 隨機 and opens immediately
    await user.click(screen.getByRole('button', { name: /下一題/ }))
    expect(screen.getByRole('button', { name: RANDOM_TOPIC_OPTION })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    // Custom topic input updates the displayed topic live and survives 下一題 (never shows __custom__)
    await user.click(screen.getByRole('button', { name: '自訂主題' }))
    await user.type(
      screen.getByRole('textbox', { name: '自訂主題內容' }),
      '電影名稱',
    )
    expect(within(stage).getByTestId('word-cue-topic')).toHaveTextContent(
      '電影名稱',
    )
    await user.click(screen.getByRole('button', { name: /下一題/ }))
    expect(within(stage).getByTestId('word-cue-topic')).toHaveTextContent(
      '電影名稱',
    )
    expect(within(stage).getByTestId('word-cue-topic').textContent).not.toContain(
      '__custom__',
    )
  })

  it('shows 允許重複字母 toggle only in bookend mode and hides it in topic mode', async () => {
    const user = userEvent.setup()
    render(<EnglishWordCueApp channelName="word-cue-app-test-duplicate" />)

    expect(
      screen.getByRole('checkbox', { name: '允許重複字母' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '主題＋單字母' }))
    expect(
      screen.queryByRole('checkbox', { name: '允許重複字母' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('checkbox', { name: '含全部 26 個字母' }),
    ).toBeInTheDocument()
  })

  it('shows popupBlocked alert when window.open returns null and focuses popup when allowed', async () => {
    const user = userEvent.setup()
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null)
    render(<EnglishWordCueApp channelName="word-cue-app-test-4" />)

    await user.click(screen.getByRole('button', { name: /開啟投影視窗/ }))
    expect(openSpy).toHaveBeenCalledWith(
      '',
      'party-game-projector',
      'popup=yes,width=1280,height=800',
    )
    expect(screen.getByRole('alert')).toHaveTextContent(/阻擋/)

    const popup = fakePopup()
    openSpy.mockReturnValue(popup)
    await user.click(screen.getByRole('button', { name: /開啟投影視窗/ }))
    expect(popup.focus).toHaveBeenCalled()
    expect(popup.location.href).toContain('game=english-word-cue')

    // A second click finds the window already open: no reload, explain instead
    await user.click(screen.getByRole('button', { name: /開啟投影視窗/ }))
    expect(screen.getByRole('status')).toHaveTextContent('投影視窗已開啟')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('plays topic mode with 無主題: letter only and no topic claimed', async () => {
    const user = userEvent.setup()
    render(<EnglishWordCueApp channelName="word-cue-no-topic" />)
    await user.click(screen.getByRole('button', { name: '主題＋單字母' }))
    await user.click(screen.getByRole('button', { name: '無主題' }))
    expect(screen.getByRole('region', { name: '待機畫面' })).not.toHaveTextContent('主題')
    await user.click(screen.getByRole('button', { name: /翻開題目/ }))
    await user.click(screen.getByRole('button', { name: /下一題/ }))
    expect(screen.getAllByTestId('word-cue-letter')).toHaveLength(1)
    expect(screen.queryByTestId('word-cue-topic')).not.toBeInTheDocument()
  })
})
