/**
 * "What happened" on an invoice (review screen "An invoice"): everything that
 * happened to the bill, oldest first, as the kit's dot timeline. A filled dot
 * is something a person or a payment did; a hollow one happened by itself.
 *
 * The frame also shows "Message delivered to <guardian>" and the automatic
 * "Reminder sent": the invoice read carries no delivery or reminder record
 * (sending to guardians is B10), so those two events are left out.
 */
import { useTranslation } from '@edforge/i18n'
import { schoolDayOf } from '@edforge/date-utils'
import { useUserDisplayNames } from '@edforge/finance-services'
import type { Invoice, Payment } from '@edforge/types'
import { cn } from '@edforge/ui'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { calendarKind, dayLabel } from '../../../lib/finance'
import { methodName } from '../../../lib/finance-words'
import { buildInvoiceTimeline, type InvoiceTimelineEvent } from './build-invoice-timeline'

interface HappenedRow {
  key: string
  title: string
  sub: string
  on: boolean
}

export function InvoiceHappened({ invoice, payments, money }: { invoice: Invoice; payments: Payment[]; money: (n: number) => string }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`invoiceDetail.happened.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const settings = useFinanceSettings()
  const kind = calendarKind(settings.calendarSystem)

  const all = [...buildInvoiceTimeline(invoice, payments)].reverse()
  const paymentEvents = all.filter((e) => e.kind === 'payment')
  const settled = invoice.status === 'paid'
  const lastPayment = settled ? paymentEvents.at(-1) : undefined
  // A paid invoice's last payment reads "Paid in full"; its own `paid` step then says nothing more.
  const events = all.filter((e) => !(e.kind === 'paid' && lastPayment) && !(e.kind === 'created' && invoice.status !== 'draft'))
  const names = useUserDisplayNames(events.map((e) => e.by))

  if (events.length === 0) return null

  const day = (at: string) => dayLabel(schoolDayOf(at, settings.timezone) ?? at.slice(0, 10), kind, lang).replace(/,?\s\S+$/u, '')
  const by = (e: InvoiceTimelineEvent) => (e.by ? k('by', { name: names[e.by] ?? t('auditTrail.unknownUser') }) : null)
  const join = (...parts: Array<string | null | undefined>) => parts.filter(Boolean).join(' · ')

  const rowOf = (e: InvoiceTimelineEvent, i: number): HappenedRow => {
    const key = `${e.kind}-${e.at}-${i}`
    switch (e.kind) {
      case 'created':
        return { key, title: k('created'), sub: join(day(e.at), by(e)), on: true }
      case 'issued':
        return { key, title: k('issued'), sub: join(day(e.at), by(e)), on: true }
      case 'overdue':
        return { key, title: k('late'), sub: join(day(e.at), k('automatic')), on: false }
      case 'payment': {
        const method = e.gateway ? methodName(e.gateway, t) : null
        const amount = money(e.amount ?? 0)
        const title = e === lastPayment ? k('paidInFull', { amount, method }) : k('partPaid', { amount, method })
        return { key, title: method ? title : e === lastPayment ? k('paidInFullNoMethod', { amount }) : k('partPaidNoMethod', { amount }), sub: join(day(e.at), e.receiptNumber), on: true }
      }
      case 'paid':
        return { key, title: k('settled'), sub: day(e.at), on: true }
      case 'cancelled':
        return { key, title: k('voided'), sub: join(day(e.at), by(e), e.reason ? `“${e.reason}”` : null), on: true }
      case 'written_off':
        return { key, title: k('writtenOff'), sub: join(day(e.at), by(e), e.reason ? `“${e.reason}”` : null), on: true }
      case 'adjusted':
        return {
          key,
          title: t(`invoiceDetail.timeline.adjusted.${e.source ?? 'charge_adjustment'}`, { amount: money(e.amount ?? 0) }),
          sub: join(day(e.at), by(e), e.reason ? `“${e.reason}”` : null),
          on: true,
        }
    }
  }

  return (
    <ol className="m-0 ml-1.5 list-none p-0">
      {events.map((e, i) => {
        const row = rowOf(e, i)
        return (
          <li key={row.key} className="relative flex gap-3.5 pb-[18px] last:pb-0">
            {i < events.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-1.5 top-4 -translate-x-1/2 w-[1.5px] bg-[rgb(var(--separator))]" />}
            <span
              aria-hidden="true"
              className={cn(
                'relative mt-[5px] h-3 w-3 flex-none rounded-full bg-[rgb(var(--background-secondary))]',
                row.on ? 'shadow-[inset_0_0_0_6px_rgb(var(--text-primary))]' : 'shadow-[inset_0_0_0_2px_rgb(var(--text-tertiary))]',
              )}
            />
            <span className="min-w-0">
              <b className="block text-phone-subhead font-medium text-[rgb(var(--text-primary))]">{row.title}</b>
              {row.sub && <small className="text-phone-footnote text-[rgb(var(--text-secondary))]">{row.sub}</small>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
