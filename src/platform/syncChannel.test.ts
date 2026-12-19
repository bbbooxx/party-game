import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSyncChannel, type SyncMessage } from './syncChannel'

class FakeBroadcastChannel {
  static channels = new Map<string, Set<FakeBroadcastChannel>>()
  readonly name: string
  onmessage: ((event: MessageEvent) => void) | null = null
  private listeners = new Set<(event: MessageEvent) => void>()

  constructor(name: string) {
    this.name = name
    let set = FakeBroadcastChannel.channels.get(name)
    if (!set) {
      set = new Set()
      FakeBroadcastChannel.channels.set(name, set)
    }
    set.add(this)
  }

  postMessage(data: unknown) {
    const peers = FakeBroadcastChannel.channels.get(this.name)
    if (!peers) return
    for (const peer of peers) {
      if (peer === this) continue
      const event = new MessageEvent('message', { data })
      peer.onmessage?.(event)
      for (const listener of peer.listeners) {
        listener(event)
      }
    }
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void) {
    if (type === 'message') {
      this.listeners.add(listener)
    }
  }

  removeEventListener(type: string, listener: (event: MessageEvent) => void) {
    if (type === 'message') {
      this.listeners.delete(listener)
    }
  }

  close() {
    FakeBroadcastChannel.channels.get(this.name)?.delete(this)
    this.listeners.clear()
    this.onmessage = null
  }

  static reset() {
    FakeBroadcastChannel.channels.clear()
  }
}

const originalBroadcastChannel = globalThis.BroadcastChannel

afterEach(() => {
  FakeBroadcastChannel.reset()
  Object.defineProperty(globalThis, 'BroadcastChannel', {
    writable: true,
    configurable: true,
    value: originalBroadcastChannel,
  })
  window.localStorage.clear()
  vi.restoreAllMocks()
})

describe('createSyncChannel', () => {
  it('delivers messages across endpoints via BroadcastChannel and stops after close', () => {
    Object.defineProperty(globalThis, 'BroadcastChannel', {
      writable: true,
      configurable: true,
      value: FakeBroadcastChannel,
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
})
