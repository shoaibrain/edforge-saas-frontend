/**
 * Today at the counter (money in today, by method where the server splits
 * it; each cashier closes their own drawer), the latest payments and bills,
 * and the agreements in force. Every figure is a server summary's (S4-06).
 */
import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, cn } from '@edforge/ui'
import type { DashboardSummary } from '@edforge/types'
import { dayLabel, paymentDay, paymentMethod, paymentMoment, type CalendarKind, type PaymentMethod } from '../../lib/finance'
import { backendPending } from '../../lib/backend-pending'
import { Card } from './OverviewCards'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'

export interface CounterFigures {
  /** Money kept today, net of refunds (today's payments summary). */
  net: number
  payments: number
  /** Money per method today (`cashToday`); null when the server does not say. */
  byMethod: Record<PaymentMethod, number> | null
}

export function Counter({ day, dayName, money, loading }: { day: CounterFigures | null; dayName: string; money: (n: number) => string; loading: boolean }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.counter.${key}`, vals(o))
  const byMethod = day?.byMethod ?? null
  const methods = byMethod ? (Object.keys(byMethod) as PaymentMethod[]).filter((m) => byMethod[m] > 0) : []
  return (
    <section aria-label={k('title')} className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] shadow-sm">
      <div className="flex justify-between bg-[rgb(var(--crayon-gold-soft))] px-4 py-3 text-sm font-bold text-[rgb(var(--crayon-gold-ink))]"><h2>{k('title')}</h2><span>{dayName}</span></div>
      <div className="flex flex-col gap-3 px-4 py-4 text-sm">
        {loading || !day ? <p role="status" className="text-[rgb(var(--text-secondary))]">{k('loading')}</p> : (
          <>
            <span className="flex items-baseline gap-2"><b className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(day.net)}</b><span className="text-[rgb(var(--text-secondary))]">{k('count', { count: day.payments })}</span></span>
            {day.payments === 0 ? <p className="text-[rgb(var(--text-secondary))]">{k('none')}</p> : methods.length > 0 && byMethod && (
              <dl className="flex flex-col gap-1.5">
                {methods.map((m) => (
                  <div key={m} className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-secondary))]">{t(`overviewPage.methods.${m}`)}{m === 'cheque' ? ` · ${k('notCleared')}` : ''}</dt><dd className="tabular-nums font-semibold text-[rgb(var(--text-primary))]">{money(byMethod[m])}</dd></div>
                ))}
              </dl>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button className="flex-1" onClick={() => backendPending(k('close'), ['POST /finance/schools/:s/drawer-closes · close a cashier drawer (edforge#1504)'], { everyClick: true })}>{k('close')}</Button>
              <Link to="/payments" className="text-sm font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline">{k('payments')}</Link>
            </div>
          </>
        )}
      </div>
    </section>
  )
}

export interface LatestPayment { id: string; amount: number; gateway: string; status: string; paidAt: string | null; createdAt: string; studentName?: string; receiptNumber?: string | null }
export interface LatestInvoice { id: string; invoiceNumber: string; studentName: string; status: string; issuedDate?: string | null; grandTotal: number }

export function Latest({ payments, invoices, timeZone, calendar, lang, money, loading }: { payments: readonly LatestPayment[]; invoices: readonly LatestInvoice[]; timeZone: string | undefined; calendar: CalendarKind; lang: 'en' | 'ne'; money: (n: number) => string; loading: boolean }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.latest.${key}`, vals(o))
  const items = [
    ...payments.map((p) => ({ kind: 'pay' as const, at: paymentMoment(p), day: paymentDay(p, timeZone), id: p.id, name: p.studentName ?? '', sub: `${t(`overviewPage.methods.${paymentMethod(p.gateway)}`)}${p.receiptNumber ? ` · ${p.receiptNumber}` : ''}`, amount: p.amount })),
    ...invoices.filter((i) => i.issuedDate && i.status !== 'draft' && i.status !== 'cancelled').map((i) => ({ kind: 'bill' as const, at: i.issuedDate as string, day: i.issuedDate as string, id: i.id, name: i.studentName, sub: i.invoiceNumber, amount: i.grandTotal })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6)
  return (
    <Card title={k('title')} sub={k('sub')} link={<Link to="/payments" className="text-[rgb(var(--crayon-teal-ink))] hover:underline">{k('link')}</Link>}>
      {loading ? <p role="status" className="px-4 py-4 text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p> : items.length === 0 ? <p className="px-4 py-4 text-sm text-[rgb(var(--text-secondary))]">{k('none')}</p> : (
        <ul className="divide-y divide-[rgb(var(--border-secondary))]">
          {items.map((x) => (
            <li key={`${x.kind}-${x.id}`} className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 text-sm">
              <Avatar name={x.name || '?'} size="sm" />
              <span className="min-w-0"><b className="block truncate text-[rgb(var(--text-primary))]">{x.name || k('unnamed')}</b><span className="block truncate text-xs text-[rgb(var(--text-tertiary))]">{x.kind === 'bill' ? k('billed', { number: x.sub }) : x.sub} · {dayLabel(x.day, calendar, lang)}</span></span>
              <span className={cn('whitespace-nowrap text-right font-bold tabular-nums', x.kind === 'pay' ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]')}>{x.kind === 'pay' ? `+${money(x.amount)}` : k('billedAmount', { amount: money(x.amount) })}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function AgreementsCard({ coverage, money, loading }: { coverage: DashboardSummary['agreementCoverage'] | null; money: (n: number) => string; loading: boolean }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.agreements.${key}`, vals(o))
  return (
    <Card title={k('title')} sub={k('sub')} link={<Link to="/agreements" className="text-[rgb(var(--crayon-teal-ink))] hover:underline">{k('link')}</Link>}>
      {loading || !coverage ? <p role="status" className="px-4 py-4 text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p> : (
        <dl className="flex flex-col gap-1.5 px-4 py-4 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-secondary))]">{k('inForce')}</dt><dd className="font-semibold text-[rgb(var(--text-primary))]">{k('inForceValue', { count: coverage.activeAgreements, children: coverage.studentsCovered })}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-secondary))]">{k('billedYear')}</dt><dd className="tabular-nums font-semibold text-[rgb(var(--text-primary))]">{k('billedYearValue', { amount: money(coverage.invoicedViaAgreement.amount), count: coverage.invoicedViaAgreement.count })}</dd></div>
        </dl>
      )}
    </Card>
  )
}
