/**
 * Coming due (a 35-day timeline from today), Today at the counter (money in
 * today by method and by who took it; each cashier closes their own drawer),
 * the latest payments and bills, and the agreements in force.
 */
import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, cn } from '@edforge/ui'
import type { AgreementListItem } from '@edforge/types'
import { dayLabel, monthKey, monthOf, paymentDay, paymentMethod, paymentMoment, standingOf, type CalendarKind, type CounterDay, type DueDay, type PaymentMethod } from '../../lib/finance'
import { backendPending } from '../../lib/backend-pending'
import { Card } from './OverviewCards'

const DAYS = 35

export function ComingDue({ days, picked, onPick, nextMonthStart, calendar, lang, money, short, loading }: {
  days: readonly DueDay[]
  picked?: string
  onPick: (day: string) => void
  nextMonthStart: string
  calendar: CalendarKind
  lang: 'en' | 'ne'
  money: (n: number) => string
  short: (n: number) => string
  loading: boolean
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.due.${key}`, o)
  const total = days.reduce((n, d) => n + d.amount, 0)
  const top = Math.max(1, ...days.map((d) => d.amount))
  const biggest = [...days].sort((a, b) => b.amount - a.amount)[0]
  const sel = days.find((d) => d.dueDate === picked) ?? biggest
  const pos = (inDays: number) => `${(inDays / DAYS) * 100}%`
  const boundary = days.length ? Math.round((Date.parse(nextMonthStart) - Date.parse(days[0].dueDate)) / 86_400_000) + days[0].inDays : -1
  return (
    <Card title={k('title')} sub={k('sub')} link={<Link to="/invoices" search={{ by: 'due', chip: 'open' }} className="text-[rgb(var(--crayon-teal-ink))] hover:underline">{k('link')}</Link>}>
      <div className="flex flex-col gap-4 px-4 py-4">
        {loading ? <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p> : days.length === 0 ? <p className="text-sm text-[rgb(var(--text-secondary))]">{k('none')}</p> : (
          <>
            <span className="flex flex-wrap items-baseline gap-2">
              <b className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(total)}</b>
              <span className="text-sm text-[rgb(var(--text-secondary))]">{k('total', { date: dayLabel(days[days.length - 1].dueDate, calendar, lang) })}</span>
            </span>
            <div role="group" aria-label={k('pins')} className="relative mx-3 h-36">
              <span className="absolute inset-x-0 bottom-8 h-1 rounded-full bg-[rgb(var(--background-tertiary))]" aria-hidden="true" />
              {[7, 14, 21, 28].map((d) => <span key={d} className="absolute bottom-3 -translate-x-1/2 text-xs text-[rgb(var(--text-tertiary))]" style={{ left: pos(d) }} aria-hidden="true">{k('week', { count: d / 7 })}</span>)}
              <span className="absolute bottom-3 left-0 -translate-x-1/2 text-xs font-bold text-[rgb(var(--text-primary))]" aria-hidden="true">{k('today')}</span>
              {boundary > 0 && boundary < DAYS && (
                <span className="absolute bottom-6 top-0 border-l border-dashed border-[rgb(var(--crayon-gold))] pl-1 text-xs font-bold text-[rgb(var(--crayon-gold-ink))]" style={{ left: pos(boundary) }} aria-hidden="true">{dayLabel(nextMonthStart, calendar, lang).split(' ')[0]}</span>
              )}
              {days.map((d) => {
                const on = sel?.dueDate === d.dueDate
                const labelled = on || d.dueDate === biggest?.dueDate
                return (
                  <button
                    key={d.dueDate}
                    type="button"
                    aria-pressed={on}
                    aria-label={k('pin', { date: dayLabel(d.dueDate, calendar, lang), amount: money(d.amount), count: d.students })}
                    onClick={() => onPick(d.dueDate)}
                    className="absolute bottom-7 flex -translate-x-1/2 flex-col items-center gap-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
                    style={{ left: pos(d.inDays) }}
                  >
                    <span className={cn('text-xs font-bold tabular-nums text-[rgb(var(--text-primary))]', !labelled && 'invisible')}>{short(d.amount)}</span>
                    <span className={cn('block w-4 rounded-t bg-[rgb(var(--crayon-blue))]', on && 'ring-2 ring-[rgb(var(--crayon-gold))] ring-offset-2 ring-offset-[rgb(var(--background-secondary))]')} style={{ height: `${Math.max(6, (d.amount / top) * 80)}px` }} />
                  </button>
                )
              })}
            </div>
            {sel && (
              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-[rgb(var(--background-primary))] px-3 py-2.5 text-sm">
                <span><b className="block text-[rgb(var(--text-primary))]">{dayLabel(sel.dueDate, calendar, lang)}</b><span className="text-xs text-[rgb(var(--text-secondary))]">{sel.inDays === 0 ? k('dueToday') : k('inDays', { count: sel.inDays })}</span></span>
                <span><b className="block tabular-nums text-[rgb(var(--text-primary))]">{money(sel.amount)}</b><span className="text-xs text-[rgb(var(--text-secondary))]">{k('who', { count: sel.students, invoices: sel.invoices })}</span></span>
                <Link to="/invoices" search={{ by: 'due', month: monthKey(monthOf(sel.dueDate, calendar)), chip: 'open' }} className="inline-flex h-8 items-center whitespace-nowrap rounded-lg bg-[rgb(var(--background-secondary))] px-3 font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]">{k('see')}</Link>
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  )
}

/** `partial`: today's payments filled the page read, so there may be more. */
export function Counter({ day, dayName, money, loading, partial }: { day: CounterDay; dayName: string; money: (n: number) => string; loading: boolean; partial?: boolean }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.counter.${key}`, o)
  const methods = (Object.keys(day.byMethod) as PaymentMethod[]).filter((m) => day.byMethod[m] > 0)
  return (
    <section aria-label={k('title')} className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] shadow-sm">
      <div className="flex justify-between bg-[rgb(var(--crayon-gold-soft))] px-4 py-3 text-sm font-bold text-[rgb(var(--crayon-gold-ink))]"><h2>{k('title')}</h2><span>{dayName}</span></div>
      <div className="flex flex-col gap-3 px-4 py-4 text-sm">
        {loading ? <p role="status" className="text-[rgb(var(--text-secondary))]">{k('loading')}</p> : (
          <>
            <span className="flex items-baseline gap-2"><b className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(day.net)}</b><span className="text-[rgb(var(--text-secondary))]">{k('count', { count: day.payments, refunds: day.refunds })}</span></span>
            {day.payments === 0 && day.refunds === 0 ? <p className="text-[rgb(var(--text-secondary))]">{k('none')}</p> : (
              <dl className="flex flex-col gap-1.5">
                {methods.map((m) => (
                  <div key={m} className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-secondary))]">{t(`overviewPage.methods.${m}`)}{m === 'cheque' ? ` · ${k('notCleared')}` : ''}</dt><dd className="tabular-nums font-semibold text-[rgb(var(--text-primary))]">{money(day.byMethod[m])}</dd></div>
                ))}
                {day.refunded > 0 && <div className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-secondary))]">{k('refunds', { count: day.refunds })}</dt><dd className="tabular-nums font-semibold text-[rgb(var(--state-danger-fg))]">−{money(day.refunded)}</dd></div>}
              </dl>
            )}
            {day.people.length > 0 && (
              <dl className="flex flex-col gap-1.5 border-t border-dashed border-[rgb(var(--border-secondary))] pt-2.5">
                {day.people.map((p, i) => (
                  <div key={p.by} className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-secondary))]">{p.by === 'online' ? k('online') : k('person', { n: i + 1, count: p.count })}</dt><dd className="tabular-nums font-semibold text-[rgb(var(--text-primary))]">{money(p.received - p.refunded)}</dd></div>
                ))}
              </dl>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button className="flex-1" onClick={() => backendPending(k('close'), ['POST /finance/schools/:s/drawer-closes · close a cashier drawer (edforge#1504)'], { everyClick: true })}>{k('close')}</Button>
              <Link to="/payments" className="text-sm font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline">{k('payments')}</Link>
            </div>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">{k('drawer', { amount: money(day.drawer.inDrawer) })}</p>
            {partial && <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('overviewPage.truncated')}</p>}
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
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.latest.${key}`, o)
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

/** `coverage` is the server's count of agreements in force today and the children they cover; without it both are counted from `agreements`. */
export function AgreementsCard({ agreements, coverage, today, money, loading }: { agreements: readonly AgreementListItem[]; coverage?: { activeAgreements: number; studentsCovered: number }; today: string; money: (n: number) => string; loading: boolean }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.agreements.${key}`, o)
  const inForce = agreements.filter((a) => standingOf(a, today).standing === 'in_force')
  const inForceCount = coverage?.activeAgreements ?? inForce.length
  const children = coverage?.studentsCovered ?? new Set(inForce.flatMap((a) => a.studentIds)).size
  const billed = inForce.reduce((n, a) => n + (a.figures?.billed ?? 0), 0)
  const collected = inForce.reduce((n, a) => n + (a.figures?.collected ?? 0), 0)
  const behind = inForce.filter((a) => standingOf(a, today).behind)
  return (
    <Card title={k('title')} sub={k('sub')} link={<Link to="/agreements" className="text-[rgb(var(--crayon-teal-ink))] hover:underline">{k('link')}</Link>}>
      {loading ? <p role="status" className="px-4 py-4 text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p> : (
        <dl className="flex flex-col gap-1.5 px-4 py-4 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-secondary))]">{k('inForce')}</dt><dd className="font-semibold text-[rgb(var(--text-primary))]">{k('inForceValue', { count: inForceCount, children })}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-secondary))]">{k('billed')}</dt><dd className="tabular-nums font-semibold text-[rgb(var(--text-primary))]">{money(billed)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-secondary))]">{k('collected')}</dt><dd className="tabular-nums font-semibold text-[rgb(var(--text-primary))]">{money(collected)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[rgb(var(--text-secondary))]">{k('behind')}</dt><dd className={cn('tabular-nums font-semibold', behind.length ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-primary))]')}>{behind.length ? k('behindValue', { count: behind.length, amount: money(behind.reduce((n, a) => n + (a.figures?.outstanding ?? 0), 0)) }) : k('none')}</dd></div>
        </dl>
      )}
    </Card>
  )
}
