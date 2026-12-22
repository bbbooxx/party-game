import { SwitchTrack } from './SwitchTrack'
import { PAPER_THEME } from './theme'

/** On/off settings row: label left, switch right. */
export function ToggleRow({
  label,
  checked,
  disabled = false,
  onChange,
}: {
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <label
      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm tracking-wider ${
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
      }`}
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        borderColor: PAPER_THEME.frameInnerGold,
      }}
    >
      <span>{label}</span>
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <SwitchTrack checked={checked} />
    </label>
  )
}
