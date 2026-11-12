/**
 * The invoice itself: one line per fee and one-off charge. One student can
 * open a discount on a line; Batch says which students a line reaches when
 * that isn't everyone. A line that no longer fits (billed already, not for
 * this grade) is flagged in place, never dropped quietly.
 */

import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, X } from 'lucide-react'
import { Input, Select, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { sanitizeAmountInput } from '../../../routes/billing/payments/payment-allocation'
import { AD_HOC_FEE_TYPES, type AdHocFeeType, type CustomLine } from './types'
import { AMOUNT_INPUT } from './styles'

export interface FeeLineView {
  key: string
  name: string
  /** "Examination · Quarterly", "Transport · Monthly · bills one month". */
  meta: string
  amount: number
  /** What the line bills after any discount and VAT, when known. */
  total?: number
  /** Batch: who it reaches, when not everyone ("Grade 1 only · 13 of 113"). */
  coverage?: string
  /** Server-applied discount note, e.g. a sibling rule. */
  serverNote?: string
  flag?: { text: string; invoice?: { invoiceId: string; invoiceNumber: string } }
  /** Batch: this fee exists more than once in Fee Structures. */
  copiesNote?: string
}

interface InvoiceLinesProps {
  title: string
  count: number
  headerRight?: ReactNode
  /** Suggestions, above the lines. */
  before?: ReactNode
  /** The picker and the one-off button, below the lines. */
  after?: ReactNode
  fees: ReadonlyArray<FeeLineView>
  onRemoveFee: (key: string) => void
  /** One student only. */
  discount?: {
    values: Readonly<Record<string, { amount: string; reason: string }>>
    onChange: (key: string, value: { amount: string; reason: string }) => void
    overDiscounted: ReadonlySet<string>
  }
  customLines: ReadonlyArray<CustomLine>
  onCustomLinesChange: (lines: CustomLine[]) => void
  emptyText: string
  format: (amount: number) => string
}

export function InvoiceLines(props: InvoiceLinesProps) {
  const { t } = useTranslation('payments')
  const { fees, customLines } = props
  const updateLine = (id: string, patch: Partial<CustomLine>) =>
    props.onCustomLinesChange(customLines.map((line) => (line.id === id ? { ...line, ...patch } : line)))

  return (
    <section
      aria-label={props.title}
      className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-[rgb(var(--border-primary))] px-4 py-3 text-[rgb(var(--text-tertiary))]">
        <h2 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{props.title}</h2>
        <span className="text-sm">{t('generateInvoices.lines.count', { count: props.count })}</span>
        {props.headerRight}
      </div>

      {props.before}

      {fees.length === 0 && customLines.length === 0 ? (
        <p className="px-4 py-5 text-sm text-[rgb(var(--text-tertiary))]">{props.emptyText}</p>
      ) : (
        <ul>
          {fees.map((line) => (
            <FeeLineRow key={line.key} line={line} props={props} />
          ))}
          {customLines.map((line) => {
            const label = line.name || t('generateInvoices.charges.oneOffFallback')
            return (
              <li key={line.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-b border-[rgb(var(--border-primary))] px-4 py-3 last:border-b-0">
                <span className="flex min-w-60 flex-1 flex-wrap items-center gap-2">
                  <Input
                    size="sm"
                    className="w-56"
                    value={line.name}
                    onChange={(e) => updateLine(line.id, { name: e.target.value })}
                    maxLength={120}
                    aria-label={t('generateInvoices.charges.oneOffName')}
                    placeholder={t('generateInvoices.charges.oneOffNamePlaceholder')}
                  />
                  <Select
                    size="sm"
                    className="w-40"
                    value={line.feeType}
                    onChange={(type) => type && updateLine(line.id, { feeType: type as AdHocFeeType })}
                    aria-label={t('generateInvoices.charges.oneOffType', { name: label })}
                    options={AD_HOC_FEE_TYPES.map((type) => ({ value: type, label: t(`feeStructure.types.${type}`) }))}
                  />
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={line.amount}
                  onChange={(e) => updateLine(line.id, { amount: sanitizeAmountInput(e.target.value, line.amount) })}
                  aria-label={t('generateInvoices.charges.oneOffAmount', { name: label })}
                  placeholder="0.00"
                  className={cn(AMOUNT_INPUT, 'border-[rgb(var(--border-primary))]')}
                />
                <RemoveButton label={t('generateInvoices.lines.remove', { name: label })} onClick={() => props.onCustomLinesChange(customLines.filter((l) => l.id !== line.id))} />
              </li>
            )
          })}
        </ul>
      )}

      {props.after && <div className="border-t border-[rgb(var(--border-primary))] px-4 pb-4 pt-3">{props.after}</div>}
    </section>
  )
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid h-8 w-8 flex-none place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-secondary))] hover:text-[rgb(var(--text-primary))]"
    >
      <X className="h-4 w-4" />
    </button>
  )
}

