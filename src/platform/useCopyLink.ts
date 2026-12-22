import { useCallback, useState } from 'react'

/**
 * Copies `url`. `navigator.clipboard` is missing on plain-http LAN hosts
 * (e.g. `http://192.168.x.x`), so `failed` tells the UI to show `<CopyLinkFallback>`.
 */
export function useCopyLink(url: string): {
  copied: boolean
  failed: boolean
  copy: () => Promise<void>
  /** Forget the last failure, e.g. when the surrounding dialog closes. */
  reset: () => void
} {
  const [copied, setCopied] = useState(false)
  // Keyed by URL so a stale failure never outlives its room
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setFailedUrl(null)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setFailedUrl(url)
    }
  }

  const reset = useCallback(() => setFailedUrl(null), [])

  return { copied, failed: failedUrl === url, copy, reset }
}
