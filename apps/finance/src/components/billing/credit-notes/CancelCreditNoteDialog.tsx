/**
 * Confirm cancelling a credit note. What is left on it stops being
 * applicable; what was already applied stays on the invoices.
 */
import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, useFocusTrap } from '@edforge/ui'
import type { CreditNote } from '@edforge/types'
import { extractApiMessage } from '../../../lib/api-validation-errors'
import { appliedOf, creditNoteRefusal } from './credit-note-view'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export interface CancelCreditNoteDialogProps {
  note: CreditNote
  money: (n: number) => string
  isPending: boolean
  /** Cancels it; rejects with the API error when the server refuses. */
  onConfirm: () => Promise<void>
  onClose: () => void
}

export function CancelCreditNoteDialog({ note, money, isPending, onConfirm, onClose }: CancelCreditNoteDialogProps) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`creditNotes.cancel.${key}`, vals(o))
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useFocusTrap(box, true)
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && !isPending) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isPending, onClose])
  const applied = appliedOf(note)

  const confirm = async () => {
    setError(null)
    try {
      await onConfirm()
    } catch (err) {
      setError(creditNoteRefusal(err, t) ?? extractApiMessage(err) ?? k('failed'))
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgb(var(--background-overlay)/0.40)] p-4 sm:pt-24">
      <div ref={box} role="alertdialog" aria-modal="true" aria-labelledby="cancel-credit-note-title" aria-describedby="cancel-credit-note-text" className="w-full max-w-md space-y-4 rounded-xl bg-[rgb(var(--background-primary))] p-6 shadow-xl">
        <h3 id="cancel-credit-note-title" className="text-base font-semibold text-[rgb(var(--text-primary))]">{k('title')}</h3>
        <p id="cancel-credit-note-text" className="text-sm text-[rgb(var(--text-secondary))]">
          {k('left', { amount: money(note.remainingAmount) })} {applied > 0 ? k('applied', { amount: money(applied) }) : ''} {k('final')}
        </p>
        {error && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={isPending}>{k('keep')}</Button>
          <Button variant="danger" onClick={() => void confirm()} disabled={isPending}>
            {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
            {k('confirm')}
          </Button>
        </div>
      </div>
    </div>
  )
}
