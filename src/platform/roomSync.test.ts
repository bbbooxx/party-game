import { describe, expect, it, vi } from 'vitest'
import { BUZZ_OFF } from './buzz'
import {
  getOrCreateClientId,
  buildRoomProjectorUrl,
  createMockRoomHub,
  generateRoomId,
  isRoomMessage,
  type RoomMessage,
} from './roomSync'

describe('roomSync helpers', () => {
  it('generates 4-character unambiguous room IDs', () => {
    const id = generateRoomId()
    expect(id).toMatch(/^[A-HJ-NP-Z2-9]{4}$/)
  })

  it('builds a projector share URL containing room and mode=projector', () => {
    const url = buildRoomProjectorUrl('AB3K9Q')
    expect(url).toContain('room=AB3K9Q')
    expect(url).toContain('mode=projector')
  })

  it('validates room message envelopes', () => {
    expect(isRoomMessage(null)).toBe(false)
    expect(isRoomMessage({ kind: 'buzz', clientId: 'c1' })).toBe(true)
    expect(
      isRoomMessage({ kind: 'buzz_state', hostToken: 'T', buzz: BUZZ_OFF }),
    ).toBe(true)
    expect(isRoomMessage({ kind: 'buzz_state', hostToken: 'T', buzz: { enabled: true } })).toBe(false)
    expect(isRoomMessage({ kind: 'room_closed', hostToken: 'T' })).toBe(true)
    expect(
      isRoomMessage({
        kind: 'game_sync',
        message: { type: 'SWITCH_GAME', gameId: 'bopomofo-party' },
      }),
    ).toBe(true)
  })

  it('accepts generic game messages and rejects malformed envelopes', () => {
    const action = { kind: 'phone_action', gameId: 'g', clientId: 'c1', action: null }
    expect(isRoomMessage(action)).toBe(true)
    expect(isRoomMessage({ ...action, gameId: 1 })).toBe(false)
    const content = {
      kind: 'private_content',
      hostToken: 'T',
      gameId: 'g',
      deliveries: [{ memberIds: ['m1'], content: { any: 1 } }],
    }
    expect(isRoomMessage(content)).toBe(true)
    expect(isRoomMessage({ ...content, deliveries: [{ content: 1 }] })).toBe(false)
    expect(isRoomMessage({ ...content, deliveries: undefined })).toBe(false)
  })

  it('delivers messages between mock hub peers without echoing to sender', () => {
    const hub = createMockRoomHub()
    const host = hub.connect('host')
    const viewer = hub.connect('viewer')

    const hostReceived: RoomMessage[] = []
    const viewerReceived: RoomMessage[] = []
    host.subscribe((m) => hostReceived.push(m))
    viewer.subscribe((m) => viewerReceived.push(m))

    host.send({ kind: 'buzz_state', hostToken: 'H1', buzz: BUZZ_OFF })
    expect(viewerReceived).toEqual([
      { kind: 'buzz_state', hostToken: 'H1', buzz: BUZZ_OFF },
    ])
    expect(hostReceived).toEqual([])

    viewer.send({ kind: 'buzz', clientId: 'v1' })
    expect(hostReceived).toEqual([
      { kind: 'buzz', clientId: 'v1' },
    ])

    host.close()
    viewer.close()
  })
})

describe('getOrCreateClientId', () => {
  it('returns one stable id when storage is blocked', () => {
    const blocked = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(getOrCreateClientId()).toBe(getOrCreateClientId())
    blocked.mockRestore()
  })
})
