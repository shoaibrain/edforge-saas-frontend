/**
 * An invoice's one home (review screen "An invoice"): what is left to pay at
 * hero size in the display face, and the invoice drawn as the guardian
 * received it, at A4 proportions beside the rest on wider screens.
 */
import { useTranslation } from '@edforge/i18n'
import type { Invoice, Payment } from '@edforge/types'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { calendarKind, dayLabel } from '../../../lib/finance'
import { invoiceWord } from '../../../lib/finance-words'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { FinanceWordMark } from '../../shared'
import { RecordHero } from './RecordHero'
import { RecordPaper } from './RecordPaper'

const k = (t: (key: string, o?: Record<string, unknown>) => string) => (key: string, o?: Record<string, unknown>) => t(`invoiceDetail.record.${key}`, o)

export function InvoiceHero({ invoice, money }: { invoice: Invoice; money: (n: number) => string }) {
  const { t, i18n } = useTranslation('payments')
  const w = k(t)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const settings = useFinanceSettings()
  const today = useSchoolToday()
  const voided = invoice.status === 'cancelled'
  const left = voided ? 0 : Math.max(0, invoice.amountDue ?? 0)
  const kind = calendarKind(settings.calendarSystem)
  const line = voided ? w('voided') : left > 0 ? w('leftOf', { amount: money(invoice.grandTotal) }) : w('paidInFull', { amount: money(invoice.grandTotal) })
  return (
    <section aria-label={w('region')} className="flex flex-col">
      <FinanceWordMark record className="self-start" word={invoiceWord(invoice, today, t)} />
      <p className="m-0 mt-1.5 text-sm text-[rgb(var(--text-secondary))]">{line}</p>
      <RecordHero money={money(left || invoice.grandTotal)} className="my-0.5" />
      {left > 0 && invoice.dueDate && (
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
          {[w('due', { date: dayLabel(invoice.dueDate, kind, lang) }), kind === 'bs' ? dayLabel(invoice.dueDate, 'ad', lang) : null].filter(Boolean).join(' · ')}
        </p>
      )}
    </section>
  )
}

export function InvoicePaper({ invoice, payments, money }: { invoice: Invoice; payments: readonly Payment[]; money: (n: number) => string }) {
  const { t, i18n } = useTranslation('payments')
  const w = k(t)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const settings = useFinanceSettings()
  const kind = calendarKind(settings.calendarSystem)
  const voided = invoice.status === 'cancelled'
  const paid = !voided && (invoice.amountDue ?? 0) <= 0 && invoice.status !== 'draft'
  const paidLines = payments
    .filter((p) => p.status === 'completed' || p.status === 'partially_refunded')
    .map((p) => ({
      key: `pay-${p.id}`,
      label: w('paidOn', { date: dayLabel((p.paidAt ?? p.createdAt).slice(0, 10), kind, lang), receipt: p.receiptNumber ?? '' }),
      amount: `−${money(p.amount)}`,
      muted: true,
    }))
  return (
    <div>
      <p className="m-0 mb-2 text-sm font-medium text-[rgb(var(--text-secondary))]">{w('asReceived')}</p>
      <RecordPaper
        label={w('paper')}
        className="md:aspect-[1/1.414] md:overflow-hidden"
        school={invoice.schoolName}
        stamp={voided ? { label: w('stampVoid'), tone: 'danger' } : paid ? { label: w('stampPaid'), tone: 'success' } : undefined}
        docLabel={w('paperInvoice')}
        code={invoice.invoiceNumber}
        dateLabel={w('issued')}
        date={dayLabel(invoice.issuedDate.slice(0, 10), kind, lang)}
        dateSub={kind === 'bs' ? dayLabel(invoice.issuedDate.slice(0, 10), 'ad', lang) : undefined}
        partyLabel={w('billedTo')}
        party={<b data-clarity-mask="true">{invoice.studentName}</b>}
        lines={[...invoice.lineItems.map((l) => ({ key: l.id || l.description, label: l.description, amount: money(l.total) })), ...paidLines]}
        totalLabel={w('toPay')}
        total={money(voided ? 0 : Math.max(0, invoice.amountDue ?? 0))}
      >
        {invoice.dueDate && !voided && (
          <p className="m-0 mt-2 text-[rgb(var(--text-secondary))]">{w('dueOn', { date: dayLabel(invoice.dueDate, kind, lang) })}</p>
        )}
        <p className="m-0 mt-4 text-xs text-[rgb(var(--text-secondary))]">{w('howToPay', { number: invoice.invoiceNumber })}</p>
      </RecordPaper>
    </div>
  )
}
