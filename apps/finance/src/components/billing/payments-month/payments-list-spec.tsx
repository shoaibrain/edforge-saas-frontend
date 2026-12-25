/**
 * The Payments list, declared once (S8-01, W3-B): its fields, the row's id
 * and its link. Tablet and desktop read the fields with a `column` as the
 * table's columns (Receipt with the time, Paid for, Applied to, Amount with
 * the method, Status); the phone reads the card slots (who paid, board F2's
 * line, the amount). Both take their words from the same formatters.
 *
 * Applied to is priority 2: Quick look beside the table drops it, as the
 * board does. Nothing here fetches; the page owns its reads and its URL.
 */
import type { ReactNode } from 'react'
import { StatusWord, cn, type FieldSpec, type ListSpec } from '@edforge/ui'
import type { Payment } from '@edforge/types'
import { completedRefunds, isVoided, paymentMethodLabel, paymentMoment } from '../../../lib/finance'
import { METHOD_CHIP, statusPillClass } from '../../shared/finance-status'
import { isPartRefunded } from './payment-view'

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface PaymentsSpecContext {
  /** The `payments` namespace. */
  t: Translate
  money: (amount: number) => string
  timeZone: string | undefined
  who: (p: Payment) => string
  applied: (p: Payment) => string
  twinReceipt: (p: Payment) => string | null
  /** The phone's line under the name: grade, receipt, method and flags. */
  phoneLine: (p: Payment) => ReactNode
  empty: string
}

/** Empty without the school's zone: a clock time read in another zone is wrong. */
export function timeOf(iso: string, timeZone: string | undefined): string {
  const at = new Date(iso)
  if (!timeZone) return ''
  if (!iso || Number.isNaN(at.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(at)
}

/** The sort keys the list offers, as in `PaymentsSearch.sort`; the column they order shows the arrow. */
export const PAYMENT_SORT_COLUMN: Record<'newest' | 'largest', string> = { newest: 'receipt', largest: 'amount' }

export function paymentsListSpec(c: PaymentsSpecContext): ListSpec<Payment> {
  const k = (key: string, o?: Record<string, unknown>) => c.t(`paymentsMonth.${key}`, o)
  const fields: FieldSpec<Payment>[] = [
    {
      id: 'receipt',
      label: k('table.receipt'),
      text: (p) => p.receiptNumber ?? '',
      value: (p) => (
        <>
          <span className="block truncate font-mono text-xs font-semibold text-[rgb(var(--text-primary))]">{p.receiptNumber ?? '—'}</span>
          <span className="block text-xs tabular-nums text-[rgb(var(--text-secondary))]">{timeOf(paymentMoment(p), c.timeZone)}</span>
        </>
      ),
      card: 'none',
      column: { sortKey: 'newest', sortValue: (p) => paymentMoment(p) },
      priority: 1,
    },
    {
      id: 'paidFor',
      label: k('table.paidFor'),
      text: c.who,
      value: (p) => <span className="block truncate font-semibold text-[rgb(var(--text-primary))]">{c.who(p)}</span>,
      card: 'title',
      column: {},
      priority: 1,
    },
    {
      id: 'line',
      label: k('table.receipt'),
      value: c.phoneLine,
      card: 'meta',
      priority: 1,
    },
    {
      id: 'applied',
      label: k('table.applied'),
      text: c.applied,
      value: (p) => <span className="block truncate text-[rgb(var(--text-primary))]">{c.applied(p)}</span>,
      card: 'none',
      column: {},
      priority: 2,
    },
    {
      id: 'amount',
      label: k('table.amount'),
      text: (p) => String(p.amount),
      value: (p) => {
        const refunded = completedRefunds(p)
        return (
          <>
            <span className="block whitespace-nowrap font-bold tabular-nums text-[rgb(var(--text-primary))]">{c.money(p.amount)}</span>
            <span className={cn('mt-1 inline-flex h-5 items-center rounded-full px-2 text-xs font-semibold', METHOD_CHIP)}>{paymentMethodLabel(c.t, p.gateway)}</span>
            {refunded > 0 && <span className="block text-xs text-[rgb(var(--state-info-fg))]">{k('table.refunded', { amount: c.money(refunded) })}</span>}
          </>
        )
      },
      card: 'none',
      column: { align: 'end', sortKey: 'largest', sortValue: (p) => p.amount },
      priority: 1,
    },
    {
      id: 'kept',
      label: k('table.amount'),
      value: (p) =>
        isVoided(p) ? (
          <span className="flex flex-col items-end gap-1">
            <s className="font-normal text-[rgb(var(--text-secondary))]">{c.money(p.amount)}</s>
            <StatusWord tone="neutral" label={c.t('receiptDetail.state.voided')} />
          </span>
        ) : (
          c.money(p.amount)
        ),
      card: 'trailing',
      priority: 1,
    },
    {
      id: 'status',
      label: k('table.status'),
      text: (p) => k(`status.${p.status}`),
      value: (p) => {
        const twin = c.twinReceipt(p)
        return (
          <>
            <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', statusPillClass(p.status))}>{k(`status.${p.status}`)}</span>
            {twin && <span className="block text-xs font-semibold text-[rgb(var(--state-warning-fg))]">{k('table.twice', { receipt: twin })}</span>}
          </>
        )
      },
      card: 'none',
      column: {},
      priority: 1,
    },
  ]
  return {
    id: 'finance.payments',
    fields,
    rowId: (p) => p.id,
    rowHref: (p) => `/finance/payments/${p.id}/receipt`,
    quickLook: { width: 400 },
    empty: { title: c.empty },
  }
}

/** The fields a table shows: the card-only ones (the phone's line and amount) never become columns. */
export function paymentColumns(spec: ListSpec<Payment>, quickLook: boolean): FieldSpec<Payment>[] {
  return spec.fields.filter((f) => f.column && (quickLook ? f.priority === 1 : f.priority <= 2))
}

/** A payment's flags in the phone's words: part refunded, maybe recorded twice. */
export function paymentFlagWords(p: Payment, twins: ReadonlyMap<string, string>, k: Translate): string[] {
  return [isPartRefunded(p) ? k('refunded') : '', twins.has(p.id) ? k('twice') : ''].filter(Boolean)
}
