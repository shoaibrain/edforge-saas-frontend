/**
 * Accounts by bill (design 2.0, finance-billing-invoices): one row per bill.
 * The accountant opens on Late with a Take action on the row; everyone else on
 * bills 60 or more days late. The design's Last reminder column waits for the
 * server to say it; the bill's number and period stand in its place.
 */
import { Avatar, Button, Who, type SheetColumn, type SheetBulkAction, type TableSheet } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import type { Invoice } from '@edforge/types'
import { daysPastDue, isLate } from '../../../lib/finance'

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface BillsSheetOptions {
  t: Translate
  money: (n: number) => string
  today: string
  gradeLabel: (code: string | undefined) => string
  gradeOf: (invoice: Invoice) => string | undefined
  accountant: boolean
  grades: ReadonlyArray<{ value: string; label: string }>
  months: ReadonlyArray<{ value: string; label: string }>
  terms: ReadonlyArray<{ value: string; label: string }>
  /** Opens the counter with the bill ticked; absent for someone who takes no payments. */
  onTake?: (invoice: Invoice) => void
  /** Absent for someone who does no billing. */
  onIssue?: (ids: string[]) => void
  onPdf: (rows: Invoice[]) => void
  onExport: (rows: Invoice[]) => void
}

export function billsSheet(o: BillsSheetOptions): TableSheet<Invoice> {
  const k = (key: string, options?: Record<string, unknown>) => o.t(`billsList.${key}`, options)
  const face = (i: Invoice) => <Avatar decorative name={i.studentName || '?'} src={personPicture('student', i.studentId)} size="md" />
  const sub = (i: Invoice) => o.gradeLabel(o.gradeOf(i))
  const late = (i: Invoice) => (isLate(i, o.today) ? daysPastDue(i.dueDate, o.today) : 0)
  /** How late in a coloured word; otherwise where the bill stands. */
  const state = (i: Invoice) =>
    late(i) > 0 ? (
      <span className="whitespace-nowrap font-semibold text-[rgb(var(--state-danger-fg))]">{k('days', { count: late(i) })}</span>
    ) : (
      <span className="whitespace-nowrap text-[rgb(var(--text-secondary))]">{k(`status.${i.status}`)}</span>
    )
  const bill: SheetColumn<Invoice> = {
    id: 'bill',
    label: k('col.bill'),
    quiet: true,
    besideHidden: true,
    cell: (i) => (
      <span className="block max-w-60 truncate">
        {i.invoiceNumber}
        {i.billingPeriod ? ` · ${i.billingPeriod}` : ''}
      </span>
    ),
  }
  const left: SheetColumn<Invoice> = { id: 'left', label: k('col.left'), align: 'end', cell: (i) => <span data-clarity-mask="true" className="whitespace-nowrap tabular-nums">{o.money(i.amountDue)}</span> }
  const lateness: SheetColumn<Invoice> = { id: 'late', label: k('col.late'), cell: state }
  const take: SheetColumn<Invoice> = {
    id: 'action',
    label: '',
    align: 'end',
    cell: (i) =>
      o.onTake && i.amountDue > 0 && i.status !== 'draft' && i.status !== 'cancelled' && i.status !== 'written_off' ? (
        <Button variant="secondary" size="sm" aria-label={k('takeFor', { name: i.studentName })} onClick={(e) => { e.stopPropagation(); o.onTake!(i) }}>
          {k('take')}
        </Button>
      ) : null,
  }
  const issue: SheetBulkAction<Invoice>[] = o.onIssue
    ? [
    {
      id: 'issue',
      label: () => o.t('invoices.issue'),
      primary: true,
      disabledReason: (rows) => (rows.some((r) => r.status === 'draft') ? undefined : o.t('invoicesMonth.selection.noDrafts')),
      run: (rows) => o.onIssue!(rows.filter((r) => r.status === 'draft').map((r) => r.id)),
    },
      ]
    : []
  const bulk: SheetBulkAction<Invoice>[] = [
    ...issue,
    { id: 'pdf', label: (count) => o.t('pdf.many', { count }), run: (rows) => o.onPdf([...rows]) },
    { id: 'export', label: () => o.t('invoicesMonth.selection.exportRows'), run: (rows) => o.onExport([...rows]) },
  ]

  return {
    id: `finance.bills.${o.accountant ? 'accountant' : 'leader'}`,
    job: { brings: 'Which bills still need something', decides: 'What to take, issue or follow up', next: 'Take a payment, issue, open the bill' },
    label: k('title'),
    noun: k('noun'),
    rowId: (i) => i.id,
    lead: { id: 'student', label: k('col.student'), name: (i) => i.studentName, cell: (i) => <Who face={face(i)} name={i.studentName} sub={sub(i)} /> },
    columns: o.accountant ? [bill, left, lateness, take] : [bill, left, lateness],
    phone: {
      face,
      title: (i) => i.studentName,
      href: (i) => `/finance/invoices/${encodeURIComponent(i.id)}`,
      sub,
      value: (i) => (
        <span className="flex flex-col items-end">
          <b data-clarity-mask="true" className="tabular-nums">{o.money(i.amountDue)}</b>
          <span className="text-sm">{state(i)}</span>
        </span>
      ),
    },
    card: {
      who: (i) => <Who face={face(i)} name={i.studentName} sub={sub(i)} />,
      foot: (i) => (
        <span className="flex items-center justify-between gap-2">
          <b className="tabular-nums">{o.money(i.amountDue)}</b>
          {state(i)}
        </span>
      ),
    },
    search: { placeholder: k('search') },
    presets: {
      key: 'preset',
      all: k('preset.all'),
      allAt: 'last',
      wrap: true,
      choices: [
        ...(o.accountant ? [{ value: 'late', label: k('preset.late') }] : [{ value: 'old', label: k('preset.old') }, { value: 'late', label: k('preset.late') }]),
        { value: 'due', label: k('preset.due') },
        ...(o.accountant ? [{ value: 'part', label: k('preset.part') }] : []),
      ],
      after: [
        { value: 'paid', label: k('preset.paid') },
        { value: 'draft', label: k('preset.draft') },
        { value: 'written', label: k('preset.written') },
        { value: 'void', label: k('preset.void') },
      ],
    },
    filters: [
      { key: 'grade', label: o.t('invoicesMonth.toolbar.grade'), all: o.t('invoicesMonth.toolbar.all'), choices: o.grades },
      { key: 'month', label: k('month'), all: o.t('invoicesMonth.toolbar.all'), choices: o.months },
      ...(o.terms.length > 0 ? [{ key: 'term', label: k('term'), all: o.t('invoicesMonth.toolbar.all'), choices: o.terms }] : []),
      { key: 'flag', label: k('check'), all: o.t('invoicesMonth.toolbar.all'), choices: [{ value: 'same_fee', label: k('checkSameFee') }, { value: 'test', label: k('checkTest') }] },
    ],
    bulk,
    rowTap: 'quick',
  }
}
