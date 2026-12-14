/**
 * What they owe, one block per child: each line with its due date and days
 * late, what is owed, what this money pays and what is left. Unticking a line
 * leaves it out; "Only this" pays just that line. Fees billed twice are left
 * out by default, folded into one line per child, and can be put back.
 * The ledger under it: to collect, paying now, left after this.
 */
import { Fragment, useState } from 'react'
import { personPicture } from '@edforge/ui/avatar'
import { AlertTriangle, Check } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, Checkbox, Table, cn } from '@edforge/ui'
import { dayLabel, type CalendarKind } from '../../../lib/finance'
import type { Allocation, Child, OwedLine } from './pay-model'
import { discountTotal, type Discounts, type InvoiceDiscount } from './counter-discount'
import { DiscountEditor } from './DiscountEditor'
import { lateText } from '../../shared/late-tone'

export interface OwedListProps {
  children: readonly Child[]
  lines: readonly OwedLine[]
  included: ReadonlySet<string>
  onIncluded: (next: Set<string>) => void
  allocation: Allocation
  calendar: CalendarKind
  lang: 'en' | 'ne'
  money: (n: number) => string
  onReviewDuplicates: (studentId: string) => void
  /** Counter discounts by invoice id; absent when this user cannot give them. */
  discounts?: Discounts
  onDiscount?: (invoiceId: string, d: InvoiceDiscount | null) => void
}

const CELL = 'whitespace-nowrap px-2 py-2.5 text-right tabular-nums'

