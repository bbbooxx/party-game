import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import { getRegisteredGame, isRegisteredGameId } from './gameRegistry'
import { PARTY_GAMES, TEXT_DISASSEMBLE_GAME_ID } from './games'
import { ModeToggleBar, SoloHostModeToggle } from './ModeToggleBar'
import { ProjectorControlCard } from './ProjectorControlCard'

describe('Platform game registry & grouped navigation', () => {
  it('orders puzzle games before prompt games and registers every PARTY_GAMES entry', () => {
    const names = PARTY_GAMES.map((g) => g.name)
    expect(names).toEqual([
      '文字解體',
      '瞎拼英文',
      '算什麼東西',
      '不可以色色',
      '詞擅團體',
      '頭尾拼字',
      '現場投票',
    ])

    const categories = PARTY_GAMES.map((g) => g.category)
    expect(categories).toEqual([
      'puzzle',
      'puzzle',
      'puzzle',
      'puzzle',
      'prompt',
      'prompt',
      'prompt',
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

  it('renders grouped nav buttons in order with a single category divider', () => {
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
      '詞擅團體',
      '頭尾拼字',
      '現場投票',
    ])

    const dividers = nav.querySelectorAll('span[aria-hidden="true"]')
    expect(dividers).toHaveLength(1)
  })
})

describe('ModeToggleBar & SoloHostModeToggle', () => {
  it('toggles active option and exposes aria-pressed accurately', () => {
    const onChange = vi.fn()
    render(
      <ModeToggleBar
        ariaLabel="測試模式"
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

  it('renders standard 單機遊玩 and 主持人控制台 options via SoloHostModeToggle', () => {
    const onChange = vi.fn()
    render(<SoloHostModeToggle value="solo" onChange={onChange} />)

    expect(screen.getByRole('button', { name: '單機遊玩' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    fireEvent.click(screen.getByRole('button', { name: '主持人控制台' }))
    expect(onChange).toHaveBeenCalledWith('host')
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
        popupBlocked={false}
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
        popupBlocked={false}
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
        popupBlocked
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
