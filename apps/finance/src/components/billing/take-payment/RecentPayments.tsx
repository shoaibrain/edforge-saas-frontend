/**
 * The desktop counter's last payments of the payer (Q9): the family's, or the
 * child's, newest first, from one filtered read (`payments?familyId=` or
 * `?studentId=`, limit 10). It guards against taking the same money twice:
 * each row says when, the receipt, how it was paid and how much; a voided or
 * refunded payment says so. A family's rows name the child they were for.
 */
import { useTranslation } from '@edforge/i18n'
import type { Payment } from '@edforge/types'
import { cn } from '@edforge/ui'
import { dayLabel, isVoided, paymentDay, paymentMethodLabel, type CalendarKind } from '../../../lib/finance'

export interface RecentPaymentsRead {
  payments: Payment[] | undefined
  loading: boolean
  failed: boolean
  retry: () => void
  family: boolean
}

export function RecentPayments({ read, money, calendar, lang, timeZone, onOpen }: {
  read: RecentPaymentsRead
  money: (n: number) => string
  calendar: CalendarKind
  lang: 'en' | 'ne'
  timeZone: string | undefined
  onOpen: (paymentId: string) => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.recent.${key}`, o)
  const list = read.payments ?? []
  return (
    <section aria-labelledby="counter-recent" className="mt-4 flex flex-col gap-2">
      <h2 id="counter-recent" className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
        {k(read.family ? 'titleFamily' : 'title')}
      </h2>
      {read.failed ? (
        <p role="alert" className="text-sm text-[rgb(var(--text-secondary))]">
          {k('failed')}{' '}
          <button type="button" className="font-semibold text-[rgb(var(--text-primary))] underline" onClick={read.retry}>{k('retry')}</button>
        </p>
      ) : read.loading ? (
        <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p>
      ) : list.length === 0 ? (
        <p className="text-sm text-[rgb(var(--text-secondary))]">{k('none')}</p>
      ) : (
        <ul className="divide-y divide-[rgb(var(--border-primary)/0.15)] rounded-2xl bg-[rgb(var(--background-secondary))]">
          {list.map((p) => {
            const voided = isVoided(p)
            const status = voided ? 'cancelled' : p.status === 'refunded' || p.status === 'partially_refunded' ? p.status : null
            return (
              <li key={p.id} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 text-sm">
                <span className="flex min-w-0 flex-col">
                  <span className="text-[rgb(var(--text-primary))]">
                    {dayLabel(paymentDay(p, timeZone), calendar, lang)}
                    {p.receiptNumber && (
                      <>
                        {' · '}
                        <button type="button" className="font-semibold hover:underline" onClick={() => onOpen(p.id)}>{p.receiptNumber}</button>
                      </>
                    )}
                  </span>
                  <span className="truncate text-xs text-[rgb(var(--text-secondary))]">
                    {[paymentMethodLabel(t, p.gateway), read.family ? p.studentName : null, status ? t(`paymentsMonth.status.${status}`) : null].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <b className={cn('whitespace-nowrap tabular-nums text-[rgb(var(--text-primary))]', voided && 'text-[rgb(var(--text-tertiary))] line-through')}>{money(p.amount)}</b>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
