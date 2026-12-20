import { PAPER_THEME } from './theme'

export interface GameHeaderProps {
  title: string
  subtitle: string
}

/** Shared game page header so all 5 games share identical h1 and subtitle typography. */
export function GameHeader({ title, subtitle }: GameHeaderProps) {
  return (
    <header className="flex flex-col items-center gap-1.5 text-center">
      <h1 className="text-2xl font-normal tracking-[0.2em] sm:text-3xl">
        {title}
      </h1>
      <p
        className="text-sm tracking-wider"
        style={{ color: PAPER_THEME.inkMuted }}
      >
        {subtitle}
      </p>
    </header>
  )
}
