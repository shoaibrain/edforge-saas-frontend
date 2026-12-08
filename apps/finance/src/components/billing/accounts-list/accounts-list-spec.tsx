/**
 * The Student accounts list, declared once (S8-05, W3-C2): its fields, the
 * row's id and its link. Tablet and desktop read the fields with a `column`
 * as the table's columns (Child, Owed with the previous dues inside it, How
 * late, Last payment); the phone reads the card slots (the child, grade and open
 * invoices, the balance with what of it is overdue). Both take their words
 * from the same formatters.
 *
 * Last payment is priority 2: Quick look beside the table drops it. Nothing here
 * fetches; the page owns its reads (the account list's server pages).
 */
import type { ReactNode } from 'react'
import { Avatar, RowLink, cn, searchHref, type FieldSpec, type ListSpec } from '@edforge/ui'
import { dayLabel, type CalendarKind } from '../../../lib/finance'
import { namedStudentStatus, type AccountRow } from './accounts-view'

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface AccountsSpecContext {
  /** The `payments` namespace. */
  t: Translate
  money: (n: number) => string
  calendar: CalendarKind
  lang: 'en' | 'ne'
  gradeLabel: (g: string) => string
  /** A row's link opens Quick look (`?sel=`) on tablet and desktop. */
  onOpen: (row: AccountRow) => void
  /** The phone's line under the name and its balance. */
  phoneLine: (row: AccountRow) => ReactNode
  phoneBalance: (row: AccountRow) => ReactNode
  empty: string
}

export function accountsListSpec(c: AccountsSpecContext): ListSpec<AccountRow> {
  const k = (key: string, o?: Record<string, unknown>) => c.t(`accountsList.${key}`, o)
  const fields: FieldSpec<AccountRow>[] = [
    {
      id: 'child',
      label: k('table.child'),
      text: (r) => r.name,
      value: (r) => (
        <span className="flex items-center gap-3">
          <Avatar decorative name={r.name || '?'} size="md" />
          <span className="min-w-0">
            <RowLink href={searchHref({ sel: r.account.studentId })} onOpen={() => c.onOpen(r)} data-row-id={r.account.studentId} className="block truncate font-bold text-[rgb(var(--text-primary))]">
              {r.name || k('table.unnamed')}
            </RowLink>
            {(r.grade || namedStudentStatus(r.account)) && (
              <span className="text-xs text-[rgb(var(--text-tertiary))]">{[r.grade ? c.gradeLabel(r.grade) : null, statusLabel(c.t, r)].filter(Boolean).join(' · ')}</span>
            )}
          </span>
        </span>
      ),
      card: 'none',
      column: {},
      priority: 1,
    },
    { id: 'name', label: k('table.child'), value: (r) => r.name || k('table.unnamed'), card: 'title', priority: 1 },
    { id: 'line', label: k('table.child'), value: c.phoneLine, card: 'meta', priority: 1 },
    {
      id: 'owed',
      label: k('table.owed'),
      text: (r) => String(r.owed),
      value: (r) => (
        <>
          <b className={cn('whitespace-nowrap tabular-nums', r.owed > 0 ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-tertiary))]')}>{c.money(r.owed)}</b>
          {r.previous > 0 && <span className="block whitespace-nowrap text-xs text-[rgb(var(--text-secondary))]">{k('table.inclPrevious', { amount: c.money(r.previous) })}</span>}
        </>
      ),
      card: 'none',
      // The list's own order: most owed first.
      column: { align: 'end', sortKey: 'owed', sortValue: (r) => r.owed },
      priority: 1,
    },
    { id: 'balance', label: k('table.owed'), value: c.phoneBalance, card: 'trailing', priority: 1 },
    {
      id: 'late',
      label: k('table.late'),
      value: (r) =>
        r.late !== null && r.late > 0 ? (
          <span className="font-semibold text-[rgb(var(--state-danger-fg))]">{k('phone.overdueAmount', { amount: c.money(r.late) })}</span>
        ) : r.late === 0 && r.owed - r.previous > 0 ? (
          <span className="text-[rgb(var(--text-secondary))]">{k('table.notDue')}</span>
        ) : (
          <span className="text-[rgb(var(--text-tertiary))]">—</span>
        ),
      card: 'none',
      column: { className: 'text-xs' },
      priority: 1,
    },
    {
      id: 'last',
      label: k('table.last'),
      text: (r) => r.account.lastPaymentDate ?? '',
      value: (r) => (r.account.lastPaymentDate ? dayLabel(r.account.lastPaymentDate, c.calendar, c.lang) : <span className="text-[rgb(var(--text-tertiary))]">{k('table.never')}</span>),
      card: 'none',
      column: {},
      priority: 2,
    },
  ]
  return {
    id: 'finance.accounts',
    fields,
    rowId: (r) => r.account.studentId,
    rowHref: (r) => `/finance/accounts/${r.account.studentId}`,
    search: { server: true, minChars: 2 },
    quickLook: { width: 400 },
    empty: { title: c.empty },
  }
}

/** "Graduated", "Withdrawn", …: the student's roster status when it is not active; null otherwise. */
export function statusLabel(t: Translate, r: Pick<AccountRow, 'account'>): string | null {
  const s = namedStudentStatus(r.account)
  return s ? t(`accountsList.studentStatus.${s}`) : null
}

/** The table's columns: card-only fields never become columns; Quick look keeps priority 1. */
export function accountColumns(spec: ListSpec<AccountRow>, quickLook: boolean): FieldSpec<AccountRow>[] {
  return spec.fields.filter((f) => f.column && (quickLook ? f.priority === 1 : true))
}
