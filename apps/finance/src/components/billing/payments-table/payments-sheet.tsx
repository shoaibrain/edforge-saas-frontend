/**
 * The Payments table's two sheets (F-4b, DT-6). The accountant reads what
 * came in today at the counter: the student, the receipt and its time, the
 * method by name, the amount, and Print as the one row action. The principal,
 * admin and vice principal read the month's reversals: the student, the
 * amount, what happened and why, and who took it. Nothing is ticked on
 * either sheet, so neither has bulk actions.
 */
import type { ReactNode } from 'react'
import { Printer } from 'lucide-react'
import { Avatar, StatusWord, Who, cn, focusRing, type TableSheet } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import type { Payment } from '@edforge/types'
import type { FinanceWord } from '../../../lib/finance-words'
import { hasViewableReceipt } from '../../../lib/receipt-availability'
import { ACCOUNTANT_VIEWS, LEADER_VIEWS, reversalOf, type PaymentsPersona } from './payment-rows'

type T = (key: string, options?: Record<string, unknown>) => string

export interface PaymentsSheetDeps {
  t: T
  money: (amount: number) => string
  /** The amount without its currency, for the Amount column. */
  figure: (amount: number) => string
  time: (p: Payment) => string
  /** "14 Poush": a day of this year without the year. */
  day: (iso: string) => string
  timeZone: string | undefined
  method: (gateway: string) => string
  /** The payment's word when it is an exception; cheque words only while cheques are on. */
  word: (p: Payment) => FinanceWord | null
  name: (p: Payment) => string
  cls: (p: Payment) => string
  monthLabel: string
  methods: readonly { value: string; label: string }[]
  takers: readonly { value: string; label: string }[]
  onPrint: (p: Payment) => void
}

const k = (t: T, key: string, o?: Record<string, unknown>) => t(`paymentsTable.${key}`, o)

/** The student a payment is for: its own id, or the one student its targets name. */
export function studentIdOf(p: Payment): string | undefined {
  if (p.studentId) return p.studentId
  const ids = new Set((p.targets ?? []).map((x) => x.studentId).filter(Boolean))
  return ids.size === 1 ? [...ids][0] : undefined
}

function face(p: Payment, name: string, size: 'sm' | 'md') {
  const id = studentIdOf(p)
  return <Avatar name={name} src={id ? personPicture('student', id) : undefined} size={size} decorative className="flex-none" />
}

function Word({ word }: { word: FinanceWord | null }) {
  return word ? <StatusWord tone={word.tone} label={word.label} form={word.chip ? 'chip' : 'word'} /> : null
}

/** "Refunded · Paid twice for Poush": the reversal and its reason; an ordinary payment says when it came. */
export function happened(p: Payment, d: PaymentsSheetDeps): { what: string; why: string } {
  const r = reversalOf(p, d.timeZone)
  if (!r) return { what: k(d.t, 'happened.received'), why: `${d.method(p.gateway)}, ${d.time(p)}` }
  const what = r.kind === 'void' ? k(d.t, 'happened.void') : p.status === 'partially_refunded' ? k(d.t, 'happened.partRefund') : k(d.t, 'happened.refund')
  return { what, why: r.reason ?? '' }
}

