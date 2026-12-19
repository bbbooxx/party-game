/**
 * High-frequency variant CJK radical SVG vector library.
 *
 * All glyphs share a unified 100x100 viewBox and hard-pen regular-script (硬筆楷書)
 * stroke weight (~7.5 units) to harmonize visually with Iansui (芫荽體).
 * Rendering uses `currentColor` so radicals seamlessly inherit monochrome or
 * color-by-char palette styles from their parent container.
 */
export interface RadicalSvgSpec {
  readonly viewBox: '0 0 100 100'
  readonly strokeWidth: number
  readonly paths: readonly string[]
  readonly ariaLabel?: string
}

/**
 * Dedicated Unicode PUA codepoint representing the faithful top-left component
 * of 「祭」(𠂊 enclosing two inner dots, distinct from 夕 which only has one dot).
 */
export const JI_TOP_LEFT_RADICAL = '\uE001'

/**
 * Dedicated Unicode PUA codepoint representing the faithful top-left 3-stroke
 * component of 「劉 / 留 / 貿」(撇、豎提、點).
 */
export const LIU_TOP_LEFT_RADICAL = '\uE002'

/**
 * Dedicated Unicode PUA codepoint representing the right-side 7-stroke
 * component of 「龍」.
 */
export const LONG_RIGHT_RADICAL = '\uE003'

/**
 * Dedicated Unicode PUA codepoint representing the upper body of 「鳥」
 * (excluding the bottom 灬 dots).
 */
export const NIAO_BODY_RADICAL = '\uE004'

/**
 * Dedicated Unicode PUA codepoint representing the upper body of 「烏」
 * (excluding the bottom 灬 dots, without the eye stroke of 鳥).
 */
export const WU_BODY_RADICAL = '\uE005'

/**
 * Dedicated Unicode PUA codepoint representing the upper body of 「馬」
 * (excluding the bottom 灬 dots).
 */
export const MA_BODY_RADICAL = '\uE006'

/**
 * Dedicated Unicode PUA codepoint representing the upper component of 「黑」
 * (excluding the bottom 灬 dots).
 */
export const HEI_TOP_RADICAL = '\uE007'

/**
 * Dedicated Unicode PUA codepoint representing the upper component of 「骨」
 * (excluding the bottom 月).
 */
export const GU_TOP_RADICAL = '\uE008'

/**
 * Dedicated Unicode PUA codepoint representing the lower component of 「鼠」
 * (excluding the top 臼).
 */
export const SHU_BOTTOM_RADICAL = '\uE009'

/**
 * Dedicated Unicode PUA codepoint representing the upper 「叀」 component of 「專 / 惠」.
 */
export const ZHUAN_TOP_RADICAL = '\uE00A'

/**
 * Dedicated Unicode PUA codepoint representing the upper 「镸頭」 component of 「長」.
 */
export const CHANG_TOP_RADICAL = '\uE00B'

/**
 * Dedicated Unicode PUA codepoint representing the symmetric wing component of 「飛」.
 */
export const FEI_WING_RADICAL = '\uE00C'

/**
 * Dedicated Unicode PUA codepoint representing the upper body of 「為」
 * (excluding the bottom 灬 dots).
 */
export const WEI_TOP_RADICAL = '\uE00D'

/**
 * Dedicated Unicode PUA codepoint representing the lower component of 「肅」
 * (excluding the top 聿).
 */
export const SU_BOTTOM_RADICAL = '\uE00E'

const DEFAULT_STROKE_WIDTH = 7.5

function makeSpec(
  paths: readonly string[],
  strokeWidth: number = DEFAULT_STROKE_WIDTH,
  ariaLabel?: string,
): RadicalSvgSpec {
  return {
    viewBox: '0 0 100 100',
    strokeWidth,
    paths,
    ...(ariaLabel ? { ariaLabel } : {}),
  }
}

// Core canonical radical strokes (100x100 grid, calligraphic curve proportions)
const SHUI = makeSpec([
  'M35 16 Q42 22 47 28',
  'M27 42 Q35 47 41 53',
  'M30 85 Q42 70 54 54',
])

const SHOU = makeSpec([
  'M22 34 Q42 32 62 30',
  'M46 12 L46 82 Q46 90 36 86 L31 83',
  'M20 62 Q40 54 62 44',
])