function FeeLineRow({ line, props }: { line: FeeLineView; props: InvoiceLinesProps }) {
  const { t } = useTranslation('payments')
  const discount = props.discount?.values[line.key] ?? { amount: '', reason: '' }
  const [open, setOpen] = useState(!!discount.amount)
  const over = props.discount?.overDiscounted.has(line.key) ?? false
  const discounted = Number(discount.amount) > 0

  return (
    <li className="border-b border-[rgb(var(--border-primary))] px-4 py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
        <span className="min-w-60 flex-1">
          <span className="block text-sm font-medium text-[rgb(var(--text-primary))]">{line.name}</span>
          <span className="block text-xs text-[rgb(var(--text-tertiary))]">
            {line.meta}
            {line.coverage && <span className="text-[rgb(var(--state-warning-fg))]"> · {line.coverage}</span>}
          </span>
          {line.serverNote && <span className="block text-xs text-[rgb(var(--state-success-fg))]">{line.serverNote}</span>}
          {line.copiesNote && <span className="block text-xs text-[rgb(var(--text-tertiary))]">{line.copiesNote}</span>}
        </span>
        {props.discount && !open && (
          <button
            type="button"
            aria-expanded={false}
            onClick={() => setOpen(true)}
            className="text-sm font-medium text-[rgb(var(--state-success-fg))] hover:underline"
          >
            {t('generateInvoices.lines.addDiscount')}
          </button>
        )}
        <span className="w-32 text-right font-mono text-sm font-semibold tabular-nums text-[rgb(var(--text-primary))]">
          {discounted && (
            <span className="block text-xs font-normal text-[rgb(var(--text-tertiary))]">
              {t('generateInvoices.lines.beforeDiscount', { amount: props.format(line.amount) })}
            </span>
          )}
          {props.format(line.total ?? line.amount)}
        </span>
        <RemoveButton label={t('generateInvoices.lines.remove', { name: line.name })} onClick={() => props.onRemoveFee(line.key)} />
      </div>

      {props.discount && open && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
          <span>{t('generateInvoices.charges.discount')}</span>
          <input
            type="text"
            inputMode="decimal"
            value={discount.amount}
            onChange={(e) => props.discount!.onChange(line.key, { ...discount, amount: sanitizeAmountInput(e.target.value, discount.amount) })}
            aria-label={t('generateInvoices.charges.discountFor', { name: line.name })}
            aria-invalid={over || undefined}
            placeholder="0.00"
            className={cn(AMOUNT_INPUT, over ? 'border-[rgb(var(--state-danger-border))]' : 'border-[rgb(var(--border-primary))]')}
          />
          <Input
            size="sm"
            className="min-w-48 flex-1"
            value={discount.reason}
            onChange={(e) => props.discount!.onChange(line.key, { ...discount, reason: e.target.value })}
            maxLength={200}
            aria-label={t('generateInvoices.lines.discountReason', { name: line.name })}
            placeholder={t('generateInvoices.lines.discountReasonPlaceholder')}
          />
          {over && (
            <span role="alert" className="w-full text-xs text-[rgb(var(--state-danger-fg))]">
              {t('generateInvoices.charges.discountTooLarge')}
            </span>
          )}
        </div>
      )}

      {line.flag && (
        <p role="alert" className="mt-2 flex items-start gap-1.5 text-xs text-[rgb(var(--state-danger-fg))]">
          <AlertTriangle className="mt-px h-3.5 w-3.5 flex-none" />
          <span>
            {line.flag.text}
            {line.flag.invoice && (
              <>
                {' '}
                <Link
                  to="/invoices/$invoiceId"
                  params={{ invoiceId: line.flag.invoice.invoiceId }}
                  className="font-mono underline"
                >
                  {line.flag.invoice.invoiceNumber}
                </Link>
              </>
            )}
          </span>
        </p>
      )}
    </li>
  )
}
