import { getRadicalSvg } from '../data/radicalSvgs'

interface RadicalGlyphProps {
  text: string
}

/**
 * Renders high-frequency variant radicals using our unified calligraphic SVG
 * vector library (inheriting color via `currentColor`), while falling back to
 * regular font rendering (Iansui / 芫荽體) for standard Han characters.
 */
export function RadicalGlyph({ text }: RadicalGlyphProps) {
  const spec = getRadicalSvg(text)
  if (!spec) {
    return <>{text}</>
  }

  const accessibleLabel = spec.ariaLabel ?? text

  return (
    <>
      <svg
        viewBox={spec.viewBox}
        width="1em"
        height="1em"
        fill="none"
        stroke="currentColor"
        strokeWidth={spec.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="block overflow-visible"
      >
        {spec.paths.map((d, idx) => (
          <path key={idx} d={d} />
        ))}
      </svg>
      <span className="sr-only">{accessibleLabel}</span>
    </>
  )
}
