/**
 * Invoices as table sheets (F-4a, DT-6): one per persona.
 *
 * Accountant (`finance.invoices.accountant`)
 * - Brings them here: the bills that still need money from a family.
 * - They decide: whose bill to take next, whom to remind.
 * - Next: Take on the row opens the counter with that bill ticked.
 * Opens on Late. Student leads, then Bill (steps out beside the quick look),
 * Left to pay and Late; the one row action is Take.
 *
 * Principal, admin, vice principal (`finance.invoices.leader`)
 * - Brings them here: the exceptions, bills long past their date.
 * - They decide: which families need a reminder or a word from them.
 * - Next: open the bill, remind the guardian.
 * Opens on 60+ days late. Student, Left to pay, Late, Last reminder.
 *
 * Lateness is a coloured word, never a chip on an ordinary row.
 */
import type { ReactNode } from 'react'
import { Avatar, Button, StatusWord, Who, type SheetBulkAction, type SheetChoice, type TableSheet } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import type { StudentAccount, Invoice, InvoiceFilterDto, InvoiceStatus } from '@edforge/types'
import type { InvoiceTotals } from '@edforge/finance-services'
import { daysPastDue, lateDays, lateWord } from '../../../lib/finance-words'
import { gradeOf } from '../invoices-month/invoice-view'

type T = (key: string, options?: Record<string, unknown>) => string

export type InvoicesPersona = 'accountant' | 'leader'

/** The preset values, kept under `status=` in the address (Today's draft link already sends `status=draft`). */
export const LATE_60 = 'late60'
export type InvoicePreset = typeof LATE_60 | 'overdue' | 'issued' | 'partially_paid' | 'draft' | 'cancelled'

/** Every status but drafts and voided bills: what "All" lists. */
const ALL_STATUSES: InvoiceStatus[] = ['issued', 'partially_paid', 'overdue', 'paid', 'written_off']

/** The preset a persona opens on. */
export const OPENING_PRESET: Record<InvoicesPersona, InvoicePreset> = { accountant: 'overdue', leader: LATE_60 }

