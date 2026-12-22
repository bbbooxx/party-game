import { Club, Diamond, Ghost, Heart, Spade } from 'lucide-react'
import { PAPER_THEME } from '../../../platform/theme'
import { getCardLabel, RANK_LABEL } from '../engine'
import type { CardFace, Suit } from '../types'

const SUIT_META: Record<Suit, { icon: typeof Spade; isRed: boolean }> = {
  spade: { icon: Spade, isRed: false },
  heart: { icon: Heart, isRed: true },
  diamond: { icon: Diamond, isRed: true },
  club: { icon: Club, isRed: false },
}

const SIZE = {
  sm: { box: 'h-14 w-10 rounded-md', text: 'text-lg', icon: 'h-4 w-4' },
  md: { box: 'h-20 w-14 rounded-lg', text: 'text-2xl', icon: 'h-6 w-6' },
  lg: {
    box: 'h-[4.25rem] w-12 rounded-lg sm:h-28 sm:w-20',
    text: 'text-2xl sm:text-4xl',
    icon: 'h-5 w-5 sm:h-8 sm:w-8',
  },
  /** 公牌 alone on the big screen */
  xl: {
    box: 'h-[4.25rem] w-12 rounded-lg sm:h-28 sm:w-20 lg:h-56 lg:w-40 lg:rounded-2xl',
    text: 'text-2xl sm:text-4xl lg:text-8xl',
    icon: 'h-5 w-5 sm:h-8 sm:w-8 lg:h-16 lg:w-16',
  },
  /** Big screen with few players; stays small on phones */
  tv: {
    box: 'h-14 w-10 rounded-md lg:h-24 lg:w-16 lg:rounded-lg',
    text: 'text-lg lg:text-4xl',
    icon: 'h-4 w-4 lg:h-7 lg:w-7',
  },
}

/** `face` null draws the back. */
export function PlayingCard({
  face,
  size = 'md',
}: {
  face: CardFace | null
  size?: keyof typeof SIZE
}) {
  const { box, text, icon } = SIZE[size]
  if (!face) {
    return (
      <span
        role="img"
        aria-label="蓋著的牌"
        className={`inline-flex shrink-0 items-center justify-center border-2 ${box}`}
        style={{
          backgroundColor: PAPER_THEME.frameOuter,
          borderColor: PAPER_THEME.frameInnerGold,
          color: PAPER_THEME.frameInnerGold,
        }}
      >
        <Spade className={icon} aria-hidden="true" />
      </span>
    )
  }
  const isJoker = 'joker' in face
  const isRed = isJoker ? face.joker === 'big' : SUIT_META[face.suit].isRed
  const Icon = isJoker ? Ghost : SUIT_META[face.suit].icon
  return (
    <span
      role="img"
      aria-label={getCardLabel(face)}
      className={`inline-flex shrink-0 flex-col items-center justify-center border-2 bg-white leading-none ${box}`}
      style={{
        borderColor: PAPER_THEME.frameInnerGold,
        color: isRed ? PAPER_THEME.danger : PAPER_THEME.inkDefault,
      }}
    >
      <span className={isJoker ? 'text-xs' : `font-sans font-semibold ${text}`}>
        {isJoker ? getCardLabel(face) : (RANK_LABEL[face.rank] ?? face.rank)}
      </span>
      <Icon className={`mt-1 ${icon}`} fill={isJoker ? 'none' : 'currentColor'} aria-hidden="true" />
    </span>
  )
}
