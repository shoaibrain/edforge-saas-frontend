/**
 * What they owe, oldest first, one ticked row per bill: what it is, the bill
 * number and how late, and what it owes. A fee billed twice is left out until
 * ticked. Under it, the brothers' and sisters' bills the same guardian can pay
 * ("Also in this family"), unticked. Concession approvers can take a counter
 * discount off a ticked invoice.
 */
import { useState } from 'react'
import { personPicture } from '@edforge/ui/avatar'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Checkbox, cn } from '@edforge/ui'
import type { FamilyOpenInvoicesResponse } from '@edforge/types'
import { dayLabel, type CalendarKind } from '../../../lib/finance'
import { lateWord } from '../../../lib/finance-words'
import { discountTotal, type Discounts, type InvoiceDiscount } from './counter-discount'
import { DiscountEditor } from './DiscountEditor'
import type { Allocation, Child, OwedLine } from './pay-model'

const TONE = { warning: 'text-[rgb(var(--state-warning-fg))]', danger: 'text-[rgb(var(--state-danger-fg))]' } as const
const ROW = 'flex min-h-15 items-center gap-3 bg-[rgb(var(--background-secondary))] px-4 py-2.5'
const GROUP = 'flex flex-col gap-px overflow-hidden rounded-2xl'
const HEAD = 'mx-1 mb-2 flex items-baseline justify-between gap-3 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]'

export interface BillRowsProps {
  children: readonly Child[]
  lines: readonly OwedLine[]
  included: ReadonlySet<string>
  onIncluded: (next: Set<string>) => void
  allocation: Allocation
  calendar: CalendarKind
  lang: 'en' | 'ne'
  money: (n: number) => string
  /** What the payer's own bills owe, a fee billed twice counted once. */
  total: number
  siblings: FamilyOpenInvoicesResponse['openInvoices']
  picked: ReadonlySet<string>
  onSibling: (invoiceId: string) => void
  guardian?: string
  gradeLabel: (g: string) => string
  discounts?: Discounts
  onDiscount?: (invoiceId: string, d: InvoiceDiscount | null) => void
}

export function BillRows(p: BillRowsProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.counter.${key}`, o)
  const [editing, setEditing] = useState<string | null>(null)
  const sibling = new Set(p.siblings.map((s) => s.studentId))
  const own = p.lines.filter((l) => !sibling.has(l.studentId))
  const many = new Set(own.map((l) => l.studentId)).size > 1
  const first = (id: string) => p.children.find((c) => c.studentId === id)?.name.split(' ')[0] ?? ''
  const toggle = (key: string) => p.onIncluded(new Set(p.included.has(key) ? [...p.included].filter((x) => x !== key) : [...p.included, key]))
  const due = (d: string) => dayLabel(d, p.calendar, p.lang).replace(/,? [0-9०-९]{4}$/, '')

  const row = (l: OwedLine) => {
    const on = p.included.has(l.key)
    const title = l.kind === 'opening' ? k('previousDues') : l.fee
    const paying = p.allocation.paying.get(l.key) ?? 0
    const late = lateWord(l.daysLate, t)
    const canDiscount = !!p.onDiscount && !!p.discounts && l.kind === 'invoice' && on && (l.items?.length ?? 0) > 0
    const off = l.discount ?? (l.invoiceId ? discountTotal(p.discounts?.get(l.invoiceId)) : 0)
    const open = editing === l.key && canDiscount
    const meta = l.duplicate && !on
      ? k('billedTwice')
      : [
          l.invoiceNumber,
          l.daysLate > 0 ? <span key="late" className={TONE[late.tone as keyof typeof TONE]}>{late.label}</span> : l.dueDate ? k('due', { date: due(l.dueDate) }) : null,
          on && paying > 0 && paying < l.owed ? k('paysPart', { amount: p.money(paying) }) : null,
        ].filter(Boolean)
    return (
      <div key={l.key} className="flex flex-col bg-[rgb(var(--background-secondary))]">
        <label className={cn(ROW, 'cursor-pointer')}>
          <Checkbox checked={on} onChange={() => toggle(l.key)} aria-label={title} />
          <span className="min-w-0 flex-1">
            <span className="block text-phone-subhead text-[rgb(var(--text-primary))]">{many ? `${first(l.studentId)} · ${title}` : title}</span>
            <span className="block text-sm text-[rgb(var(--text-secondary))]">
              {Array.isArray(meta) ? meta.map((m, i) => <span key={i}>{i > 0 && ' · '}{m}</span>) : meta}
            </span>
          </span>
          <span className="text-right tabular-nums text-[rgb(var(--text-primary))]">
            {l.discount ? <s className="block text-xs text-[rgb(var(--text-tertiary))]">{p.money(l.gross ?? l.owed)}</s> : null}
            {p.money(l.owed)}
          </span>
        </label>
        {canDiscount && (
          <button type="button" aria-expanded={open} onClick={() => setEditing(open ? null : l.key)} className="-mt-2 mb-2 ml-[52px] w-fit text-xs font-semibold text-[rgb(var(--tint-ink))] hover:underline">
            {off > 0 ? t('takePayment.owed.discounted', { amount: p.money(off) }) : t('takePayment.owed.discount')}
          </button>
        )}
        {open && l.invoiceId && (
          <div className="px-4 pb-3">
            <DiscountEditor line={l} value={p.discounts?.get(l.invoiceId)} onChange={(d) => p.onDiscount!(l.invoiceId!, d)} onDone={() => setEditing(null)} money={p.money} />
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      <div className={HEAD}>
        <span>{k('owes', { amount: p.money(p.total) })}</span>
        <span>{k('oldestFirst')}</span>
      </div>
      <div className={GROUP}>
        {own.map(row)}
        {own.length === 0 && <p className={cn(ROW, 'text-sm text-[rgb(var(--text-secondary))]')}>{k('nothingOwed')}</p>}
      </div>
      {p.siblings.length > 0 && (
        <>
          <div className={cn(HEAD, 'mt-[22px]')}>
            <span>{k('also')}</span>
            {p.guardian && <span>{k('paysForAll', { name: p.guardian })}</span>}
          </div>
          <div className={GROUP}>
            {p.siblings.map((b) => {
              const on = p.picked.has(b.invoiceId)
              return (
                <label key={b.invoiceId} className={cn(ROW, 'cursor-pointer')}>
                  <Checkbox checked={on} onChange={() => p.onSibling(b.invoiceId)} aria-label={k('addSibling', { name: b.studentName.split(' ')[0], bill: b.invoiceNumber })} />
                  <Avatar decorative name={b.studentName} src={personPicture('student', b.studentId)} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-phone-subhead text-[rgb(var(--text-primary))]">{[b.studentName, b.gradeLevel ? p.gradeLabel(b.gradeLevel) : ''].filter(Boolean).join(' · ')}</span>
                    <span className="block text-sm text-[rgb(var(--text-secondary))]">{[b.invoiceNumber, k('due', { date: due(b.dueDate.slice(0, 10)) })].join(' · ')}</span>
                  </span>
                  <span className="tabular-nums text-[rgb(var(--text-primary))]">{p.money(b.amountDue)}</span>
                </label>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
