/**
 * The Student accounts list, declared once (S8-05, W3-C2): its fields, the
 * row's id and its link. Tablet and desktop read the fields with a `column`
 * as the table's columns (Child, Owed with the previous dues inside it, How
 * late, Last payment); the phone reads the card slots (the child, grade and open
 * invoices, the balance with what of it is overdue). Both take their words
 * from the same formatters.
 *
 * Late (R4B-5) ranks the late accounts on the server: its rows add how many
 * days late and Who to call (the payer contact, with a call link).
 *
 * Last payment is priority 2: Quick look beside the table drops it. Nothing here
 * fetches; the page owns its reads (the account list's server pages).
 */
import type { ReactNode } from 'react'
import { Avatar, RowLink, cn, searchHref, type FieldSpec, type ListSpec } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useChildReach } from '@edforge/finance-services'
import { dayLabel, type CalendarKind } from '../../../lib/finance'
import { useAppStore } from '../../../stores/app.store'
import { namedStudentStatus, type AccountRow } from './accounts-view'
import { FollowUpActions, FollowUpCell } from '../follow-up/FollowUpCell'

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
  /** The Late ranking: adds days late and Who to call. */
  ranked?: boolean
  /** Follow up first (edforge#1875): the server sent a `followUp`, so rows add priority, reasons and the Remind and Promise actions. */
  followUp?: { onRemind: (row: AccountRow) => void; onPromise: (row: AccountRow) => void }
}

/** Who to call about a row: the payer's name and relationship, with a call link; "No one to call" when null; nothing when not read. */
export function ContactCell({ row, t }: { row: Pick<AccountRow, 'contact' | 'account'>; t: Translate }) {
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsList.contact.${key}`, o)
  const c = row.contact
  if (c === undefined) return <span className="text-[rgb(var(--text-tertiary))]">—</span>
  if (c === null) return <span className="text-[rgb(var(--text-secondary))]">{k('none')}</span>
  return <Contact contact={c} studentId={row.account.studentId} k={k} />
}

function Contact({ contact: c, studentId, k }: { contact: NonNullable<AccountRow['contact']>; studentId: string; k: (key: string, o?: Record<string, unknown>) => string }) {
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const may = useChildReach(schoolId, studentId)(c)
  const tel = may === 'allowed' ? c.phone?.replace(/[^\d+]/g, '') : undefined
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate font-medium text-[rgb(var(--text-primary))]">{c.relationship ? k('named', { name: c.name, relationship: c.relationship }) : c.name}</span>
      {c.phone && tel ? (
        <a href={`tel:${tel}`} className="w-fit text-xs font-semibold tabular-nums text-[rgb(var(--state-success-fg))] hover:underline" aria-label={k('call', { name: c.name, phone: c.phone })}>
          {c.phone}
        </a>
      ) : may === 'restricted' ? (
        <span className="text-xs text-[rgb(var(--text-secondary))]">{k('restricted')}</span>
      ) : may === 'unchecked' ? (
        <span className="text-xs text-[rgb(var(--text-secondary))]">{k('askOffice')}</span>
      ) : may === 'allowed' ? (
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('noPhone')}</span>
      ) : null}
    </span>
  )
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
          <Avatar decorative name={r.name || '?'} src={personPicture('student', r.account.studentId)} size="md" />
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
          <span className="flex flex-col">
            <span className="font-semibold text-[rgb(var(--state-danger-fg))]">{k('phone.overdueAmount', { amount: c.money(r.late) })}</span>
            {c.ranked && r.daysLate !== null && <span className="text-[rgb(var(--text-secondary))]">{k('table.daysLate', { count: r.daysLate })}</span>}
          </span>
        ) : r.late === 0 && r.owed - r.previous > 0 ? (
          <span className="text-[rgb(var(--text-secondary))]">{k('table.notDue')}</span>
        ) : (
          <span className="text-[rgb(var(--text-tertiary))]">—</span>
        ),
      card: 'none',
      column: { className: 'text-xs' },
      priority: 1,
    },
    ...(c.ranked
      ? [
          {
            id: 'contact',
            label: k('contact.label'),
            text: (r: AccountRow) => (r.contact ? [r.contact.name, r.contact.phone].filter(Boolean).join(' ') : ''),
            value: (r: AccountRow) => <ContactCell row={r} t={c.t} />,
            card: 'none',
            column: { className: 'text-sm' },
            priority: 1,
          } satisfies FieldSpec<AccountRow>,
        ]
      : []),
    ...(c.followUp
      ? [
          {
            id: 'followUp',
            label: c.t('followUp.title'),
            text: (r: AccountRow) => r.account.followUp?.priority ?? '',
            value: (r: AccountRow) => <FollowUpCell account={r.account} t={c.t} dayLabel={(iso) => dayLabel(iso, c.calendar, c.lang)} />,
            card: 'none',
            column: { className: 'text-sm' },
            priority: 1,
          } satisfies FieldSpec<AccountRow>,
          {
            id: 'followUpActions',
            label: '',
            value: (r: AccountRow) => (
              <FollowUpActions name={r.name} t={c.t} onRemind={() => c.followUp!.onRemind(r)} onPromise={() => c.followUp!.onPromise(r)} />
            ),
            card: 'none',
            column: { align: 'end' },
            priority: 1,
          } satisfies FieldSpec<AccountRow>,
        ]
      : []),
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
