import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'

export function readRequestId(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') return undefined
  const e = err as { requestId?: unknown; response?: { data?: unknown } }
  const data = e.response?.data
  const fromEnvelope = data && typeof data === 'object' ? (data as Record<string, unknown>).requestId : undefined
  const raw = typeof fromEnvelope === 'string' ? fromEnvelope : typeof e.requestId === 'string' ? e.requestId : undefined
  const trimmed = raw?.trim()
  return trimmed ? trimmed : undefined
}

export function RequestIdRef({ requestId }: { requestId?: string }) {
  const { t } = useTranslation('nav')
  const [copied, setCopied] = useState(false)

  if (!requestId) return null

  const onCopy = () => {
    void navigator.clipboard?.writeText(requestId)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-[rgb(var(--text-tertiary))]">
      <span className="font-mono">{t('requestRef.label', { id: requestId })}</span>
      <button
        type="button"
        onClick={onCopy}
        aria-label={copied ? t('requestRef.copied') : t('requestRef.copy')}
        title={copied ? t('requestRef.copied') : t('requestRef.copy')}
        className="inline-flex items-center justify-center rounded p-0.5 text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
      >
        {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
      </button>
    </span>
  )
}

export function showErrorToast(message: string, err?: unknown): void {
  const requestId = readRequestId(err)
  if (!requestId) {
    toast.error(message)
    return
  }
  toast.error(message, { description: <RequestIdRef requestId={requestId} /> })
}
