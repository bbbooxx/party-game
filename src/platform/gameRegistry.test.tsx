import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import { installMockBroadcastChannel } from '../test/mockBroadcastChannel'
import { getRegisteredGame, isRegisteredGameId } from './gameRegistry'
import {
  BOPOMOFO_PARTY_GAME_ID,
  BULLS_AND_COWS_GAME_ID,
  ENGLISH_WORD_CUE_GAME_ID,
  PARTY_GAMES,
  STROOP_COLOR_GAME_ID,
  TEXT_DISASSEMBLE_GAME_ID,
} from './games'
import { ModeToggleBar } from './ModeToggleBar'
import { ProjectorControlCard } from './ProjectorControlCard'

describe('Platform game registry & navigation', () => {
  it('keeps the navigation order and registers every PARTY_GAMES entry', () => {
    const names = PARTY_GAMES.map((g) => g.name)
    expect(names).toEqual([
      '文字解體',
      '瞎拼英文',
      '算什麼東西',
      '不可以色色',
      '1A2B',
      '詞擅團體',
      '頭尾拼字',
      '選我正解',
      '誰是臥底',
      '發牌員',
    ])

    for (const game of PARTY_GAMES) {
      expect(isRegisteredGameId(game.id)).toBe(true)
      const registered = getRegisteredGame(game.id)
      expect(typeof registered.renderHost).toBe('function')
      expect(typeof registered.renderProjector).toBe('function')
    }

    expect(isRegisteredGameId('non-existent-game')).toBe(false)
    expect(getRegisteredGame('non-existent-game')).toBe(
      getRegisteredGame(TEXT_DISASSEMBLE_GAME_ID),
    )
  })

  it('renders nav buttons in order', () => {
    window.history.replaceState({}, '', '/')
    render(<App mode="host" channelName="nav-group-test" />)

    const nav = screen.getByRole('navigation', { name: '遊戲選單' })
    const gameButtons = within(nav)
      .getAllByRole('button')
      .filter((btn) => !btn.textContent?.includes('裝置互動'))

    expect(gameButtons.map((btn) => btn.textContent)).toEqual([
      '文字解體',
      '瞎拼英文',
      '算什麼東西',
      '不可以色色',
      '1A2B',
      '詞擅團體',
      '頭尾拼字',
      '選我正解',
      '誰是臥底',
      '發牌員',
    ])
  })
})

describe('Action row buttons', () => {
  const ICONS = { 翻開題目: 'eye', 公布解答: 'sparkles', 下一題: 'dices' }

  it.each(PARTY_GAMES.map((g) => [g.name, g.id]))(
    '%s: same action uses the same icon, and 下一題 becomes primary after the reveal',
    (_name, id) => {
      render(getRegisteredGame(id).renderHost(`actions-${id}`))
      const check = () => {
        for (const [label, icon] of Object.entries(ICONS)) {
          const button = screen.queryByRole('button', { name: label })
          if (button) expect(button.querySelector('svg')).toHaveClass(`lucide-${icon}`)
        }
      }
      check()
      const start = screen.queryByRole('button', { name: /^(翻開題目|開始播放)$/ })
      if (start) fireEvent.click(start)
      check()
      const reveal = screen.queryByRole('button', { name: '公布解答' })
      if (!reveal) return
      const primaryColor = reveal.style.backgroundColor
      expect(primaryColor).toBe('rgb(47, 59, 82)')
      fireEvent.click(reveal)
      check()
      // 下一題 takes over as the primary step once the answer is out
      expect(screen.getByRole('button', { name: '下一題' }).style.backgroundColor).toBe(primaryColor)
    },
  )
})

