/**
 * The Payments table's sheet (design 2.0.4, finance/payments/payments). The
 * accountant opens on what they took today; everyone else opens on refunds
 * and voids, because reversals are what they check. Three sets of columns:
 * payments received, payments taken back, and what waits for the principal.
 */
import { Printer, Send } from 'lucide-react'
import { Avatar, Button, Who, type SheetColumns, type SheetChoice, type SheetFilter, type TableSheet } from '@edforge/ui'
import type { Payment } from '@edforge/types'
import { NOT_CASH, isVoided, takenBack, type PaymentPreset, type PaymentRow } from '../../../lib/finance'

type T = (key: string, options?: Record<string, unknown>) => string

export type RowsShown = 'received' | 'reversed' | 'waiting'

export interface PaymentsSheetOptions {
  t: T
  /** Takes payments all day: opens on their own. */
  accountant: boolean
  /** The rows on screen, which choose the columns. */
  rows: RowsShown
  /** This month, by name. */
  month: string
  /** An earlier month a link asked for; it takes its own chip, at the end. */
  past?: string
  /** A link asked for every payment. */
  all: boolean
  /** The waiting preset's words; none for someone who may not reverse money. */
  waits?: 'yours' | 'theirs'
  /** Payments of today whose receipt hasn't gone out. */
  unsent: boolean
  /** How the payments on the pages read were paid, and who took them. */
  methods: readonly SheetChoice[]
  takers: readonly SheetChoice[]
  nameOf: (row: PaymentRow) => string
  gradeOf: (row: PaymentRow) => string | undefined
  /** "$5,100". */
  money: (amount: number) => string
  /** "5,100": a column's head already says it is money. */
  figure: (amount: number) => string
  methodOf: (payment: Payment) => string
  /** The time today, the day before today. */
  whenOf: (payment: Payment) => string
  /** Every payment, or an earlier month: each row names its day, and a void says so. No receipt is printed from here. */
  dated?: boolean
  dayOf: (iso: string) => string
  staffName: (userId: string) => string
  onPrint: (payment: Payment) => void
  /** Pressed on "Receipt not sent": each row sends its own. */
  onSend?: (payment: Payment) => void
  busy: boolean
  /** Printing and sending both ask the server. */
  online: boolean
}

const quiet = (words: string | undefined) => <span className="text-text-secondary">{words}</span>

