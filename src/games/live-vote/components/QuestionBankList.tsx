import { Check } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { PAPER_THEME } from '../../../platform/theme'
import type { QuizQuestion } from '../types'

export interface QuestionBankListProps {
  questions: readonly QuizQuestion[]
  /** Next question to open; past the end when the bank is used up */
  currentIndex: number
  doneIndices: ReadonlySet<number>
  disabled: boolean
  onSelect: (index: number) => void
}

export function QuestionBankList({
  questions,
  currentIndex,
  doneIndices,
  disabled,
  onSelect,
}: QuestionBankListProps) {
  const listRef = useRef<HTMLOListElement>(null)

  // Centre the current question by moving the list only; scrollIntoView would also move the page
  useEffect(() => {
    const list = listRef.current
    const item = list?.children[currentIndex]
    if (!list || !(item instanceof HTMLElement)) return
    list.scrollTop = item.offsetTop - (list.clientHeight - item.offsetHeight) / 2
  }, [currentIndex, questions])

  return (
    <ol
      ref={listRef}
      aria-label="題庫列表"
      className="relative flex max-h-60 flex-col gap-1 overflow-y-auto"
    >
      {questions.map((item, idx) => {
        const isCurrent = idx === currentIndex
        const isDone = doneIndices.has(idx)
        return (
          <li key={idx}>
            <button
              type="button"
              disabled={disabled}
              aria-current={isCurrent ? 'true' : undefined}
              onClick={() => onSelect(idx)}
              className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left text-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 ${
                isDone && !isCurrent ? 'opacity-55' : ''
              }`}
              style={{
                backgroundColor: isCurrent
                  ? PAPER_THEME.frameOuter
                  : PAPER_THEME.pageBackground,
                borderColor: PAPER_THEME.frameInnerGold,
                color: isCurrent ? PAPER_THEME.canvasBackground : PAPER_THEME.inkDefault,
              }}
            >
              <span className="min-w-0 truncate">
                {idx + 1}. {item.question}
              </span>
              {(item.points ?? 1) > 1 && (
                <span className="ml-auto shrink-0 text-xs tabular-nums">{item.points} 分</span>
              )}
              {isDone && <Check className="h-4 w-4 shrink-0" role="img" aria-label="已出過" />}
            </button>
          </li>
        )
      })}
    </ol>
  )
}
