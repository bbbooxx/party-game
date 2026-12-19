import { useEffect, useRef, useState } from 'react'
import { BopomofoPartyApp } from './games/bopomofo-party/BopomofoPartyApp'
import { BopomofoPartyProjector } from './games/bopomofo-party/BopomofoPartyProjector'
import type { BopomofoProjectorState } from './games/bopomofo-party/types'
import { EnglishScrambleApp } from './games/english-scramble/EnglishScrambleApp'
import { EnglishScrambleProjector } from './games/english-scramble/EnglishScrambleProjector'
import type { EnglishScrambleProjectorState } from './games/english-scramble/types'
import { EnglishWordCueApp } from './games/english-word-cue/EnglishWordCueApp'
import { EnglishWordCueProjector } from './games/english-word-cue/EnglishWordCueProjector'
import type { WordCueProjectorState } from './games/english-word-cue/types'
import { FlashMathApp } from './games/flash-math/FlashMathApp'
import { FlashMathProjector } from './games/flash-math/FlashMathProjector'
import type { FlashMathProjectorState } from './games/flash-math/types'
import { TextDisassembleApp } from './games/text-disassemble/TextDisassembleApp'
import { TextDisassembleProjector } from './games/text-disassemble/TextDisassembleProjector'
import {
  BOPOMOFO_PARTY_GAME_ID,
  ENGLISH_SCRAMBLE_GAME_ID,
  ENGLISH_WORD_CUE_GAME_ID,
  FLASH_MATH_GAME_ID,
  PARTY_GAMES,
  TEXT_DISASSEMBLE_GAME_ID,
} from './platform/games'
import {
  createSyncChannel,
  DEFAULT_SYNC_CHANNEL_NAME,
  type SyncChannel,
} from './platform/syncChannel'
import { PAPER_THEME } from './platform/theme'

export interface AppProps {
  mode?: 'host' | 'projector'
  channelName?: string
}

function isActiveGameId(gameId: string | null | undefined): gameId is string {
  if (!gameId) return false
  return PARTY_GAMES.some((game) => game.id === gameId && game.status === 'active')
}

function resolveViewMode(explicitMode?: 'host' | 'projector'): 'host' | 'projector' {
  if (explicitMode) return explicitMode
  if (typeof window === 'undefined') return 'host'
  const params = new URLSearchParams(window.location.search)
  return params.get('mode') === 'projector' ? 'projector' : 'host'
}

function resolveInitialGameId(): string {
  if (typeof window === 'undefined') return TEXT_DISASSEMBLE_GAME_ID
  const params = new URLSearchParams(window.location.search)
  const gameParam = params.get('game')
  return isActiveGameId(gameParam) ? gameParam : TEXT_DISASSEMBLE_GAME_ID
}

interface ProjectorRouterState {
  activeGameId: string
  lastStateByGame: Partial<Record<string, unknown>>
}

function ProjectorRouter({ channelName }: { channelName: string }) {
  const [routerState, setRouterState] = useState<ProjectorRouterState>(() => ({
    activeGameId: resolveInitialGameId(),
    lastStateByGame: {},
  }))

  useEffect(() => {
    const channel = createSyncChannel(channelName)
    const unsubscribe = channel.subscribe((message) => {
      if (message.type === 'SWITCH_GAME' && isActiveGameId(message.gameId)) {
        setRouterState((prev) => {
          if (prev.activeGameId === message.gameId) return prev
          const nextCache = { ...prev.lastStateByGame }
          delete nextCache[prev.activeGameId]
          return {
            activeGameId: message.gameId,
            lastStateByGame: nextCache,
          }
        })
      } else if (message.type === 'SYNC_STATE' && isActiveGameId(message.gameId)) {
        setRouterState((prev) => {
          const nextCache = { ...prev.lastStateByGame }
          if (prev.activeGameId !== message.gameId) {
            delete nextCache[prev.activeGameId]
          }
          nextCache[message.gameId] = message.state
          return {
            activeGameId: message.gameId,
            lastStateByGame: nextCache,
          }
        })
      }
    })
    return () => {
      unsubscribe()
      channel.close()
    }
  }, [channelName])

  const { activeGameId: projectedGameId, lastStateByGame } = routerState

  if (projectedGameId === BOPOMOFO_PARTY_GAME_ID) {
    return (
      <BopomofoPartyProjector
        channelName={channelName}
        initialState={
          (lastStateByGame[BOPOMOFO_PARTY_GAME_ID] as
            | BopomofoProjectorState
            | undefined) ?? null
        }
      />
    )
  }

  if (projectedGameId === FLASH_MATH_GAME_ID) {
    return (
      <FlashMathProjector
        channelName={channelName}
        initialState={
          (lastStateByGame[FLASH_MATH_GAME_ID] as
            | FlashMathProjectorState
            | undefined) ?? null
        }
      />
    )
  }

  if (projectedGameId === ENGLISH_SCRAMBLE_GAME_ID) {
    return (
      <EnglishScrambleProjector
        channelName={channelName}
        initialState={
          (lastStateByGame[ENGLISH_SCRAMBLE_GAME_ID] as
            | EnglishScrambleProjectorState
            | undefined) ?? null
        }
      />
    )
  }

  if (projectedGameId === ENGLISH_WORD_CUE_GAME_ID) {
    return (
      <EnglishWordCueProjector
        channelName={channelName}
        initialState={
          (lastStateByGame[ENGLISH_WORD_CUE_GAME_ID] as
            | WordCueProjectorState
            | undefined) ?? null
        }
      />
    )
  }

  return <TextDisassembleProjector channelName={channelName} />
}

