import {
  Crown,
  Dices,
  ExternalLink,
  Eye,
  Hand,
  MonitorPlay,
  Plus,
  Trophy,
  UserMinus,
  Users,
  X,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { AwardsPodiumView } from './AwardsPodiumView'
import {
  type DrawScope,
  getActiveTeamIds,
  getTeamColumnGridClass,
  getTeamTotalScore,
  MAX_MEMBER_NAME_WIDTH,
  type PodiumViewMode,
  type RosterMember,
  type RosterState,
  sanitizeMemberName,
  SCORE_DELTAS,
  TEAM_META,
  type TeamId,
} from './roomRoster'
import type { RoomStatus, RosterCommand } from './roomSync'
import { ScreenLinkPanel } from './ScreenLinkPanel'
import { SwitchTrack } from './SwitchTrack'
import { PAPER_THEME } from './theme'
import { openRoomProjectorWindow } from './useProjectorWindow'

export interface RosterManagerViewProps {
  roomId: string
  roster: RosterState
  roomStatus?: RoomStatus
  buzzEnabled?: boolean
  buzzOpen?: boolean
  buzzCount?: number
  onToggleBuzz?: (enabled: boolean) => void
  onToggleBuzzOpen?: () => void
  onClearBuzz?: () => void
  onCommand: (command: RosterCommand) => void
}

const ROOM_STATUS_META: Record<
  RoomStatus,
  { label: string; color: string; dotColor: string }
> = {
  idle: { label: '未連線', color: '#5A6475', dotColor: '#94A3B8' },
  connecting: { label: '連線中…', color: '#92400E', dotColor: '#D97706' },
  connected: { label: '已連線', color: '#166534', dotColor: '#16A34A' },
  error: { label: '連線異常', color: '#9B2C2C', dotColor: '#DC2626' },
}

/**
 * Standalone host roster & scoring page (`?room=XXXXXX&mode=roster`).
 * Organized into 4 sections:
 * 1. 投影與場控 (room projector launcher, show scores, buzz control)
 * 2. 戰績與頒獎 (podium mode selector, preview, project podium)
 * 3. 隨機抽人 (scope, team pills, count, preview rule, run draw)
 * 4. 名單管理 (add preset member + up-to-5-column team cards)
 */
export function RosterManagerView({
  roomId,
  roster,
  roomStatus = 'connected',
  buzzEnabled = false,
  buzzOpen = false,
  buzzCount = 0,
  onToggleBuzz,
  onToggleBuzzOpen,
  onClearBuzz,
  onCommand,
}: RosterManagerViewProps) {
  const [newName, setNewName] = useState('')
  const isComposingRef = useRef(false)
  const [newTeamId, setNewTeamId] = useState<TeamId | ''>('A')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [drawScope, setDrawScope] = useState<DrawScope>('by_team')
  const [drawTeams, setDrawTeams] = useState<TeamId[]>(() =>
    getActiveTeamIds(roster.teamCount),
  )
  const [drawCount, setDrawCount] = useState(1)
  const [drawOnlyClaimed, setDrawOnlyClaimed] = useState(false)

  const activeTeams = roster.teamsEnabled ? getActiveTeamIds(roster.teamCount) : []
  const podiumView: PodiumViewMode = !roster.teamsEnabled
    ? 'individuals'
    : (roster.podiumView ?? 'combined')
  const isDrawActive = Boolean(roster.draw && roster.draw.phase !== 'idle')
  const effectiveDrawTeams = drawTeams.filter((t) => activeTeams.includes(t))

  const toggleDrawTeam = (teamId: TeamId) => {
    setDrawTeams((prev) =>
      prev.includes(teamId)
        ? prev.filter((t) => t !== teamId)
        : [...prev, teamId],
    )
  }

  const handleOpenProjectorWindow = () => {
    openRoomProjectorWindow(roomId)
  }

  const statusMeta = ROOM_STATUS_META[roomStatus]

  const handleAddMember = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = newName.trim()
    if (!trimmed) return
    onCommand({
      action: 'add_member',
      name: trimmed,
      teamId: roster.teamsEnabled ? newTeamId || null : null,
    })
    setNewName('')
  }

  const renderScoreButtons = (
    onAdjust: (delta: number) => void,
    label: string,
    compact = false,
  ) => (
    <div className="flex flex-wrap items-center gap-1">
      {SCORE_DELTAS.map((delta) => (
        <button
          key={delta}
          type="button"
          aria-label={`${label} ${delta > 0 ? `+${delta}` : delta} 分`}
          onClick={() => onAdjust(delta)}
          className={`cursor-pointer rounded-lg border font-medium tabular-nums transition hover:opacity-85 active:scale-95 ${
            compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
          }`}
          style={{
            backgroundColor: PAPER_THEME.pageBackground,
            borderColor: PAPER_THEME.frameInnerGold,
            color: delta > 0 ? '#166534' : '#9B2C2C',
          }}
        >
          {delta > 0 ? `+${delta}` : delta}
        </button>
      ))}
    </div>
  )

  const renderMemberRow = (member: RosterMember) => {
    const isClaimed = Boolean(member.claimedByClientId)
    return (
      <div
        key={member.id}
        className="flex flex-col gap-1 rounded-xl border px-2 py-1.5 text-xs"
        style={{
          backgroundColor: PAPER_THEME.pageBackground,
          borderColor: PAPER_THEME.frameInnerGold,
        }}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1">
            <span className="truncate text-sm font-medium">{member.name}</span>
            {member.isManual && (
              <span
                className="shrink-0 rounded-full border px-1.5 py-0.5 text-[10px]"
                style={{
                  borderColor: '#C87556',
                  color: '#8C3E26',
                  backgroundColor: '#FFF5F0',
                }}
              >
                臨時
              </span>
            )}
            <span
              className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px]"
              style={{
                backgroundColor: isClaimed ? '#ECF7F1' : '#EDF0F5',
                color: isClaimed ? '#166534' : PAPER_THEME.inkMuted,
              }}
            >
              {isClaimed ? '在房' : '未領'}
            </span>
          </div>

          <span className="shrink-0 text-xs font-semibold tabular-nums">
            {member.score} 分
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1">
          {renderScoreButtons(
            (delta) =>
              onCommand({
                action: 'adjust_member_score',
                memberId: member.id,
                delta,
              }),
            member.name,
            true,
          )}

          <div className="flex flex-wrap items-center gap-1">
            {roster.teamsEnabled && (
              <>
                {member.teamId && (
                  <button
                    type="button"
                    aria-label={`${member.name} 設為隊長`}
                    aria-pressed={member.isCaptain}
                    onClick={() =>
                      onCommand({
                        action: 'toggle_captain',
                        memberId: member.id,
                      })
                    }
                    className="inline-flex cursor-pointer items-center gap-0.5 rounded-lg border px-1.5 py-0.5 text-[11px] transition"
                    style={{
                      backgroundColor: member.isCaptain
                        ? '#FAF3E6'
                        : PAPER_THEME.canvasBackground,
                      borderColor: member.isCaptain
                        ? '#B7791F'
                        : PAPER_THEME.frameInnerGold,
                      color: member.isCaptain
                        ? '#B7791F'
                        : PAPER_THEME.inkMuted,
                    }}
                  >
                    <Crown className="h-3 w-3" aria-hidden="true" />
                    隊長
                  </button>
                )}
                <select
                  aria-label={`調整 ${member.name} 組別`}
                  value={member.teamId ?? ''}
                  onChange={(e) =>
                    onCommand({
                      action: 'update_member_team',
                      memberId: member.id,
                      teamId: (e.target.value || null) as TeamId | null,
                    })
                  }
                  className="cursor-pointer rounded-lg border px-1 py-0.5 text-[11px] outline-none"
                  style={{
                    backgroundColor: PAPER_THEME.canvasBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: PAPER_THEME.inkDefault,
                  }}
                >
                  <option value="">未分組</option>
                  {activeTeams.map((t) => (
                    <option key={t} value={t}>
                      {TEAM_META[t].label}
                    </option>
                  ))}
                </select>
              </>
            )}

            <button
              type="button"
              aria-label={`釋出或踢出 ${member.name}`}
              onClick={() =>
                onCommand({ action: 'kick_member', memberId: member.id })
              }
              className="inline-flex cursor-pointer items-center gap-0.5 rounded-lg border px-1.5 py-0.5 text-[11px] transition hover:opacity-80"
              style={{
                backgroundColor: PAPER_THEME.canvasBackground,
                borderColor: PAPER_THEME.frameInnerGold,
                color: '#9B2C2C',
              }}
            >
              <UserMinus className="h-3 w-3" aria-hidden="true" />
              {member.isManual ? '移除' : '釋出'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className="min-h-screen px-4 py-5 sm:px-6"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4">
        <header className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-2xl font-normal tracking-[0.2em] sm:text-3xl">
            組別與分數管理
          </h1>
          <p
            className="flex flex-wrap items-center justify-center gap-2 text-sm tracking-wider"
            style={{ color: PAPER_THEME.inkMuted }}
          >
            <span>房間 {roomId} · 分數與名單即時同步至投影與觀眾手機</span>
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]"
              style={{
                borderColor: PAPER_THEME.frameInnerGold,
                backgroundColor: PAPER_THEME.canvasBackground,
                color: statusMeta.color,
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: statusMeta.dotColor }}
                aria-hidden="true"
              />
              {statusMeta.label}
            </span>
          </p>
        </header>

        {/* Section 1: 投影與場控 */}
        <section
          aria-label="投影與場控"
          className="flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MonitorPlay
                className="h-4 w-4"
                style={{ color: PAPER_THEME.frameOuter }}
                aria-hidden="true"
              />
              <h2 className="text-sm font-medium tracking-wider">投影與場控</h2>
            </div>

            <button
              type="button"
              onClick={handleOpenProjectorWindow}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium tracking-wider transition hover:opacity-90"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.inkDefault,
              }}
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              開啟房間投影視窗
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm tracking-wider whitespace-nowrap"
              style={{
                backgroundColor: PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
              }}
            >
              <span>觀眾端顯示分數</span>
              <input
                type="checkbox"
                aria-label="觀眾端顯示分數"
                checked={roster.showScores}
                onChange={() =>
                  onCommand({
                    action: 'set_show_scores',
                    showScores: !roster.showScores,
                  })
                }
                className="peer sr-only"
              />
              <SwitchTrack checked={roster.showScores} />
            </label>

            {onToggleBuzz && (
              <>
                <label
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm tracking-wider whitespace-nowrap"
                  style={{
                    backgroundColor: PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                  }}
                >
                  <Hand className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>開放舉手搶答</span>
                  <input
                    type="checkbox"
                    aria-label="開放舉手搶答"
                    checked={buzzEnabled}
                    onChange={(e) => onToggleBuzz(e.target.checked)}
                    className="peer sr-only"
                  />
                  <SwitchTrack checked={buzzEnabled} />
                </label>
                {buzzEnabled && (
                  <div className="flex flex-wrap items-center gap-2">
                    {onToggleBuzzOpen && (
                      <button
                        type="button"
                        onClick={onToggleBuzzOpen}
                        className="cursor-pointer rounded-xl border px-3.5 py-2 text-sm tracking-wider whitespace-nowrap transition hover:opacity-90"
                        style={{
                          backgroundColor: buzzOpen
                            ? '#B91C1C'
                            : PAPER_THEME.frameOuter,
                          borderColor: PAPER_THEME.frameInnerGold,
                          color: '#FFFFFF',
                        }}
                      >
                        {buzzOpen ? '鎖定搶答' : '開放搶答'}
                      </button>
                    )}
                    {onClearBuzz && (
                      <button
                        type="button"
                        disabled={buzzCount === 0}
                        onClick={onClearBuzz}
                        className="cursor-pointer rounded-xl border px-3.5 py-2 text-sm tracking-wider whitespace-nowrap transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                        style={{
                          backgroundColor: PAPER_THEME.pageBackground,
                          borderColor: PAPER_THEME.frameInnerGold,
                          color: PAPER_THEME.inkDefault,
                        }}
                      >
                        清空順序（{buzzCount}）
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <ScreenLinkPanel roomId={roomId} />
        </section>

        {/* Section 2: 戰績頒獎 & 隨機抽人 (side by side on desktop) */}
        <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-2">
          {/* 2A: 戰績與頒獎 */}
          <section
            aria-label="分數與頒獎控制"
            className="flex w-full flex-col justify-between gap-3 rounded-2xl border p-4 shadow-sm"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy
                  className="h-4 w-4"
                  style={{ color: '#B7791F' }}
                  aria-hidden="true"
                />
                <h2 className="text-sm font-medium tracking-wider">戰績與頒獎</h2>
              </div>

              {roster.teamsEnabled && (
                <div
                  role="group"
                  aria-label="戰績顯示模式"
                  className="inline-flex items-center rounded-xl border p-0.5"
                  style={{
                    backgroundColor: PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                  }}
                >
                  {(
                    [
                      { value: 'combined', label: '合併' },
                      { value: 'teams', label: '組別' },
                      { value: 'individuals', label: '個人貢獻' },
                    ] as const
                  ).map((opt) => {
                    const active = podiumView === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          onCommand({
                            action: 'set_podium_view',
                            podiumView: opt.value,
                          })
                        }
                        className="cursor-pointer rounded-lg px-2.5 py-1 text-xs tracking-wider transition"
                        style={{
                          backgroundColor: active
                            ? PAPER_THEME.frameOuter
                            : 'transparent',
                          color: active
                            ? PAPER_THEME.canvasBackground
                            : PAPER_THEME.inkDefault,
                        }}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm tracking-wider shadow-sm transition hover:opacity-90"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                預覽戰績
              </button>

              <button
                type="button"
                aria-pressed={roster.showPodium}
                onClick={() =>
                  onCommand({
                    action: 'set_show_podium',
                    showPodium: !roster.showPodium,
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-medium tracking-wider shadow-sm transition hover:opacity-90"
                style={{
                  backgroundColor: roster.showPodium
                    ? '#B7791F'
                    : PAPER_THEME.frameOuter,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: '#FFFFFF',
                }}
              >
                <Trophy className="h-4 w-4" aria-hidden="true" />
                {roster.showPodium ? '結束投影戰績' : '投影戰績／頒獎台'}
              </button>
            </div>
          </section>

          {/* 2B: 隨機抽人 */}
          <section
            aria-label="隨機抽人控制"
            className="flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm"
            style={{
              backgroundColor: PAPER_THEME.canvasBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Dices
                  className="h-4 w-4"
                  style={{ color: PAPER_THEME.frameOuter }}
                  aria-hidden="true"
                />
                <h2 className="text-sm font-medium tracking-wider">隨機抽人</h2>
                {isDrawActive && roster.draw && (
                  <span
                    className="rounded-full border px-2 py-0.5 text-[11px]"
                    style={{
                      backgroundColor: '#FAF3E6',
                      borderColor: '#B7791F',
                      color: '#B7791F',
                    }}
                  >
                    投影中：{roster.draw.label}
                  </span>
                )}
              </div>

              <label
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-1 text-xs tracking-wider whitespace-nowrap"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                }}
              >
                <span>只抽在房成員</span>
                <input
                  type="checkbox"
                  checked={drawOnlyClaimed}
                  onChange={(e) => setDrawOnlyClaimed(e.target.checked)}
                  className="peer sr-only"
                />
                <SwitchTrack checked={drawOnlyClaimed} />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {roster.teamsEnabled && (
                <>
                  <div
                    role="group"
                    aria-label="抽人範圍"
                    className="inline-flex items-center rounded-xl border p-0.5"
                    style={{
                      backgroundColor: PAPER_THEME.pageBackground,
                      borderColor: PAPER_THEME.frameInnerGold,
                    }}
                  >
                    {(
                      [
                        { value: 'by_team', label: '依組別各抽' },
                        { value: 'all', label: '全員一起抽' },
                      ] as const
                    ).map((opt) => {
                      const active = drawScope === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setDrawScope(opt.value)}
                          className="cursor-pointer rounded-lg px-2.5 py-1 text-xs tracking-wider transition"
                          style={{
                            backgroundColor: active
                              ? PAPER_THEME.frameOuter
                              : 'transparent',
                            color: active
                              ? PAPER_THEME.canvasBackground
                              : PAPER_THEME.inkDefault,
                          }}
                        >
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>

                  {drawScope === 'by_team' && (
                    <div className="flex flex-wrap items-center gap-1">
                      {activeTeams.map((teamId) => {
                        const meta = TEAM_META[teamId]
                        const checked = effectiveDrawTeams.includes(teamId)
                        return (
                          <button
                            key={teamId}
                            type="button"
                            aria-pressed={checked}
                            onClick={() => toggleDrawTeam(teamId)}
                            className="cursor-pointer rounded-lg border-2 px-2 py-0.5 text-xs font-medium transition"
                            style={{
                              backgroundColor: checked ? meta.color : meta.softBg,
                              borderColor: meta.color,
                              color: checked ? '#FFFFFF' : meta.color,
                            }}
                          >
                            {meta.label}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </>
              )}

              <div className="flex items-center gap-1.5 text-xs">
                <span style={{ color: PAPER_THEME.inkMuted }}>
                  {roster.teamsEnabled && drawScope === 'by_team'
                    ? '每組抽'
                    : '抽出'}
                </span>
                <input
                  type="number"
                  aria-label="抽人數量"
                  min={1}
                  max={10}
                  value={drawCount}
                  onChange={(e) =>
                    setDrawCount(
                      Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                    )
                  }
                  className="w-14 rounded-lg border px-2 py-1 text-center text-xs tabular-nums outline-none"
                  style={{
                    backgroundColor: PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                    color: PAPER_THEME.inkDefault,
                  }}
                />
                <span style={{ color: PAPER_THEME.inkMuted }}>人</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={
                  roster.teamsEnabled &&
                  drawScope === 'by_team' &&
                  effectiveDrawTeams.length === 0
                }
                onClick={() =>
                  onCommand({
                    action: 'prepare_draw',
                    scope: roster.teamsEnabled ? drawScope : 'all',
                    selectedTeams: effectiveDrawTeams,
                    count: drawCount,
                    onlyClaimed: drawOnlyClaimed,
                  })
                }
                className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs tracking-wider transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                先顯示抽人規則
              </button>

              <button
                type="button"
                disabled={
                  roster.teamsEnabled &&
                  drawScope === 'by_team' &&
                  effectiveDrawTeams.length === 0
                }
                onClick={() =>
                  onCommand({
                    action: 'run_draw',
                    scope: roster.teamsEnabled ? drawScope : 'all',
                    selectedTeams: effectiveDrawTeams,
                    count: drawCount,
                    onlyClaimed: drawOnlyClaimed,
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-medium tracking-wider text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                style={{ backgroundColor: PAPER_THEME.frameOuter }}
              >
                <Dices className="h-3.5 w-3.5" aria-hidden="true" />
                {roster.draw?.phase === 'spinning' ? '再抽一次' : '開始抽人'}
              </button>

              {isDrawActive && (
                <button
                  type="button"
                  onClick={() => onCommand({ action: 'close_draw' })}
                  className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs tracking-wider transition hover:opacity-80"
                  style={{
                    borderColor: '#C53030',
                    color: '#C53030',
                  }}
                >
                  結束抽人
                </button>
              )}
            </div>
          </section>
        </div>

        {/* Section 3: 名單管理 */}
        <section
          aria-label="名單管理"
          className="flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm"
          style={{
            backgroundColor: PAPER_THEME.canvasBackground,
            borderColor: PAPER_THEME.frameInnerGold,
          }}
        >
          <div className="flex items-center gap-2">
            <Users
              className="h-4 w-4"
              style={{ color: PAPER_THEME.frameOuter }}
              aria-hidden="true"
            />
            <h2 className="text-sm font-medium tracking-wider">名單管理</h2>
          </div>

          <form
            onSubmit={handleAddMember}
            className="flex w-full flex-wrap items-center gap-2"
          >
            <input
              type="text"
              aria-label="新增名單成員"
              maxLength={MAX_MEMBER_NAME_WIDTH}
              value={newName}
              onCompositionStart={() => {
                isComposingRef.current = true
              }}
              onCompositionEnd={(e) => {
                isComposingRef.current = false
                setNewName(sanitizeMemberName(e.currentTarget.value, false))
              }}
              onChange={(e) =>
                setNewName(
                  isComposingRef.current
                    ? e.target.value
                    : sanitizeMemberName(e.target.value, false),
                )
              }
              placeholder="新增預建名單名稱（最多 6 中文字或 12 英文字元）"
              className="min-w-0 flex-1 rounded-xl border bg-transparent px-3 py-1.5 text-sm outline-none"
              style={{
                borderColor: PAPER_THEME.frameInnerGold,
                color: PAPER_THEME.inkDefault,
              }}
            />
            {roster.teamsEnabled && (
              <select
                aria-label="新增成員預設組別"
                value={newTeamId}
                onChange={(e) => setNewTeamId(e.target.value as TeamId | '')}
                className="cursor-pointer rounded-xl border px-2.5 py-1.5 text-sm outline-none"
                style={{
                  backgroundColor: PAPER_THEME.pageBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                  color: PAPER_THEME.inkDefault,
                }}
              >
                <option value="">未分組</option>
                {activeTeams.map((t) => (
                  <option key={t} value={t}>
                    {TEAM_META[t].label}
                  </option>
                ))}
              </select>
            )}
            <button
              type="submit"
              disabled={!newName.trim()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-4 py-1.5 text-sm tracking-wider transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
              style={{
                backgroundColor: PAPER_THEME.frameOuter,
                color: PAPER_THEME.canvasBackground,
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              新增
            </button>
          </form>

          {/* Up to 5 columns on desktop */}
          {roster.teamsEnabled ? (
            <>
              <div
                className={`grid w-full gap-3 ${getTeamColumnGridClass(activeTeams.length)}`}
              >
                {activeTeams.map((teamId) => {
                  const meta = TEAM_META[teamId]
                  const members = roster.members.filter((m) => m.teamId === teamId)
                  const bonus = roster.teamScores[teamId] ?? 0
                  const total = getTeamTotalScore(roster, teamId)
                  return (
                    <section
                      key={teamId}
                      aria-label={meta.label}
                      className="flex w-full flex-col gap-2.5 rounded-2xl border-2 p-3 shadow-sm"
                      style={{
                        backgroundColor: PAPER_THEME.pageBackground,
                        borderColor: meta.color,
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="rounded-full px-2.5 py-0.5 text-xs font-medium text-white"
                            style={{ backgroundColor: meta.color }}
                          >
                            {meta.label}
                          </span>
                          <span
                            className="text-lg font-semibold tabular-nums"
                            style={{ color: meta.color }}
                          >
                            {total} 分
                          </span>
                        </div>
                        <span
                          className="text-[11px] tabular-nums"
                          style={{ color: PAPER_THEME.inkMuted }}
                        >
                          整組：{bonus >= 0 ? `+${bonus}` : bonus}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-xs"
                          style={{ color: PAPER_THEME.inkMuted }}
                        >
                          整組加減分
                        </span>
                        {renderScoreButtons(
                          (delta) =>
                            onCommand({
                              action: 'adjust_team_score',
                              teamId,
                              delta,
                            }),
                          `${meta.label} 整組`,
                        )}
                      </div>

                      {members.length === 0 ? (
                        <p
                          className="text-xs"
                          style={{ color: PAPER_THEME.inkMuted }}
                        >
                          目前尚無組員
                        </p>
                      ) : (
                        <div
                          className={`flex flex-col gap-1 ${
                            members.length > 12
                              ? 'max-h-[780px] overflow-y-auto pr-0.5'
                              : ''
                          }`}
                        >
                          {members.map(renderMemberRow)}
                        </div>
                      )}
                    </section>
                  )
                })}
              </div>

              {roster.members.some((m) => !m.teamId) && (
                <section
                  aria-label="未分組名單"
                  className="flex w-full flex-col gap-2 rounded-2xl border p-3 shadow-sm"
                  style={{
                    backgroundColor: PAPER_THEME.pageBackground,
                    borderColor: PAPER_THEME.frameInnerGold,
                  }}
                >
                  <span
                    className="text-xs tracking-wider"
                    style={{ color: PAPER_THEME.inkMuted }}
                  >
                    未分組（待觀眾選組或主持人分配）
                  </span>
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                    {roster.members
                      .filter((m) => !m.teamId)
                      .map(renderMemberRow)}
                  </div>
                </section>
              )}
            </>
          ) : (
            <section
              aria-label="個人名單與分數"
              className="flex w-full flex-col gap-2"
            >
              {roster.members.length === 0 ? (
                <p className="text-xs" style={{ color: PAPER_THEME.inkMuted }}>
                  目前尚無名單，可在上方新增或等待觀眾自行加入。
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                  {roster.members.map(renderMemberRow)}
                </div>
              )}
            </section>
          )}
        </section>
      </div>

      {previewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="預覽戰績與頒獎台"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/50 p-4"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="relative flex max-h-[92dvh] w-full max-w-6xl flex-col gap-2 overflow-hidden rounded-2xl border-2 p-3 shadow-xl"
            style={{
              backgroundColor: PAPER_THEME.pageBackground,
              borderColor: PAPER_THEME.frameInnerGold,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <span
                className="text-xs tracking-wider"
                style={{ color: PAPER_THEME.inkMuted }}
              >
                預覽模式（尚未投影給觀眾）
              </span>
              <button
                type="button"
                aria-label="關閉預覽"
                onClick={() => setPreviewOpen(false)}
                className="cursor-pointer rounded-lg border p-1 transition hover:opacity-80"
                style={{
                  backgroundColor: PAPER_THEME.canvasBackground,
                  borderColor: PAPER_THEME.frameInnerGold,
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
              <AwardsPodiumView roster={roster} variant="host" />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
