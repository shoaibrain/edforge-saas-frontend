/**
 * The Invoices list, declared once (S8-04, W3-C1): its fields, the row's id
 * and its link. Tablet and desktop read the fields with a `column` as the
 * table's columns (Invoice and period, Student and grade, Paid, Still owed,
 * Due, Status); the phone reads the card slots (the student, the invoice
 * line, the balance with how late it is). Both take their words from the
 * same formatters.
 *
 * Paid is priority 3: a tablet drops it (S7-03) and so does Quick look,
 * which shows it in the panel. Nothing here fetches; the page owns its reads
 * (the list API's pages) and its URL.
 */
import type { ReactNode } from 'react'
import { Avatar, RowLink, cn, searchHref, type FieldSpec, type ListSpec } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import type { Invoice } from '@edforge/types'
import { adShort, dayLabel, daysPastDue, isLate, type CalendarKind } from '../../../lib/finance'
import { gradeOf, type InvoiceSignals } from './invoice-view'
import { statusPillClass } from '../../shared/finance-status'
import { lateText } from '../../shared/late-tone'

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface InvoicesSpecContext {
  /** The `payments` namespace. */
  t: Translate
  money: (amount: number) => string
  calendar: CalendarKind
  lang: 'en' | 'ne'
  schoolToday: string
  gradeLabel: (code: string | undefined) => string
  signals: InvoiceSignals
  /** A row's link opens Quick look (`?sel=`) on tablet and desktop. */
  onOpen: (invoice: Invoice) => void
  /** The phone's line under the name and its balance. */
  phoneLine: (invoice: Invoice) => ReactNode
  phoneBalance: (invoice: Invoice) => ReactNode
  empty: string
}

