import { Lock, LockOpen, RotateCcw } from 'lucide-react'
import { ActionButton } from './ActionButton'

export interface BuzzControlsProps {
  buzzOpen: boolean
  buzzCount: number
  onToggleOpen?: () => void
  onClear?: () => void
}

/** 開放／鎖定搶答 and 清空順序, shared by the host page bar and 主控台. */
export function BuzzControls({ buzzOpen, buzzCount, onToggleOpen, onClear }: BuzzControlsProps) {
  const LockIcon = buzzOpen ? Lock : LockOpen
  return (
    <div className="flex flex-wrap items-center gap-2">
      {onToggleOpen && (
        <ActionButton size="sm" variant={buzzOpen ? 'danger' : 'primary'} onClick={onToggleOpen}>
          <LockIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {buzzOpen ? '鎖定搶答' : '開放搶答'}
        </ActionButton>
      )}
      {onClear && (
        <ActionButton size="sm" disabled={buzzCount === 0} onClick={onClear}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          清空順序（{buzzCount}）
        </ActionButton>
      )}
    </div>
  )
}
