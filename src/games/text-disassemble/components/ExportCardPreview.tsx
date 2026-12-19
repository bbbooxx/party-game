import { forwardRef } from 'react'
import { getCharColor, PAPER_THEME } from '../../../platform/theme'
import { DIFFICULTY_LABELS } from '../difficulty'
import { EXPORT_CARD_SIZE } from '../exportCard'
import type { DifficultyLevel, LayoutResult } from '../types'
import { RadicalGlyph } from './RadicalGlyph'

export interface ExportCardPreviewProps {
  layout: LayoutResult
  difficulty: DifficultyLevel
  colorByChar: boolean
  showCharCount: boolean
  charCount: number
  size?: number
}

/**
 * Pure 1:1 square puzzle card container dedicated to high-resolution PNG export.
 * Intentionally excludes the answer text and any interactive controls so exports
 * can never leak spoilers or UI chrome.
 */
export const ExportCardPreview = forwardRef<
  HTMLDivElement,
  ExportCardPreviewProps
>(function ExportCardPreview(
  {
    layout,
    difficulty,
    colorByChar,
    showCharCount,
    charCount,
    size = EXPORT_CARD_SIZE,
  },
  ref,
) {
  const { items, canvasSize } = layout
  const boardSize = Math.round(size * 0.72)
  const scaleFactor = boardSize / canvasSize

  return (
    <div
      ref={ref}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        backgroundColor: PAPER_THEME.pageBackground,
        color: PAPER_THEME.inkDefault,
        fontFamily: PAPER_THEME.fontFamily,
        padding: '22px',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '20px',
          padding: '10px',
          backgroundColor: PAPER_THEME.frameOuter,
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderRadius: '14px',
            border: `2px solid ${PAPER_THEME.frameInnerGold}`,
            backgroundColor: PAPER_THEME.canvasBackground,
            padding: '14px 18px 12px',
            boxSizing: 'border-box',
            overflow: 'hidden',
          }}
        >
          {/* Top header: difficulty badge */}
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                borderRadius: '9999px',
                border: `1px solid ${PAPER_THEME.frameInnerGold}`,
                backgroundColor: PAPER_THEME.pageBackground,
                color: PAPER_THEME.frameOuter,
                padding: '3px 12px',
                fontSize: '13px',
                letterSpacing: '0.12em',
              }}
            >
              難度・{DIFFICULTY_LABELS[difficulty]}
            </span>

            {showCharCount && charCount > 0 && (
              <div
                aria-label="匯出卡片字數提示"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '16px',
                  letterSpacing: '0.15em',
                  color: PAPER_THEME.inkMuted,
                }}
              >
                {Array.from({ length: charCount }, (_, idx) => (
                  <span key={idx} aria-hidden="true">
                    ○
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Center square puzzle board using explicit px coordinates for html-to-image reliability */}
          <div
            style={{
              position: 'relative',
              width: `${boardSize}px`,
              height: `${boardSize}px`,
              flexShrink: 0,
            }}
          >
            {items.map((item) => {
              const leftPx = item.x * scaleFactor
              const topPx = item.y * scaleFactor
              const fontSizePx = item.fontSize * scaleFactor
              const color = colorByChar
                ? getCharColor(item.charIndex)
                : PAPER_THEME.inkDefault

              return (
                <span
                  key={item.id}
                  style={{
                    position: 'absolute',
                    left: `${leftPx.toFixed(2)}px`,
                    top: `${topPx.toFixed(2)}px`,
                    fontSize: `${fontSizePx.toFixed(2)}px`,
                    lineHeight: 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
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

          {/* Bottom brand caption */}
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              paddingTop: '4px',
              borderTop: `1px solid ${PAPER_THEME.pageBackground}`,
              fontSize: '12px',
              letterSpacing: '0.28em',
              color: PAPER_THEME.inkMuted,
            }}
          >
            <span>文字解體</span>
          </div>
        </div>
      </div>
    </div>
  )
})