const CAO = makeSpec([
  'M14 48 Q50 45 86 44',
  'M34 26 L36 66',
  'M66 24 L64 66',
])

const CHUO = makeSpec([
  'M22 18 Q28 24 34 30',
  'M14 48 Q24 46 32 45 Q24 56 18 66 Q26 68 30 76',
  'M12 84 Q24 76 34 78 Q56 84 88 84',
])

const MIAN = makeSpec([
  'M48 16 Q52 24 54 31',
  'M20 34 Q18 46 14 54',
  'M20 35 Q52 33 84 32 Q81 42 75 50',
])

const GUANG = makeSpec([
  'M50 12 Q53 19 55 25',
  'M22 28 Q54 26 86 25',
  'M26 28 Q25 60 14 88',
])

const NE = makeSpec([
  'M52 10 Q55 17 57 22',
  'M24 25 Q56 23 86 22',
  'M28 25 Q27 58 16 88',
  'M12 40 Q18 45 22 50',
  'M10 68 Q18 63 25 58',
])

const YI_RADICAL = makeSpec([
  'M44 12 Q48 18 51 24',
  'M24 34 Q42 31 58 29 Q44 50 22 68',
  'M45 48 L45 88',
  'M64 42 Q58 49 52 54',
  'M47 52 Q56 58 64 65',
])

const SHI_RADICAL = makeSpec([
  'M44 12 Q49 18 52 24',
  'M24 36 Q42 33 58 31 Q44 52 22 70',
  'M45 50 L45 88',
  'M48 53 Q56 59 63 65',
])

const MI_RADICAL = makeSpec([
  'M48 12 Q39 26 30 37 L50 36',
  'M60 26 Q46 44 30 60 L58 56',
  'M55 48 Q60 55 64 62',
  'M28 74 Q26 82 23 88',
  'M44 72 Q45 80 46 86',
  'M58 70 Q62 77 66 84',
])

const JIN_RADICAL = makeSpec([
  'M48 12 Q36 32 18 50',
  'M48 18 Q58 26 66 34',
  'M32 42 L60 40',
  'M26 58 L64 56',
  'M46 42 L46 82',
  'M28 68 Q32 74 35 78',
  'M62 66 Q57 73 53 78',
  'M24 86 Q44 82 66 76',
])

const SHI_FOOD = makeSpec([
  'M48 12 Q36 28 18 44',
  'M48 16 Q58 24 66 32',
  'M45 28 Q48 33 50 36',
  'M32 40 L60 38 L58 60 L32 62',
  'M33 50 L58 49',
  'M32 40 L32 86 Q44 80 56 72',
])

const BA_TOP = makeSpec([
  'M34 36 Q39 48 43 58',
  'M68 34 Q62 48 55 60',
])

const JIONG = makeSpec([
  'M22 22 L22 86',
  'M22 24 Q50 22 78 22 L78 82 Q78 88 68 85 L62 82',
])

const TOU = makeSpec([
  'M48 24 Q51 34 53 42',
  'M16 54 Q50 51 84 50',
])

const SI = makeSpec([
  'M52 18 Q38 46 24 72 Q48 70 76 64',
  'M66 48 Q74 62 82 78',
])

const REN = makeSpec([
  'M56 14 Q42 38 22 58',
  'M44 38 L44 88',
])

const CHI = makeSpec([
  'M56 14 Q44 28 28 40',
  'M58 34 Q42 52 24 68',
  'M44 52 L44 88',
])

const XIN_LEFT = makeSpec([
  'M28 38 Q26 50 22 60',
  'M48 14 L48 88',
  'M52 34 Q60 41 66 48',
])

const QUAN = makeSpec([
  'M58 18 Q44 32 24 44',
  'M30 22 Q56 44 54 78 Q52 88 42 84 L36 81',
  'M50 48 Q38 62 24 74',
])

const FU = makeSpec([
  'M34 18 L64 16 Q56 32 46 42 Q64 52 62 66 Q60 76 48 74 L42 72',
  'M34 18 L34 88',
])

const PU = makeSpec([
  'M42 14 Q36 32 26 48',
  'M36 34 Q54 32 74 30',
  'M62 34 Q54 62 24 84',
  'M36 46 Q52 66 76 86',
])

