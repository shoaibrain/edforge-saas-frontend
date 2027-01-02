/**
 * Confirm cancelling a credit note. What is left on it stops being
 * applicable; what was already applied stays on the invoices.
 */
import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Modal, ModalFooter } from '@edforge/ui'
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
    <Modal presentation="auto" open onClose={onClose} closeDisabled={isPending} showCloseButton={false} question title={k('title')}>
      <div className="space-y-4">
        <p className="text-sm text-[rgb(var(--text-secondary))]">
          {k('left', { amount: money(note.remainingAmount) })} {applied > 0 ? k('applied', { amount: money(applied) }) : ''} {k('final')}
        </p>
        {error && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{error}</p>}
        <ModalFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>{k('keep')}</Button>
          <Button variant="danger" onClick={() => void confirm()} disabled={isPending}>
            {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
            {k('confirm')}
          </Button>
        </ModalFooter>
      </div>
    </Modal>
  )
}