describe('同步投影 default (ADR 0003)', () => {
  it.each(PARTY_GAMES.filter((g) => g.status === 'active').map((g) => g.id))(
    '%s: starts ON with nothing but the cover on the audience screen',
    (id) => {
      const restore = installMockBroadcastChannel()
      try {
        const game = getRegisteredGame(id)
        render(<div data-testid="host">{game.renderHost(`default-on-${id}`)}</div>)
        render(<div data-testid="audience">{game.renderProjector(`default-on-${id}`, undefined)}</div>)
        const host = within(screen.getByTestId('host'))
        const cover = () =>
          within(screen.getByTestId('audience')).queryByRole('region', { name: '準備畫面' })
        const projecting = host.getByRole('checkbox', { name: '同步投影' })
        expect(projecting).toBeChecked()
        expect(cover()).toBeInTheDocument()

        // Turning it off and on again must not open the question on either screen
        fireEvent.click(projecting)
        fireEvent.click(projecting)
        expect(cover()).toBeInTheDocument()
        expect(host.getByRole('region', { name: '準備畫面' })).toBeInTheDocument()

        const flip = host.queryByRole('button', { name: '翻開題目' })
        if (flip) {
          fireEvent.click(flip)
          expect(cover()).not.toBeInTheDocument()
        }
      } finally {
        cleanup()
        restore()
      }
    },
  )

  it.each(PARTY_GAMES.filter((g) => g.status === 'active').map((g) => g.id))(
    'opening a second host page on %s does not take over the audience screen',
    (id) => {
      const restore = installMockBroadcastChannel()
      window.history.replaceState({}, '', `/?game=${STROOP_COLOR_GAME_ID}`)
      try {
        render(<div data-testid="host"><App mode="host" channelName="two-hosts" /></div>)
        render(<div data-testid="audience"><App mode="projector" channelName="two-hosts" /></div>)
        fireEvent.click(within(screen.getByTestId('host')).getByRole('button', { name: '翻開題目' }))
        const audience = within(screen.getByTestId('audience'))
        expect(audience.getByTestId('stroop-word')).toBeInTheDocument()

        window.history.replaceState({}, '', `/?game=${id}`)
        render(<App mode="host" channelName="two-hosts" />)
        expect(audience.getByTestId('stroop-word')).toBeInTheDocument()
      } finally {
        cleanup()
        restore()
        window.history.replaceState({}, '', '/')
      }
    },
  )

  it.each([
    ...PARTY_GAMES.filter((g) => !['flash-math', 'live-vote', 'undercover', 'card-dealer'].includes(g.id)).map(
      (g) => [g.id, '翻開題目'],
    ),
    ['card-dealer', '翻一張公牌'],
  ])('%s: after a host reload, switching 同步投影 off clears the old picture', (id, open) => {
    const restore = installMockBroadcastChannel()
    window.history.replaceState({}, '', `/?game=${id}`)
    try {
      render(<div data-testid="audience"><App mode="projector" channelName="reload" /></div>)
      const before = render(<App mode="host" channelName="reload" />)
      const cover = () =>
        within(screen.getByTestId('audience')).queryByRole('region', { name: '準備畫面' })
      fireEvent.click(before.getByRole('button', { name: open }))
      expect(cover()).not.toBeInTheDocument()
      before.unmount()
      render(<App mode="host" channelName="reload" />)
      fireEvent.click(screen.getByRole('checkbox', { name: '同步投影' }))
      expect(cover()).toBeInTheDocument()
    } finally {
      cleanup()
      restore()
      window.history.replaceState({}, '', '/')
    }
  })

  it('不可以色色: changing settings behind the cover shows the audience nothing', () => {
    const restore = installMockBroadcastChannel()
    try {
      const game = getRegisteredGame(STROOP_COLOR_GAME_ID)
      render(<div data-testid="host">{game.renderHost('stroop-cover')}</div>)
      render(<div data-testid="audience">{game.renderProjector('stroop-cover', undefined)}</div>)
      const group = within(screen.getByTestId('host')).getByRole('group', { name: '語言版本' })
      for (const button of within(group).getAllByRole('button')) fireEvent.click(button)
      expect(within(screen.getByTestId('audience')).queryByTestId('stroop-word')).not.toBeInTheDocument()
    } finally {
      cleanup()
      restore()
    }
  })
})