const HUO_BOTTOM = makeSpec([
  'M22 46 Q20 60 15 70',
  'M40 48 Q42 58 43 68',
  'M58 48 Q61 58 63 68',
  'M74 46 Q81 58 86 70',
])

const ZHAO_TOP = makeSpec([
  'M72 22 Q48 28 22 32',
  'M28 46 Q32 58 34 68',
  'M50 44 Q52 56 53 66',
  'M76 42 Q70 56 64 68',
])

const ZHU = makeSpec([
  'M30 20 Q24 36 16 48',
  'M26 34 L46 33',
  'M34 35 Q37 46 38 56',
  'M64 18 Q58 34 50 46',
  'M60 32 L84 31',
  'M68 33 Q71 45 72 56',
])

const ROU_MOON = makeSpec([
  'M30 18 L30 56 Q29 74 20 88',
  'M30 20 Q50 18 68 18 L68 82 Q68 88 58 85 L52 82',
  'M31 42 L67 41',
  'M31 60 L67 59',
])

const DAO_RIGHT = makeSpec([
  'M38 26 L38 66',
  'M64 14 L64 84 Q64 90 54 87 L48 84',
])

const JIE = makeSpec([
  'M32 22 L66 20 L66 60 Q66 68 56 66 L50 64',
  'M32 22 L32 88',
])

const KAN = makeSpec([
  'M22 26 L22 76 L78 76',
  'M78 24 L78 80',
])

const BAO = makeSpec([
  'M42 14 Q32 34 18 48',
  'M36 30 Q58 28 78 28 Q76 62 68 82 Q64 88 54 84 L48 81',
])

const XI = makeSpec([
  'M20 22 L82 20',
  'M24 22 L24 80 L84 78',
])

const YIN = makeSpec([
  'M18 32 L38 28 Q30 44 22 56 L38 54 Q30 72 16 84',
  'M18 60 Q44 76 86 84',
])

const GONG_BOTTOM = makeSpec([
  'M16 54 Q50 51 84 50',
  'M38 26 Q38 62 24 84',
  'M64 24 L64 86',
])

const YI_ARROW = makeSpec([
  'M18 44 Q50 40 82 36',
  'M48 14 Q54 58 76 84 Q82 88 84 74',
  'M64 18 Q71 23 76 28',
])

const SHAN = makeSpec([
  'M64 18 Q50 30 32 40',
  'M68 42 Q52 56 30 66',
  'M72 64 Q54 78 26 88',
])

const JI_SNOUT = makeSpec([
  'M24 26 L74 24 L70 76',
  'M18 52 L82 50',
  'M24 76 L72 74',
])

const XIAO_TOP = makeSpec([
  'M28 36 Q33 48 36 58',
  'M50 30 Q51 44 52 56',
  'M74 34 Q68 48 62 60',
])

// ⺌ (U+2E8C, 小字頭三點，如 曾、尚、常): center vertical stroke + left dot + right flick
const XIAO_STANDARD_TOP = makeSpec([
  'M50 22 L50 66',
  'M26 36 Q32 46 36 56',
  'M76 34 Q69 46 62 56',
])

// 祭字頭左上角 (𠂊 內含兩點，忠實保留兩點筆畫不失真)
const JI_TOP_LEFT = makeSpec(
  [
    'M44 16 Q32 40 16 60',
    'M38 28 Q56 26 74 24 Q60 54 24 84',
    'M36 42 Q43 46 49 51',
    'M30 56 Q37 60 43 65',
  ],
  DEFAULT_STROKE_WIDTH,
  '祭字頭左上部件',
)

const ZUO_HAND = makeSpec([
  'M18 36 Q50 33 84 32',
  'M50 14 Q42 54 18 84',
])

const YONG_TOP = makeSpec([
  'M28 24 L68 22 Q56 38 44 48',
  'M40 44 Q48 52 54 60',
])

const HU_TIGER = makeSpec([
  'M50 12 L50 30',
  'M50 20 L70 19',
  'M24 32 L78 30 Q74 38 68 44',
  'M26 32 Q25 62 16 86',
  'M30 52 Q50 48 68 46',
  'M46 36 L46 58 Q46 64 56 64 L68 64',
])