export function invoicesListSpec(c: InvoicesSpecContext): ListSpec<Invoice> {
  const k = (key: string, o?: Record<string, unknown>) => c.t(`invoicesMonth.${key}`, o)
  const bs = c.calendar === 'bs'
  const fields: FieldSpec<Invoice>[] = [
    {
      id: 'invoice',
      label: k('table.invoice'),
      text: (inv) => inv.invoiceNumber,
      value: (inv) => {
        const status = k(`status.${inv.status}`)
        return (
          <>
            <RowLink
              href={searchHref({ sel: inv.id })}
              onOpen={() => c.onOpen(inv)}
              data-row-id={inv.id}
              aria-label={
                inv.status === 'draft'
                  ? k('table.rowAriaDraft', { number: inv.invoiceNumber, student: inv.studentName, total: c.money(inv.grandTotal), status })
                  : k('table.rowAria', { number: inv.invoiceNumber, student: inv.studentName, owed: c.money(inv.amountDue), status })
              }
              className="block font-mono text-xs font-semibold text-[rgb(var(--text-primary))]"
            >
              {inv.invoiceNumber}
            </RowLink>
            <span className="block text-xs text-[rgb(var(--text-secondary))]">{inv.billingPeriod || inv.lineItems?.[0]?.description || '—'}</span>
          </>
        )
      },
      card: 'none',
      column: { sortKey: 'number' },
      priority: 1,
    },
    {
      id: 'student',
      label: k('table.student'),
      text: (inv) => inv.studentName,
      value: (inv) => {
        const notes = [c.signals.repeats.has(inv.id) ? k('table.sameFee') : '', c.signals.test.has(inv.id) ? k('table.test') : ''].filter(Boolean).join(' · ')
        return (
          <span className="flex items-center gap-2.5">
            <Avatar decorative name={inv.studentName} src={personPicture('student', inv.studentId)} size="sm" />
            <span className="min-w-0">
              <span className="block truncate font-semibold text-[rgb(var(--text-primary))]">{inv.studentName}</span>
              <span className="block text-xs text-[rgb(var(--text-secondary))]">
                {c.gradeLabel(gradeOf(inv))}
                {notes && <span className="ml-1.5 font-semibold text-[rgb(var(--state-warning-fg))]">{notes}</span>}
              </span>
            </span>
          </span>
        )
      },
      card: 'none',
      column: {},
      priority: 1,
    },
    {
      id: 'name',
      label: k('table.student'),
      value: (inv) => inv.studentName,
      card: 'title',
      priority: 1,
    },
    {
      id: 'line',
      label: k('table.invoice'),
      value: c.phoneLine,
      card: 'meta',
      priority: 1,
    },
    {
      id: 'paid',
      label: k('table.paid'),
      value: (inv) => {
        if (inv.status === 'draft') return <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('table.notIssued')}</span>
        const pct = inv.grandTotal > 0 ? Math.min(100, Math.round((inv.amountPaid / inv.grandTotal) * 100)) : 0
        return (
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="flex h-1.5 w-24 overflow-hidden rounded-full bg-[rgb(var(--state-warning-bg))]">
              <span className="block h-full bg-[rgb(var(--tint))]" style={{ width: `${pct}%` }} />
            </span>
            <span className="whitespace-nowrap text-xs tabular-nums text-[rgb(var(--text-secondary))]">{k('table.paidOf', { paid: c.money(inv.amountPaid), total: c.money(inv.grandTotal) })}</span>
          </span>
        )
      },
      card: 'none',
      column: {},
      priority: 3,
    },
    {
      id: 'owed',
      label: k('table.owed'),
      text: (inv) => String(inv.amountDue),
      value: (inv) =>
        inv.status === 'draft' ? (
          <>
            <span className="block font-semibold text-[rgb(var(--text-secondary))]">{c.money(inv.grandTotal)}</span>
            <span className="block text-xs font-normal text-[rgb(var(--text-tertiary))]">{k('table.notIssued')}</span>
          </>
        ) : inv.amountDue > 0 ? (
          c.money(inv.amountDue)
        ) : (
          '—'
        ),
      card: 'none',
      column: { align: 'end', sortKey: 'owed', sortValue: (inv) => inv.amountDue, className: 'whitespace-nowrap font-bold tabular-nums text-[rgb(var(--text-primary))]' },
      priority: 1,
    },
    {
      id: 'balance',
      label: k('table.owed'),
      value: c.phoneBalance,
      card: 'trailing',
      priority: 1,
    },
    {
      id: 'due',
      label: k('table.due'),
      text: (inv) => inv.dueDate,
      value: (inv) => {
        const draft = inv.status === 'draft'
        const days = daysPastDue(inv.dueDate, c.schoolToday)
        const status = isLate(inv, c.schoolToday) ? (
          <span className={cn('block text-xs font-bold', lateText(days))}>{k('table.daysLate', { count: days })}</span>
        ) : !draft && inv.amountDue > 0 && days <= 0 ? (
          <span className="block text-xs font-semibold text-[rgb(var(--area-finance-ink))]">{days === 0 ? k('table.dueToday') : k('table.inDays', { count: -days })}</span>
        ) : null
        const ad = bs ? adShort(inv.dueDate, c.lang) : null
        // Two lines at most, so the first row fits a 1280×800 screen: the AD date gives its line to the status.
        return (
          <>
            <span className="block whitespace-nowrap text-[rgb(var(--text-primary))]" title={ad ?? undefined}>{dayLabel(inv.dueDate, c.calendar, c.lang)}</span>
            {ad && <span className={status ? 'sr-only' : 'block text-xs text-[rgb(var(--text-tertiary))]'}>{ad}</span>}
            {status}
          </>
        )
      },
      card: 'none',
      column: { sortKey: 'due', sortValue: (inv) => inv.dueDate },
      priority: 1,
    },
    {
      id: 'status',
      label: k('table.status'),
      text: (inv) => k(`status.${inv.status}`),
      value: (inv) => <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', statusPillClass(inv.status))}>{k(`status.${inv.status}`)}</span>,
      card: 'none',
      column: {},
      priority: 1,
    },
  ]
  return {
    id: 'finance.invoices',
    fields,
    rowId: (inv) => inv.id,
    rowHref: (inv) => `/finance/invoices/${inv.id}`,
    search: { server: true, minChars: 2 },
    quickLook: { width: 400 },
    empty: { title: c.empty },
  }
}

/** The table's columns: the card-only fields never become columns; Quick look keeps priority 1. */
export function invoiceColumns(spec: ListSpec<Invoice>, quickLook: boolean): FieldSpec<Invoice>[] {
  return spec.fields.filter((f) => f.column && (quickLook ? f.priority === 1 : true))
}

/** The sort keys the list offers (`InvoicesSearch.sort`): the column each orders and which way. "Most days late" is the oldest due date first. */
export const INVOICE_SORT_COLUMN: Record<'late' | 'due' | 'owed' | 'number', { id: string; dir: 'ascending' | 'descending' }> = {
  late: { id: 'due', dir: 'ascending' },
  due: { id: 'due', dir: 'ascending' },
  owed: { id: 'owed', dir: 'descending' },
  number: { id: 'invoice', dir: 'ascending' },
}