export function OwedList({ children, lines, included, onIncluded, allocation, calendar, lang, money, onReviewDuplicates, discounts, onDiscount }: OwedListProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.owed.${key}`, o)
  const [shown, setShown] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<string | null>(null)
  const toggle = (key: string) => onIncluded(new Set(included.has(key) ? [...included].filter((x) => x !== key) : [...included, key]))
  const only = (key: string) => onIncluded(new Set([key]))
  const many = children.length > 1
  const dupTotal = lines.filter((l) => l.duplicate && !included.has(l.key)).reduce((n, l) => n + l.owed, 0)
  const dupCount = lines.filter((l) => l.duplicate && !included.has(l.key)).length
  const firstDupChild = lines.find((l) => l.duplicate)?.studentId
  const given = lines.filter((l) => included.has(l.key)).reduce((n, l) => n + (l.discount ?? 0), 0)

  const row = (l: OwedLine) => {
    const on = included.has(l.key)
    const canDiscount = !!onDiscount && !!discounts && l.kind === 'invoice' && on && (l.items?.length ?? 0) > 0
    // What came off the invoice, tax included, once the discount is valid; the typed amount until then.
    const off = l.discount ?? (l.invoiceId ? discountTotal(discounts?.get(l.invoiceId)) : 0)
    const open = editing === l.key && canDiscount
    const paying = allocation.paying.get(l.key) ?? 0
    const after = on ? l.owed - paying : l.owed
    return (
      <Fragment key={l.key}>
      <tr className={cn('border-t border-[rgb(var(--border-primary)/0.3)]', on && paying > 0 && 'bg-[rgb(var(--tint-soft)/0.45)]')}>
        <td className="w-10 px-3 py-2.5">
          <Checkbox size="sm" checked={on} onChange={() => toggle(l.key)} aria-label={k('include', { what: l.kind === 'opening' ? k('opening') : `${l.fee} ${l.invoiceNumber}` })} />
        </td>
        <td className="max-w-0 px-3 py-2.5">
          <p className="truncate font-semibold text-[rgb(var(--text-primary))]" title={l.kind === 'opening' ? undefined : l.fee}>
            {l.kind === 'opening' ? k('opening') : l.fee}
            {l.partPaid && <span className="font-normal text-[rgb(var(--text-secondary))]"> · {k('partPaid')}</span>}
          </p>
          {l.invoiceNumber && <p className="truncate font-mono text-xs text-[rgb(var(--text-tertiary))]">{l.invoiceNumber}</p>}
          {canDiscount && (
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setEditing(open ? null : l.key)}
              className={cn(
                'mt-0.5 text-xs font-semibold hover:underline',
                off > 0 ? 'text-[rgb(var(--tint-ink))]' : 'text-[rgb(var(--text-secondary))]',
              )}
            >
              {off > 0 ? k('discounted', { amount: money(off) }) : k('discount')}
            </button>
          )}
        </td>
        <td className="px-3 py-2.5">
          {l.dueDate ? <p className="text-[rgb(var(--text-primary))]">{dayLabel(l.dueDate, calendar, lang).replace(/,? [0-9०-९]{4}$/, '')}</p> : <p className="text-[rgb(var(--text-secondary))]">{k('broughtForward')}</p>}
          {l.daysLate > 0 && <p className={cn('text-xs font-semibold', lateText(l.daysLate))}>{k('daysLate', { count: l.daysLate })}</p>}
        </td>
        <td className={CELL}>
          {l.discount ? (
            <>
              <s className="block text-xs text-[rgb(var(--text-tertiary))]">{money(l.gross ?? l.owed)}</s>
              {money(l.owed)}
            </>
          ) : (
            money(l.owed)
          )}
        </td>
        <td className={cn(CELL, 'font-semibold')}>{on ? money(paying) : '—'}</td>
        <td className={CELL}>
          {on && after <= 0 ? (
            <span className="inline-flex items-center gap-1 font-semibold text-[rgb(var(--state-success-fg))]">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              {k('cleared')}
            </span>
          ) : (
            <span className={on && paying > 0 ? 'font-semibold text-[rgb(var(--tint-ink))]' : ''}>{money(after)}</span>
          )}
        </td>
        <td className="px-3 py-2.5 text-right">
          <button type="button" onClick={() => only(l.key)} className="whitespace-nowrap text-xs font-semibold text-[rgb(var(--text-primary))] hover:underline">
            {k('only')}
          </button>
        </td>
      </tr>
      {open && l.invoiceId && (
        <tr>
          <td />
          <td colSpan={6} className="px-3 pb-3">
            <DiscountEditor line={l} value={discounts?.get(l.invoiceId)} onChange={(d) => onDiscount!(l.invoiceId!, d)} onDone={() => setEditing(null)} money={money} />
          </td>
        </tr>
      )}
      </Fragment>
    )
  }

  return (
    <div className="flex flex-col gap-0 overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))]">
      <Table className="w-full table-fixed text-sm">
        <colgroup>
          <col className="w-10" />
          <col />
          <col className="w-28" />
          <col className="w-24" />
          <col className="w-24" />
          <col className="w-24" />
          <col className="w-[4.5rem]" />
        </colgroup>
        <thead>
          <tr className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
            <th />
            <th className="px-3 py-2 text-left">{k('fee')}</th>
            <th className="px-3 py-2 text-left">{k('due')}</th>
            <th className="px-3 py-2 text-right">{k('owed')}</th>
            <th className="px-3 py-2 text-right">{k('paying')}</th>
            <th className="px-3 py-2 text-right">{k('left')}</th>
            <th />
          </tr>
        </thead>
        {children.map((c) => {
          const mine = lines.filter((l) => l.studentId === c.studentId)
          const dups = mine.filter((l) => l.duplicate && !included.has(l.key))
          const visible = mine.filter((l) => !l.duplicate || included.has(l.key) || shown.has(c.studentId))
          const owes = mine.filter((l) => !l.duplicate).reduce((n, l) => n + l.owed, 0)
          return (
            <tbody key={c.studentId}>
              {many && (
                <tr>
                  <td colSpan={7} className="px-3 pb-1 pt-4">
                    <span className="flex items-center gap-2">
                      <Avatar decorative name={c.name} size="xs" src={personPicture('student', c.studentId)} />
                      <b className="text-[rgb(var(--text-primary))]">{c.name}</b>
                      <span className="text-[rgb(var(--text-secondary))]">{k('childLine', { owes: money(owes), paying: money(allocation.byChild.get(c.studentId) ?? 0) })}</span>
                    </span>
                  </td>
                </tr>
              )}
              {visible.map(row)}
              {mine.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-3 text-[rgb(var(--text-tertiary))]">{k('nothing', { name: c.name })}</td>
                </tr>
              )}
              {dups.length > 0 && !shown.has(c.studentId) && (
                <tr className="border-t border-[rgb(var(--border-primary)/0.3)]">
                  <td />
                  <td colSpan={6} className="px-3 py-2 text-xs">
                    <span className="font-semibold text-[rgb(var(--state-warning-fg))]">{k('dupsLeft', { count: dups.length, amount: money(dups.reduce((n, l) => n + l.owed, 0)) })}</span>{' '}
                    <button type="button" onClick={() => setShown((s) => new Set([...s, c.studentId]))} className="ml-2 font-semibold text-[rgb(var(--text-primary))] hover:underline">
                      {k('showThem')}
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          )
        })}
      </Table>
      <div className="flex flex-col gap-3 bg-[rgb(var(--tint-soft)/0.35)] px-4 py-4">
        <dl className="grid grid-cols-3 gap-4">
          {[
            { tone: 'bg-[rgb(var(--text-tertiary))]', label: k('toCollect'), value: allocation.toCollect, sub: given > 0 ? k('toCollectAfter', { amount: money(given) }) : k('toCollectSub', { count: included.size, children: k('children', { count: children.length }) }) },
            { tone: 'bg-[rgb(var(--tint))]', label: k('payingNow'), value: allocation.applied, sub: allocation.applied > 0 ? (allocation.partPaid > 0 ? k('clears', { cleared: allocation.cleared, total: included.size, part: allocation.partPaid }) : k('clearsOnly', { cleared: allocation.cleared, total: included.size })) : k('nothingYet') },
            { tone: 'bg-[rgb(var(--state-warning-fg))]', label: k('leftAfter'), value: allocation.leftAfter, sub: k('staysOnAccount') },
          ].map((f) => (
            <div key={f.label}>
              <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
                <i aria-hidden="true" className={cn('h-2 w-2 rounded-full', f.tone)} />
                {f.label}
              </dt>
              <dd className="text-xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(f.value)}</dd>
              <dd className="text-xs text-[rgb(var(--text-secondary))]">{f.sub}</dd>
            </div>
          ))}
        </dl>
        <div className="h-1.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]" role="img" aria-label={k('progress', { paying: money(allocation.applied), total: money(allocation.toCollect) })}>
          <div className="h-full rounded-full bg-[rgb(var(--tint))]" style={{ width: `${allocation.toCollect > 0 ? Math.min(100, (allocation.applied / allocation.toCollect) * 100) : 0}%` }} />
        </div>
        {dupCount > 0 && (
          <div role="note" className="flex flex-wrap items-center gap-3 rounded-xl bg-[rgb(var(--state-warning-bg))] px-4 py-3 text-sm text-[rgb(var(--state-warning-fg))]">
            <AlertTriangle className="h-4 w-4 flex-none" aria-hidden="true" />
            <p className="min-w-0 flex-1">
              <b className="block">{k('dupAlert', { count: dupCount, amount: money(dupTotal) })}</b>
              {k('dupAlertBody')}
            </p>
            {firstDupChild && (
              <Button size="sm" variant="secondary" onClick={() => onReviewDuplicates(firstDupChild)}>
                {k('review')}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
