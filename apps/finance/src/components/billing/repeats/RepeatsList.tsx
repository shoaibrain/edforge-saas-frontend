/**
 * Each student and fee billed more than once, with every copy: the invoice,
 * its period and status, what is paid on it, and what happens to it (kept,
 * can be cancelled, or stays and why). A pair's box picks its unpaid copies.
 */
import { carryName } from '@edforge/config/carried-name'
import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Avatar, cn } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { Checkbox } from '@edforge/ui/forms'
import { statusPillClass } from '../../shared/finance-status'
import { cancellableOf, type RepeatCopy, type RepeatPair } from './repeats-view'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export interface RepeatsListProps {
  pairs: readonly RepeatPair[]
  picked: ReadonlySet<string>
  /** Absent when the person may not cancel invoices: no boxes. */
  onPick?: (pair: RepeatPair, on: boolean) => void
  gradeLabel: (code: string | undefined) => string
  money: (n: number) => string
}

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'
const PILL = 'inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold'

const VERDICT_TONE = {
  kept: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  cancel: 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
  hold: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
}

export function RepeatsList({ pairs, picked, onPick, gradeLabel, money }: RepeatsListProps) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`repeatsPage.table.${key}`, vals(o))

  const verdict = (c: RepeatCopy) => {
    if (c.kept) return { tone: VERDICT_TONE.kept, label: k(c.invoice.amountPaid > 0 ? 'keptPaid' : 'keptOldest') }
    if (!c.hold) return { tone: VERDICT_TONE.cancel, label: k('cancel') }
    if (c.hold === 'paid') return { tone: VERDICT_TONE.hold, label: k('holdPaid'), sub: k('holdPaidSub') }
    if (c.hold === 'otherFees') return { tone: VERDICT_TONE.hold, label: k('holdOtherFees', { fees: c.otherFees.map((f) => f || k('unnamed')).join(', ') }), sub: k('holdOtherFeesSub') }
    return { tone: VERDICT_TONE.hold, label: k('holdApprover'), sub: k('holdApproverSub') }
  }

  const paidText = (c: RepeatCopy) => {
    const { status, amountPaid, grandTotal } = c.invoice
    if (status === 'draft') return k('draft', { total: money(grandTotal) })
    return amountPaid > 0 ? k('paid', { paid: money(amountPaid), total: money(grandTotal) }) : k('unpaid', { total: money(grandTotal) })
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-max table-fixed xl:min-w-0">
          <colgroup>
            <col className="w-10" />
            <col className="w-1/6" />
            <col className="w-1/6" />
            <col className="w-1/12" />
            <col className="w-1/6" />
            <col />
          </colgroup>
          <thead className="bg-[rgb(var(--background-primary))]">
            <tr>
              <th scope="col" className={cn(TH, 'pr-0')}>
                <span className="sr-only">{k('select')}</span>
              </th>
              <th scope="col" className={TH}>{k('invoice')}</th>
              <th scope="col" className={TH}>{k('period')}</th>
              <th scope="col" className={TH}>{k('status')}</th>
              <th scope="col" className={TH}>{k('money')}</th>
              <th scope="col" className={TH}>{k('what')}</th>
            </tr>
          </thead>
          {pairs.map((pair) => {
            const open = cancellableOf(pair)
            const on = open.length > 0 && open.every((i) => picked.has(i.id))
            const some = open.some((i) => picked.has(i.id))
            return (
              <tbody key={pair.key}>
                <tr className="border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary)/0.6)]">
                  <td className={cn(TD, 'pr-0')}>
                    {onPick && open.length > 0 && (
                      <Checkbox
                        size="sm"
                        checked={on}
                        indeterminate={some && !on}
                        onChange={() => onPick(pair, !on)}
                        aria-label={k('selectPair', { fee: pair.feeName || k('unnamed'), student: pair.studentName })}
                      />
                    )}
                  </td>
                  <th scope="rowgroup" colSpan={5} className="px-3 py-2 text-left text-sm font-normal">
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Avatar decorative name={pair.studentName} src={personPicture('student', pair.studentId)} size="sm" />
                        <Link
                          to="/accounts/$studentId"
                          params={{ studentId: pair.studentId }}
                          state={carryName(pair.studentName)}
                          className="truncate font-semibold text-[rgb(var(--text-primary))] hover:underline"
                        >
                          {pair.studentName}
                        </Link>
                      </span>
                      {pair.grade && <span className="text-[rgb(var(--text-secondary))]">{gradeLabel(pair.grade)}</span>}
                      <span className="font-semibold text-[rgb(var(--text-primary))]">{pair.feeName || k('unnamed')}</span>
                      <span className="text-[rgb(var(--text-secondary))]">{k('copies', { count: pair.copies.length })}</span>
                      <span className="ml-auto whitespace-nowrap font-bold tabular-nums text-[rgb(var(--text-primary))]">{k('extra', { amount: money(pair.extraAmount) })}</span>
                    </span>
                  </th>
                </tr>
                {pair.copies.map((c) => {
                  const v = verdict(c)
                  return (
                    <tr key={c.invoice.id} className={cn('border-t border-[rgb(var(--border-secondary))] text-sm', picked.has(c.invoice.id) && 'bg-[rgb(var(--crayon-red-soft)/0.3)]')}>
                      <td className={TD} />
                      <td className={TD}>
                        <Link
                          to="/invoices/$invoiceId"
                          params={{ invoiceId: c.invoice.id }}
                          className="font-mono text-xs font-semibold text-[rgb(var(--text-primary))] hover:underline"
                        >
                          {c.invoice.invoiceNumber}
                        </Link>
                      </td>
                      <td className={cn(TD, 'text-[rgb(var(--text-secondary))]')}>{c.invoice.billingPeriod || k('noPeriod')}</td>
                      <td className={TD}>
                        <span className={cn(PILL, statusPillClass(c.invoice.status))}>{t(`invoicesMonth.status.${c.invoice.status}`)}</span>
                      </td>
                      <td className={cn(TD, 'tabular-nums text-[rgb(var(--text-secondary))]')}>{paidText(c)}</td>
                      <td className={TD}>
                        <span className={cn(PILL, v.tone)}>{v.label}</span>
                        {v.sub && <span className="mt-1 block text-xs text-[rgb(var(--text-secondary))]">{v.sub}</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            )
          })}
        </table>
      </div>
    </div>
  )
}