export function paymentsSheet(persona: PaymentsPersona, d: PaymentsSheetDeps): TableSheet<Payment> {
  const { t } = d
  const lead = {
    id: 'student',
    label: k(t, 'columns.student'),
    name: d.name,
    cell: (p: Payment) => <Who face={face(p, d.name(p), 'sm')} name={d.name(p)} sub={d.cls(p) || undefined} />,
    sortKey: 'name',
    sortValue: d.name,
  }
  const amount = {
    id: 'amount',
    label: k(t, 'columns.amount'),
    align: 'end' as const,
    cell: (p: Payment) => <span className="tabular-nums">{d.figure(reversalOf(p, d.timeZone)?.amount ?? p.amount)}</span>,
    sortKey: 'amount',
    sortValue: (p: Payment) => p.amount,
  }
  const methodFilter = { key: 'method', label: k(t, 'filters.method'), all: k(t, 'filters.methodAll'), choices: d.methods }
  const base = {
    label: k(t, 'label'),
    noun: k(t, 'noun'),
    rowId: (p: Payment) => p.id,
    lead,
    search: { placeholder: k(t, 'search') },
    rowTap: 'quick' as const,
  }

  if (persona === 'accountant') {
    return {
      ...base,
      id: 'finance.payments.accountant',
      job: {
        brings: 'What came in at the counter today, by whom and how.',
        decides: 'Whether the day adds up and which receipt to print again.',
        next: 'Print a receipt, take the next payment, or download the day sheet.',
      },
      columns: [
        {
          id: 'receipt',
          label: k(t, 'columns.receipt'),
          cell: (p: Payment) => (
            <>
              <span className="tabular-nums">{p.receiptNumber ?? k(t, 'noReceipt')}</span>
              <small className="block text-phone-footnote leading-4.5 text-text-secondary">{d.time(p)}</small>
            </>
          ),
        },
        {
          id: 'method',
          label: k(t, 'columns.method'),
          cell: (p: Payment) => (
            <span className="inline-flex flex-wrap items-center gap-2">
              <span className="text-text-secondary">{d.method(p.gateway)}</span>
              <Word word={d.word(p)} />
            </span>
          ),
        },
        amount,
      ],
      phone: {
        face: (p) => face(p, d.name(p), 'md'),
        title: d.name,
        sub: (p) => `${d.word(p)?.label ?? d.method(p.gateway)} · ${d.time(p)}`,
        value: (p) => <b className="font-semibold tabular-nums">{d.money(p.amount)}</b>,
      },
      card: {
        who: (p: Payment) => <Who face={face(p, d.name(p), 'sm')} name={d.name(p)} sub={`${d.word(p)?.label ?? d.method(p.gateway)} · ${d.time(p)}`} />,
        foot: (p: Payment) => <b className="font-semibold tabular-nums text-text-primary">{d.money(p.amount)}</b>,
      },
      presets: {
        key: 'show',
        all: k(t, 'views.mine'),
        choices: ACCOUNTANT_VIEWS.map((v) => ({ value: v, label: v === 'month' ? d.monthLabel : k(t, `views.${v}`) })),
      },
      filters: [methodFilter],
      action: {
        id: 'print',
        label: k(t, 'columns.action'),
        cell: (p: Payment) =>
          hasViewableReceipt(p) && p.receiptNumber ? (
            <button
              type="button"
              onClick={() => d.onPrint(p)}
              aria-label={k(t, 'printAria', { receipt: p.receiptNumber })}
              className={cn('inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-tint-ink hover:bg-tint-soft hover:text-tint-ink', focusRing)}
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              {k(t, 'print')}
            </button>
          ) : null,
      },
      quickLook: ['The bills it paid', "The family's balance now", 'Print again and Share', 'Refund and Void, for roles that may reverse money'],
    }
  }

  const what = (p: Payment): ReactNode => {
    const h = happened(p, d)
    const word = reversalOf(p, d.timeZone) ? null : d.word(p)
    return (
      <span className="inline-flex flex-wrap items-center gap-x-1">
        {word ? <Word word={word} /> : h.what}
        {h.why && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-text-secondary">{h.why}</span>
          </>
        )}
      </span>
    )
  }
  return {
    ...base,
    id: 'finance.payments.leader',
    job: {
      brings: 'The money given back this month: refunds and voided receipts.',
      decides: 'Whether each reversal had a good reason, and who took the payment.',
      next: "Open the family's statement.",
    },
    columns: [
      amount,
      { id: 'happened', label: k(t, 'columns.happened'), cell: what },
      { id: 'takenBy', label: k(t, 'columns.takenBy'), quiet: true, besideHidden: true, cell: (p: Payment) => p.createdByName ?? '' },
    ],
    phone: {
      face: (p) => face(p, d.name(p), 'md'),
      title: d.name,
      sub: (p) => {
        const r = reversalOf(p, d.timeZone)
        return r ? `${happened(p, d).what} · ${d.day(r.on)}` : `${d.word(p)?.label ?? d.method(p.gateway)} · ${d.time(p)}`
      },
      value: (p) => <b className="font-semibold tabular-nums">{d.money(reversalOf(p, d.timeZone)?.amount ?? p.amount)}</b>,
    },
    card: {
      who: (p: Payment) => <Who face={face(p, d.name(p), 'sm')} name={d.name(p)} sub={reversalOf(p, d.timeZone) ? `${happened(p, d).what} · ${d.day(reversalOf(p, d.timeZone)!.on)}` : `${d.word(p)?.label ?? d.method(p.gateway)} · ${d.time(p)}`} />,
      foot: (p: Payment) => <b className="font-semibold tabular-nums text-text-primary">{d.money(reversalOf(p, d.timeZone)?.amount ?? p.amount)}</b>,
    },
    presets: {
      key: 'show',
      all: k(t, 'views.reversed'),
      choices: LEADER_VIEWS.map((v) => ({ value: v, label: v === 'month' ? d.monthLabel : k(t, 'views.todayLeader') })),
    },
    filters: [methodFilter, { key: 'by', label: k(t, 'filters.takenBy'), all: k(t, 'filters.takenByAll'), choices: d.takers }],
    quickLook: ['The original receipt', 'Who took it', 'How the money went back', 'Open statement'],
  }
}
