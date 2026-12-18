/** One payment beside the list (`?sel=`): amount and words, method, where the money went, and what to do next. */
import { readPaymentTargets, type Payment } from '@edforge/types'
import { useTranslation } from '@edforge/i18n'
import { PdfAction, QuickLookBlock, QuickLookLine, QuickLookPanel, cn } from '@edforge/ui'
import { useDownloadReceiptPdf } from '@edforge/finance-services'
import { amountInWords } from '../../../utils/amount-in-words'
import { hasViewableReceipt } from '../../../lib/receipt-availability'
import { completedRefunds, dayLabel, isVoided, paymentDay, paymentMethodLabel, paymentMoment, type CalendarKind } from '../../../lib/finance'
import { timeOf } from './payments-list-spec'
import { METHOD_CHIP } from '../../shared/finance-status'
import { canRefund, canVoid } from './usePaymentActions'

export interface PaymentQuickLookProps {
  payment: Payment
  schoolId: string
  calendar: CalendarKind
  lang: 'en' | 'ne'
  timeZone: string | undefined
  money: (amount: number) => string
  who: string
  twinReceipt: string | null
  onClose: () => void
  returnFocus: () => void
  onOpenReceipt: () => void
  onSend: () => void
  /** Left out for a role that may not reverse money: the action is not offered. */
  onRefund?: () => void
  /** The viewer asks for a refund rather than making one. */
  proposesRefund?: boolean
  onVoid?: () => void
}

export function PaymentQuickLook(p: PaymentQuickLookProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, opts?: Record<string, unknown>) => t(`paymentsMonth.${key}`, opts)
  const download = useDownloadReceiptPdf()
  const pay = p.payment
  const method = paymentMethodLabel(t, pay.gateway)
  const targets = readPaymentTargets(pay) ?? []
  const refunded = completedRefunds(pay)
  const day = paymentDay(pay, p.timeZone)
  const receipt = hasViewableReceipt(pay)

  return (
    <QuickLookPanel
      label={k('quick.label')}
      title={pay.receiptNumber ?? k('table.noReceipt')}
      status={<span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--background-tertiary))] px-2 text-xs font-semibold text-[rgb(var(--text-secondary))]">{k(`status.${pay.status}`)}</span>}
      onClose={p.onClose}
      closeLabel={k('quick.close')}
      returnFocus={p.returnFocus}
      top={
        <>
          <b className="text-3xl font-bold tabular-nums tracking-tight text-[rgb(var(--text-primary))]">{p.money(pay.amount)}</b>
          <span className="text-xs text-[rgb(var(--text-secondary))]">{amountInWords(pay.amount, p.lang)}</span>
          <span className="flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
            <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold', METHOD_CHIP)}>{method}</span>
            {k('quick.when', { date: dayLabel(day, p.calendar, p.lang), time: timeOf(paymentMoment(pay), p.timeZone) })}
          </span>
          <span className="text-sm font-semibold text-[rgb(var(--text-primary))]">{p.who}</span>
        </>
      }
      actions={
        <>
          {receipt && (
            <PdfAction
              tone="pdf"
              className="flex-1 justify-center"
              label={k('quick.pdf')}
              pending={download.isPending}
              failed={download.isError}
              onClick={() => download.mutate({ schoolId: p.schoolId, paymentId: pay.id, receiptNumber: pay.receiptNumber ?? undefined })}
            />
          )}
          {!isVoided(pay) && (
            <button
              type="button"
              className="inline-flex h-10 items-center justify-center rounded-xl border border-[rgb(var(--border-primary))] px-3.5 text-sm font-semibold text-[rgb(var(--text-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
              onClick={p.onSend}
            >
              {k('quick.send')}
            </button>
          )}
        </>
      }
      footer={
        <span className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {receipt && (
            <button type="button" className="font-semibold text-[rgb(var(--text-primary))] hover:underline" onClick={p.onOpenReceipt}>
              {k('quick.open')} →
            </button>
          )}
          <span className="ml-auto flex gap-4">
            {p.onRefund && canRefund(pay) && (
              <button type="button" className="font-semibold text-[rgb(var(--text-secondary))] hover:underline" onClick={p.onRefund}>
                {p.proposesRefund ? k('quick.askRefund') : k('quick.refund')}
              </button>
            )}
            {p.onVoid && canVoid(pay) && (
              <button type="button" className="font-semibold text-[rgb(var(--state-danger-fg))] hover:underline" onClick={p.onVoid}>
                {k('quick.void')}
              </button>
            )}
          </span>
        </span>
      }
    >
      {p.twinReceipt && (
        <p role="note" className="rounded-xl bg-[rgb(var(--state-warning-bg))] px-3 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">
          {k('quick.twice', { receipt: pay.receiptNumber ?? '', other: p.twinReceipt })}
        </p>
      )}
      <QuickLookBlock title={k('quick.where')}>
        {targets.length > 0 ? (
          targets.map((tg, i) => (
            <QuickLookLine
              key={i}
              label={tg.kind === 'invoice' ? tg.studentName : `${tg.studentName} · ${t('paymentTargets.previousBalance')}`}
              sub={tg.kind === 'invoice' ? tg.invoiceNumber : undefined}
              value={p.money(tg.amount)}
            />
          ))
        ) : (
          <QuickLookLine label={p.who} sub={pay.invoiceNumber ?? undefined} value={p.money(pay.amount)} />
        )}
        {pay.payerName && <QuickLookLine label={k('quick.paidBy')} value={pay.payerName} />}
        {pay.createdByName && <QuickLookLine label={k('quick.receivedBy')} value={pay.createdByName} />}
        <span className="my-1 border-t border-[rgb(var(--border-secondary))]" />
        {refunded > 0 && <QuickLookLine label={k('quick.refundedLine')} value={`−${p.money(refunded)}`} />}
        <QuickLookLine label={isVoided(pay) ? k('quick.voidedLine') : k('quick.received')} value={p.money(isVoided(pay) ? 0 : pay.amount - refunded)} strong />
      </QuickLookBlock>
    </QuickLookPanel>
  )
}