const WANG_NET = makeSpec([
  'M18 32 L22 64',
  'M18 34 L82 32 L78 64',
  'M40 34 L41 62',
  'M60 33 L59 62',
  'M22 62 L78 60',
])

const ZU_LEFT = makeSpec([
  'M28 20 L56 18 L54 40 L30 42 Z',
  'M42 41 L42 78',
  'M43 56 L58 54',
  'M26 54 L26 82',
  'M20 84 Q40 78 62 70',
])

const BING_LEFT = makeSpec([
  'M34 24 Q42 30 48 38',
  'M28 76 Q42 64 54 50',
])

const MI_COVER = makeSpec([
  'M20 34 Q18 46 14 54',
  'M20 35 Q52 33 84 32 Q81 42 75 50',
])

const REN_TOP = makeSpec([
  'M40 16 Q32 36 18 52',
  'M34 34 Q56 32 82 30',
])

// ⺆ (U+2E86, 同字框，如 周): left sweeping vertical + top-right hook frame
const JIONG_FRAME = makeSpec(
  [
    'M24 20 Q23 58 18 86',
    'M24 22 Q52 20 78 20 L78 82 Q78 88 68 85 L62 82',
  ],
  DEFAULT_STROKE_WIDTH,
  '同字框',
)

// 𠂊 (U+2008A, 危／免字頭): short left-falling stroke + horizontal-curving flick
const BAO_TOP_HEAD = makeSpec(
  [
    'M44 18 Q34 38 20 56',
    'M38 30 Q54 28 70 26 Q58 46 44 62',
  ],
  DEFAULT_STROKE_WIDTH,
  '危字頭',
)

// 𧘇 (U+27607, 衣字底，如 哀、表、衰): falling left + vertical-hook + right-falling + sweep
const YI_BOTTOM = makeSpec(
  [
    'M46 18 Q34 40 16 58',
    'M36 40 L36 82 Q48 76 58 68',
    'M76 28 Q66 42 54 52',
    'M46 42 Q62 66 84 82',
  ],
  DEFAULT_STROKE_WIDTH,
  '衣字底',
)

// 㔾 (U+353E, 彎單耳旁，如 危、卷): horizontal-turn-hook + curved vertical-horizontal-hook
const JIE_CURVED = makeSpec(
  [
    'M32 24 L68 22 L66 56 Q65 64 56 61 L50 58',
    'M32 24 L32 72 Q32 84 48 84 L74 84 Q80 84 80 72',
  ],
  DEFAULT_STROKE_WIDTH,
  '彎單耳旁',
)

// ⺊ (U+2E8A, 卜字頭，如 卓、睿): center vertical + right short horizontal
const BU_TOP = makeSpec(
  [
    'M46 16 L46 82',
    'M46 46 Q62 44 76 42',
  ],
  DEFAULT_STROKE_WIDTH,
  '卜字頭',
)

// 㠯 (U+382F, 師左／官底): left vertical spine + upper box + lower box
const YI_OFFICIAL = makeSpec(
  [
    'M28 16 L28 86',
    'M28 20 L70 18 L68 42 L28 44',
    'M28 58 L74 56 L72 82 L28 84',
  ],
  DEFAULT_STROKE_WIDTH,
  '官字底',
)

// 龶 (U+9FB6, 責／素字頭): three horizontals (bottom longest) + center vertical
const QING_TOP = makeSpec(
  [
    'M24 28 Q50 26 76 25',
    'M30 48 Q50 46 70 45',
    'M16 70 Q50 67 84 66',
    'M50 14 L50 68',
  ],
  DEFAULT_STROKE_WIDTH,
  '責字頭',
)

// 冘 (U+5198, 沈／枕字右): crown cover + curved falling left + vertical-bend-hook
const YOU_RIGHT = makeSpec(
  [
    'M20 34 Q18 46 14 54',
    'M20 35 Q50 33 80 32 Q76 42 70 48',
    'M50 16 Q48 62 20 86',
    'M50 46 L50 74 Q50 84 64 84 L78 84 Q84 84 84 72',
  ],
  DEFAULT_STROKE_WIDTH,
  '沈字右',
)

// 𫝀 (U+2B740, 韋字頭): top horizontal-turn + cross horizontal + vertical-turn
const WEI_TOP = makeSpec(
  [
    'M48 16 L44 64',
    'M28 34 L68 32 L64 62',
    'M18 64 Q50 61 84 60',
  ],
  DEFAULT_STROKE_WIDTH,
  '韋字頭',
)

