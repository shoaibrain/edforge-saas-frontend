/**
 * What the page found before billing: a draft the student already has for
 * the label, and fees billed more than once with the extras that can be
 * cancelled (each needs a reason and the approver permission). An extra that
 * holds a payment, or also bills another fee, is left for the account.
 */
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { toast } from 'sonner'
import { AlertTriangle, Info } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Modal, ModalFooter, Textarea } from '@edforge/ui'
import { useCancelInvoices } from '@edforge/finance-services'
import type { CopyVerdict, RepeatedFee } from '../../../lib/finance'
import { cancelRefusal, financeErrorMessage } from '../../../lib/finance-error-messages'

export function DraftNotice({ text, invoice }: { text: string; invoice: { id: string; invoiceNumber: string } }) {
  const { t } = useTranslation('payments')
  return (
    <div role="note" className="flex gap-3 rounded-2xl bg-[rgb(var(--area-finance-soft))] px-4 py-3 text-sm text-[rgb(var(--area-finance-ink))]">
      <Info className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
      <p>
        <b>{text}</b>{' '}
        <Link to="/invoices/$invoiceId" params={{ invoiceId: invoice.id }} className="font-semibold underline">
          {t('bill.notice.openDraft', { invoice: invoice.invoiceNumber })}
        </Link>
      </p>
    </div>
  )
}

export function RepeatedFeeNotice({ schoolId, repeat, verdicts, who, canCancel, money }: { schoolId: string; repeat: RepeatedFee; verdicts: ReadonlyMap<string, CopyVerdict>; who: string; canCancel: boolean; money: (n: number) => string }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.notice.${key}`, o)
  const cancel = useCancelInvoices(schoolId)
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const cancellable = repeat.extras.filter((i) => verdicts.has(i.id) && !verdicts.get(i.id)!.hold)
  const otherFees = repeat.extras.filter((i) => verdicts.get(i.id)?.hold === 'otherFees').length
  const copies = repeat.extras.length + 1
  const numberOf = new Map(cancellable.map((i) => [i.id, i.invoiceNumber]))

  const run = async () => {
    let result
    try {
      result = await cancel.mutateAsync({ invoiceIds: cancellable.map((i) => i.id), reason: reason.trim() })
    } catch (err) {
      // Keep the dialog open with the reason typed, so a retry is one tap.
      toast.error(financeErrorMessage(err, t) ?? k('cancelError'))
      return
    }
    setOpen(false)
    if (result.cancelled.length > 0) toast.success(k('cancelled', { count: result.cancelled.length }))
    for (const f of result.failed) toast.error(k('cancelFailed', { invoice: numberOf.get(f.invoiceId), reason: cancelRefusal(f.error, t) }))
  }

  return (
    <div role="note" className="flex flex-wrap items-start gap-3 rounded-2xl bg-[rgb(var(--state-warning-bg))] px-4 py-3 text-sm text-[rgb(var(--state-warning-fg))]">
      <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{k('repeated', { fee: repeat.name, count: copies, who, amount: money(repeat.extraAmount) })}</p>
        <p>
          {k(repeat.keep.amountPaid > 0 ? 'keptPaid' : 'keptOldest', { invoice: repeat.keep.invoiceNumber })}
          {cancellable.length > 0 && ` ${k('canCancel', { count: cancellable.length })}`}
          {repeat.paidExtras > 0 && ` ${k('paidExtras', { count: repeat.paidExtras })}`}
          {otherFees > 0 && ` ${k('otherFees', { count: otherFees })}`}
        </p>
      </div>
      {canCancel && cancellable.length > 0 && (
        <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
          {k('cancelExtra', { count: cancellable.length })}
        </Button>
      )}
      <Modal presentation="auto" open={open} onClose={() => !cancel.isPending && setOpen(false)} title={k('cancelTitle', { count: cancellable.length, fee: repeat.name })} description={k('cancelBody', { invoice: repeat.keep.invoiceNumber })}>
        <ul className="mb-3 list-inside list-disc text-sm text-[rgb(var(--text-secondary))]">
          {cancellable.map((i) => (
            <li key={i.id}>{i.invoiceNumber}</li>
          ))}
        </ul>
        <label className="flex flex-col gap-1 text-sm font-semibold text-[rgb(var(--text-primary))]">
          {k('reason')}
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
        </label>
        <ModalFooter>
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={cancel.isPending}>
            {k('keep')}
          </Button>
          <Button variant="danger" disabled={reason.trim().length < 3 || cancel.isPending} onClick={() => void run()}>
            {k('cancelExtra', { count: cancellable.length })}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  )
}
