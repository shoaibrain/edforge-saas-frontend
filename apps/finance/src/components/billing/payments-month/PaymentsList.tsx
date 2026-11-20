/**
 * Payments grouped by the day the money came in, newest first: receipt and
 * time, who it was for, what it paid, the amount with its method and any
 * refund, and the status in words. Rows, days and the whole list tick.
 */
import { useState, type KeyboardEvent } from 'react'
import { useTranslation } from '@edforge/i18n'
import { cn } from '@edforge/ui'
import { Checkbox } from '@edforge/ui/forms'
import type { Payment } from '@edforge/types'
import { completedRefunds, dayLabel, isVoided, paymentMethod, paymentMoment, type CalendarKind, type DayGroup, type PaymentMethod } from '../../../lib/finance'

export interface PaymentsListProps {
  days: readonly DayGroup<Payment>[]
  total: number
  schoolToday: string
  yesterday: string
  calendar: CalendarKind
  lang: 'en' | 'ne'
  timeZone: string | undefined
  money: (amount: number) => string
  who: (p: Payment) => string
  applied: (p: Payment) => string
  twinReceipt: (p: Payment) => string | null
  onOpen: (p: Payment) => void
  selectedId?: string
  selected: ReadonlySet<string>
  onToggle: (id: string) => void
  onToggleAll: (ids: string[], on: boolean) => void
  compact?: boolean
  emptyText: string
  onClear?: () => void
  pageSize?: number
}

export const METHOD_CHIP: Record<PaymentMethod, string> = {
  cash: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  bank_transfer: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  cheque: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  online: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
}