// 㐄 (U+3404, 韋字底): horizontal-turn + long base horizontal + vertical stroke
const WEI_BOTTOM = makeSpec(
  [
    'M26 28 L70 26 L68 54',
    'M16 56 Q50 53 84 52',
    'M36 28 L34 55',
    'M56 16 L56 86',
  ],
  DEFAULT_STROKE_WIDTH,
  '韋字底',
)

// 龰 (U+9FB0, 定／是／從字底): center vertical + right horizontal + left falling + right sweep
const PI_BOTTOM = makeSpec(
  [
    'M50 18 L50 74',
    'M50 44 Q64 42 76 40',
    'M34 38 Q28 60 16 78',
    'M30 56 Q52 72 84 82',
  ],
  DEFAULT_STROKE_WIDTH,
  '定字底',
)

// 劉／留／貿左上 3 畫部件 (撇、豎提、點)
const LIU_TOP_LEFT = makeSpec(
  [
    'M68 18 Q48 26 26 32',
    'M28 32 L28 78 Q46 70 64 60',
    'M56 46 Q64 56 72 68',
  ],
  DEFAULT_STROKE_WIDTH,
  '留字頭左上部件',
)

// 𦥑 (U+26951, 開底臼字雙手框，如 興、覺、學、輿)
const JIU_OPEN_HANDS = makeSpec(
  [
    'M38 18 Q28 24 18 28',
    'M20 28 L24 84',
    'M22 48 L38 46',
    'M23 68 L38 66',
    'M62 24 L80 22 L76 84',
    'M62 46 L78 45',
    'M62 66 L77 65',
  ],
  DEFAULT_STROKE_WIDTH,
  '開底臼字框',
)

// 㐅 (U+3405, 交叉五／希字頭，如 希、凶、刈、剎)
const WU_CROSS = makeSpec(
  [
    'M72 18 Q52 52 20 84',
    'M26 22 Q50 54 80 82',
  ],
  DEFAULT_STROKE_WIDTH,
  '希字頭',
)

// 𠂆 (U+20086, 斜廠頭，如 后、派、斤)
const HAN_SLANTED = makeSpec(
  [
    'M78 18 Q52 26 26 32',
    'M28 32 Q27 62 16 86',
  ],
  DEFAULT_STROKE_WIDTH,
  '斜廠頭',
)

// ⺄ (U+2E84, 乙字變體／迅字旁，如 贏、訊、迅、汛、虱)
const YI_HOOK_VARIANT = makeSpec(
  [
    'M20 26 Q42 23 62 22 Q54 58 66 80 Q76 88 86 72',
  ],
  DEFAULT_STROKE_WIDTH,
  '迅字旁',
)

// 兂 (U+5142, 潛／蠶／簪字部件)
const ZAN_TOP = makeSpec(
  [
    'M26 24 Q48 22 70 21',
    'M34 24 L30 48 L74 46',
    'M52 24 Q46 62 18 86',
    'M54 50 L54 74 Q54 84 68 84 L80 84 Q86 84 86 72',
  ],
  DEFAULT_STROKE_WIDTH,
  '潛字部件',
)

// 𦣞 (U+268DE, 姬／熙／頤字左旁)
const YI_CHIN_LEFT = makeSpec(
  [
    'M22 20 Q52 18 80 18',
    'M24 20 L24 84 Q52 82 82 82',
    'M24 40 L72 38 L70 62',
    'M24 63 L70 62',
  ],
  DEFAULT_STROKE_WIDTH,
  '頤字左旁',
)

// 丩 (U+4E29, 叫／收／糾偏旁)
const JIU_TWINE = makeSpec(
  [
    'M30 24 L30 68 Q48 62 66 56',
    'M66 14 L66 88',
  ],
  DEFAULT_STROKE_WIDTH,
  '叫字旁',
)

// 𧰨 (U+27C28, 象／毅／緣字底)
const XIANG_BOTTOM = makeSpec(
  [
    'M52 14 Q38 26 20 34',
    'M46 24 Q60 48 54 82 Q52 90 42 86 L36 82',
    'M48 36 Q34 48 18 56',
    'M52 54 Q36 68 16 78',
    'M78 30 Q68 40 56 48',
    'M54 48 Q68 66 86 80',
  ],
  DEFAULT_STROKE_WIDTH,
  '象字底',
)

