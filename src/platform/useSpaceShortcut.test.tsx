import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useSpaceShortcut } from './useSpaceShortcut'

function Harness({ onTrigger }: { onTrigger: () => void }) {
  useSpaceShortcut(onTrigger)
  return (
    <div>
      <input aria-label="文字輸入" />
      <button type="button">按鈕</button>
    </div>
  )
}

describe('useSpaceShortcut', () => {
  it('fires on Space keydown on document body, but ignores inputs and buttons', () => {
    const onTrigger = vi.fn()
    render(<Harness onTrigger={onTrigger} />)

    fireEvent.keyDown(document.body, { key: ' ', code: 'Space' })
    expect(onTrigger).toHaveBeenCalledTimes(1)

    fireEvent.keyDown(screen.getByLabelText('文字輸入'), {
      key: ' ',
      code: 'Space',
    })
    fireEvent.keyDown(screen.getByRole('button', { name: '按鈕' }), {
      key: ' ',
      code: 'Space',
    })
    expect(onTrigger).toHaveBeenCalledTimes(1)
  })
})
