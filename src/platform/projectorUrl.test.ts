import { describe, expect, it } from 'vitest'
import { buildProjectorUrl } from './projectorUrl'

describe('buildProjectorUrl', () => {
  it('adds mode=projector on root-hosted Vercel URLs', () => {
    expect(buildProjectorUrl('https://party-game.vercel.app/')).toBe(
      'https://party-game.vercel.app/?mode=projector',
    )
  })

  it('preserves GitHub Pages subpath when opening projector window', () => {
    expect(buildProjectorUrl('https://alice.github.io/party-game/')).toBe(
      'https://alice.github.io/party-game/?mode=projector',
    )
    expect(
      buildProjectorUrl('https://alice.github.io/party-game/index.html'),
    ).toBe('https://alice.github.io/party-game/index.html?mode=projector')
  })

  it('preserves existing query parameters and hash while overriding mode', () => {
    expect(
      buildProjectorUrl('https://alice.github.io/party-game/?mode=host&v=1#top'),
    ).toBe('https://alice.github.io/party-game/?mode=projector&v=1#top')
  })

  it('includes game parameter when gameId is provided', () => {
    expect(
      buildProjectorUrl('https://party-game.vercel.app/', 'bopomofo-party'),
    ).toBe('https://party-game.vercel.app/?game=bopomofo-party&mode=projector')
    expect(
      buildProjectorUrl(
        'https://alice.github.io/party-game/?mode=host&game=text-disassemble#top',
        'bopomofo-party',
      ),
    ).toBe(
      'https://alice.github.io/party-game/?mode=projector&game=bopomofo-party#top',
    )
  })
})