// 𣥂 (U+23942, 步／歲／賓字底)
const BU_BOTTOM = makeSpec(
  [
    'M50 18 L50 56',
    'M30 34 Q24 46 18 56',
    'M76 28 Q56 64 20 86',
  ],
  DEFAULT_STROKE_WIDTH,
  '步字底',
)

// 龵 (U+9FB5, 看／拜字頭)
const SHOU_SLANTED_TOP = makeSpec(
  [
    'M68 16 Q48 22 26 26',
    'M24 44 Q50 41 76 39',
    'M14 66 Q50 62 86 60',
    'M50 24 Q48 64 26 88',
  ],
  DEFAULT_STROKE_WIDTH,
  '看字頭',
)

// 乑 (U+4E51, 眾字底)
const ZHONG_BOTTOM = makeSpec(
  [
    'M48 16 Q36 32 18 46',
    'M32 38 L32 86',
    'M54 24 Q50 58 40 84',
    'M78 24 Q68 38 58 50',
    'M54 44 Q70 68 86 84',
  ],
  DEFAULT_STROKE_WIDTH,
  '眾字底',
)

// 龍字右半 7 畫部件 (上豎、上橫、中折橫、豎彎鉤、三右短橫)
const LONG_RIGHT = makeSpec(
  [
    'M30 14 L30 38',
    'M30 22 Q50 20 72 19',
    'M30 38 Q52 36 74 35',
    'M30 48 L30 78 Q30 88 52 88 L78 88 Q85 88 85 74',
    'M32 56 Q52 54 68 53',
    'M32 66 Q52 64 68 63',
    'M32 76 Q52 74 68 73',
  ],
  DEFAULT_STROKE_WIDTH,
  '龍字右半部件',
)

// 鳥字上半 7 畫部件 (不含四點底 灬)
const NIAO_BODY = makeSpec(
  [
    'M46 12 Q42 18 36 24',
    'M28 24 L28 74',
    'M28 25 Q50 23 70 22 L68 54',
    'M30 38 L66 37',
    'M30 53 L68 52',
    'M30 64 Q56 62 78 61',
    'M28 74 Q54 72 82 71 Q80 86 72 92 Q66 94 58 88',
  ],
  DEFAULT_STROKE_WIDTH,
  '鳥字上半部件',
)

// 烏字上半 6 畫部件 (不含四點底 灬，無眼橫)
const WU_BODY = makeSpec(
  [
    'M46 12 Q42 18 36 24',
    'M28 24 L28 74',
    'M28 25 Q50 23 70 22 L68 52',
    'M30 52 L68 51',
    'M30 63 Q56 61 78 60',
    'M28 74 Q54 72 82 71 Q80 86 72 92 Q66 94 58 88',
  ],
  DEFAULT_STROKE_WIDTH,
  '烏字上半部件',
)

// 馬字上半 6 畫部件 (不含四點底 灬)
const MA_BODY = makeSpec(
  [
    'M26 20 Q52 18 76 17',
    'M28 20 L28 72',
    'M52 20 L52 68',
    'M30 37 L72 36',
    'M30 53 L72 52',
    'M28 72 Q54 70 82 69 Q80 86 72 92 Q66 94 58 88',
  ],
  DEFAULT_STROKE_WIDTH,
  '馬字上半部件',
)

// 丆 (U+4E06, 頁字頭橫加撇)
const YE_TOP = makeSpec(
  [
    'M18 28 Q50 25 84 24',
    'M52 26 Q46 54 34 80',
  ],
  DEFAULT_STROKE_WIDTH,
  '頁字頭部件',
)

// 𠃌 (U+200CC, 橫折鉤，如 局)
const HENG_ZHE_GOU = makeSpec(
  [
    'M22 24 Q52 22 78 21 Q76 58 68 82 Q64 88 52 84 L46 80',
  ],
  DEFAULT_STROKE_WIDTH,
  '橫折鉤部件',
)