function App({ mode, channelName = DEFAULT_SYNC_CHANNEL_NAME }: AppProps) {
  const viewMode = resolveViewMode(mode)
  const [activeGameId, setActiveGameId] = useState<string>(resolveInitialGameId)
  // Games opened via the top nav start behind a 「準備好了嗎？」 cover to avoid spoilers
  const [coverOnMount, setCoverOnMount] = useState(false)
  const syncChannelRef = useRef<SyncChannel | null>(null)

  useEffect(() => {
    if (viewMode === 'projector') return
    const channel = createSyncChannel(channelName)
    syncChannelRef.current = channel
    return () => {
      channel.close()
      if (syncChannelRef.current === channel) {
        syncChannelRef.current = null
      }
    }
  }, [channelName, viewMode])

  if (viewMode === 'projector') {
    return <ProjectorRouter channelName={channelName} />
  }

  const handleSelectGame = (gameId: string) => {
    if (gameId !== activeGameId) setCoverOnMount(true)
    setActiveGameId(gameId)
    syncChannelRef.current?.postMessage({
      type: 'SWITCH_GAME',
      gameId,
    })
  }

  return (
    <div
      className="min-h-screen"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <nav
        aria-label="遊戲選單"
        className="w-full border-b px-4 py-2.5"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
        }}
      >
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="text-xs tracking-widest"
              style={{ color: PAPER_THEME.inkMuted }}
            >
              派對遊戲
            </span>
            <div className="flex items-center gap-1.5">
              {PARTY_GAMES.map((game) => {
                const isActive = activeGameId === game.id
                return (
                  <button
                    key={game.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    disabled={game.status !== 'active'}
                    onClick={() => handleSelectGame(game.id)}
                    className="cursor-pointer rounded-xl border px-3 py-1 text-sm tracking-wider transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                    style={{
                      backgroundColor: isActive
                        ? PAPER_THEME.frameOuter
                        : PAPER_THEME.pageBackground,
                      borderColor: PAPER_THEME.frameInnerGold,
                      color: isActive
                        ? PAPER_THEME.canvasBackground
                        : PAPER_THEME.inkDefault,
                    }}
                  >
                    {game.name}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </nav>

      {activeGameId === TEXT_DISASSEMBLE_GAME_ID && (
        <TextDisassembleApp
          channelName={channelName}
          startCovered={coverOnMount}
        />
      )}
      {activeGameId === BOPOMOFO_PARTY_GAME_ID && (
        <BopomofoPartyApp channelName={channelName} />
      )}
      {activeGameId === FLASH_MATH_GAME_ID && (
        <FlashMathApp channelName={channelName} />
      )}
      {activeGameId === ENGLISH_SCRAMBLE_GAME_ID && (
        <EnglishScrambleApp
          channelName={channelName}
          startCovered={coverOnMount}
        />
      )}
      {activeGameId === ENGLISH_WORD_CUE_GAME_ID && (
        <EnglishWordCueApp channelName={channelName} />
      )}
    </div>
  )
}

export default App
