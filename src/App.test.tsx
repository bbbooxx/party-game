import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { BOPOMOFO_PARTY_GAME_ID, FLASH_MATH_GAME_ID } from './platform/games'
import { createSyncChannel } from './platform/syncChannel'
import { installMockBroadcastChannel } from './test/mockBroadcastChannel'

describe('ProjectorRouter state isolation across game switches', () => {
  let restoreBroadcastChannel: () => void

  beforeEach(() => {
    restoreBroadcastChannel = installMockBroadcastChannel()
  })

  afterEach(() => {
    restoreBroadcastChannel()
  })

  it('clears the previous game cached state on SWITCH_GAME so switching back does not flash stale content', () => {
    const channelName = 'projector-router-stale-test'
    render(<App mode="projector" channelName={channelName} />)
    const host = createSyncChannel(channelName)

    act(() => {
      host.postMessage({
        type: 'SYNC_STATE',
        gameId: BOPOMOFO_PARTY_GAME_ID,
        state: {
          round: {
            mode: 'pair',
            symbols: ['ㄅ', 'ㄆ'],
            symbolVersions: [1, 1],
          },
        },
      })
    })
    expect(screen.getByText('ㄅ')).toBeInTheDocument()
    expect(screen.getByText('ㄆ')).toBeInTheDocument()

    act(() => {
      host.postMessage({
        type: 'SWITCH_GAME',
        gameId: FLASH_MATH_GAME_ID,
      })
    })
    expect(screen.getByLabelText('算什麼東西投影待機畫面')).toBeInTheDocument()

    act(() => {
      host.postMessage({
        type: 'SWITCH_GAME',
        gameId: BOPOMOFO_PARTY_GAME_ID,
      })
    })
    expect(screen.getByLabelText('詞擅團體投影待機畫面')).toBeInTheDocument()
    expect(screen.queryByText('ㄅ')).not.toBeInTheDocument()

    host.close()
  })
})