export function paymentsSheet(o: PaymentsSheetOptions): TableSheet<PaymentRow> {
  const k = (key: string, v?: Record<string, unknown>) => o.t(`paymentsPage.${key}`, v)
  const face = (r: PaymentRow, size: 'sm' | 'md') => <Avatar name={o.nameOf(r)} personKind="student" size={size} decorative />
  const amountOf = (r: PaymentRow) => r.waiting?.amount ?? (o.rows === 'reversed' ? (takenBack(r.payment!)?.amount ?? r.payment!.amount) : r.payment!.amount)
  const back = (r: PaymentRow) => (r.payment ? takenBack(r.payment) : null)
  const asks = (r: PaymentRow) => k(r.waiting?.what === 'void' ? 'void' : 'refund')
  /** An ordinary payment says how it was paid; one taken back, found by a search, says so too. */
  const paid = (p: Payment) => {
    const undone = takenBack(p)
    return undone ? `${o.methodOf(p)} · ${k(undone.what)}` : o.methodOf(p)
  }

  const amount = { id: 'amount', label: k('col.amount'), align: 'end' as const, cell: (r: PaymentRow) => <span className="tabular-nums" data-clarity-mask="true">{o.figure(amountOf(r))}</span> }
  const columns: Record<RowsShown, SheetColumns<PaymentRow>> = {
    received: [
      {
        id: 'receipt',
        label: k('col.receipt'),
        cell: ({ payment: p }) => (
          <>
            {p!.receiptNumber ?? '—'}
            <small className="block text-phone-footnote leading-5 tabular-nums text-text-secondary">{o.dated && isVoided(p!) ? `${o.whenOf(p!)} · ${k('voided')}` : o.whenOf(p!)}</small>
          </>
        ),
      },
      { id: 'method', label: k('col.paidBy'), quiet: true, cell: ({ payment: p }) => (o.dated && isVoided(p!) ? o.methodOf(p!) : paid(p!)) },
      amount,
    ],
    reversed: [
      amount,
      {
        id: 'happened',
        label: k('col.happened'),
        cell: (r) => {
          const undone = back(r)
          return undone && <>{k(undone.what)}{undone.reason && <> · {quiet(undone.reason)}</>}</>
        },
      },
      { id: 'takenBy', label: k('col.takenBy'), quiet: true, cell: ({ payment: p }) => p!.createdByName ?? '—' },
    ],
    waiting: [
      amount,
      { id: 'askedFor', label: k('col.askedFor'), cell: (r) => <>{asks(r)} · {quiet(r.waiting?.reason)}</> },
      { id: 'askedBy', label: k('col.askedBy'), quiet: true, cell: (r) => r.waiting && `${o.staffName(r.waiting.askedBy)}, ${o.dayOf(r.waiting.askedAt)}` },
    ],
  }
  const phoneSub: Record<RowsShown, (r: PaymentRow) => string> = {
    received: ({ payment: p }) => (o.dated && isVoided(p!) ? `${k('voided')} · ${o.methodOf(p!)} · ${o.whenOf(p!)}` : `${paid(p!)} · ${o.whenOf(p!)}`),
    reversed: (r) => {
      const undone = back(r)
      return undone ? `${k(undone.what)} · ${o.dayOf(undone.at)}` : ''
    },
    waiting: (r) => `${asks(r)} · ${r.waiting?.reason ?? ''}`,
  }

  const preset = (value: PaymentPreset, label: string): SheetChoice => ({ value, label })
  const waits = o.waits ? [preset('waiting', k(o.waits === 'yours' ? 'preset.waitsForYou' : 'preset.waits'))] : []
  const month = preset('month', o.month)
  const all = [...(o.all ? [preset('all', k('preset.all'))] : []), ...(o.past ? [{ value: 'past', label: o.past }] : [])]
  const filters: SheetFilter[] = [
    { key: 'method', label: k('paidBy'), all: k('paidByAll'), choices: [...o.methods, { value: NOT_CASH, label: k('notCash') }] },
    ...(o.accountant ? [] : [{ key: 'by', label: k('takenBy'), all: k('takenByAll'), choices: o.takers }]),
  ]

  return {
    id: `finance.payments.${o.accountant ? 'accountant' : 'leader'}.${o.rows}`,
    job: o.accountant
      ? { brings: 'What did I take today', decides: 'Is the drawer right, has every parent got a receipt', next: 'Print it again, send it, ask to undo it' }
      : { brings: 'What was refunded or voided, and what waits', decides: 'Was it right to take it back', next: 'Approve or decline, or open the family’s statement' },
    label: k('title'),
    noun: k('noun'),
    rowId: (r) => r.id,
    lead: { id: 'student', label: k('col.student'), name: o.nameOf, cell: (r) => <Who face={face(r, 'sm')} name={o.nameOf(r)} sub={o.gradeOf(r)} /> },
    columns: columns[o.rows],
    phone: {
      face: (r) => face(r, 'md'),
      title: (r) => <span data-clarity-mask="true">{o.nameOf(r)}</span>,
      sub: phoneSub[o.rows],
      value: (r) => <b className="font-bold tabular-nums text-text-secondary" data-clarity-mask="true">{o.money(amountOf(r))}</b>,
      href: (r) => `/finance/payments/${encodeURIComponent(r.waiting?.paymentId ?? r.id)}/receipt`,
    },
    search: { placeholder: k('search') },
    presets: {
      key: 'show',
      all: k(o.accountant ? 'preset.mine' : 'preset.reversed'),
      choices: o.accountant ? [preset('today', k('preset.everyone')), month, preset('reversed', k('preset.reversed')), ...waits, ...(o.unsent ? [{ value: 'unsent', label: k('preset.unsent'), dot: true }] : []), ...all] : [...waits, preset('today', k('preset.today')), month, ...all],
    },
    filters,
    action:
      o.rows !== 'received' || o.dated
        ? undefined
        : {
            id: 'paper',
            label: k('col.action'),
            cell: ({ payment: p }) =>
              !p!.receiptNumber ? null : o.onSend ? (
                <Button variant="plain-ink" size="sm" className="relative leading-5 after:absolute after:inset-x-0 after:-inset-y-1.5 touch:h-8" disabled={o.busy || !o.online} aria-label={k('sendAria', { number: p!.receiptNumber })} onClick={() => o.onSend!(p!)}>
                  <Send aria-hidden="true" />
                  {k('send')}
                </Button>
              ) : (
                <Button variant="plain-ink" size="sm" className="relative leading-5 after:absolute after:inset-x-0 after:-inset-y-1.5 touch:h-8" disabled={!o.online} aria-label={k('printAria', { number: p!.receiptNumber })} onClick={() => o.onPrint(p!)}>
                  <Printer aria-hidden="true" />
                  {k('print')}
                </Button>
              ),
          },
    rowTap: 'quick',
    quickLook: o.rows === 'received' ? ['Paid', 'Family owes now', 'Receipt sent', 'Received by'] : o.rows === 'reversed' ? ['Receipt', 'Taken by', 'Approved by or Voided by', 'Money back'] : ['Goes back to', 'Asked by', 'Receipt'],
  }
}
