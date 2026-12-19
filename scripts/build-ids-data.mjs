/**
 * Builds a compact Traditional Chinese (Taiwan) IDS dictionary JSON
 * from the open-source CJKVI IDS database (cjkvi/cjkvi-ids).
 *
 * Usage:
 *   node scripts/build-ids-data.mjs <path-to-ids.txt>
 */
import fs from 'node:fs'
import path from 'node:path'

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

// Extra Taiwan everyday / place-name / food / name characters outside Big5 Level-1
const EXTRA_TW_CHARS = Array.from(
  '蚵滷粿菸裡裏麵鹽峯邨喆萱翊睿涵宸宥晞晏甯彤晞樺婕昕妤歆琁瑄珺瑍紘琠' +
    '糰麩餛飩餃燉焗烤煲燻滷燴涮涮鍋剉冰芋圓仙草豆花珍奶蚵仔麵線臭豆腐' +
    '滷肉飯牛肉麵小籠包鹹酥雞雞排胡椒餅蔥油餅潤餅肉圓碗粿米糕刈包' +
    '龜山島蘭嶼綠島澎湖金門馬祖墾丁阿里山日月潭太魯閣九份淡水北投' +
    '艋舺大稻埕迪化街西門町信義區內湖區南港區士林區板橋區三重區',
)

function collectBig5CommonChars() {
  const decoder = new TextDecoder('big5', { fatal: true })
  const chars = new Set(EXTRA_TW_CHARS)
  // Big5 Level-1 common characters: 0xA440..0xC67E (5,401 chars)
  for (let hi = 0xa4; hi <= 0xc6; hi++) {
    for (const [loStart, loEnd] of [
      [0x40, 0x7e],
      [0xa1, 0xfe],
    ]) {
      for (let lo = loStart; lo <= loEnd; lo++) {
        if (hi === 0xc6 && lo > 0x7e) continue
        try {
          const ch = decoder.decode(new Uint8Array([hi, lo]))
          if (/^[\u4e00-\u9fff]$/.test(ch)) {
            chars.add(ch)
          }
        } catch {
          // ignore unmapped code points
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

  const seeds = collectBig5CommonChars()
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
