import { racePhone } from '../phone'
import type { BullsAndCowsProjectorState } from '../types'
import { RaceViewerPanel } from './RaceViewerPanel'

/** Phone panel while the teams race; other modes are played on the host page. */
export function RacePhonePanel({ state }: { state: BullsAndCowsProjectorState }) {
  const phone = racePhone.usePhone()
  const teamId = phone?.member.teamId
  if (!phone || !teamId || state.playMode !== 'race' || state.phase !== 'playing') return null
  // Just moved to another team: the old team's history must not show under the new name
  const history = phone.content?.teamId === teamId ? phone.content : null
  return (
    <RaceViewerPanel
      teamId={teamId}
      isCaptain={phone.member.isCaptain}
      digitLength={state.digitLength}
      maxAttempts={state.maxAttempts}
      allowNotes={state.allowNotes}
      guesses={history?.guesses ?? []}
      error={history?.rejected ?? null}
      solved={state.raceProgress.some((p) => p.teamId === teamId && p.solved)}
      onSubmitGuess={(guess) => phone.send({ guess })}
    />
  )
}