/** Bills due on or before this day are 60 days late or more. */
export function sixtyDaysBefore(today: string): string {
  const d = new Date(`${today.slice(0, 10)}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 60)
  return d.toISOString().slice(0, 10)
}

/** What the list API filters by for a preset; `undefined` is All. */
export function presetFilter(preset: string | undefined, today: string): Pick<InvoiceFilterDto, 'status' | 'dueTo'> {
  switch (preset) {
    case LATE_60:
      return { status: 'overdue', dueTo: sixtyDaysBefore(today) }
    case 'overdue':
    case 'issued':
    case 'partially_paid':
    case 'draft':
    case 'cancelled':
      return { status: preset }
    default:
      return { status: ALL_STATUSES }
  }
}

/** The preset counts from the server's totals (they add up: All is the five statuses it lists). */
export function presetCounts(totals: InvoiceTotals | null, late60: number | null): Record<string, number> | undefined {
  if (!totals) return undefined
  const n = (s: InvoiceStatus) => totals.byStatus.find((r) => r.status === s)?.count ?? 0
  return {
    '': ALL_STATUSES.reduce((sum, s) => sum + n(s), 0),
    overdue: n('overdue'),
    issued: n('issued'),
    partially_paid: n('partially_paid'),
    draft: n('draft'),
    cancelled: n('cancelled'),
    ...(late60 !== null && { [LATE_60]: late60 }),
  }
}

/** The bill's days late, read from its date: an open bill past its date is late before the nightly status change. */
export function invoiceDaysLate(inv: Pick<Invoice, 'status' | 'dueDate' | 'amountDue'>, today: string): number {
  if (inv.status === 'draft' || inv.status === 'cancelled' || inv.status === 'paid' || inv.status === 'written_off' || inv.amountDue <= 0) return 0
  return daysPastDue(inv.dueDate, today)
}

/** The bill's own number as the review prints it ("0412"), and what it is for. */
export function billCode(inv: Pick<Invoice, 'invoiceNumber'>): string {
  return inv.invoiceNumber.split('-').pop() ?? inv.invoiceNumber
}

export function billFor(inv: Pick<Invoice, 'lineItems' | 'billingPeriod'>): string {
  const lines = (inv.lineItems ?? []).map((l) => l.description).filter(Boolean)
  return lines.length > 0 ? lines.join(', ') : (inv.billingPeriod ?? '')
}

/** The last reminder in words ("Messaged in the app, 10 Poush"), or the promise when one is pending. */
export function lastReminder(account: Pick<StudentAccount, 'lastNotice' | 'promise'> | undefined, day: (iso: string) => string, t: T): string {
  if (!account) return ''
  if (account.promise?.state === 'pending') return t('invoicesSheet.reminder.promise', { date: day(account.promise.promisedDate) })
  if (!account.lastNotice) return t('invoicesSheet.reminder.none')
  return t(`invoicesSheet.reminder.${account.lastNotice.channel}`, { date: day(account.lastNotice.sentAt) })
}

export interface RemindTarget {
  studentId: string
  studentName: string
  /** What the reminded bills leave to pay. */
  amount: number
  oldestDue: string
  account?: StudentAccount
}

/** One target per student, oldest bill first. */
export function remindTargets(rows: readonly Invoice[], accounts: ReadonlyMap<string, StudentAccount>): RemindTarget[] {
  const by = new Map<string, RemindTarget>()
  for (const inv of rows) {
    if (inv.status === 'draft' || inv.status === 'cancelled' || inv.amountDue <= 0) continue
    const cur = by.get(inv.studentId)
    if (cur) {
      cur.amount += inv.amountDue
      if (inv.dueDate < cur.oldestDue) cur.oldestDue = inv.dueDate
    } else {
      by.set(inv.studentId, { studentId: inv.studentId, studentName: inv.studentName, amount: inv.amountDue, oldestDue: inv.dueDate, account: accounts.get(inv.studentId) })
    }
  }
  return [...by.values()]
}

export interface InvoicesSheetContext {
  t: T
  persona: InvoicesPersona
  /** Bill students: the create right. Take needs it too. */
  canCreate: boolean
  today: string
  money: (amount: number) => string
  /** Whole numbers in the school's language. */
  num: (n: number) => string
  gradeLabel: (code: string | undefined) => string
  gradeChoices: readonly SheetChoice[]
  monthChoices: readonly SheetChoice[]
  /** The late accounts by student: the last reminder and the guardian. */
  accounts: ReadonlyMap<string, StudentAccount>
  day: (iso: string) => string
  bulk: readonly SheetBulkAction<Invoice>[]
  onTake: (inv: Invoice) => void
}

const face = (inv: Invoice, size: 'sm' | 'md' = 'sm') => (
  <Avatar name={inv.studentName} src={personPicture('student', inv.studentId)} size={size} className="flex-none" aria-hidden />
)

export function invoicesSheet(c: InvoicesSheetContext): TableSheet<Invoice> {
  const { t } = c
  const k = (key: string, o?: Record<string, unknown>) => t(`invoicesSheet.${key}`, o)
  const accountant = c.persona === 'accountant'
  const classOf = (inv: Invoice) => c.gradeLabel(gradeOf(inv))
  const late = (inv: Invoice): ReactNode => {
    const word = lateWord(invoiceDaysLate(inv, c.today), t)
    return <StatusWord form="word" tone={word.tone} label={word.chip ? lateDays(invoiceDaysLate(inv, c.today), t) : word.label} glyph={null} className={word.chip ? undefined : 'font-normal'} />
  }
  const left = (inv: Invoice) => <span className="tabular-nums">{c.num(inv.status === 'draft' ? inv.grandTotal : inv.amountDue)}</span>
  const lead = {
    id: 'student',
    label: k('col.student'),
    name: (inv: Invoice) => inv.studentName,
    cell: (inv: Invoice) => <Who face={face(inv)} name={inv.studentName} sub={classOf(inv)} />,
  }
  const leftCol = { id: 'left', label: k('col.left'), cell: left, align: 'end' as const, sortKey: 'owed', sortValue: (inv: Invoice) => inv.amountDue }
  const lateCol = { id: 'late', label: k('col.late'), cell: late, sortKey: 'late', sortValue: (inv: Invoice) => invoiceDaysLate(inv, c.today) }
  const presets: SheetChoice[] = accountant
    ? [
        { value: 'overdue', label: k('preset.overdue') },
        { value: 'issued', label: k('preset.issued') },
        { value: 'partially_paid', label: k('preset.partially_paid') },
      ]
    : [
        { value: LATE_60, label: k('preset.late60') },
        { value: 'overdue', label: k('preset.overdue') },
        { value: 'issued', label: k('preset.issued') },
      ]
  const quiet: SheetChoice[] = [...(c.canCreate ? [{ value: 'draft', label: k('preset.draft') }] : []), { value: 'cancelled', label: k('preset.cancelled') }]

  return {
    id: accountant ? 'finance.invoices.accountant' : 'finance.invoices.leader',
    job: accountant
      ? { brings: 'The bills that still need money from a family.', decides: 'Whose bill to take next, whom to remind.', next: 'Take on the row opens the counter with that bill ticked.' }
      : { brings: 'The exceptions: bills long past their date.', decides: 'Which families need a reminder or a word from them.', next: 'Open the bill, remind the guardian.' },
    label: k('label'),
    noun: k('noun'),
    rowId: (inv) => inv.id,
    lead,
    columns: accountant
      ? [
          { id: 'bill', label: k('col.bill'), quiet: true, besideHidden: true, cell: (inv) => <span className="block max-w-60">{`${billCode(inv)} · ${billFor(inv)}`}</span> },
          leftCol,
          lateCol,
        ]
      : [
          leftCol,
          lateCol,
          { id: 'reminder', label: k('col.lastReminder'), quiet: true, cell: (inv) => lastReminder(c.accounts.get(inv.studentId), c.day, t) },
        ],
    phone: {
      face: (inv) => face(inv, 'md'),
      title: (inv) => <span className="whitespace-normal">{inv.studentName}</span>,
      sub: classOf,
      value: (inv) => {
        const days = invoiceDaysLate(inv, c.today)
        const word = lateWord(days, t)
        return (
          <span className="block text-end">
            <b className="block font-semibold tabular-nums text-text-primary">{c.money(inv.status === 'draft' ? inv.grandTotal : inv.amountDue)}</b>
            {days > 0 && <StatusWord form="word" tone={word.tone} label={word.label} glyph={null} className="text-phone-footnote font-normal" />}
          </span>
        )
      },
    },
    card: {
      who: (inv) => <Who face={face(inv)} name={inv.studentName} sub={classOf(inv)} />,
      foot: (inv) => (
        <span className="flex w-full items-center justify-between gap-2">
          <b className="font-semibold tabular-nums text-text-primary">{c.money(inv.status === 'draft' ? inv.grandTotal : inv.amountDue)}</b>
          {late(inv)}
        </span>
      ),
    },
    search: { placeholder: k('search'), label: k('searchLabel'), maxLength: 100 },
    presets: { key: 'status', all: k('preset.all'), allAt: 'last', choices: presets, after: quiet },
    filters: [
      { key: 'grade', label: k('filter.class'), all: k('filter.all'), choices: c.gradeChoices },
      ...(c.monthChoices.length > 0 ? [{ key: 'month', label: k('filter.month'), all: k('filter.all'), choices: c.monthChoices }] : []),
    ],
    bulk: c.bulk,
    ...(accountant && c.canCreate
      ? {
          action: {
            id: 'take',
            label: k('col.action'),
            cell: (inv: Invoice) =>
              inv.amountDue > 0 && inv.status !== 'draft' && inv.status !== 'cancelled' ? (
                <Button variant="ghost" size="sm" className="text-tint-ink hover:text-tint-ink" aria-label={k('takeFor', { name: inv.studentName })} onClick={() => c.onTake(inv)}>
                  {k('take')}
                </Button>
              ) : null,
          },
        }
      : {}),
    rowTap: 'quick',
    quickLook: accountant
      ? ['The bill and what it is for', 'Left to pay and how late', 'Also in this family', 'Lines, due, last paid, reminders, plan', 'Take NPR X (filled), Remind', 'Open the invoice']
      : ['The bill and what it is for', 'Left to pay and how late', 'Also in this family', 'Lines, due, last paid, reminders, plan, issued by', 'Remind the guardian (filled), Void bill', 'Open the invoice'],
  }
}
