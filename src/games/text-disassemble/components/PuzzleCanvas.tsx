import { getCharColor, PAPER_THEME } from '../../../platform/theme'
import type { LayoutResult } from '../types'
import { RadicalGlyph } from './RadicalGlyph'

interface PuzzleCanvasProps {
  layout: LayoutResult
  colorByChar?: boolean
}

export function PuzzleCanvas({ layout, colorByChar = false }: PuzzleCanvasProps) {
  const { items, canvasSize } = layout

  return (
    <div
      className="w-full max-w-[min(86vw,560px)] aspect-square rounded-2xl p-2.5 shadow-lg"
      style={{
        backgroundColor: PAPER_THEME.frameOuter,
      }}
    >
      <div
        role="region"
        aria-label="題目畫布"
        className="relative h-full w-full overflow-hidden rounded-xl border-2 select-none"
        style={{
          backgroundColor: PAPER_THEME.canvasBackground,
          borderColor: PAPER_THEME.frameInnerGold,
          containerType: 'inline-size',
        }}
      >
        {items.map((item) => {
          const leftPercent = (item.x / canvasSize) * 100
          const topPercent = (item.y / canvasSize) * 100
          const fontSizeCqw = (item.fontSize / canvasSize) * 100
          const color = colorByChar
            ? getCharColor(item.charIndex)
            : PAPER_THEME.inkDefault

          return (
            <span
              key={item.id}
              data-testid="puzzle-part"
              className="absolute inline-flex items-center justify-center leading-none transition-all duration-300 ease-out"
              style={{
                left: `${leftPercent.toFixed(3)}%`,
                top: `${topPercent.toFixed(3)}%`,
                fontSize: `${fontSizeCqw.toFixed(3)}cqw`,
                color,
                fontFamily: PAPER_THEME.fontFamily,
                transform: `translate(-50%, -50%) rotate(${item.rotation.toFixed(2)}deg) scale(${item.scale.toFixed(3)})`,
              }}
            >
              <RadicalGlyph text={item.text} />
            </span>
          )
        })}
      </div>
    </div>
  )
}
