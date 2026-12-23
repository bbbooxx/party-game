import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { createMockRoomHub, type RoomMessage, type RoomPeerRole } from './platform/roomSync'
import { installMockBroadcastChannel } from './test/mockBroadcastChannel'

let restoreBroadcastChannel: (() => void) | null = null

beforeEach(() => {
  restoreBroadcastChannel = installMockBroadcastChannel()
  window.localStorage.clear()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  restoreBroadcastChannel?.()
  window.localStorage.clear()
  window.history.replaceState({}, '', '/')
})

/** A host page and the phone of 阿明, with 搶答 open. `net.hold` keeps the phone's 舉手 on the way. */
function setup() {
  const hub = createMockRoomHub()
  const net: { hold: boolean; held: (() => void)[] } = { hold: false, held: [] }
  const factory = (_id: string, role: RoomPeerRole) => {
    const transport = hub.connect(role)
    return {
      ...transport,
      send: (msg: RoomMessage) => {
        if (msg.kind === 'buzz' && net.hold) net.held.push(() => void transport.send(msg))
        else void transport.send(msg)
      },
    }
  }
  const pages = (phoneKey: number, hasManager = false) => (
    <>
      <div data-testid="host">
        <App mode="host" channelName="buzz-host" createRoomTransport={factory} />
      </div>
      <div data-testid="phone">
        <App
          key={phoneKey}
          mode="projector"
          channelName="buzz-phone"
          roomId="AB3K"
          createRoomTransport={factory}
        />
      </div>
      <div data-testid="manager">
        {hasManager && <App roomId="AB3K" createRoomTransport={factory} />}
      </div>
    </>
  )
  const { rerender } = render(pages(1))
  const [host, phone, manager] = ['host', 'phone', 'manager'].map((id) =>
    within(screen.getByTestId(id)),
  )
  const other = hub.connect('viewer')
  const send = (...messages: RoomMessage[]) =>
    act(() => messages.forEach((m) => void other.send(m)))
  const clickHost = (name: string | RegExp) =>
    fireEvent.click(host.getByRole('button', { name }))

  clickHost('裝置互動')
  clickHost('建立互動房間')
  clickHost('關閉視窗')
  send({ kind: 'roster_request' })
  fireEvent.change(phone.getByRole('textbox', { name: /名稱/ }), { target: { value: '阿明' } })
  fireEvent.click(phone.getByRole('button', { name: '加入房間' }))
  send({ kind: 'roster_command', command: { action: 'set_buzz_enabled', enabled: true } })
  clickHost('開放搶答')
  return {
    net,
    phone,
    manager,
    send,
    clickHost,
    order: () => host.getByRole('region', { name: '舉手順序' }),
    raise: () => fireEvent.click(phone.getByRole('button', { name: '舉手搶答' })),
    button: () =>
      within(phone.getByRole('region', { name: '舉手搶答控制列' })).getByRole('button'),
    reloadPhone: () => rerender(pages(2)),
    openManager: () => {
      window.history.replaceState({}, '', '/?mode=roster')
      rerender(pages(1, true))
    },
  }
}

describe('搶答', () => {
  it('a 舉手 that never arrives does not leave the phone stuck', async () => {
    const { net, raise, button, order } = setup()
    net.hold = true
    raise()
    expect(button()).toHaveTextContent('舉手中…')
    expect(button()).toBeDisabled()
    await act(() => vi.advanceTimersByTimeAsync(3000))
    net.hold = false
    raise()
    expect(button()).toHaveTextContent('已舉手')
    expect(order()).toHaveTextContent('1.阿明')
  })

  it('a 舉手 that arrives after 鎖定搶答 does not count, and the phone says so', () => {
    const { net, raise, button, order, clickHost } = setup()
    net.hold = true
    raise()
    clickHost('鎖定搶答')
    expect(button()).toHaveTextContent('等待主持人開放…')
    act(() => net.held.forEach((deliver) => deliver()))
    expect(button()).toHaveTextContent('等待主持人開放…')
    expect(order()).not.toHaveTextContent('阿明')
  })

  it('a reloaded phone still shows 已舉手, until the host clears the order', () => {
    const { raise, button, reloadPhone, clickHost } = setup()
    raise()
    reloadPhone()
    expect(button()).toHaveTextContent('已舉手')
    clickHost('鎖定搶答')
    clickHost('開放搶答')
    expect(button()).toHaveTextContent('已舉手')
    clickHost(/^清空順序/)
    expect(button()).toHaveTextContent('舉手搶答')
  })

  it('a 主控台 opened later shows how many hands are up', () => {
    const { raise, openManager, manager } = setup()
    raise()
    openManager()
    expect(manager.getByRole('button', { name: '清空順序（1）' })).toBeEnabled()
  })
})
