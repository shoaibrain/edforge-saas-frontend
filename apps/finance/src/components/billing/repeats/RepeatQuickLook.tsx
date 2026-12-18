/**
 * One repeated fee beside the list: the student, the fee and what it bills
 * extra, then every copy with its invoice, period, status, what is paid on it
 * and what happens to it (kept, can be cancelled, or stays and why).
 */
import { carryName } from '@edforge/config/carried-name'
import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, QuickLookPanel, StatusWord, cn } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { statusPillClass } from '../../shared/finance-status'
import { cancellableOf, copyVerdict, type RepeatCopy, type RepeatPair } from './repeats-view'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export interface RepeatQuickLookProps {
  pair: RepeatPair
  gradeLabel: (code: string | undefined) => string
  money: (n: number) => string
  onClose: () => void
  returnFocus?: () => void
  /** Absent when the person may not cancel invoices. */
  onCancel?: () => void
}

export function RepeatQuickLook({ pair, gradeLabel, money, onClose, returnFocus, onCancel }: RepeatQuickLookProps) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`repeatsPage.table.${key}`, vals(o))
  const open = cancellableOf(pair).length
  const paidText = (c: RepeatCopy) => {
    const { status, amountPaid, grandTotal } = c.invoice
    if (status === 'draft') return k('draft', { total: money(grandTotal) })
    return amountPaid > 0 ? k('paid', { paid: money(amountPaid), total: money(grandTotal) }) : k('unpaid', { total: money(grandTotal) })
  }
  return (
    <QuickLookPanel
      label={k('quick.label')}
      closeLabel={k('quick.close')}
      onClose={onClose}
      returnFocus={returnFocus}
      top={
        <>
          <span className="flex items-center gap-3">
            <Avatar decorative name={pair.studentName} src={personPicture('student', pair.studentId)} size="md" />
            <span className="min-w-0">
              <b className="block truncate text-text-primary" data-clarity-mask="true">{pair.studentName}</b>
              <span className="block truncate text-xs text-text-secondary">{[gradeLabel(pair.grade), pair.feeName || k('unnamed')].filter(Boolean).join(' · ')}</span>
            </span>
          </span>
          <span className="flex items-baseline gap-2">
            <b className="text-2xl font-bold tabular-nums text-text-primary">{money(pair.extraAmount)}</b>
            <span className="text-sm text-text-secondary">{k('copies', { count: pair.copies.length })}</span>
          </span>
        </>
      }
      actions={
        <div className="flex flex-wrap gap-2">
          <Link to="/accounts/$studentId" params={{ studentId: pair.studentId }} state={carryName(pair.studentName)} className="inline-flex h-9 flex-1 items-center justify-center rounded-full bg-background-tertiary px-4 text-sm font-semibold text-text-primary">
            {k('quick.account')}
          </Link>
          {onCancel && open > 0 && <Button variant="secondary" onClick={onCancel}>{t('repeatsPage.band.cancelAll', vals({ count: open }))}</Button>}
        </div>
      }
    >
      <ul aria-label={k('quick.copies')} className="flex flex-col divide-y divide-separator">
        {pair.copies.map((c) => {
          const v = copyVerdict(c, k)
          return (
            <li key={c.invoice.id} className="flex flex-col gap-1 py-2.5 text-sm">
              <span className="flex items-center gap-2">
                <Link to="/invoices/$invoiceId" params={{ invoiceId: c.invoice.id }} className="font-semibold tabular-nums text-text-primary hover:underline">
                  {c.invoice.invoiceNumber}
                </Link>
                <span className="text-text-secondary">{c.invoice.billingPeriod || k('noPeriod')}</span>
                <span className="flex-1" />
                <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', statusPillClass(c.invoice.status))}>{t(`invoicesMonth.status.${c.invoice.status}`)}</span>
              </span>
              <span className="tabular-nums text-text-secondary">{paidText(c)}</span>
              <StatusWord form="word" tone={v.tone} label={v.label} />
              {v.sub && <small className="text-phone-footnote text-text-secondary">{v.sub}</small>}
            </li>
          )
        })}
      </ul>
    </QuickLookPanel>
  )
}
