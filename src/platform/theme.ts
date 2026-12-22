export const PAPER_THEME = {
  pageBackground: '#F4F1EA',
  canvasBackground: '#FFFFFF',
  frameOuter: '#2F3B52',
  frameInnerGold: '#D6C28F',
  inkDefault: '#1A1E28',
  inkMuted: '#5A6475',
  danger: '#C53030',
  fontFamily: "'Iansui', 'LXGW WenKai TC', 'Noto Sans TC', system-ui, sans-serif",
} as const

/** Shared width tokens so every game's stage and bottom panels align identically */
export const HOST_CONTENT_WIDTH_CLASS = 'w-full max-w-[min(92vw,560px)]'
export const STAGE_HOST_SIZE_CLASS =
  'w-full max-w-[min(92vw,560px)] aspect-square shrink-0'
export const STAGE_PROJECTOR_SIZE_CLASS =
  'w-full max-w-[min(88vw,78dvh,640px)] aspect-square shrink-0 landscape:max-w-[min(68dvh,560px)]'

/** High-contrast, colorblind-friendly 6-color palette for up to 6 Chinese characters */
export const CHAR_COLOR_PALETTE = [
  '#2B6CB0', // 霧霾藍
  '#DD6B20', // 珊瑚橘
  '#2F855A', // 鼠尾草綠
  '#805AD5', // 梅子紫
  '#C53030', // 玫瑰紅
  '#B7791F', // 琥珀金
] as const

export function getCharColor(charIndex: number): string {
  return CHAR_COLOR_PALETTE[charIndex % CHAR_COLOR_PALETTE.length]
}
