import type { ScramblePreset } from './types'

export const ALL_CATEGORIES = '全部'

export const SCRAMBLE_PRESETS: readonly ScramblePreset[] = [
  // 食物（6）
  {
    id: 'food-pizza',
    answer: 'PIZZA',
    category: '食物',
    hint: '義式圓餅烤起司',
    meaning: '披薩',
  },
  {
    id: 'food-ice-cream',
    answer: 'ICE CREAM',
    category: '食物',
    hint: '夏天冰涼甜筒點心',
    meaning: '冰淇淋',
  },
  {
    id: 'food-hamburger',
    answer: 'HAMBURGER',
    category: '食物',
    hint: '兩片麵包夾肉排',
    meaning: '漢堡',
  },
  {
    id: 'food-banana',
    answer: 'BANANA',
    category: '食物',
    hint: '彎彎黃色熱帶水果',
    meaning: '香蕉',
  },
  {
    id: 'food-hot-dog',
    answer: 'HOT DOG',
    category: '食物',
    hint: '夜市常見夾腸麵包',
    meaning: '熱狗',
  },
  {
    id: 'food-avocado',
    answer: 'AVOCADO',
    category: '食物',
    hint: '打牛奶很香的綠色果實',
    meaning: '酪梨',
  },

  // 動物（6）
  {
    id: 'animal-elephant',
    answer: 'ELEPHANT',
    category: '動物',
    hint: '長鼻子大耳朵陸地巨獸',
    meaning: '大象',
  },
  {
    id: 'animal-penguin',
    answer: 'PENGUIN',
    category: '動物',
    hint: '穿黑白禮服的南極鳥類',
    meaning: '企鵝',
  },
  {
    id: 'animal-dolphin',
    answer: 'DOLPHIN',
    category: '動物',
    hint: '聰明愛躍出水面的海洋哺乳類',
    meaning: '海豚',
  },
  {
    id: 'animal-giraffe',
    answer: 'GIRAFFE',
    category: '動物',
    hint: '脖子最長的草原動物',
    meaning: '長頸鹿',
  },
  {
    id: 'animal-koala',
    answer: 'KOALA',
    category: '動物',
    hint: '整天抱著尤加利樹睡覺',
    meaning: '無尾熊',
  },
  {
    id: 'animal-sea-otter',
    answer: 'SEA OTTER',
    category: '動物',
    hint: '睡覺時會牽手的海洋萌物',
    meaning: '海獺',
  },

  // 旅遊（6）
  {
    id: 'travel-passport',
    answer: 'PASSPORT',
    category: '旅遊',
    hint: '出國過海關必帶本子',
    meaning: '護照',
  },
  {
    id: 'travel-airport',
    answer: 'AIRPORT',
    category: '旅遊',
    hint: '搭飛機前報到的地方',
    meaning: '機場',
  },
  {
    id: 'travel-suitcase',
    answer: 'SUITCASE',
    category: '旅遊',
    hint: '拖著裝滿戰利品的箱子',
    meaning: '行李箱',
  },
  {
    id: 'travel-compass',
    answer: 'COMPASS',
    category: '旅遊',
    hint: '辨識東南西北的指標工具',
    meaning: '指南針',
  },
  {
    id: 'travel-hotel',
    answer: 'HOTEL',
    category: '旅遊',
    hint: '旅途中過夜休息的住宿',
    meaning: '飯店',
  },
  {
    id: 'travel-bus-stop',
    answer: 'BUS STOP',
    category: '旅遊',
    hint: '路邊排隊等公車的位置',
    meaning: '公車站',
  },

  // 日常（6）
  {
    id: 'daily-umbrella',
    answer: 'UMBRELLA',
    category: '日常',
    hint: '下雨天撐在頭上的裝備',
    meaning: '雨傘',
  },
  {
    id: 'daily-calendar',
    answer: 'CALENDAR',
    category: '日常',
    hint: '每天翻看日期與假日',
    meaning: '日曆',
  },
  {
    id: 'daily-keyboard',
    answer: 'KEYBOARD',
    category: '日常',
    hint: '電腦打字必備的按鍵板',
    meaning: '鍵盤',
  },
  {
    id: 'daily-bicycle',
    answer: 'BICYCLE',
    category: '日常',
    hint: '兩輪腳踩的代步工具',
    meaning: '腳踏車',
  },
  {
    id: 'daily-alarm-clock',
    answer: 'ALARM CLOCK',
    category: '日常',
    hint: '早上響不停叫你起床',
    meaning: '鬧鐘',
  },
  {
    id: 'daily-backpack',
    answer: 'BACKPACK',
    category: '日常',
    hint: '雙肩背著上學或郊遊',
    meaning: '後背包',
  },
]

export const PRESET_CATEGORIES: readonly string[] = Array.from(
  new Set(SCRAMBLE_PRESETS.map((preset) => preset.category)),
)

export const DEFAULT_PRESET: ScramblePreset = SCRAMBLE_PRESETS[0]

export interface PickRandomPresetOptions {
  category?: string
  excludeId?: string
  rng?: () => number
}

export function pickRandomPreset(
  options: PickRandomPresetOptions = {},
): ScramblePreset {
  const { category = ALL_CATEGORIES, excludeId, rng = Math.random } = options
  const byCategory =
    category && category !== ALL_CATEGORIES
      ? SCRAMBLE_PRESETS.filter((p) => p.category === category)
      : SCRAMBLE_PRESETS
  const pool = byCategory.length > 0 ? byCategory : SCRAMBLE_PRESETS
  const candidates =
    excludeId && pool.length > 1
      ? pool.filter((p) => p.id !== excludeId)
      : pool
  const index = Math.floor(rng() * candidates.length)
  return candidates[index] ?? candidates[0]
}
