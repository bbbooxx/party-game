import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const cssPath = path.join(rootDir, 'node_modules/@fontsource/iansui/index.css')
const outPath = path.join(
  rootDir,
  'src/games/text-disassemble/data/iansuiCodepoints.ts',
)

// Han & radical Unicode blocks only — explicitly excludes CJK Symbols & Punctuation (U+3000..U+303F)
const ALLOWED_HAN_BLOCKS = [
  [0x2e80, 0x2eff], // CJK Radicals Supplement
  [0x2f00, 0x2fd5], // Kangxi Radicals
  [0x3400, 0x4dbf], // CJK Unified Ideographs Extension A
  [0x4e00, 0x9fff], // CJK Unified Ideographs (BMP)
  [0xf900, 0xfaff], // CJK Compatibility Ideographs
  [0x20000, 0x2ffff], // CJK Unified Ideographs Extensions B..G
]

const css = fs.readFileSync(cssPath, 'utf8')
const rawRanges = []

for (const match of css.matchAll(/unicode-range:\s*([^;]+);/g)) {
  for (const token of match[1].split(',')) {
    const cleaned = token.trim().replace(/^U\+/i, '')
    if (!cleaned) continue
    if (cleaned.includes('-')) {
      const [startHex, endHex] = cleaned.split('-')
      rawRanges.push([parseInt(startHex, 16), parseInt(endHex, 16)])
    } else {
      const cp = parseInt(cleaned, 16)
      rawRanges.push([cp, cp])
    }
  }
}

rawRanges.sort((a, b) => a[0] - b[0] || a[1] - b[1])

const merged = []
for (const [start, end] of rawRanges) {
  if (merged.length === 0 || start > merged[merged.length - 1][1] + 1) {
    merged.push([start, end])
  } else {
    merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], end)
  }
}

const clipped = []
for (const [start, end] of merged) {
  for (const [blockStart, blockEnd] of ALLOWED_HAN_BLOCKS) {
    const cs = Math.max(start, blockStart)
    const ce = Math.min(end, blockEnd)
    if (cs <= ce) {
      clipped.push([cs, ce])
    }
  }
}

let prevEnd = 0
const encodedParts = clipped.map(([start, end]) => {
  const delta = (start - prevEnd).toString(36)
  const span = end - start
  prevEnd = end
  return span > 0 ? `${delta}:${span.toString(36)}` : delta
})

const encoded = encodedParts.join(',')

const content = `/**
 * Auto-generated from node_modules/@fontsource/iansui/index.css
 * via scripts/generate-iansui-ranges.mjs
 *
 * Compact delta-encoded base36 Unicode codepoint ranges covered by the bundled
 * Iansui (芫荽體) font within CJK Han & radical blocks (explicitly excluding
 * CJK Symbols & Punctuation U+3000..U+303F and non-Han blocks).
 */

const ENCODED_IANSUI_HAN_RANGES = '${encoded}'

function decodeRanges(encoded: string): Uint32Array {
  const tokens = encoded.split(',')
  const result = new Uint32Array(tokens.length * 2)
  let prevEnd = 0
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    const sep = token.indexOf(':')
    let start: number
    let end: number
    if (sep === -1) {
      start = prevEnd + parseInt(token, 36)
      end = start
    } else {
      start = prevEnd + parseInt(token.slice(0, sep), 36)
      end = start + parseInt(token.slice(sep + 1), 36)
    }
    result[i * 2] = start
    result[i * 2 + 1] = end
    prevEnd = end
  }
  return result
}

const IANSUI_HAN_RANGES = decodeRanges(ENCODED_IANSUI_HAN_RANGES)

/**
 * Binary-search lookup checking whether a Unicode codepoint is covered by
 * the bundled @fontsource/iansui font within Han/radical blocks.
 */
export function isIansuiSupportedCodePoint(cp: number): boolean {
  let lo = 0
  let hi = IANSUI_HAN_RANGES.length / 2 - 1
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1
    const start = IANSUI_HAN_RANGES[mid * 2]
    const end = IANSUI_HAN_RANGES[mid * 2 + 1]
    if (cp < start) {
      hi = mid - 1
    } else if (cp > end) {
      lo = mid + 1
    } else {
      return true
    }
  }
  return false
}
`

fs.writeFileSync(outPath, content, 'utf8')
console.log(
  `Generated ${outPath} with ${clipped.length} ranges (${encoded.length} bytes encoded).`,
)
