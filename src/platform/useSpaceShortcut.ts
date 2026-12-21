import { useEffect, useRef } from 'react'

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    tag === 'BUTTON' ||
    tag === 'A'
  ) {
    return true
  }
  return target.isContentEditable
}

/**
 * Triggers the game's primary action when the user presses Space,
 * ignoring keypresses while focused inside inputs, selects, textareas, or buttons.
 */
export function useSpaceShortcut(onTrigger: () => void, enabled = true): void {
  const callbackRef = useRef(onTrigger)

  useEffect(() => {
    callbackRef.current = onTrigger
  }, [onTrigger])

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.key !== ' ') return
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (isInteractiveTarget(event.target)) return
      event.preventDefault()
      callbackRef.current()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [enabled])
}
