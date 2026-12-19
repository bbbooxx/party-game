import {
  JI_TOP_LEFT_RADICAL,
  LIU_TOP_LEFT_RADICAL,
  LONG_RIGHT_RADICAL,
  MA_BODY_RADICAL,
  NIAO_BODY_RADICAL,
  WU_BODY_RADICAL,
} from './radicalSvgs'

/**
 * Curated Taiwan Traditional Chinese IDS overrides.
 *
 * Consulted before `idsMap.json` so high-frequency characters whose upstream
 * open-source IDS entries contain unencoded circled-number placeholders
 * (e.g. ②③⑤⑥⑧) decompose into intuitive, 100% renderable components
 * (Font support set ∪ Radical SVG vector library).
 */
export const IDS_OVERRIDES: Readonly<Record<string, string>> = {
  祭: `⿱⿰${JI_TOP_LEFT_RADICAL}又示`,
  帶: '⿳卅冖巾',
  典: '⿱曲八',
  班: '⿲王刂王',
  辨: '⿲辛刂辛',
  壺: '⿳士冖亞',
  在: '⿸𠂇⿰丨土',
  存: '⿸𠂇⿰丨子',
  即: '⿰艮卩',
  既: '⿰艮旡',
  朗: '⿰良月',
  郎: '⿰良阝',
  卿: '⿲卩艮卩',
  婁: '⿱串女',
  其: '⿱甘八',
  劉: `⿰⿱⿰${LIU_TOP_LEFT_RADICAL}刀金刂`,
  留: `⿱⿰${LIU_TOP_LEFT_RADICAL}刀田`,
  貿: `⿱⿰${LIU_TOP_LEFT_RADICAL}刀貝`,
  派: '⿰氵⿸𠂆𧘇',
  龍: `⿰𦚏${LONG_RIGHT_RADICAL}`,
  鳥: `⿱${NIAO_BODY_RADICAL}灬`,
  烏: `⿱${WU_BODY_RADICAL}灬`,
  馬: `⿱${MA_BODY_RADICAL}灬`,
}
