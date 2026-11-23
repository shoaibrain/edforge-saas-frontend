/**
 * A counter discount on one invoice being paid: an amount off each fee line
 * (at most what the line charges), and one reason, printed on the receipt
 * and kept on the invoice. Opens under the invoice's row in the owed list.
 */
import { useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Button, Input } from '@edforge/ui'
import { amountInputValue, parseAmountInput, sanitizeAmountInput } from '../../../utils/amount'
import { discountProblem, discountTotal, invoiceReduction, REASON_MAX, type InvoiceDiscount } from './counter-discount'
import type { OwedLine } from './pay-model'

export interface DiscountEditorProps {
  line: OwedLine
  value: InvoiceDiscount | undefined
  onChange: (next: InvoiceDiscount | null) => void
  onDone: () => void
  money: (n: number) => string
}

export function DiscountEditor({ line, value, onChange, onDone, money }: DiscountEditorProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.discount.${key}`, o)
  const items = line.items ?? []
  const owed = line.gross ?? line.owed
  const d: InvoiceDiscount = value ?? { byItem: {}, reason: '' }
  const total = discountTotal(d)
  const reduction = invoiceReduction(items, d)
  const problem = discountProblem(owed, items, d)
  const set = (patch: Partial<InvoiceDiscount>) => onChange({ ...d, ...patch })
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(d.byItem).map(([id, v]) => [id, v > 0 ? amountInputValue(v) : ''])),
  )
  const setItem = (id: string, raw: string) => {
    const text = sanitizeAmountInput(raw, texts[id] ?? '')
    setTexts((prev) => ({ ...prev, [id]: text }))
    set({ byItem: { ...d.byItem, [id]: parseAmountInput(text) } })
  }
  const reasonId = `discount-reason-${line.key}`

  return (
    <div role="group" aria-label={k('title', { invoice: line.invoiceNumber })} className="flex flex-col gap-3 rounded-xl border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] p-4">
      <p className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{k('title', { invoice: line.invoiceNumber })}</p>
      <ul className="flex flex-col gap-2">
        {items.map((item) => {
          const over = problem?.kind === 'item' && problem.itemId === item.id
          return (
            <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto_8rem] items-center gap-3 text-sm">
              <span className="truncate text-[rgb(var(--text-primary))]" title={item.description}>
                {item.description}
              </span>
              <span className="whitespace-nowrap text-xs tabular-nums text-[rgb(var(--text-secondary))]">{k('charges', { amount: money(item.total) })}</span>
              <Input
                size="sm"
                inputMode="decimal"
                aria-label={k('offAria', { fee: item.description })}
                invalid={over}
                placeholder={k('off')}
                value={texts[item.id] ?? ''}
                onChange={(e) => setItem(item.id, e.target.value)}
                className="text-right tabular-nums"
              />
            </li>
          )
        })}
      </ul>
      <label htmlFor={reasonId} className="flex flex-col gap-1 text-sm">
        <span className="font-semibold text-[rgb(var(--text-primary))]">{k('reason')}</span>
        <Input id={reasonId} size="sm" maxLength={REASON_MAX} value={d.reason} placeholder={k('reasonPlaceholder')} onChange={(e) => set({ reason: e.target.value })} />
      </label>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{total > 0 && (!problem || problem.kind === 'reason') ? k(reduction > total ? 'totalWithTax' : 'total', { amount: money(total), reduction: money(reduction), left: money(Math.max(0, owed - reduction)) }) : total > 0 ? null : k('none')}</span>
        {problem && (
          <span role="alert" className="text-xs font-semibold text-[rgb(var(--state-danger-fg))]">
            {problem.kind === 'reason' ? k('problem.reason') : problem.kind === 'item' ? k('problem.item', { max: money(problem.max) }) : k('problem.owed', { max: money(problem.max) })}
          </span>
        )}
        <span className="ml-auto flex items-center gap-2">
          {value && (
            <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
              {k('remove')}
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={onDone}>
            {k('done')}
          </Button>
        </span>
      </div>
    </div>
  )
}
