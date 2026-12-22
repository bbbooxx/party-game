import { describe, expect, it, vi } from 'vitest'
import {
  getOrCreateClientId,
  appendBuzzEntry,
  buildRoomProjectorUrl,
  createMockRoomHub,
  generateRoomId,
  isRoomMessage,
  type RoomMessage,
} from './roomSync'

describe('roomSync helpers', () => {
  it('generates 6-character unambiguous room IDs', () => {
    const id = generateRoomId(6)
    expect(id).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
  })

  it('builds a projector share URL containing room and mode=projector', () => {
    const url = buildRoomProjectorUrl('AB3K9Q')
    expect(url).toContain('room=AB3K9Q')
    expect(url).toContain('mode=projector')
  })

  it('deduplicates buzz entries, rejects blank nicknames, and preserves host arrival order', () => {
    let entries = appendBuzzEntry([], 'c1', '小明')
    entries = appendBuzzEntry(entries, 'c2', '小華')
    entries = appendBuzzEntry(entries, 'c1', '小明重複')
    entries = appendBuzzEntry(entries, 'c3', '   ')

    expect(entries).toEqual([
      { clientId: 'c1', name: '小明', order: 1 },
      { clientId: 'c2', name: '小華', order: 2 },
    ])
  })

  it('validates room message envelopes', () => {
    expect(isRoomMessage(null)).toBe(false)
    expect(isRoomMessage({ kind: 'buzz', clientId: 'c1', name: 'A' })).toBe(true)
    expect(
      isRoomMessage({ kind: 'buzz_config', hostToken: 'T', enabled: true }),
    ).toBe(true)
    expect(isRoomMessage({ kind: 'reset_buzz', hostToken: 'T' })).toBe(true)
    expect(isRoomMessage({ kind: 'room_closed', hostToken: 'T' })).toBe(true)
    expect(
      isRoomMessage({
        kind: 'game_sync',
        message: { type: 'SWITCH_GAME', gameId: 'bopomofo-party' },
      }),
    ).toBe(true)
  })

  it('accepts undercover room messages and rejects malformed ones', () => {
    expect(
      isRoomMessage({
        kind: 'uc_deal_sync',
        hostToken: 'T',
        dealId: 1,
        assignments: { m1: { word: '蘋果', isWhiteboard: false } },
      }),
    ).toBe(true)
    expect(isRoomMessage({ kind: 'uc_deal_sync', hostToken: 'T', dealId: 1 })).toBe(false)
    expect(isRoomMessage({ kind: 'uc_ack_word', clientId: 'c1' })).toBe(true)
    expect(
      isRoomMessage({ kind: 'uc_vote', clientId: 'c1', targetId: 'm2', voteRound: 1 }),
    ).toBe(true)
    expect(isRoomMessage({ kind: 'uc_vote', clientId: 'c1', targetId: 'm2' })).toBe(false)
    expect(
      isRoomMessage({ kind: 'uc_whiteboard_guess', clientId: 'c1', guess: '蘋果' }),
    ).toBe(true)
  })

  it('delivers messages between mock hub peers without echoing to sender', () => {
    const hub = createMockRoomHub()
    const host = hub.connect('host')
    const viewer = hub.connect('viewer')

    const hostReceived: RoomMessage[] = []
    const viewerReceived: RoomMessage[] = []
    host.subscribe((m) => hostReceived.push(m))
    viewer.subscribe((m) => viewerReceived.push(m))

    host.send({ kind: 'buzz_config', hostToken: 'H1', enabled: true })
    expect(viewerReceived).toEqual([
      { kind: 'buzz_config', hostToken: 'H1', enabled: true },
    ])
    expect(hostReceived).toEqual([])

    viewer.send({ kind: 'buzz', clientId: 'v1', name: '阿美' })
    expect(hostReceived).toEqual([
      { kind: 'buzz', clientId: 'v1', name: '阿美' },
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
