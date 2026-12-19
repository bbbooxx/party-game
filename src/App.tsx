import { useState } from 'react'
import { TextDisassembleApp } from './games/text-disassemble/TextDisassembleApp'
import { TextDisassembleProjector } from './games/text-disassemble/TextDisassembleProjector'
import { PARTY_GAMES, TEXT_DISASSEMBLE_GAME_ID } from './platform/games'
import { DEFAULT_SYNC_CHANNEL_NAME } from './platform/syncChannel'
import { PAPER_THEME } from './platform/theme'

export interface AppProps {
  mode?: 'host' | 'projector'
  channelName?: string
}

function resolveViewMode(explicitMode?: 'host' | 'projector'): 'host' | 'projector' {
  if (explicitMode) return explicitMode
  if (typeof window === 'undefined') return 'host'
  const params = new URLSearchParams(window.location.search)
  return params.get('mode') === 'projector' ? 'projector' : 'host'
}

function App({ mode, channelName = DEFAULT_SYNC_CHANNEL_NAME }: AppProps) {
  const viewMode = resolveViewMode(mode)
  const [activeGameId, setActiveGameId] = useState<string>(
    TEXT_DISASSEMBLE_GAME_ID,
  )

  if (viewMode === 'projector') {
    return <TextDisassembleProjector channelName={channelName} />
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
                    onClick={() => setActiveGameId(game.id)}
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

          <span
            className="text-xs tracking-wider"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            更多遊戲敬請期待
          </span>
        </div>
      </nav>

      {activeGameId === TEXT_DISASSEMBLE_GAME_ID && (
        <TextDisassembleApp channelName={channelName} />
      )}
    </div>
  )
}

export default App
