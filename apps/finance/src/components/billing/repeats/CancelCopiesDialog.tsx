/**
 * Cancel unpaid copies: the list of what will be cancelled and a reason, then
 * one cancel per invoice with progress, then what was cancelled and, by
 * invoice, what was refused and why. A copy with money on it is dropped
 * before anything runs, whatever the caller passed.
 */
import { useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Button, Field, InlineAlert, Modal, ModalFooter, StackBar, Textarea } from '@edforge/ui'
import { useCancelInvoices } from '@edforge/finance-services'
import type { Invoice } from '@edforge/types'
import { canCancelFromList } from '../../../lib/finance'
import { cancelRefusal } from '../../../lib/finance-error-messages'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export interface CopyToCancel {
  invoice: Invoice
  /** The repeated fees on it. */
  fees: string[]
}

export interface CancelCopiesDialogProps {
  schoolId: string
  copies: readonly CopyToCancel[]
  money: (n: number) => string
  onClose: () => void
}

interface Outcome {
  cancelled: number
  failed: { copy: CopyToCancel; reason: string }[]
}

export function CancelCopiesDialog({ schoolId, copies, money, onClose }: CancelCopiesDialogProps) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`repeatsPage.dialog.${key}`, vals(o))
  const cancel = useCancelInvoices(schoolId)
  const [batch] = useState(() => copies.filter((c) => canCancelFromList(c.invoice)))
  const [reason, setReason] = useState('')
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  const run = async (list: readonly CopyToCancel[]) => {
    setProgress({ done: 0, total: list.length })
    const result = await cancel.mutateAsync({
      invoiceIds: list.map((c) => c.invoice.id),
      reason: reason.trim(),
      onProgress: (done, total) => setProgress({ done, total }),
    })
    const byId = new Map(list.map((c) => [c.invoice.id, c]))
    setOutcome((prev) => ({
      cancelled: (prev?.cancelled ?? 0) + result.cancelled.length,
      failed: result.failed.map((f) => ({ copy: byId.get(f.invoiceId)!, reason: cancelRefusal(f.error, t) })),
    }))
    setProgress(null)
  }

  const close = () => {
    if (!progress) onClose()
  }
  const lineOf = (c: CopyToCancel) =>
    k('line', { invoice: c.invoice.invoiceNumber, student: c.invoice.studentName, fees: c.fees.join(', '), period: c.invoice.billingPeriod || '—', total: money(c.invoice.grandTotal) })

  return (
    <Modal presentation="auto" open onClose={close} title={k('title', { count: batch.length })} description={k('description')} size="lg" showCloseButton={!progress}>
      {progress ? (
        <div className="flex flex-col gap-3">
          <p role="status" className="text-sm text-[rgb(var(--text-primary))]">{k('progress', { done: progress.done, total: progress.total })}</p>
          <StackBar label={k('progressBar', { done: progress.done, total: progress.total })} parts={[{ value: progress.done, tone: 'done' }, { value: progress.total - progress.done, tone: 'rest' }]} />
        </div>
      ) : outcome ? (
        <>
          <InlineAlert variant={outcome.failed.length === 0 ? 'success' : 'warning'} title={outcome.cancelled > 0 ? k('done', { count: outcome.cancelled }) : k('noneDone')}>
            {outcome.failed.length > 0 && (
              <>
                <span className="block">{k('failed', { count: outcome.failed.length })}</span>
                <ul className="mt-1 list-inside list-disc">
                  {outcome.failed.map((f) => (
                    <li key={f.copy.invoice.id}>{k('failedLine', { invoice: f.copy.invoice.invoiceNumber, reason: f.reason })}</li>
                  ))}
                </ul>
              </>
            )}
          </InlineAlert>
          <ModalFooter>
            {outcome.failed.length > 0 && (
              <Button variant="outline" onClick={() => void run(outcome.failed.map((f) => f.copy))}>
                {k('retry', { count: outcome.failed.length })}
              </Button>
            )}
            <Button onClick={onClose}>{k('close')}</Button>
          </ModalFooter>
        </>
      ) : (
        <>
          <div className="flex flex-col gap-4">
            <ul aria-label={k('listLabel')} className="flex max-h-64 flex-col gap-1.5 overflow-y-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-4 py-3 text-sm text-[rgb(var(--text-primary))]">
              {batch.map((c) => (
                <li key={c.invoice.id}>{lineOf(c)}</li>
              ))}
            </ul>
            <Field label={k('reason')} required helperText={k('reasonHelp')}>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
            </Field>
          </div>
          <ModalFooter>
            <Button variant="outline" onClick={onClose}>{k('keep')}</Button>
            <Button variant="danger" disabled={batch.length === 0 || reason.trim().length < 3} onClick={() => void run(batch)}>
              {k('confirm', { count: batch.length })}
            </Button>
          </ModalFooter>
        </>
      )}
    </Modal>
  )
}
