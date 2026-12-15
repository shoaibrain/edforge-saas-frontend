/**
 * Draft a payment reminder, open WhatsApp or copy it, then ask whether it was
 * sent. Nothing goes out on its own; the person taps send.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, useFocusTrap } from '@edforge/ui'
import { reminderDraft, whatsappLink } from '../../../lib/follow-up'

export interface RemindDialogProps {
  studentName: string
  family: string
  /** Already formatted money. */
  amount: string
  /** Already formatted day label. */
  oldestDue?: string
  /** The school's name when known; the draft says "the school" without it. */
  school?: string
  phone?: string
  brokenPromise?: boolean
  paymentLink?: string
  /** POSTs the notice; rejects on failure. */
  onSent: (text: string) => Promise<void>
  onClose: () => void
}

export function RemindDialog({
  studentName,
  family,
  amount,
  oldestDue,
  school,
  phone,
  brokenPromise,
  paymentLink,
  onSent,
  onClose,
}: RemindDialogProps) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`followUp.remind.${key}`, o)
  const [lng, setLng] = useState<'en' | 'ne'>(i18n.language === 'ne' ? 'ne' : 'en')
  const [asked, setAsked] = useState(false)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useFocusTrap(box, true)

  const text = useMemo(
    () => reminderDraft(t, lng, { family, amount, oldestDue, school: school ?? t('followUp.draft.schoolFallback', { lng }), paymentLink, brokenPromise }),
    [t, lng, family, amount, oldestDue, school, paymentLink, brokenPromise],
  )
  const href = whatsappLink(phone, text)

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [saving, onClose])

  const copy = async () => {
    setError(null)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false)
    }
    setAsked(true)
  }

  const confirmSent = async () => {
    setError(null)
    setSaving(true)
    try {
      await onSent(text)
      setSaved(true)
      onClose()
    } catch {
      setError(k('failed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgb(var(--background-overlay)/0.40)] p-4 sm:pt-24">
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="remind-dialog-title"
        className="w-full max-w-lg space-y-4 rounded-xl bg-[rgb(var(--background-primary))] p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 id="remind-dialog-title" className="text-base font-semibold text-[rgb(var(--text-primary))]">
            {k('title', { name: studentName })}
          </h3>
          <div className="flex gap-1" role="group" aria-label={k('language')}>
            <Button className="min-h-11" variant={lng === 'en' ? 'primary' : 'outline'} onClick={() => setLng('en')} disabled={saving}>
              English
            </Button>
            <Button className="min-h-11" variant={lng === 'ne' ? 'primary' : 'outline'} onClick={() => setLng('ne')} disabled={saving}>
              नेपाली
            </Button>
          </div>
        </div>

        <textarea
          readOnly
          value={text}
          rows={6}
          aria-label={k('message')}
          className="w-full resize-none rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] p-3 text-sm text-[rgb(var(--text-primary))]"
        />

        {!href && <p className="text-sm text-[rgb(var(--text-secondary))]">{k('noPhone')}</p>}
        {copied && <p className="text-sm text-[rgb(var(--text-secondary))]">{k('copied')}</p>}
        {saved && <p className="text-sm text-[rgb(var(--text-secondary))]">{k('saved')}</p>}
        {error && (
          <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button className="min-h-11" variant="outline" onClick={onClose} disabled={saving}>
            {k('close')}
          </Button>
          <Button className="min-h-11" variant="outline" onClick={() => void copy()} disabled={saving}>
            {k('copy')}
          </Button>
          {href && (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setAsked(true)}
              className="inline-flex h-11 items-center rounded-lg bg-[rgb(var(--brand-primary))] px-4 text-sm font-medium text-[rgb(var(--brand-primary-fg))]"
            >
              {k('whatsapp')}
            </a>
          )}
        </div>

        {asked && !saved && (
          <div className="space-y-2 rounded-lg border border-[rgb(var(--border-primary))] p-3">
            <p className="text-sm text-[rgb(var(--text-primary))]">{k('sentQuestion')}</p>
            <div className="flex justify-end gap-2">
              <Button className="min-h-11" variant="outline" onClick={onClose} disabled={saving}>
                {k('sentNo')}
              </Button>
              <Button className="min-h-11" variant="primary" onClick={() => void confirmSent()} disabled={saving}>
                {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
                {k('sentYes')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
