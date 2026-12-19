import { afterEach, describe, expect, it, vi } from 'vitest'
import { MockBroadcastChannel } from '../test/mockBroadcastChannel'
import { createSyncChannel, type SyncMessage } from './syncChannel'

const originalBroadcastChannel = globalThis.BroadcastChannel

afterEach(() => {
  MockBroadcastChannel.reset()
  Object.defineProperty(globalThis, 'BroadcastChannel', {
    writable: true,
    configurable: true,
    value: originalBroadcastChannel,
  })
  window.localStorage.clear()
  window.history.replaceState({}, '', '/')
  vi.restoreAllMocks()
})

describe('createSyncChannel', () => {
  it('delivers messages across endpoints via BroadcastChannel and stops after close', () => {
    Object.defineProperty(globalThis, 'BroadcastChannel', {
      writable: true,
      configurable: true,
      value: MockBroadcastChannel,
    })

    const host = createSyncChannel('test-channel')
    const projector = createSyncChannel('test-channel')

    const hostReceived: SyncMessage[] = []
    const projectorReceived: SyncMessage[] = []

    host.subscribe((msg) => hostReceived.push(msg))
    projector.subscribe((msg) => projectorReceived.push(msg))

    projector.postMessage({ type: 'PROJECTOR_READY', gameId: 'text-disassemble' })
    expect(hostReceived).toEqual([
      { type: 'PROJECTOR_READY', gameId: 'text-disassemble' },
    ])
    expect(projectorReceived).toEqual([])

    host.postMessage({ type: 'SET_STANDBY', gameId: 'text-disassemble' })
    expect(projectorReceived).toEqual([
      { type: 'SET_STANDBY', gameId: 'text-disassemble' },
    ])

    host.postMessage({ type: 'SWITCH_GAME', gameId: 'bopomofo-party' })
    expect(projectorReceived).toEqual([
      { type: 'SET_STANDBY', gameId: 'text-disassemble' },
      { type: 'SWITCH_GAME', gameId: 'bopomofo-party' },
    ])

    projector.close()
    host.postMessage({ type: 'SET_STANDBY', gameId: 'text-disassemble' })
    expect(projectorReceived).toHaveLength(2)

    host.close()
  })

  it('falls back to localStorage storage events when BroadcastChannel is unavailable', () => {
    Object.defineProperty(globalThis, 'BroadcastChannel', {
      writable: true,
      configurable: true,
      value: undefined,
    })

    const sender = createSyncChannel('fallback-channel')
    const receiver = createSyncChannel('fallback-channel')

    const received: SyncMessage[] = []
    receiver.subscribe((msg) => received.push(msg))

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem')
    sender.postMessage({ type: 'PROJECTOR_READY', gameId: 'text-disassemble' })

    expect(setItemSpy).toHaveBeenCalled()
    const [storageKey, serializedValue] = setItemSpy.mock.calls[0]

    // Simulate browser firing storage event in another tab
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: storageKey,
        newValue: serializedValue,
      }),
    )

    expect(received).toEqual([
      { type: 'PROJECTOR_READY', gameId: 'text-disassemble' },
    ])

    sender.close()
    receiver.close()
  })

  it('rejects malformed messages missing gameId or SYNC_STATE state field', () => {
    Object.defineProperty(globalThis, 'BroadcastChannel', {
      writable: true,
      configurable: true,
      value: MockBroadcastChannel,
    })

    const receiver = createSyncChannel('validation-channel')
    const rawSender = new MockBroadcastChannel('validation-channel')
    const received: SyncMessage[] = []
    receiver.subscribe((msg) => received.push(msg))

    rawSender.postMessage({ type: 'SET_STANDBY' })
    rawSender.postMessage({ type: 'SWITCH_GAME', gameId: 123 })
    rawSender.postMessage({ type: 'SYNC_STATE', gameId: 'flash-math' })
    expect(received).toEqual([])

    rawSender.postMessage({
      type: 'SYNC_STATE',
      gameId: 'flash-math',
      state: { phase: 'standby' },
    })
    expect(received).toEqual([
      {
        type: 'SYNC_STATE',
        gameId: 'flash-math',
        state: { phase: 'standby' },
      },
    ])

    rawSender.close()
    receiver.close()
  })

  it('scopes localStorage fallback key by pathname to isolate subpath deployments', () => {
    Object.defineProperty(globalThis, 'BroadcastChannel', {
      writable: true,
      configurable: true,
      value: undefined,
    })

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem')

    window.history.replaceState({}, '', '/app-a/')
    const channelA = createSyncChannel('shared-channel')
    channelA.postMessage({ type: 'SET_STANDBY', gameId: 'flash-math' })
    const keyA = setItemSpy.mock.calls[0]?.[0]

    window.history.replaceState({}, '', '/app-b/')
    const channelB = createSyncChannel('shared-channel')
    channelB.postMessage({ type: 'SET_STANDBY', gameId: 'flash-math' })
    const keyB = setItemSpy.mock.calls[1]?.[0]

    expect(keyA).toContain('/app-a/')
    expect(keyB).toContain('/app-b/')
    expect(keyA).not.toBe(keyB)

    channelA.close()
    channelB.close()
  })
})
