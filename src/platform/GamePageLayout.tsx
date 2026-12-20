import type { ReactNode } from 'react'
import { GameHeader } from './GameHeader'
import { HOST_CONTENT_WIDTH_CLASS, PAPER_THEME } from './theme'

export interface GamePageLayoutProps {
  title: string
  subtitle: string
  children: ReactNode
}

/**
 * Shared outer shell for all 5 games so switching top-nav tabs produces
 * zero vertical or horizontal layout shift (identical header, 560px column, 16px rhythm).
 */
export function GamePageLayout({
  title,
  subtitle,
  children,
}: GamePageLayoutProps) {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-start px-4 py-6 sm:py-8"
      style={{
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
      }}
    >
      <GameHeader title={title} subtitle={subtitle} />
      <main
        className={`my-4 flex ${HOST_CONTENT_WIDTH_CLASS} flex-col items-center justify-start gap-4`}
      >
        {children}
      </main>
    </div>
  )
}