describe('ModeToggleBar', () => {
  it.each([
    [BOPOMOFO_PARTY_GAME_ID, '玩法模式', '雙注音', '主題＋單注音'],
    [ENGLISH_WORD_CUE_GAME_ID, '玩法模式', '開頭＋結尾', '主題＋單字母'],
    [BULLS_AND_COWS_GAME_ID, '對戰模式', '輪流接力', '各組競速'],
  ])('%s: sits below 裝置投影 and the cover names the current mode (ADR 0002)', (id, label, first, second) => {
    render(getRegisteredGame(id).renderHost(`mode-row-${id}`))
    const cover = () => screen.getByRole('region', { name: '準備畫面' })
    const projectorSwitch = screen.getByRole('checkbox', { name: /同步投影/ })
    const group = screen.getByRole('group', { name: label })
    expect(
      projectorSwitch.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    expect(cover()).toHaveTextContent(`${first}・`)
    fireEvent.click(within(group).getByRole('button', { name: second }))
    expect(cover()).toHaveTextContent(`${second}・`)
    // The stage only names the mode; it must not offer a switch to the audience
    expect(within(cover()).queryByRole('button')).not.toBeInTheDocument()
  })

  it('1A2B projector does not guess a mode before the host syncs', () => {
    render(getRegisteredGame(BULLS_AND_COWS_GAME_ID).renderProjector('bac-await', undefined))
    expect(screen.getByRole('region', { name: '準備畫面' })).toHaveTextContent('準備中，請稍候')
  })

  it('toggles active option and exposes aria-pressed accurately', () => {
    const onChange = vi.fn()
    render(
      <ModeToggleBar
        label="測試模式"
        value="a"
        onChange={onChange}
        options={[
          { value: 'a', label: '選項甲' },
          { value: 'b', label: '選項乙' },
        ]}
      />,
    )

    expect(screen.getByRole('group', { name: '測試模式' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '選項甲' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: '選項乙' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )

    fireEvent.click(screen.getByRole('button', { name: '選項乙' }))
    expect(onChange).toHaveBeenCalledWith('b')
  })
})

describe('ProjectorControlCard', () => {
  it('displays 待機中 / 投影中 pill and toggles 同步投影 switch cleanly (ADR 0003)', () => {
    const onToggle = vi.fn()
    const noop = () => {}
    const { rerender } = render(
      <ProjectorControlCard
        isProjecting={false}
        onToggleProjecting={onToggle}
        isFullscreen={false}
        onToggleFullscreen={noop}
        onOpenProjector={noop}
        windowNotice={null}
      />,
    )
    expect(screen.getByTestId('projector-status-badge')).toHaveTextContent(
      '待機中',
    )
    expect(screen.getByTestId('projector-status-badge')).toHaveAttribute(
      'data-status',
      'standby',
    )
    const toggle = screen.getByRole('checkbox', { name: '同步投影' })
    expect(toggle).not.toBeChecked()
    fireEvent.click(toggle)
    expect(onToggle).toHaveBeenCalledTimes(1)

    expect(
      screen.queryByRole('button', { name: /推送目前草稿|回到待機/ }),
    ).not.toBeInTheDocument()

    rerender(
      <ProjectorControlCard
        isProjecting
        onToggleProjecting={onToggle}
        isFullscreen={false}
        onToggleFullscreen={noop}
        onOpenProjector={noop}
        windowNotice={null}
      />,
    )
    expect(screen.getByTestId('projector-status-badge')).toHaveTextContent(
      '投影中',
    )
    expect(screen.getByTestId('projector-status-badge')).toHaveAttribute(
      'data-status',
      'projecting',
    )
    expect(screen.getByRole('checkbox', { name: '同步投影' })).toBeChecked()
  })

  it('triggers openProjector and renders popupBlocked alert when set', () => {
    const onOpen = vi.fn()
    const onToggle = vi.fn()
    const onFullscreen = vi.fn()

    render(
      <ProjectorControlCard
        isProjecting
        onToggleProjecting={onToggle}
        statusLabel="投票進行中・已收 3 票"
        isFullscreen={false}
        onToggleFullscreen={onFullscreen}
        onOpenProjector={onOpen}
        windowNotice={{ result: 'blocked', label: '投影視窗' }}
      />,
    )

    expect(screen.getByTestId('projector-status-badge')).toHaveTextContent(
      '投票進行中・已收 3 票',
    )
    fireEvent.click(screen.getByRole('button', { name: /開啟投影視窗/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: '同步投影' }))

    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onToggle).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('alert')).toHaveTextContent('阻擋了彈出視窗')
  })
})