// 黑字上半部件 (不含四點底 灬)
const HEI_TOP = makeSpec(
  [
    'M24 18 L28 52',
    'M24 20 Q50 18 76 18 L72 52',
    'M35 28 Q39 34 42 40',
    'M65 27 Q61 34 57 40',
    'M28 50 L72 49',
    'M50 20 L50 84',
    'M28 67 Q50 65 72 64',
    'M16 85 Q50 82 84 81',
  ],
  DEFAULT_STROKE_WIDTH,
  '黑字上半部件',
)

// 骨字上半部件 (不含月)
const GU_TOP = makeSpec(
  [
    'M30 16 L30 58',
    'M30 18 Q50 16 70 16 L70 56',
    'M50 34 L50 56',
    'M50 35 L68 34',
    'M18 58 Q16 70 12 78',
    'M18 59 Q50 57 84 56 Q80 68 74 76',
  ],
  DEFAULT_STROKE_WIDTH,
  '骨字上半部件',
)

// 鼠字下半部件 (不含臼)
const SHU_BOTTOM = makeSpec(
  [
    'M22 18 L22 82 Q34 74 44 66',
    'M30 34 Q36 39 40 45',
    'M30 52 Q36 57 40 62',
    'M48 18 L48 80 Q58 72 66 64',
    'M55 34 Q60 39 64 45',
    'M55 52 Q60 57 64 62',
    'M68 18 Q70 58 84 82 Q88 86 90 72',
  ],
  DEFAULT_STROKE_WIDTH,
  '鼠字下半部件',
)

// 專 / 惠字上半「叀」部件
const ZHUAN_TOP = makeSpec(
  [
    'M22 22 Q50 20 78 19',
    'M26 34 L28 66',
    'M26 36 Q50 34 74 34 L72 66',
    'M28 50 L72 49',
    'M28 65 L72 64',
    'M50 12 L50 82',
    'M20 86 Q48 80 74 74',
    'M68 68 Q77 77 84 86',
  ],
  DEFAULT_STROKE_WIDTH,
  '專字上半部件',
)

// 長字上半「镸頭」部件
const CHANG_TOP = makeSpec(
  [
    'M30 18 Q52 16 74 15',
    'M30 18 L30 74',
    'M32 36 Q52 34 70 33',
    'M32 54 Q52 52 70 51',
    'M16 75 Q50 72 86 71',
  ],
  DEFAULT_STROKE_WIDTH,
  '長字上半部件',
)

// 飛字上下對稱飛翼部件
const FEI_WING = makeSpec(
  [
    'M20 26 Q42 23 60 22 Q58 58 78 82 Q84 86 86 72',
    'M80 32 Q72 42 62 48',
    'M64 54 Q73 60 80 68',
  ],
  DEFAULT_STROKE_WIDTH,
  '飛翼部件',
)

// 為字上半身部件 (不含四點底 灬)
const WEI_TOP_BODY = makeSpec(
  [
    'M70 14 Q48 20 26 24',
    'M28 32 Q32 38 35 44',
    'M48 30 Q51 36 53 42',
    'M74 28 Q68 38 62 46',
    'M26 48 Q52 46 76 45 L72 62',
    'M22 64 Q52 62 80 61 Q78 82 70 90 Q64 92 56 86',
    'M34 48 Q30 68 18 86',
    'M46 48 L44 63',
  ],
  DEFAULT_STROKE_WIDTH,
  '為字上半部件',
)

// 肅字下半部件 (不含聿)
const SU_BOTTOM = makeSpec(
  [
    'M24 18 Q24 58 14 86',
    'M76 18 L76 86',
    'M50 14 L50 88',
    'M26 46 L42 45',
    'M38 30 L38 64',
    'M58 45 L74 44',
    'M62 30 L62 64',
  ],
  DEFAULT_STROKE_WIDTH,
  '肅字下半部件',
)

