/**
 * Builds a compact Traditional Chinese (Taiwan) IDS dictionary JSON
 * from the open-source CJKVI IDS database (cjkvi/cjkvi-ids).
 *
 * Usage:
 *   node scripts/build-ids-data.mjs <path-to-ids.txt>
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')
const IANSUI_CSS_PATH = path.join(
  ROOT_DIR,
  'node_modules/@fontsource/iansui/index.css',
)

// Han & radical Unicode blocks only — mirrors scripts/generate-iansui-ranges.mjs
// and explicitly excludes CJK Symbols & Punctuation (U+3000..U+303F).
const ALLOWED_HAN_BLOCKS = [
  [0x2e80, 0x2eff], // CJK Radicals Supplement
  [0x2f00, 0x2fd5], // Kangxi Radicals
  [0x3400, 0x4dbf], // CJK Unified Ideographs Extension A
  [0x4e00, 0x9fff], // CJK Unified Ideographs (BMP)
  [0xf900, 0xfaff], // CJK Compatibility Ideographs
  [0x20000, 0x2ffff], // CJK Unified Ideographs Extensions B..G
]

const IDC_SET = new Set([
  '\u2FF0', // ⿰
  '\u2FF1', // ⿱
  '\u2FF2', // ⿲
  '\u2FF3', // ⿳
  '\u2FF4', // ⿴
  '\u2FF5', // ⿵
  '\u2FF6', // ⿶
  '\u2FF7', // ⿷
  '\u2FF8', // ⿸
  '\u2FF9', // ⿹
  '\u2FFA', // ⿺
  '\u2FFB', // ⿻
])

/**
 * Parses @fontsource/iansui/index.css unicode-range declarations and collects
 * every Han / radical character actually covered by the bundled Iansui font.
 */
function collectIansuiHanChars(cssPath = IANSUI_CSS_PATH) {
  if (!fs.existsSync(cssPath)) {
    throw new Error(`Iansui CSS not found at ${cssPath}. Run npm install first.`)
  }
  const css = fs.readFileSync(cssPath, 'utf8')
  const chars = new Set()

  for (const match of css.matchAll(/unicode-range:\s*([^;]+);/g)) {
    for (const token of match[1].split(',')) {
      const cleaned = token.trim().replace(/^U\+/i, '')
      if (!cleaned) continue
      let start
      let end
      if (cleaned.includes('-')) {
        const [startHex, endHex] = cleaned.split('-')
        start = parseInt(startHex, 16)
        end = parseInt(endHex, 16)
      } else {
        start = parseInt(cleaned, 16)
        end = start
      }

      for (const [blockStart, blockEnd] of ALLOWED_HAN_BLOCKS) {
        const cs = Math.max(start, blockStart)
        const ce = Math.min(end, blockEnd)
        for (let cp = cs; cp <= ce; cp++) {
          chars.add(String.fromCodePoint(cp))
        }
      }
    }
  }

  return chars
}

/**
 * Picks the best IDS sequence for Traditional Chinese (Taiwan).
 * Preference order:
 *   1. Variant tagged with 'T' (Taiwan) without '&...;' placeholder entities
 *   2. Untagged variant without '&...;'
 *   3. Variant tagged with 'H' (Hong Kong) or 'K'/'G'/'J' without '&...;'
 */
function pickTaiwanIds(char, candidates) {
  const parsed = candidates
    .map((raw) => {
      const trimmed = raw.trim()
      const match = trimmed.match(/^(.+?)(?:\[([A-Za-z]+)\])?$/)
      if (!match) return null
      const seq = match[1]
      const tags = match[2] ?? ''
      if (!seq || seq === char) return null
      if (seq.includes('&') || seq.includes(';') || seq.includes('?')) return null
      // Must contain at least one IDC operator to be a real decomposition
      const chars = Array.from(seq)
      if (!chars.some((c) => IDC_SET.has(c))) return null
      return { seq, tags }
    })
    .filter(Boolean)

  if (parsed.length === 0) return null

  const withT = parsed.find((item) => item.tags.includes('T'))
  if (withT) return withT.seq

  const untagged = parsed.find((item) => item.tags === '')
  if (untagged) return untagged.seq

  const withH = parsed.find((item) => item.tags.includes('H'))
  if (withH) return withH.seq

  return parsed[0].seq
}

function main() {
  const inputPath = process.argv[2]
  if (!inputPath || !fs.existsSync(inputPath)) {
    console.error('Usage: node scripts/build-ids-data.mjs <path-to-ids.txt>')
    process.exit(1)
  }

  const rawText = fs.readFileSync(inputPath, 'utf8')
  const fullIdsMap = new Map()

  for (const line of rawText.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue
    const cols = line.split('\t')
    if (cols.length < 3) continue
    const char = cols[1]
    const chosen = pickTaiwanIds(char, cols.slice(2))
    if (chosen) {
      fullIdsMap.set(char, chosen)
    }
  }

  const seeds = collectIansuiHanChars()
  console.log(`Loaded ${seeds.size} Iansui Han seed characters from ${IANSUI_CSS_PATH}`)
  const result = {}
  const queue = [...seeds]
  const visited = new Set()

  while (queue.length > 0) {
    const ch = queue.shift()
    if (visited.has(ch)) continue
    visited.add(ch)

    const seq = fullIdsMap.get(ch)
    if (!seq) continue
    result[ch] = seq

    for (const symbol of Array.from(seq)) {
      if (!IDC_SET.has(symbol) && !visited.has(symbol)) {
        queue.push(symbol)
      }
    }
  }

  const sorted = Object.fromEntries(
    Object.entries(result).sort(([a], [b]) => a.codePointAt(0) - b.codePointAt(0)),
  )

  const outPath = path.resolve(
    process.cwd(),
    'src/games/text-disassemble/data/idsMap.json',
  )
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  fs.writeFileSync(outPath, JSON.stringify(sorted), 'utf8')

  const byteSize = fs.statSync(outPath).size
  console.log(
    `Generated ${outPath}: ${Object.keys(sorted).length} entries (${(byteSize / 1024).toFixed(1)} KB)`,
  )
}

main()
