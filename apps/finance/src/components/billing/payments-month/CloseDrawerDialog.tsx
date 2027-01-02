/**
 * Count the cash drawer and close the day (edforge#1768). The cashier types what is in the drawer;
 * the server answers with what it expected from this cashier's cash payments, net of refunds, and the
 * difference. A closed day cannot be closed again by the same cashier.
 */
import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Input, Textarea, useFocusTrap } from '@edforge/ui'
import type { DrawerClose } from '@edforge/finance-services'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { extractApiMessage } from '../../../lib/api-validation-errors'
import { parseAmountInput, sanitizeAmountInput } from '../../../utils/amount'

export interface CloseDrawerDialogProps {
  dayLabel: string
  /** What the page counts in the drawer today, when it can; a reference, the server's figure decides. */
  inDrawer?: number
  money: (n: number) => string
  isPending: boolean
  onClose: () => void
  /** Closes the day; rejects with the API error when the server refuses. */
  onSubmit: (countedCash: number, note: string | undefined) => Promise<DrawerClose>
}

export function CloseDrawerDialog({ dayLabel, inDrawer, money, isPending, onClose, onSubmit }: CloseDrawerDialogProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsMonth.closeDrawer.${key}`, o)
  const [counted, setCounted] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<DrawerClose | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useFocusTrap(box, true)
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && !isPending) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isPending, onClose])

  const amount = parseAmountInput(counted)
  const ready = counted.trim() !== '' && amount >= 0

  const submit = async () => {
    setError(null)
    try {
      setDone(await onSubmit(amount, note.trim() || undefined))
    } catch (err) {
      setError(financeErrorMessage(err, t) ?? extractApiMessage(err) ?? k('failed'))
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgb(var(--background-overlay)/0.40)] p-4 sm:pt-24">
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="close-drawer-title" className="w-full max-w-md space-y-4 rounded-xl bg-[rgb(var(--background-primary))] p-6 shadow-xl">
        <h3 id="close-drawer-title" className="text-base font-semibold text-[rgb(var(--text-primary))]">{k('title', { day: dayLabel })}</h3>
        {done ? (
          <>
            <dl className="space-y-1.5 text-sm text-[rgb(var(--text-primary))]">
              <div className="flex justify-between"><dt>{k('expected')}</dt><dd className="tabular-nums">{money(done.expectedCash)}</dd></div>
              <div className="flex justify-between"><dt>{k('counted')}</dt><dd className="tabular-nums">{money(done.countedCash)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>{done.difference === 0 ? k('matches') : done.difference > 0 ? k('over') : k('short')}</dt><dd className="tabular-nums">{money(Math.abs(done.difference))}</dd></div>
            </dl>
            <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{k('closed', { count: done.paymentCount })}</p>
            <div className="flex justify-end"><Button onClick={onClose}>{k('done')}</Button></div>
          </>
        ) : (
          <>
            <p className="text-sm text-[rgb(var(--text-secondary))]">{inDrawer === undefined ? k('leadNoFigure') : k('lead', { amount: money(Math.max(0, inDrawer)) })}</p>
            <label className="block text-sm font-medium text-[rgb(var(--text-primary))]">
              {k('countedLabel')}
              <Input inputMode="decimal" value={counted} onChange={(e) => setCounted(sanitizeAmountInput(e.target.value))} className="mt-1" />
            </label>
            <label className="block text-sm font-medium text-[rgb(var(--text-primary))]">
              {k('noteLabel')}
              <Textarea value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className="mt-1" />
            </label>
            {error && <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose} disabled={isPending}>{k('cancel')}</Button>
              <Button onClick={() => void submit()} disabled={isPending || !ready}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
                {k('confirm')}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
