import { decomposeWord } from './idsDecomposer'
import type { PuzzlePreset } from './types'

export const ALL_CATEGORIES = '全部'

export const DEFAULT_PRESET: PuzzlePreset = {
  id: 'mrt-songjiang-nanjing',
  answer: '松江南京',
  category: '台北捷運站',
  parts: [
    { id: '0-0', text: '木', charIndex: 0 },
    { id: '0-1', text: '公', charIndex: 0 },
    { id: '1-0', text: '氵', charIndex: 1 },
    { id: '1-1', text: '工', charIndex: 1 },
    { id: '2-0', text: '十', charIndex: 2 },
    { id: '2-1', text: '冂', charIndex: 2 },
    { id: '2-2', text: '干', charIndex: 2 },
    { id: '3-0', text: '亠', charIndex: 3 },
    { id: '3-1', text: '口', charIndex: 3 },
    { id: '3-2', text: '小', charIndex: 3 },
  ],
}

interface RawPresetEntry {
  id: string
  answer: string
  category: string
}

const RAW_PRESET_ENTRIES: readonly RawPresetEntry[] = [
  // 台北捷運站
  { id: 'mrt-zhongxiao-fuxing', answer: '忠孝復興', category: '台北捷運站' },
  { id: 'mrt-danshui-xinyi', answer: '淡水信義', category: '台北捷運站' },
  { id: 'mrt-daan-senlin', answer: '大安森林', category: '台北捷運站' },
  { id: 'mrt-ximending', answer: '西門町', category: '台北捷運站' },
  // 台灣小吃
  { id: 'food-bubble-tea', answer: '珍珠奶茶', category: '台灣小吃' },
  { id: 'food-oyster-omelette', answer: '蚵仔煎', category: '台灣小吃' },
  { id: 'food-braised-pork-rice', answer: '滷肉飯', category: '台灣小吃' },
  { id: 'food-popcorn-chicken', answer: '鹽酥雞', category: '台灣小吃' },
  { id: 'food-xiaolongbao', answer: '小籠包', category: '台灣小吃' },
  // 經典成語
  { id: 'idiom-dragon-eye', answer: '畫龍點睛', category: '經典成語' },
  { id: 'idiom-snow-charcoal', answer: '雪中送炭', category: '經典成語' },
  { id: 'idiom-break-cauldrons', answer: '破釜沉舟', category: '經典成語' },
  { id: 'idiom-watch-stump', answer: '守株待兔', category: '經典成語' },
  { id: 'idiom-mirror-flower', answer: '鏡花水月', category: '經典成語' },
  // 台灣文化與地標
  { id: 'culture-jiufen', answer: '九份老街', category: '台灣文化' },
  { id: 'culture-sun-moon-lake', answer: '日月潭', category: '台灣文化' },
  { id: 'culture-taroko', answer: '太魯閣', category: '台灣文化' },
  { id: 'culture-alishan', answer: '阿里山', category: '台灣文化' },
  { id: 'culture-night-market', answer: '夜市人生', category: '台灣文化' },
]

export const PRESET_BANK: readonly PuzzlePreset[] = [
  DEFAULT_PRESET,
  ...RAW_PRESET_ENTRIES.map((entry) => ({
    ...entry,
    parts: decomposeWord(entry.answer).parts,
  })),
]

export const PRESET_CATEGORIES: readonly string[] = Array.from(
  new Set(PRESET_BANK.map((preset) => preset.category)),
)

export interface PickRandomPresetOptions {
  category?: string
  excludeId?: string
  rng?: () => number
}

export function pickRandomPreset(
  options: PickRandomPresetOptions = {},
): PuzzlePreset {
  const { category = ALL_CATEGORIES, excludeId, rng = Math.random } = options

  const byCategory =
    category === ALL_CATEGORIES
      ? PRESET_BANK
      : PRESET_BANK.filter((preset) => preset.category === category)

  const pool = byCategory.length > 0 ? byCategory : PRESET_BANK
  const filtered =
    excludeId && pool.length > 1
      ? pool.filter((preset) => preset.id !== excludeId)
      : pool

  const index = Math.min(
    filtered.length - 1,
    Math.max(0, Math.floor(rng() * filtered.length)),
  )
  return filtered[index]
}
