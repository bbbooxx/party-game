import {
  JI_TOP_LEFT_RADICAL,
  LIU_TOP_LEFT_RADICAL,
  LONG_RIGHT_RADICAL,
  MA_BODY_RADICAL,
  NIAO_BODY_RADICAL,
  WU_BODY_RADICAL,
} from './radicalSvgs'

/**
 * Atomic Component Whitelist (~400 characters)
 *
 * Covers the 214 Kangxi radicals, common radical variant forms,
 * and intuitive standalone/solo glyphs where automatic decomposition
 * stops so characters are never shattered into meaningless single strokes.
 */

// 1. 214 Kangxi Radicals (standard CJK Unified Ideographs forms)
const KANGXI_RADICALS =
  '一丨丶丿乙亅二亠人儿入八冂冖冫几凵刀力勹匕匚匸十卜卩厂厶又' +
  '口囗土士夂夊夕大女子宀寸小尢尸屮山川工己巾干幺广廴廾弋弓彐彡彳' +
  '心戈戶手支攴文斗斤方无日曰月木欠止歹殳毋比毛氏气水火爪父爻爿片牙牛犬' +
  '玄玉瓜瓦甘生用田疋疒癶白皮皿目矛矢石示禸禾穴立' +
  '竹米糸缶网羊羽老而耒耳聿肉臣自至臼舌舛舟艮色艸虍虫血行衣襾' +
  '見角言谷豆豕豸貝赤走足身車辛辰辵邑酉釆里' +
  '金長門阜隶隹雨青非' +
  '面革韭音頁風飛食首香' +
  '骨高髟鬥鬯鬲鬼' +
  '魚鹵鹿麥麻' +
  '黃黍黑黹' +
  '黽鼎鼓鼠' +
  '鼻齊齒龜龠'

// 2. Common radical variant forms & CJK radical supplements
const RADICAL_VARIANTS =
  '亻氵扌忄犭艹辶阝刂灬爫牜王礻衤钅釒訁飠糹彑攵母旡' +
  '罒覀耂丷⺌⺍⺆⺈⺊⺋⺐⺑⺒⺓⺔⺕⺖⺗⺘⺙⺛⺜⺝⺞⺟⺠⺡⺢⺣⺤⺥⺦⺧⺨⺩⺪⺫⺬⺭⺮⺯⺰' +
  '⺶⺷⺸⺹⺺⺻⺼⺽⺾⺿⻀⻁⻂⻃⻄⻅⻆⻇⻈⻉⻊⻋⻌⻍⻎⻏⻐⻑⻒⻓⻔⻕⻖⻗⻘⻙' +
  '艹𠂊𧘇㔾㠯龶冘𫝀㐄龰𦥑㐅𠂆⺄兂𦣞丩𧰨𣥂龵乑'

// 3. Common solo / atomic glyphs (獨體字與高頻原子部件，排除明顯可猜合體字)
const VERIFIED_SOLO_ATOMS =
  '丁七丈三上下不丑丐且世丘丙中串丸丹主乃久之乎乏乘' +
  '九乞也了予事云互五井亞亡亥亦' +
  '今介以元免兒內兩冊再' +
  '凡凸凹出刃勺勿勾匆化北匹升午半卑卒' +
  '印卵反友及叉史司右后吏向' +
  '夫太天夭央失夷夾奉奏奔' +
  '尤尺尹尼屯巴巳已布平年并幸' +
  '廿卅引弗弘必戒我或戊戌戍成' +
  '才未末本朱束來東果柬' +
  '正此民永求' +
  '由甲申甫畏' +
  '百皮直盾' +
  '禹禺离良萬重' +
  '千于勻夬巨州曲曳更書'

export const ATOMIC_COMPONENT_WHITELIST: ReadonlySet<string> = new Set([
  ...Array.from(KANGXI_RADICALS + RADICAL_VARIANTS + VERIFIED_SOLO_ATOMS),
  JI_TOP_LEFT_RADICAL,
  LIU_TOP_LEFT_RADICAL,
  LONG_RIGHT_RADICAL,
  NIAO_BODY_RADICAL,
  WU_BODY_RADICAL,
  MA_BODY_RADICAL,
])
