import { expect, it } from 'vitest'
import { applyBuzzCommand, BUZZ_OFF, type BuzzCommand, raiseHand } from './buzz'
import { claimRosterMember, createInitialRosterState, releaseClientMember } from './roomRoster'

const run = (...commands: BuzzCommand[]) => commands.reduce(applyBuzzCommand, BUZZ_OFF)
const OPEN = run({ action: 'set_buzz_enabled', enabled: true }, { action: 'set_buzz_open', open: true })

function join(roster: ReturnType<typeof createInitialRosterState>, clientId: string, name: string) {
  const result = claimRosterMember(roster, { clientId, manualName: name, teamId: null })
  if (!result.ok) throw new Error(result.reason)
  return result.state
}

const roster = ['小明', '小華'].reduce(
  (state, name, i) => join(state, `c${i + 1}`, name),
  createInitialRosterState({ teamsEnabled: false, teamCount: 2 }),
)

it('keeps arrival order, one hand per phone, joined phones only', () => {
  const state = ['c2', 'stranger', 'c1', 'c2'].reduce((s, id) => raiseHand(s, roster, id), OPEN)
  expect(state.entries).toEqual([
    { clientId: 'c2', name: '小華' },
    { clientId: 'c1', name: '小明' },
  ])
  expect(raiseHand(OPEN, null, 'c1').entries).toEqual([])
})

it('keeps the name of someone who left, who cannot raise a hand again as another player', () => {
  const raised = raiseHand(OPEN, roster, 'c1')
  const rejoined = join(releaseClientMember(roster, 'c1'), 'c1', '新名字')
  expect(raiseHand(raised, rejoined, 'c1').entries).toEqual([{ clientId: 'c1', name: '小明' }])
})

it('locking keeps the order; clearing or turning 搶答 off empties it', () => {
  const raised = raiseHand(OPEN, roster, 'c1')
  const locked = applyBuzzCommand(raised, { action: 'set_buzz_open', open: false })
  expect(raiseHand(locked, roster, 'c2')).toBe(locked)
  expect(applyBuzzCommand(locked, { action: 'set_buzz_open', open: true })).toEqual(raised)
  expect(applyBuzzCommand(raised, { action: 'clear_buzz' })).toEqual(OPEN)
  expect(applyBuzzCommand(raised, { action: 'set_buzz_enabled', enabled: false })).toEqual(BUZZ_OFF)
})

it('cannot be open while turned off', () => {
  expect(run({ action: 'set_buzz_open', open: true })).toEqual(BUZZ_OFF)
})
