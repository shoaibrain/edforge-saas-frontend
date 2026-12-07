/**
 * The invoice list: invoice and period, student and grade, a paid meter, what
 * is still owed, the due date (BS first for BS schools) with days late, and
 * the status in words. Each row is a link to this page with `?sel=` (S6-05,
 * L-5): a click or Enter opens the quick look, and a new tab or a copied link
 * lands on it. "By student" groups rows
 * under each student with what they owe. The rows are the server pages
 * loaded so far: while more are left, a student's sum says it covers the
 * loaded invoices only (S4-08, L-19), and the footer loads the next page.
 */
import { Fragment, type ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, RowLink, ROW_LINK_CONTROL, ROW_LINK_ROW, TABLET_HIDDEN, cn, searchHref } from '@edforge/ui'
import { Checkbox } from '@edforge/ui/forms'
import type { Invoice } from '@edforge/types'
import { adShort, dayLabel, daysPastDue, isLate, type CalendarKind } from '../../../lib/finance'
import { gradeOf, groupByStudent, type InvoiceSignals } from './invoice-view'
import { statusPillClass } from '../../shared/finance-status'
import { lateText } from '../../shared/late-tone'

export interface InvoicesListProps {
  rows: readonly Invoice[]
  grouped: boolean
  signals: InvoiceSignals
  schoolToday: string
  calendar: CalendarKind
  lang: 'en' | 'ne'
  gradeLabel: (code: string | undefined) => string
  money: (amount: number) => string
  onOpen: (invoice: Invoice) => void
  selectedId?: string
  emptyText: string
  onClear?: () => void
  /** Invoices loaded when more server pages are left; absent when every invoice is loaded. */
  loaded?: number
  /** Under the rows: how many are loaded, and Load more. */
  footer?: ReactNode
  selected: ReadonlySet<string>
  onToggle: (id: string) => void
  onToggleAll: (ids: string[], on: boolean) => void
  /** A quick look is open beside the list: drop the Paid column, which the panel shows. */
  compact?: boolean
}

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'

