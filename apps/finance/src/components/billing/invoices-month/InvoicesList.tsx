/**
 * The invoice list: invoice and period, student and grade, a paid meter, what
 * is still owed, the due date (BS first for BS schools) with days late, and
 * the status in words. Rows open by click or Enter. "By student" groups rows
 * under each student with what they owe.
 */
import { Fragment, type KeyboardEvent } from 'react'
import { useTranslation } from '@edforge/i18n'
import { avatarUrl } from '@edforge/ui/avatar'
import { Avatar, Pager, cn } from '@edforge/ui'
import { Checkbox } from '@edforge/ui/forms'
import type { Invoice } from '@edforge/types'
import { adShort, dayLabel, daysPastDue, isLate, pageOf, PAGE_SIZES, type CalendarKind } from '../../../lib/finance'
import { gradeOf, groupByStudent, type InvoiceSignals } from './invoice-view'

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
  page?: number
  size: number
  onPage: (page: number) => void
  onSize: (size: number) => void
  selected: ReadonlySet<string>
  onToggle: (id: string) => void
  onToggleAll: (ids: string[], on: boolean) => void
  /** A quick look is open beside the list: drop the Paid column, which the panel shows. */
  compact?: boolean
}

const STATUS_TONE: Record<string, string> = {
  draft: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  issued: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  overdue: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  partially_paid: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  paid: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  written_off: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  cancelled: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))]',
}

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'

export function InvoicesList({ rows, grouped, signals, schoolToday, calendar, lang, gradeLabel, money, onOpen, selectedId, emptyText, onClear, page, size, onPage, onSize, selected, onToggle, onToggleAll, compact = false }: InvoicesListProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, opts?: Record<string, unknown>) => t(`invoicesMonth.${key}`, opts)
  const slice = pageOf(rows, page, size)
  const shown = slice.rows
  const bs = calendar === 'bs'

  const onKey = (e: KeyboardEvent<HTMLTableRowElement>, inv: Invoice) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onOpen(inv)
    }
  }

  const row = (inv: Invoice) => {
    const draft = inv.status === 'draft'
    const late = isLate(inv, schoolToday)
    const days = daysPastDue(inv.dueDate, schoolToday)
    const pct = inv.grandTotal > 0 ? Math.min(100, Math.round((inv.amountPaid / inv.grandTotal) * 100)) : 0
    const status = k(`status.${inv.status}`)
    const notes = [signals.sameFee.has(inv.id) ? k('table.sameFee') : '', signals.test.has(inv.id) ? k('table.test') : ''].filter(Boolean).join(' · ')
    return (
      <tr
        key={inv.id}
        data-row-id={inv.id}
        tabIndex={0}
        aria-label={draft ? k('table.rowAriaDraft', { number: inv.invoiceNumber, student: inv.studentName, total: money(inv.grandTotal), status }) : k('table.rowAria', { number: inv.invoiceNumber, student: inv.studentName, owed: money(inv.amountDue), status })}
        aria-selected={selectedId === inv.id || undefined}
        onClick={() => onOpen(inv)}
        onKeyDown={(e) => onKey(e, inv)}
        className={cn(
          'cursor-pointer border-t border-[rgb(var(--border-secondary))] text-sm hover:bg-[rgb(var(--background-primary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]',
          selected.has(inv.id) && 'bg-[rgb(var(--crayon-teal-soft)/0.3)]',
          selectedId === inv.id && 'bg-[rgb(var(--crayon-teal-soft)/0.45)] shadow-[inset_3px_0_0_rgb(var(--crayon-teal))]',
        )}
      >
        <td className={cn(TD, 'pr-0')} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <Checkbox size="sm" checked={selected.has(inv.id)} onChange={() => onToggle(inv.id)} aria-label={k('selection.selectRow', { number: inv.invoiceNumber })} />
        </td>
        <td className={TD}>
          <span className="block font-mono text-xs font-semibold text-[rgb(var(--text-primary))]">{inv.invoiceNumber}</span>
          <span className="block text-xs text-[rgb(var(--text-secondary))]">{inv.billingPeriod || inv.lineItems?.[0]?.description || '—'}</span>
        </td>
        <td className={TD}>
          <span className="flex items-center gap-2.5">
            <Avatar name={inv.studentName} src={avatarUrl('student', inv.studentId)} size="sm" />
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
        <td className={TD}>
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
            <span className="block text-xs font-bold text-[rgb(var(--state-danger-fg))]">{k('table.daysLate', { count: days })}</span>
          ) : !draft && inv.amountDue > 0 && days <= 0 ? (
            <span className="block text-xs font-semibold text-[rgb(var(--crayon-blue-ink))]">{days === 0 ? k('table.dueToday') : k('table.inDays', { count: -days })}</span>
          ) : null}
        </td>
        <td className={TD}>
          <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', STATUS_TONE[inv.status])}>{status}</span>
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
          <col className={compact ? 'w-[22%]' : 'w-[17%]'} />
          <col className={compact ? 'w-[30%]' : 'w-[25%]'} />
          {!compact && <col className="w-[21%]" />}
          <col className={compact ? 'w-[15%]' : 'w-[11%]'} />
          <col className={compact ? 'w-[18%]' : 'w-[14%]'} />
          <col className={compact ? 'w-[15%]' : 'w-[12%]'} />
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
            {!compact && <th scope="col" className={TH}>{k('table.paid')}</th>}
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
                  <span className="ml-2 text-xs text-[rgb(var(--text-tertiary))]">{k('table.groupSum', { count: g.invoices.length, owed: money(g.owed) })}</span>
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
      <Pager
        className="border-t border-[rgb(var(--border-secondary))] px-4 py-3"
        page={slice.page}
        pages={slice.pages}
        from={slice.from}
        to={slice.to}
        total={slice.total}
        size={size}
        sizes={PAGE_SIZES}
        onPage={onPage}
        onSize={onSize}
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