export const RADICAL_SVG_MAP: Readonly<Record<string, RadicalSvgSpec>> = {
  // 水、手、草、辵與其 CJK Radicals Supplement 變體
  '氵': SHUI,
  '⺡': SHUI,
  '扌': SHOU,
  '⺘': SHOU,
  '艹': CAO,
  '⺾': CAO,
  '⺿': CAO,
  '艹': CAO,
  '辶': CHUO,
  '⻌': CHUO,
  '⻍': CHUO,

  // 屋頂、包圍與病字頭
  '宀': MIAN,
  '冖': MI_COVER,
  '广': GUANG,
  '疒': NE,
  '虍': HU_TIGER,

  // 衣、示、糸、金、食旁與其變體
  '衤': YI_RADICAL,
  '⻂': YI_RADICAL,
  '礻': SHI_RADICAL,
  '⺭': SHI_RADICAL,
  '糹': MI_RADICAL,
  '釒': JIN_RADICAL,
  '⻐': JIN_RADICAL,
  '飠': SHI_FOOD,
  '⻠': SHI_FOOD,

  // 高頻頭、框、側偏旁
  '丷': BA_TOP,
  '冂': JIONG,
  '亠': TOU,
  '厶': SI,
  '亻': REN,
  '彳': CHI,
  '忄': XIN_LEFT,
  '犭': QUAN,
  '阝': FU,
  '⻖': FU,
  '⻏': FU,
  '攵': PU,
  '灬': HUO_BOTTOM,
  '爫': ZHAO_TOP,
  '竹': ZHU,
  '⺮': ZHU,
  '⺼': ROU_MOON,
  '刂': DAO_RIGHT,
  '卩': JIE,
  '凵': KAN,
  '勹': BAO,
  '匸': XI,
  '廴': YIN,
  '廾': GONG_BOTTOM,
  '弋': YI_ARROW,
  '彡': SHAN,
  '彐': JI_SNOUT,
  '⺍': XIAO_TOP,
  '⺌': XIAO_STANDARD_TOP,
  [JI_TOP_LEFT_RADICAL]: JI_TOP_LEFT,
  [LIU_TOP_LEFT_RADICAL]: LIU_TOP_LEFT,
  [LONG_RIGHT_RADICAL]: LONG_RIGHT,
  [NIAO_BODY_RADICAL]: NIAO_BODY,
  [WU_BODY_RADICAL]: WU_BODY,
  [MA_BODY_RADICAL]: MA_BODY,
  [HEI_TOP_RADICAL]: HEI_TOP,
  [GU_TOP_RADICAL]: GU_TOP,
  [SHU_BOTTOM_RADICAL]: SHU_BOTTOM,
  [ZHUAN_TOP_RADICAL]: ZHUAN_TOP,
  [CHANG_TOP_RADICAL]: CHANG_TOP,
  [FEI_WING_RADICAL]: FEI_WING,
  [WEI_TOP_RADICAL]: WEI_TOP_BODY,
  [SU_BOTTOM_RADICAL]: SU_BOTTOM,
  '丆': YE_TOP,
  '𠃌': HENG_ZHE_GOU,
  '𠂇': ZUO_HAND,
  '𠂉': REN_TOP,
  '⺆': JIONG_FRAME,
  '𠂊': BAO_TOP_HEAD,
  '𧘇': YI_BOTTOM,
  '㔾': JIE_CURVED,
  '⺊': BU_TOP,
  '㠯': YI_OFFICIAL,
  '龶': QING_TOP,
  '冘': YOU_RIGHT,
  '𫝀': WEI_TOP,
  '㐄': WEI_BOTTOM,
  '龰': PI_BOTTOM,
  '𦥑': JIU_OPEN_HANDS,
  '㐅': WU_CROSS,
  '𠂆': HAN_SLANTED,
  '⺄': YI_HOOK_VARIANT,
  '兂': ZAN_TOP,
  '𦣞': YI_CHIN_LEFT,
  '丩': JIU_TWINE,
  '𧰨': XIANG_BOTTOM,
  '𣥂': BU_BOTTOM,
  '龵': SHOU_SLANTED_TOP,
  '乑': ZHONG_BOTTOM,
  '龴': YONG_TOP,
  '罒': WANG_NET,
  '⺳': WANG_NET,
  '⻊': ZU_LEFT,
  '𧾷': ZU_LEFT,
  '冫': BING_LEFT,
}

export const SUPPORTED_RADICAL_SVGS: ReadonlySet<string> = new Set(
  Object.keys(RADICAL_SVG_MAP),
)

export function hasRadicalSvg(text: string): boolean {
  return SUPPORTED_RADICAL_SVGS.has(text)
}

export function getRadicalSvg(text: string): RadicalSvgSpec | undefined {
  return RADICAL_SVG_MAP[text]
}
