/**
 * One invoice beside the list (`?sel=`): what is still owed, the lines, what
 * happened, and what to do next. Esc or the close button hands focus back to
 * the row. Issue and Cancel show only for invoices they apply to.
 */
import { useTranslation } from '@edforge/i18n'
import { PdfAction, QuickLookBlock, QuickLookLine, QuickLookPanel, cn } from '@edforge/ui'
import { useDownloadInvoicePdf } from '@edforge/finance-services'
import { useSchoolTimeZone } from '../../../hooks/useSchoolToday'
import { isoDateInTimeZone } from '@edforge/date-utils'
import type { Invoice } from '@edforge/types'
import { adShort, canCancelFromList, dayLabel, daysPastDue, isLate, type CalendarKind } from '../../../lib/finance'

export interface InvoiceQuickLookProps {
  invoice: Invoice
  schoolId: string
  calendar: CalendarKind
  lang: 'en' | 'ne'
  schoolToday: string
  money: (amount: number) => string
  gradeLabel: (code: string | undefined) => string
  grade?: string
  sameFeeCount: number
  onClose: () => void
  returnFocus: () => void
  /** Absent for someone who takes no payments. */
  onTakePayment?: () => void
  onViewAccount: () => void
  onOpen: () => void
  /** Absent, with onCancel, for someone who does no billing. */
  onIssue?: () => void
  issuing: boolean
  onCancel?: () => void
}

const BTN = 'inline-flex h-10 items-center justify-center rounded-xl px-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

export function InvoiceQuickLook(p: InvoiceQuickLookProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, opts?: Record<string, unknown>) => t(`invoicesMonth.${key}`, opts)
  const download = useDownloadInvoicePdf()
  const inv = p.invoice
  const draft = inv.status === 'draft'
  const late = isLate(inv, p.schoolToday)
  const days = daysPastDue(inv.dueDate, p.schoolToday)
  const pct = inv.grandTotal > 0 ? Math.min(100, Math.round((inv.amountPaid / inv.grandTotal) * 100)) : 0
  const due = `${dayLabel(inv.dueDate, p.calendar, p.lang)}${p.calendar === 'bs' ? ` · ${adShort(inv.dueDate, p.lang)}` : ''}`
  // Newest first, one line per change of status: repeated entries for the same status are merged.
  // A change at 01:30 in Kathmandu is the next day there, not the UTC day.
  const timeZone = useSchoolTimeZone()
  const history = [...(inv.statusHistory ?? [])]
    .sort((a, b) => (a.changedAt < b.changedAt ? -1 : 1))
    .filter((h, i, all) => i === 0 || all[i - 1]?.to !== h.to)
    .reverse()

  return (
    <QuickLookPanel
      label={k('quick.label')}
      title={inv.invoiceNumber}
      status={<span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--background-tertiary))] px-2 text-xs font-semibold text-[rgb(var(--text-secondary))]">{k(`status.${inv.status}`)}</span>}
      onClose={p.onClose}
      closeLabel={k('quick.close')}
      returnFocus={p.returnFocus}
      top={
        <>
          <span className="text-sm text-[rgb(var(--text-secondary))]">
            <b className="font-semibold text-[rgb(var(--text-primary))]">{inv.studentName}</b>
            {p.grade && ` · ${p.gradeLabel(p.grade)}`}
            {inv.billingPeriod && ` · ${inv.billingPeriod}`}
          </span>
          <span className="flex flex-wrap items-baseline gap-2">
            <b className="text-3xl font-bold tabular-nums tracking-tight text-[rgb(var(--text-primary))]">{draft ? p.money(inv.grandTotal) : p.money(inv.amountDue)}</b>
            <span className={cn('text-sm', late ? 'font-semibold text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-secondary))]')}>
              {draft ? k('quick.draft') : late ? k('quick.lateOwed', { count: days }) : k('quick.owedDue', { date: due })}
            </span>
          </span>
          {!draft && (
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-[rgb(var(--state-warning-bg))]">
                <span className="block h-full bg-[rgb(var(--tint))]" style={{ width: `${pct}%` }} />
              </span>
              <span className="text-xs tabular-nums text-[rgb(var(--text-secondary))]">{k('table.paidOf', { paid: p.money(inv.amountPaid), total: p.money(inv.grandTotal) })}</span>
            </span>
          )}
        </>
      }
      actions={
        <>
          {draft && p.onIssue ? (
            <button type="button" className={cn(BTN, 'flex-1 bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]')} onClick={p.onIssue} disabled={p.issuing} aria-busy={p.issuing || undefined}>
              {k('quick.issue')}
            </button>
          ) : !draft && inv.amountDue > 0 && p.onTakePayment ? (
            <button type="button" className={cn(BTN, 'flex-1 bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]')} onClick={p.onTakePayment}>
              {k('actions.takePayment')}
            </button>
          ) : null}
          <button type="button" className={cn(BTN, 'border border-[rgb(var(--border-primary))] text-[rgb(var(--text-primary))]')} onClick={p.onViewAccount}>
            {k('quick.viewAccount')}
          </button>
          <PdfAction
            size="icon"
            tone="pdf"
            aria-label={k('quick.pdf', { number: inv.invoiceNumber })}
            tooltip={k('quick.pdf', { number: inv.invoiceNumber })}
            pending={download.isPending}
            failed={download.isError}
            onClick={() => download.mutate({ schoolId: p.schoolId, invoiceId: inv.id, invoiceNumber: inv.invoiceNumber })}
          />
        </>
      }
      footer={
        <span className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <button type="button" className="font-semibold text-[rgb(var(--text-primary))] underline-offset-2 hover:underline" onClick={p.onOpen}>
            {k('quick.open')} →
          </button>
          {p.onCancel && canCancelFromList(inv) && (
            <button type="button" className="ml-auto font-semibold text-[rgb(var(--state-danger-fg))] hover:underline" onClick={p.onCancel}>
              {k('quick.cancel')}
            </button>
          )}
        </span>
      }
    >
      {p.sameFeeCount > 0 && (
        <p role="note" className="rounded-xl bg-[rgb(var(--state-warning-bg))] px-3 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">
          {k('quick.sameFee', { count: p.sameFeeCount })}
        </p>
      )}
      <QuickLookBlock title={k('quick.onInvoice')}>
        {inv.lineItems?.length ? (
          inv.lineItems.map((l) => <QuickLookLine key={l.id} label={l.description} value={p.money(l.total)} />)
        ) : (
          <QuickLookLine label={inv.billingPeriod ?? inv.invoiceNumber} value={p.money(inv.grandTotal)} />
        )}
        <span className="my-1 border-t border-[rgb(var(--border-secondary))]" />
        <QuickLookLine label={k('quick.billed')} value={p.money(inv.grandTotal)} strong />
      </QuickLookBlock>
      {history.length > 0 && (
        <QuickLookBlock title={k('quick.happened')}>
          {history.slice(0, 4).map((h) => (
            <QuickLookLine key={`${h.changedAt}-${h.to}`} label={k(`status.${h.to}`)} sub={h.reason} value={<span className="text-xs text-[rgb(var(--text-secondary))]">{dayLabel(isoDateInTimeZone(timeZone, new Date(h.changedAt)), p.calendar, p.lang)}</span>} />
          ))}
        </QuickLookBlock>
      )}
    </QuickLookPanel>
  )
}