const STATUS_TONE: Record<string, string> = {
  completed: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  partially_refunded: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  refunded: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  cancelled: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'

export function timeOf(iso: string, timeZone: string | undefined): string {
  const at = new Date(iso)
  if (!iso || Number.isNaN(at.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(at)
}

export function PaymentsList(p: PaymentsListProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, opts?: Record<string, unknown>) => t(`paymentsMonth.${key}`, opts)
  const [limit, setLimit] = useState(p.pageSize ?? 50)
  const all = p.days.flatMap((d) => d.payments)

  if (all.length === 0) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        <p>{p.emptyText}</p>
        {p.onClear && (
          <button type="button" className="mt-3 font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline" onClick={p.onClear}>
            {k('empty.clear')}
          </button>
        )}
      </div>
    )
  }

  let budget = limit
  const days = p.days
    .map((d) => {
      const take = d.payments.slice(0, Math.max(0, budget))
      budget -= take.length
      return { ...d, shown: take }
    })
    .filter((d) => d.shown.length > 0)
  const shownIds = days.flatMap((d) => d.shown.map((x) => x.id))
  const allOn = shownIds.length > 0 && shownIds.every((id) => p.selected.has(id))
  const someOn = shownIds.some((id) => p.selected.has(id))
  const cols = p.compact ? 5 : 6

  const onKey = (e: KeyboardEvent<HTMLTableRowElement>, pay: Payment) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      p.onOpen(pay)
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <table className="w-full table-fixed">
        <colgroup>
          <col className="w-10" />
          <col className={p.compact ? 'w-[24%]' : 'w-[17%]'} />
          <col className={p.compact ? 'w-[32%]' : 'w-[26%]'} />
          {!p.compact && <col className="w-[22%]" />}
          <col className={p.compact ? 'w-[22%]' : 'w-[16%]'} />
          <col className={p.compact ? 'w-[18%]' : 'w-[15%]'} />
        </colgroup>
        <thead className="bg-[rgb(var(--background-primary))]">
          <tr>
            <th scope="col" className={cn(TH, 'pr-0')}>
              <Checkbox size="sm" checked={allOn} indeterminate={someOn && !allOn} onChange={() => p.onToggleAll(shownIds, !allOn)} aria-label={k('table.selectAll')} />
            </th>
            <th scope="col" className={TH}>{k('table.receipt')}</th>
            <th scope="col" className={TH}>{k('table.paidFor')}</th>
            {!p.compact && <th scope="col" className={TH}>{k('table.applied')}</th>}
            <th scope="col" className={cn(TH, 'text-right')}>{k('table.amount')}</th>
            <th scope="col" className={TH}>{k('table.status')}</th>
          </tr>
        </thead>
        {days.map((d) => {
          const ids = d.payments.map((x) => x.id)
          const dayOn = ids.every((id) => p.selected.has(id))
          const daySome = ids.some((id) => p.selected.has(id))
          const title = d.day === p.schoolToday ? k('table.today') : d.day === p.yesterday ? k('table.yesterday') : dayLabel(d.day, p.calendar, p.lang)
          return (
            <tbody key={d.day}>
              <tr className="border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary)/0.7)]">
                <td className={cn(TD, 'py-2 pr-0')}>
                  <Checkbox size="sm" checked={dayOn} indeterminate={daySome && !dayOn} onChange={() => p.onToggleAll(ids, !dayOn)} aria-label={k('table.selectDay', { day: title })} />
                </td>
                <th scope="rowgroup" colSpan={cols - 1} className="px-3 py-2 text-left text-sm font-normal">
                  <span className="flex flex-wrap items-baseline gap-x-2.5">
                    <b className="font-semibold text-[rgb(var(--text-primary))]">{title}</b>
                    {title !== dayLabel(d.day, p.calendar, p.lang) && <span className="text-[rgb(var(--text-secondary))]">{dayLabel(d.day, p.calendar, p.lang)}</span>}
                    <span className="ml-auto text-xs text-[rgb(var(--text-tertiary))]">
                      {k('table.daySum', { count: d.payments.length, kept: p.money(d.totals.kept), cash: p.money(d.totals.cash) })}
                    </span>
                  </span>
                </th>
              </tr>
              {d.shown.map((pay) => {
                const method = paymentMethod(pay.gateway)
                const refunded = completedRefunds(pay)
                const twin = p.twinReceipt(pay)
                const status = k(`status.${pay.status}`)
                return (
                  <tr
                    key={pay.id}
                    data-row-id={pay.id}
                    tabIndex={0}
                    aria-label={k('table.rowAria', { receipt: pay.receiptNumber ?? k('table.noReceipt'), who: p.who(pay), amount: p.money(pay.amount), method: k(`methods.${method}`) })}
                    aria-selected={p.selectedId === pay.id || undefined}
                    onClick={() => p.onOpen(pay)}
                    onKeyDown={(e) => onKey(e, pay)}
                    className={cn(
                      'cursor-pointer border-t border-[rgb(var(--border-secondary))] text-sm hover:bg-[rgb(var(--background-primary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]',
                      p.selected.has(pay.id) && 'bg-[rgb(var(--crayon-teal-soft)/0.3)]',
                      p.selectedId === pay.id && 'bg-[rgb(var(--crayon-teal-soft)/0.45)] shadow-[inset_3px_0_0_rgb(var(--crayon-teal))]',
                      isVoided(pay) && 'opacity-70',
                    )}
                  >
                    <td className={cn(TD, 'pr-0')} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <Checkbox size="sm" checked={p.selected.has(pay.id)} onChange={() => p.onToggle(pay.id)} aria-label={k('table.selectRow', { receipt: pay.receiptNumber ?? '' })} />
                    </td>
                    <td className={TD}>
                      <span className="block truncate font-mono text-xs font-semibold text-[rgb(var(--text-primary))]">{pay.receiptNumber ?? '—'}</span>
                      <span className="block text-xs text-[rgb(var(--text-secondary))]">{timeOf(paymentMoment(pay), p.timeZone)}</span>
                    </td>
                    <td className={TD}>
                      <span className="block truncate font-semibold text-[rgb(var(--text-primary))]">{p.who(pay)}</span>
                    </td>
                    {!p.compact && (
                      <td className={TD}>
                        <span className="block truncate text-[rgb(var(--text-primary))]">{p.applied(pay)}</span>
                      </td>
                    )}
                    <td className={cn(TD, 'text-right')}>
                      <span className="block whitespace-nowrap font-bold tabular-nums text-[rgb(var(--text-primary))]">{p.money(pay.amount)}</span>
                      <span className={cn('mt-1 inline-flex h-5 items-center rounded-full px-2 text-xs font-semibold', METHOD_CHIP[method])}>{k(`methods.${method}`)}</span>
                      {refunded > 0 && <span className="block text-xs text-[rgb(var(--crayon-blue-ink))]">{k('table.refunded', { amount: p.money(refunded) })}</span>}
                    </td>
                    <td className={TD}>
                      <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', STATUS_TONE[pay.status] ?? STATUS_TONE.cancelled)}>{status}</span>
                      {twin && <span className="block text-xs font-semibold text-[rgb(var(--state-warning-fg))]">{k('table.twice', { receipt: twin })}</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          )
        })}
      </table>
      <div className="flex items-center justify-between gap-3 border-t border-[rgb(var(--border-secondary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">
        <span>{k('footer.shown', { shown: shownIds.length, total: p.total })}</span>
        {p.total > limit && (
          <button
            type="button"
            className="inline-flex h-8 items-center rounded-full border border-[rgb(var(--border-primary)/0.45)] px-3.5 font-semibold text-[rgb(var(--text-primary))]"
            onClick={() => setLimit((n) => n + (p.pageSize ?? 50))}
          >
            {k('footer.more', { count: Math.min(p.pageSize ?? 50, p.total - limit) })}
          </button>
        )}
      </div>
    </div>
  )
}
