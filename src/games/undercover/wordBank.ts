import type { UcWordPair } from './types'

/** 台灣聚會經典題庫：[平民詞, 臥底詞]（發詞時會隨機對調方向）。 */
export const UNDERCOVER_WORD_BANK: readonly (readonly [string, string])[] = [
  // 飲料美食
  ['可樂', '雪碧'],
  ['牛肉麵', '陽春麵'],
  ['珍珠奶茶', '波霸奶茶'],
  ['滷肉飯', '控肉飯'],
  ['小籠包', '水煎包'],
  ['臭豆腐', '麻辣鴨血'],
  ['鹹酥雞', '炸雞排'],
  ['豆花', '仙草'],
  ['蛋餅', '蘿蔔糕'],
  ['火鍋', '燒肉'],
  ['咖啡', '奶茶'],
  ['芒果冰', '草莓冰'],
  // 日常用品
  ['眼鏡', '隱形眼鏡'],
  ['牙刷', '牙膏'],
  ['吹風機', '電風扇'],
  ['雨傘', '雨衣'],
  ['枕頭', '抱枕'],
  ['手機', '平板'],
  ['耳機', '喇叭'],
  ['原子筆', '鉛筆'],
  // 品牌地點
  ['麥當勞', '肯德基'],
  ['全家', '7-11'],
  ['夜市', '老街'],
  ['捷運', '高鐵'],
  ['圖書館', '書店'],
  ['醫院', '診所'],
  ['海邊', '泳池'],
  // 娛樂生活
  ['電影院', 'KTV'],
  ['貓', '狗'],
  ['腳踏車', '機車'],
  ['籃球', '排球'],
  ['婚禮', '尾牙'],
  ['過年', '中秋節'],
  ['演唱會', '音樂祭'],
]

/** Picks a random pair (avoiding `previous` when possible) and randomly swaps its direction. */
export function pickWordPair(
  previous: UcWordPair | null = null,
  rng: () => number = Math.random,
): UcWordPair {
  const pool = UNDERCOVER_WORD_BANK.filter(
    ([a, b]) =>
      !previous ||
      !(
        (a === previous.civilian && b === previous.undercover) ||
        (b === previous.civilian && a === previous.undercover)
      ),
  )
  const [a, b] = pool[Math.floor(rng() * pool.length)]
  return rng() < 0.5 ? { civilian: a, undercover: b } : { civilian: b, undercover: a }
}
