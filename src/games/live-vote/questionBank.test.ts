import { describe, expect, it } from 'vitest'
import { parseQuestionBank } from './questionBank'

describe('parseQuestionBank', () => {
  it('parses questions, multiple answers, polls, and full-width markers', () => {
    const { questions, errors } = parseQuestionBank(
      '\uFEFF# 最高的山？\r\n1. 雪山\r\n2*. 玉山\r\n\r\n＃圓周率、約＊等於\n１．3.14\n２＊、3.1416\n3*.22/7\n\n# 宵夜\n1.鹹酥雞\n2.滷味',
    )
    expect(errors).toEqual([])
    expect(questions).toEqual([
      {
        question: '最高的山？',
        options: [
          { text: '雪山', correct: false },
          { text: '玉山', correct: true },
        ],
      },
      {
        question: '圓周率、約＊等於',
        options: [
          { text: '3.14', correct: false },
          { text: '3.1416', correct: true },
          { text: '22/7', correct: true },
        ],
      },
      {
        question: '宵夜',
        options: [
          { text: '鹹酥雞', correct: false },
          { text: '滷味', correct: false },
        ],
      },
    ])
  })

  it('reads an optional trailing points tag only at the end', () => {
    const tail = '\n1. 一\n2*. 二'
    const parse = (title: string) => parseQuestionBank(`# ${title}${tail}`).questions[0]
    expect(parse('壓軸 [3分]')).toMatchObject({ question: '壓軸', points: 3 })
    expect(parse('壓軸【１０分】')).toMatchObject({ question: '壓軸', points: 10 })
    expect(parse('[3分] 是幾分')).toEqual(
      expect.not.objectContaining({ points: expect.anything() }),
    )
  })

  it.each([
    ['# 甲 [11分]\n1. 一\n2. 二', '分數要在 1～10 之間'],
    ['# 甲 [0分]\n1. 一\n2. 二', '分數要在 1～10 之間'],
    ['1. 甲', '第 1 行：選項前面'],
    ['# 甲\n1. 一\n2. 二\n\n# 乙\n1. 一', '第 2 題：要有 2～4 個選項，目前 1 個'],
    ['# 甲\n1. 1\n2. 2\n3. 3\n4. 4\n5. 5', '目前 5 個'],
    ['#\n1. 一\n2. 二', '缺少題目文字'],
    ['# 甲\n1. 一\n2.', '有空白的選項'],
    ['# 甲\n1. 一\n二\n3. 三', '第 1 題：看不懂「二」'],
    ['# ' + '長'.repeat(61) + '\n1. 一\n2. 二', '題目超過 60 字'],
    ['# 甲\n1. ' + '長'.repeat(33) + '\n2. 二', '選項超過 32 字'],
  ])('reports a numbered error for %j', (source, message) => {
    expect(parseQuestionBank(source).errors.join('\n')).toContain(message)
  })

  it('returns nothing for blank input', () => {
    expect(parseQuestionBank(' \n\n')).toEqual({ questions: [], errors: [] })
  })
})
