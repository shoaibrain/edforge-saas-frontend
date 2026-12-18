/**
 * The Review repeats sheet on the shared table (DT-6): one row per student
 * and fee billed more than once, with the copy kept, what the other copies
 * bill extra and what happens to them. Ticking a row picks its unpaid copies;
 * the quick look lists every copy.
 */
import { personPicture } from '@edforge/ui/avatar'
import { Avatar, StatusWord, Who, type SheetBulkAction, type TableSheet } from '@edforge/ui'
import { cancellableOf, copyVerdict, type RepeatPair } from './repeats-view'

type T = (key: string, o?: Record<string, unknown>) => string

export interface RepeatsSheetContext {
  /** Keys under `repeatsPage`. */
  k: T
  money: (n: number) => string
  gradeLabel: (code: string | undefined) => string
  grades: readonly string[]
  bulk: readonly SheetBulkAction<RepeatPair>[]
}

/** `cancel` when a copy can go, `hold` when every other copy stays. */
export const repeatShow = (p: RepeatPair): 'cancel' | 'hold' => (cancellableOf(p).length > 0 ? 'cancel' : 'hold')

function What({ pair, k }: { pair: RepeatPair; k: T }) {
  const open = cancellableOf(pair).length
  if (open > 0) return <StatusWord tone="danger" label={k('table.canCancel', { count: open })} />
  const held = pair.copies.find((c) => !c.kept)
  const v = held ? copyVerdict(held, (key, o) => k(`table.${key}`, o)) : undefined
  return v ? <StatusWord tone={v.tone} label={v.label} /> : null
}

export function repeatsSheet(c: RepeatsSheetContext): TableSheet<RepeatPair> {
  const { k } = c
  const face = (p: RepeatPair, size: 'sm' | 'md') => <Avatar decorative name={p.studentName} size={size} src={personPicture('student', p.studentId)} />
  const fee = (p: RepeatPair) => p.feeName || k('table.unnamed')
  return {
    id: 'finance.repeats.accountant',
    job: { brings: 'Every fee one student carries twice where it belongs once.', decides: 'Which unpaid copies to cancel.', next: 'Cancel the unpaid copies, or fix the ones that stay.' },
    label: k('title'),
    noun: k('table.noun'),
    rowId: (p) => p.key,
    lead: {
      id: 'student',
      label: k('table.student'),
      sortKey: 'student',
      sortValue: (p) => p.studentName,
      name: (p) => `${p.studentName}, ${fee(p)}`,
      cell: (p) => <Who face={face(p, 'sm')} name={p.studentName} sub={c.gradeLabel(p.grade) || undefined} />,
    },
    columns: [
      { id: 'fee', label: k('table.fee'), cell: (p) => <Who name={fee(p)} sub={k('table.copies', { count: p.copies.length })} /> },
      {
        id: 'kept',
        label: k('table.kept'),
        quiet: true,
        besideHidden: true,
        cell: (p) => {
          const kept = p.copies.find((x) => x.kept)?.invoice
          return kept ? <span className="tabular-nums">{[kept.invoiceNumber, kept.billingPeriod].filter(Boolean).join(' · ')}</span> : null
        },
      },
      { id: 'extra', label: k('table.extraHead'), align: 'end', sortKey: 'extra', sortValue: (p) => p.extraAmount, cell: (p) => <span className="font-semibold tabular-nums text-text-primary">{c.money(p.extraAmount)}</span> },
      { id: 'what', label: k('table.what'), cell: (p) => <What pair={p} k={k} /> },
    ],
    phone: {
      face: (p) => face(p, 'md'),
      title: (p) => <span data-clarity-mask="true">{p.studentName}</span>,
      sub: (p) => fee(p),
      value: (p) => (
        <span className="flex flex-col items-end">
          <b className="font-semibold tabular-nums text-text-primary">{c.money(p.extraAmount)}</b>
          <small className="text-phone-footnote"><What pair={p} k={k} /></small>
        </span>
      ),
    },
    card: {
      who: (p) => <Who face={face(p, 'sm')} name={p.studentName} sub={fee(p)} />,
      foot: (p) => (
        <span className="flex w-full items-center justify-between gap-2">
          <span className="font-semibold tabular-nums text-text-primary">{c.money(p.extraAmount)}</span>
          <What pair={p} k={k} />
        </span>
      ),
    },
    search: { placeholder: k('table.search'), maxLength: 100 },
    presets: {
      key: 'show',
      all: k('table.all'),
      choices: [
        { value: 'cancel', label: k('table.cancel') },
        { value: 'hold', label: k('band.held.label') },
      ],
    },
    filters: [{ key: 'grade', label: k('table.class'), all: k('table.allClasses'), choices: c.grades.map((g) => ({ value: g, label: c.gradeLabel(g) })) }],
    bulk: c.bulk,
    rowTap: 'quick',
    quickLook: ['student and fee', 'extra billed', 'every copy with its invoice, period, status, paid and verdict', 'open account', 'cancel unpaid copies'],
  }
}
