## Agent skills

### Issue tracker

Issues and specs are tracked as local markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical five-role triage vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

single-context (`GLOSSARY.md` + `docs/adr/` at repo root). See `docs/agents/domain.md`.

### Platform UX rules

- ReadyCover & round flow: `docs/adr/0001-ready-cover-and-round-flow.md` (pure `ReadyCover`, external `翻開題目` / `下一題` buttons, cover-first in all modes).
- Page layout & card system: `docs/adr/0002-page-layout-and-card-system.md` (`GamePageLayout`, `StageFrame`, 560px column, 5-layer order, `rounded-2xl p-4 gap-4`, `scrollbar-gutter: stable`).
- Device projection control: `docs/adr/0003-device-projection-control.md` (all games use `ProjectorControlCard` with title `裝置投影` and single `同步投影` switch; no hand-rolled projector blocks or redundant push/standby buttons).
- Unified single-mode page: `docs/adr/0004-unified-single-mode-and-collapsible-host-tools.md` (all 8 games drop `單機遊玩 / 主持人控制台` toggle; `裝置投影` stays visible; spoiler/host-only cards `自訂出題`, `答案預覽`, `單字拆解微調` start collapsed by default).
- Room interaction & manager UX: `docs/adr/0005-room-interaction-and-manager-ux.md` (4 peer roles `host/viewer/roster/screen`, isolated `${channelName}:room:${roomId}` bridge, `view=screen` pure projector via `openRoomProjectorWindow`, `StageFrame layout="wide"` for multi-column podium/draw, 5-column manager with 12-member scroll-free cards, `MAX_MEMBER_NAME_WIDTH = 12` with IME guard).