export function InvoicesList({ rows, grouped, signals, schoolToday, calendar, lang, gradeLabel, money, onOpen, selectedId, emptyText, onClear, loaded, footer, selected, onToggle, onToggleAll, compact = false }: InvoicesListProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, opts?: Record<string, unknown>) => t(`invoicesMonth.${key}`, opts)
  const shown = rows
  const bs = calendar === 'bs'

  const row = (inv: Invoice) => {
    const draft = inv.status === 'draft'
    const late = isLate(inv, schoolToday)
    const days = daysPastDue(inv.dueDate, schoolToday)
    const pct = inv.grandTotal > 0 ? Math.min(100, Math.round((inv.amountPaid / inv.grandTotal) * 100)) : 0
    const status = k(`status.${inv.status}`)
    const notes = [signals.repeats.has(inv.id) ? k('table.sameFee') : '', signals.test.has(inv.id) ? k('table.test') : ''].filter(Boolean).join(' · ')
    return (
      <tr
        key={inv.id}
        aria-selected={selectedId === inv.id || undefined}
        className={cn(
          ROW_LINK_ROW,
          'cursor-pointer border-t border-[rgb(var(--border-secondary))] text-sm hover:bg-[rgb(var(--background-primary)/0.6)]',
          selected.has(inv.id) && 'bg-[rgb(var(--crayon-teal-soft)/0.3)]',
          selectedId === inv.id && 'bg-[rgb(var(--crayon-teal-soft)/0.45)] shadow-[inset_3px_0_0_rgb(var(--crayon-teal))]',
        )}
      >
        <td className={cn(TD, ROW_LINK_CONTROL, 'pr-0')}>
          <Checkbox size="sm" checked={selected.has(inv.id)} onChange={() => onToggle(inv.id)} aria-label={k('selection.selectRow', { number: inv.invoiceNumber })} />
        </td>
        <td className={TD}>
          <RowLink
            href={searchHref({ sel: inv.id })}
            onOpen={() => onOpen(inv)}
            data-row-id={inv.id}
            aria-label={draft ? k('table.rowAriaDraft', { number: inv.invoiceNumber, student: inv.studentName, total: money(inv.grandTotal), status }) : k('table.rowAria', { number: inv.invoiceNumber, student: inv.studentName, owed: money(inv.amountDue), status })}
            className="block font-mono text-xs font-semibold text-[rgb(var(--text-primary))]"
          >
            {inv.invoiceNumber}
          </RowLink>
          <span className="block text-xs text-[rgb(var(--text-secondary))]">{inv.billingPeriod || inv.lineItems?.[0]?.description || '—'}</span>
        </td>
        <td className={TD}>
          <span className="flex items-center gap-2.5">
            <Avatar name={inv.studentName} size="sm" />
            <span className="min-w-0">
              <span className="block truncate font-semibold text-[rgb(var(--text-primary))]">{inv.studentName}</span>
              <span className="block text-xs text-[rgb(var(--text-secondary))]">
                {gradeLabel(gradeOf(inv))}
                {notes && <span className="ml-1.5 font-semibold text-[rgb(var(--state-warning-fg))]">{notes}</span>}
              </span>
            </span>
          </span>
        </td>
        {!compact && (
        <td className={cn(TD, TABLET_HIDDEN)}>
            {draft ? (
              <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('table.notIssued')}</span>
            ) : (
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className="flex h-1.5 w-24 overflow-hidden rounded-full bg-[rgb(var(--crayon-gold-soft))]">
                  <span className="block h-full bg-[rgb(var(--crayon-teal))]" style={{ width: `${pct}%` }} />
                </span>
                <span className="whitespace-nowrap text-xs tabular-nums text-[rgb(var(--text-secondary))]">{k('table.paidOf', { paid: money(inv.amountPaid), total: money(inv.grandTotal) })}</span>
              </span>
            )}
          </td>
        )}
        <td className={cn(TD, 'whitespace-nowrap text-right font-bold tabular-nums text-[rgb(var(--text-primary))]')}>
          {draft ? (
            <>
              <span className="block font-semibold text-[rgb(var(--text-secondary))]">{money(inv.grandTotal)}</span>
              <span className="block text-xs font-normal text-[rgb(var(--text-tertiary))]">{k('table.notIssued')}</span>
            </>
          ) : inv.amountDue > 0 ? (
            money(inv.amountDue)
          ) : (
            '—'
          )}
        </td>
        <td className={TD}>
          <span className="block whitespace-nowrap text-[rgb(var(--text-primary))]">{dayLabel(inv.dueDate, calendar, lang)}</span>
          {bs && <span className="block text-xs text-[rgb(var(--text-tertiary))]">{adShort(inv.dueDate, lang)}</span>}
          {late ? (
            <span className={cn('block text-xs font-bold', lateText(days))}>{k('table.daysLate', { count: days })}</span>
          ) : !draft && inv.amountDue > 0 && days <= 0 ? (
            <span className="block text-xs font-semibold text-[rgb(var(--crayon-blue-ink))]">{days === 0 ? k('table.dueToday') : k('table.inDays', { count: -days })}</span>
          ) : null}
        </td>
        <td className={TD}>
          <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', statusPillClass(inv.status))}>{status}</span>
        </td>
      </tr>
    )
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        <p>{emptyText}</p>
        {onClear && (
          <button type="button" className="mt-3 font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline" onClick={onClear}>
            {k('empty.clear')}
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <table className="w-full table-fixed">
        <colgroup>
          <col className="w-10" />
          {/* A tablet drops Paid (S7-03) and takes the Quick look widths. */}
          <col className={compact ? 'w-[22%]' : 'w-[17%] md:max-lg:w-[22%]'} />
          <col className={compact ? 'w-[30%]' : 'w-[25%] md:max-lg:w-[30%]'} />
          {!compact && <col className={cn('w-[21%]', TABLET_HIDDEN)} />}
          <col className={compact ? 'w-[15%]' : 'w-[11%] md:max-lg:w-[15%]'} />
          <col className={compact ? 'w-[18%]' : 'w-[14%] md:max-lg:w-[18%]'} />
          <col className={compact ? 'w-[15%]' : 'w-[12%] md:max-lg:w-[15%]'} />
        </colgroup>
        <thead className="bg-[rgb(var(--background-primary))]">
          <tr>
            <th scope="col" className={cn(TH, 'pr-0')}>
              <Checkbox
                size="sm"
                checked={shown.length > 0 && shown.every((r) => selected.has(r.id))}
                indeterminate={shown.some((r) => selected.has(r.id)) && !shown.every((r) => selected.has(r.id))}
                onChange={() => onToggleAll(shown.map((r) => r.id), !shown.every((r) => selected.has(r.id)))}
                aria-label={k('selection.selectAll')}
              />
            </th>
            <th scope="col" className={TH}>{k('table.invoice')}</th>
            <th scope="col" className={TH}>{k('table.student')}</th>
            {!compact && <th scope="col" className={cn(TH, TABLET_HIDDEN)}>{k('table.paid')}</th>}
            <th scope="col" className={cn(TH, 'text-right')}>{k('table.owed')}</th>
            <th scope="col" className={TH}>{k('table.due')}</th>
            <th scope="col" className={TH}>{k('table.status')}</th>
          </tr>
        </thead>
        {grouped ? (
          groupByStudent(shown).map((g) => (
            <tbody key={g.studentId}>
              <tr className="border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary)/0.6)]">
                <th scope="rowgroup" colSpan={compact ? 6 : 7} className="px-3 py-2 text-left text-sm font-normal">
                  <b className="font-semibold text-[rgb(var(--text-primary))]">{g.studentName}</b>
                  {g.grade && <span className="ml-2 text-[rgb(var(--text-secondary))]">{gradeLabel(g.grade)}</span>}
                  <span className="ml-2 text-xs text-[rgb(var(--text-tertiary))]">{loaded !== undefined ? k('table.groupSumLoaded', { count: g.invoices.length, owed: money(g.owed), loaded }) : k('table.groupSum', { count: g.invoices.length, owed: money(g.owed) })}</span>
                </th>
              </tr>
              {g.invoices.map(row)}
            </tbody>
          ))
        ) : (
          <tbody>
            <Fragment>{shown.map(row)}</Fragment>
          </tbody>
        )}
      </table>
      {footer && <div className="border-t border-[rgb(var(--border-secondary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{footer}</div>}
    </div>
  )
}
