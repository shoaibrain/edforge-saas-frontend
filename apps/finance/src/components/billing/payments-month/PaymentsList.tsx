/**
 * Payments as the list board draws them (S8-01): the columns are the Payments
 * ListSpec's (`payments-list-spec`), paged at 25. With 25 rows or more the
 * rows sit under the day the money came in, newest first, each day with its
 * sum; a shorter list drops the day rows. Rows, days and the page tick.
 */
import type { KeyboardEvent } from 'react'
import { ArrowDown } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Pager, cn, type FieldSpec } from '@edforge/ui'
import { Checkbox } from '@edforge/ui/forms'
import type { Payment } from '@edforge/types'
import { dayLabel, isVoided, pageOf, PAGE_SIZES, paymentMethodLabel, type CalendarKind, type DayGroup } from '../../../lib/finance'
import { PAYMENT_SORT_COLUMN } from './payments-list-spec'

/** Fewer rows than this and the day rows are dropped (the board's list grammar). */
const GROUP_FROM = 25

export interface PaymentsListProps {
  days: readonly DayGroup<Payment>[]
  /** The ListSpec's columns for this width and Quick look. */
  fields: readonly FieldSpec<Payment>[]
  sort: 'newest' | 'largest'
  schoolToday: string
  yesterday: string
  calendar: CalendarKind
  lang: 'en' | 'ne'
  money: (amount: number) => string
  who: (p: Payment) => string
  onOpen: (p: Payment) => void
  selectedId?: string
  selected: ReadonlySet<string>
  onToggle: (id: string) => void
  onToggleAll: (ids: string[], on: boolean) => void
  emptyText: string
  onClear?: () => void
  page?: number
  size: number
  onPage: (page: number) => void
  onSize: (size: number) => void
}

const TH = 'px-3 py-2.5 text-left text-xs font-semibold text-[rgb(var(--text-secondary))]'
const TD = 'px-3 py-3 align-middle'
/** Column widths, by field id; Quick look narrows the table to its key columns. */
const WIDTH: Record<string, [wide: string, narrow: string]> = {
  receipt: ['w-[17%]', 'w-[24%]'],
  paidFor: ['w-[26%]', 'w-[32%]'],
  applied: ['w-[22%]', 'w-[22%]'],
  amount: ['w-[16%]', 'w-[22%]'],
  status: ['w-[15%]', 'w-[18%]'],
}

export function PaymentsList(p: PaymentsListProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, opts?: Record<string, unknown>) => t(`paymentsMonth.${key}`, opts)
  const all = p.days.flatMap((d) => d.payments)
  const slice = pageOf(all, p.page, p.size)
  const narrow = !p.fields.some((f) => f.priority === 2)
  const grouped = all.length >= GROUP_FROM
  const sorted = PAYMENT_SORT_COLUMN[p.sort]

  if (all.length === 0) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        <p>{p.emptyText}</p>
        {p.onClear && (
          <button type="button" className="mt-3 font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={p.onClear}>
            {k('empty.clear')}
          </button>
        )}
      </div>
    )
  }

  // A day that runs across two pages keeps its header (with the whole day's sum) on both.
  const onPage = new Set(slice.rows.map((x) => x.id))
  const days = p.days.map((d) => ({ ...d, shown: d.payments.filter((x) => onPage.has(x.id)) })).filter((d) => d.shown.length > 0)
  const shownIds = days.flatMap((d) => d.shown.map((x) => x.id))
  const allOn = shownIds.length > 0 && shownIds.every((id) => p.selected.has(id))
  const someOn = shownIds.some((id) => p.selected.has(id))
  const cols = p.fields.length + 1

  const onKey = (e: KeyboardEvent<HTMLTableRowElement>, pay: Payment) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      p.onOpen(pay)
    }
  }

  return (
    <div className="@container overflow-x-auto rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <table className="w-full table-fixed @max-[36rem]:table-auto @max-[36rem]:min-w-max">
        <colgroup>
          <col className="w-10" />
          {p.fields.map((f) => (
            <col key={f.id} className={cn(WIDTH[f.id]?.[narrow ? 1 : 0], '@max-[36rem]:w-auto!')} />
          ))}
        </colgroup>
        <thead className="bg-[rgb(var(--background-primary))]">
          <tr>
            <th scope="col" className={cn(TH, 'pr-0')}>
              <Checkbox size="sm" checked={allOn} indeterminate={someOn && !allOn} onChange={() => p.onToggleAll(shownIds, !allOn)} aria-label={k('table.selectAll')} />
            </th>
            {p.fields.map((f) => (
              <th key={f.id} scope="col" aria-sort={f.id === sorted ? 'descending' : undefined} className={cn(TH, f.column?.align === 'end' && 'text-right')}>
                {f.label}
                {f.id === sorted && <ArrowDown className="ml-1 inline h-3 w-3 align-[-1px]" aria-hidden="true" />}
              </th>
            ))}
          </tr>
        </thead>
        {days.map((d) => {
          const ids = d.shown.map((x) => x.id)
          const dayOn = ids.every((id) => p.selected.has(id))
          const daySome = ids.some((id) => p.selected.has(id))
          const title = d.day === p.schoolToday ? k('table.today') : d.day === p.yesterday ? k('table.yesterday') : dayLabel(d.day, p.calendar, p.lang)
          return (
            <tbody key={d.day}>
              {grouped && (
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
              )}
              {d.shown.map((pay) => {
                const method = paymentMethodLabel(t, pay.gateway)
                return (
                  <tr
                    key={pay.id}
                    data-row-id={pay.id}
                    tabIndex={0}
                    aria-label={k('table.rowAria', { receipt: pay.receiptNumber ?? k('table.noReceipt'), who: p.who(pay), amount: p.money(pay.amount), method: method })}
                    aria-selected={p.selectedId === pay.id || undefined}
                    onClick={() => p.onOpen(pay)}
                    onKeyDown={(e) => onKey(e, pay)}
                    className={cn(
                      'cursor-pointer border-t border-[rgb(var(--border-secondary))] text-sm hover:bg-[rgb(var(--background-primary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]',
                      p.selected.has(pay.id) && 'bg-[rgb(var(--tint-soft)/0.3)]',
                      p.selectedId === pay.id && 'bg-[rgb(var(--tint-soft)/0.45)] shadow-[inset_3px_0_0_rgb(var(--tint))]',
                      isVoided(pay) && 'opacity-70',
                    )}
                  >
                    <td className={cn(TD, 'pr-0')} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <Checkbox size="sm" checked={p.selected.has(pay.id)} onChange={() => p.onToggle(pay.id)} aria-label={k('table.selectRow', { receipt: pay.receiptNumber ?? '' })} />
                    </td>
                    {p.fields.map((f) => (
                      <td key={f.id} className={cn(TD, f.column?.align === 'end' && 'text-right')}>
                        {f.value(pay)}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          )
        })}
      </table>
      <Pager
        className="border-t border-[rgb(var(--border-secondary))] px-4 py-3"
        page={slice.page}
        pages={slice.pages}
        from={slice.from}
        to={slice.to}
        total={slice.total}
        size={p.size}
        sizes={PAGE_SIZES}
        onPage={p.onPage}
        onSize={p.onSize}
        labels={{
          range: (from, to, total) => k('footer.range', { from, to, total }),
          rowsPerPage: k('footer.rowsPerPage'),
          previous: k('footer.previous'),
          next: k('footer.next'),
          page: (n) => k('footer.page', { page: n }),
          nav: k('footer.nav'),
        }}
      />
    </div>
  )
}
