import { PAPER_THEME } from './theme'

export function SwitchTrack({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-[#2F3B52] peer-focus-visible:ring-offset-1"
      style={{
        backgroundColor: checked ? PAPER_THEME.frameOuter : '#D8D1C2',
        borderColor: checked
          ? PAPER_THEME.frameOuter
          : PAPER_THEME.frameInnerGold,
      }}
    >
      <span
        className={`h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </span>
  )
}
