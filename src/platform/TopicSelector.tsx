import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { PAPER_THEME } from './theme'

export const CUSTOM_TOPIC_OPTION = '__custom__'
/** Play topic mode with the symbol / letter only */
export const NO_TOPIC_OPTION = '無主題'

export interface TopicSelectorProps {
  topics: readonly string[]
  randomOption: string
  selectedTopic: string
  customTopic: string
  customPlaceholder: string
  onSelectTopic: (topic: string) => void
  onChangeCustomTopic: (value: string) => void
}

/**
 * Compact chip-based topic picker inside a standard rounded-2xl card.
 * Keeps 「隨機」+「無主題」+「自訂」+ active topic visible by default, and expands all
 * preset chips on demand so 15+ topics do not crowd the control area.
 */
export function TopicSelector({
  topics,
  randomOption,
  selectedTopic,
  customTopic,
  customPlaceholder,
  onSelectTopic,
  onChangeCustomTopic,
}: TopicSelectorProps) {
  const [expanded, setExpanded] = useState(false)

  const chipClass =
    'cursor-pointer rounded-xl border px-3 py-1.5 text-sm tracking-wider whitespace-nowrap transition hover:opacity-90'

  const getChipStyle = (isActive: boolean) => ({
    backgroundColor: isActive
      ? PAPER_THEME.frameOuter
      : PAPER_THEME.pageBackground,
    borderColor: PAPER_THEME.frameInnerGold,
    color: isActive ? PAPER_THEME.canvasBackground : PAPER_THEME.inkDefault,
  })

  const activePresetLabel =
    selectedTopic !== randomOption &&
    selectedTopic !== NO_TOPIC_OPTION &&
    selectedTopic !== CUSTOM_TOPIC_OPTION
      ? selectedTopic
      : null

  return (
    <section
      aria-label="主題選擇"
      className="flex w-full flex-col gap-3 rounded-2xl border p-4 shadow-sm"
      style={{
        backgroundColor: PAPER_THEME.canvasBackground,
        borderColor: PAPER_THEME.frameInnerGold,
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={selectedTopic === randomOption}
            onClick={() => onSelectTopic(randomOption)}
            className={chipClass}
            style={getChipStyle(selectedTopic === randomOption)}
          >
            {randomOption}
          </button>

          <button
            type="button"
            aria-pressed={selectedTopic === NO_TOPIC_OPTION}
            onClick={() => onSelectTopic(NO_TOPIC_OPTION)}
            className={chipClass}
            style={getChipStyle(selectedTopic === NO_TOPIC_OPTION)}
          >
            {NO_TOPIC_OPTION}
          </button>

          <button
            type="button"
            aria-pressed={selectedTopic === CUSTOM_TOPIC_OPTION}
            onClick={() => onSelectTopic(CUSTOM_TOPIC_OPTION)}
            className={chipClass}
            style={getChipStyle(selectedTopic === CUSTOM_TOPIC_OPTION)}
          >
            自訂主題
          </button>

          {!expanded && activePresetLabel && (
            <button
              type="button"
              aria-pressed="true"
              onClick={() => setExpanded(true)}
              className={chipClass}
              style={getChipStyle(true)}
            >
              {activePresetLabel}
            </button>
          )}
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border px-3 py-1.5 text-sm tracking-wider whitespace-nowrap transition hover:opacity-90"
          style={{
            backgroundColor: PAPER_THEME.pageBackground,
            borderColor: PAPER_THEME.frameInnerGold,
            color: PAPER_THEME.inkMuted,
          }}
        >
          {expanded ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              收起主題
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              選擇主題（{topics.length}）
            </>
          )}
        </button>
      </div>

      {expanded && (
        <div className="flex flex-wrap items-center gap-1.5 border-t pt-3" style={{ borderColor: PAPER_THEME.frameInnerGold }}>
          {topics.map((topic) => {
            const isActive = selectedTopic === topic
            return (
              <button
                key={topic}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectTopic(topic)}
                className={chipClass}
                style={getChipStyle(isActive)}
              >
                {topic}
              </button>
            )
          })}
        </div>
      )}

      {selectedTopic === CUSTOM_TOPIC_OPTION && (
        <input
          type="text"
          aria-label="自訂主題內容"
          maxLength={20}
          value={customTopic}
          onChange={(e) => onChangeCustomTopic(e.target.value)}
          placeholder={customPlaceholder}
          className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#2F3B52]"
          style={{
            backgroundColor: PAPER_THEME.pageBackground,
            borderColor: PAPER_THEME.frameInnerGold,
            color: PAPER_THEME.inkDefault,
          }}
        />
      )}
    </section>
  )
}
