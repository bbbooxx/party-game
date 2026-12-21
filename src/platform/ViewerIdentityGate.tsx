import { Crown, LogOut, Maximize2, Minimize2, UserCheck } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  getActiveTeamIds,
  getMemberDisplayScore,
  MAX_MEMBER_NAME_WIDTH,
  type RosterMember,
  type RosterState,
  sanitizeMemberName,
  TEAM_META,
  type TeamId,
} from './roomRoster'
import { PAPER_THEME } from './theme'
import { useFullscreen } from './useFullscreen'

export interface ViewerIdentityGateProps {
  roomId: string
  roster: RosterState
  error: string | null
  submitting: boolean
  onClaim: (payload: {
    memberId?: string
    manualName?: string
    teamId: TeamId | null
  }) => void
}

/**
 * Full-screen onboarding gate shown to room viewers before claiming a roster entry
 * or joining with a manual temporary name.
 */
export function ViewerIdentityGate({
  roomId,
  roster,
  error,
  submitting,
  onClaim,
}: ViewerIdentityGateProps) {
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null)
  const [manualName, setManualName] = useState('')
  const isComposingRef = useRef(false)
  const [selectedTeamId, setSelectedTeamId] = useState<TeamId | null>(null)

  const activeTeams = roster.teamsEnabled ? getActiveTeamIds(roster.teamCount) : []
  const selectedPreset = selectedMemberId
    ? roster.members.find((m) => m.id === selectedMemberId) ?? null
    : null
  const isTeamLockedByPreset = Boolean(
    roster.teamsEnabled && selectedPreset?.teamId,
  )
  const effectiveTeamId = isTeamLockedByPreset
    ? (selectedPreset?.teamId ?? null)
    : selectedTeamId
  const trimmedManual = manualName.trim()
  const hasIdentity = Boolean(selectedPreset) || trimmedManual.length > 0
  const hasRequiredTeam = !roster.teamsEnabled || effectiveTeamId !== null
  const canJoin = hasIdentity && hasRequiredTeam && !submitting

  const handleSelectPreset = (member: RosterMember) => {
    setSelectedMemberId(member.id)
    setManualName('')
    if (roster.teamsEnabled) {
      setSelectedTeamId(member.teamId)
    }
  }

  const handleManualChange = (value: string) => {
    const next = isComposingRef.current
      ? value
      : sanitizeMemberName(value, false)
    setManualName(next)
    if (next.trim()) {
      setSelectedMemberId(null)
    }
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!canJoin) return
    onClaim(
      selectedPreset
        ? { memberId: selectedPreset.id, teamId: effectiveTeamId }
        : { manualName: trimmedManual, teamId: effectiveTeamId },
    )
  }

  const presetMembers = roster.members.filter((m) => !m.isManual)

  return (
    <div
      role="region"
      aria-label="加入房間身分選擇"
      className="flex h-dvh w-full items-center justify-center overflow-y-auto p-4"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="flex w-full max-w-sm flex-col gap-4 rounded-2xl border-2 p-5 shadow-lg"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg tracking-[0.2em]">加入互動房間</h1>
          <span
            className="rounded-full border px-2.5 py-0.5 text-xs tabular-nums tracking-[0.15em]"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkMuted,
            }}
          >
            {roomId}
          </span>
        </div>

        {presetMembers.length > 0 && (
          <div className="flex flex-col gap-2">
            <span
              className="text-xs tracking-wider"
              style={{ color: PAPER_THEME.inkMuted }}
            >
              點選認領你的名字（已認領不可重複選）
            </span>
            <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto pr-1">
              {presetMembers.map((member) => {
                const isClaimed = Boolean(member.claimedByClientId)
                const isSelected = selectedMemberId === member.id
                const meta = member.teamId ? TEAM_META[member.teamId] : null
                return (
                  <button
                    key={member.id}
                    type="button"
                    disabled={isClaimed}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectPreset(member)}
                    className="flex cursor-pointer items-center justify-between gap-1.5 rounded-xl border px-3 py-2 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-40"
                    style={{
                      backgroundColor: isSelected
                        ? (meta?.color ?? PAPER_THEME.frameOuter)
                        : PAPER_THEME.pageBackground,
                      borderColor: isSelected
                        ? (meta?.color ?? PAPER_THEME.frameOuter)
                        : PAPER_THEME.frameInnerGold,
                      color: isSelected
                        ? PAPER_THEME.canvasBackground
                        : PAPER_THEME.inkDefault,
                    }}
                  >
                    <span className="truncate">{member.name}</span>
                    {isClaimed ? (
                      <span className="shrink-0 text-[10px]">已領</span>
                    ) : meta ? (
                      <span
                        className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] text-white"
                        style={{
                          backgroundColor: isSelected
                            ? 'rgba(255,255,255,0.25)'
                            : meta.color,
                        }}
                      >
                        {member.teamId}
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="viewer-manual-name"
            className="text-xs tracking-wider"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            {presetMembers.length > 0
              ? '或輸入臨時名稱（名單外）'
              : '輸入你的名稱（必填）'}
          </label>
          <input
            id="viewer-manual-name"
            type="text"
            maxLength={MAX_MEMBER_NAME_WIDTH}
            value={manualName}
            onCompositionStart={() => {
              isComposingRef.current = true
            }}
            onCompositionEnd={(e) => {
              isComposingRef.current = false
              handleManualChange(e.currentTarget.value)
            }}
            onChange={(e) => handleManualChange(e.target.value)}
            placeholder="最多 6 個中文字或 12 個英文字元"
            className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
              color: PAPER_THEME.inkDefault,
            }}
          />
        </div>

        {roster.teamsEnabled && (
          <div className="flex flex-col gap-2">
            <span
              className="text-xs tracking-wider"
              style={{ color: PAPER_THEME.inkMuted }}
            >
              {isTeamLockedByPreset
                ? '已依名單固定組別（不可更改）'
                : '選擇組別（必填）'}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {activeTeams.map((teamId) => {
                const meta = TEAM_META[teamId]
                const isSelected = effectiveTeamId === teamId
                return (
                  <button
                    key={teamId}
                    type="button"
                    disabled={isTeamLockedByPreset && !isSelected}
                    aria-pressed={isSelected}
                    onClick={() => {
                      if (!isTeamLockedByPreset) setSelectedTeamId(teamId)
                    }}
                    className="cursor-pointer rounded-xl border-2 px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-35"
                    style={{
                      backgroundColor: isSelected ? meta.color : meta.softBg,
                      borderColor: meta.color,
                      color: isSelected ? '#FFFFFF' : meta.color,
                    }}
                  >
                    {meta.label}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-xl border px-3 py-2 text-xs"
            style={{
              backgroundColor: '#FFF5F0',
              borderColor: '#C87556',
              color: '#8C3E26',
            }}
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={!canJoin}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-medium tracking-widest transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          style={{
            backgroundColor: PAPER_THEME.frameOuter,
            color: PAPER_THEME.canvasBackground,
          }}
        >
          <UserCheck className="h-4 w-4" aria-hidden="true" />
          {submitting ? '確認中…' : '加入房間'}
        </button>
      </form>
    </div>
  )
}

export interface ViewerIdentityBarProps {
  roster: RosterState
  member: RosterMember
  onLeave: () => void
}

/**
 * Compact top identity bar showing who the viewer is, their team color,
 * optional score (when Host toggles showScores ON), inline fullscreen toggle,
 * and 離開房間 button with double-check confirmation.
 */
export function ViewerIdentityBar({
  roster,
  member,
  onLeave,
}: ViewerIdentityBarProps) {
  const [confirmingLeave, setConfirmingLeave] = useState(false)
  const { isFullscreen, toggleFullscreen } = useFullscreen(false)
  const meta =
    roster.teamsEnabled && member.teamId ? TEAM_META[member.teamId] : null
  const score = getMemberDisplayScore(roster, member)

  return (
    <div
      role="region"
      aria-label="我的身分列"
      className="flex w-full shrink-0 items-center justify-between gap-2 border-b px-3 py-2 text-xs sm:text-sm"
      style={{
        backgroundColor: meta?.softBg ?? PAPER_THEME.canvasBackground,
        borderColor: meta?.color ?? PAPER_THEME.frameInnerGold,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: meta?.color ?? PAPER_THEME.frameOuter }}
        />
        <span className="truncate font-medium">{member.name}</span>
        {meta && (
          <span
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
            style={{ backgroundColor: meta.color }}
          >
            {member.isCaptain && (
              <Crown className="h-3 w-3" aria-hidden="true" />
            )}
            {meta.label}
          </span>
        )}
        {roster.showScores && (
          <span
            data-testid="viewer-score-pill"
            className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: meta?.color ?? PAPER_THEME.frameInnerGold,
              color: meta?.color ?? PAPER_THEME.frameOuter,
            }}
          >
            {score} 分
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {confirmingLeave ? (
          <>
            <button
              type="button"
              onClick={() => setConfirmingLeave(false)}
              className="cursor-pointer rounded-lg border px-2 py-1 text-xs whitespace-nowrap transition hover:opacity-80"
              style={{
                backgroundColor: PAPER_THEME.canvasBackground,
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.inkMuted,
              }}
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmingLeave(false)
                onLeave()
              }}
              className="cursor-pointer rounded-lg px-2 py-1 text-xs font-medium whitespace-nowrap text-white transition hover:opacity-90"
              style={{ backgroundColor: '#C53030' }}
            >
              確定離開
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              aria-label={isFullscreen ? '結束全螢幕' : '進入全螢幕'}
              onClick={() => void toggleFullscreen()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-xs whitespace-nowrap transition hover:opacity-80"
              style={{
                backgroundColor: PAPER_THEME.canvasBackground,
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.inkDefault,
              }}
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {isFullscreen ? '結束全螢幕' : '全螢幕'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmingLeave(true)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-xs whitespace-nowrap transition hover:opacity-80"
              style={{
                backgroundColor: PAPER_THEME.canvasBackground,
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.inkMuted,
              }}
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>離開房間</span>
            </button>
          </>
        )}
      </div>
    </div>
  )
}
