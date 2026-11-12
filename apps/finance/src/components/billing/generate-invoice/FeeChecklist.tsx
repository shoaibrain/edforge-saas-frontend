/**
 * The invoice's fees as one list: every fee that can go on it, grouped by
 * type, ticked when it is on the invoice. A ticked fee opens its discount in
 * place (One student); a fee that can't be billed stays visible, greyed, with
 * the reason and the invoice that already bills it. One-off charges follow.
 */

import { useId, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, Plus, Search, X } from 'lucide-react'
import { Input, Select, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { sanitizeAmountInput } from '../../../routes/billing/payments/payment-allocation'
import { AD_HOC_FEE_TYPES, MAX_CUSTOM_LINES, type AdHocFeeType, type CustomLine } from './types'
import { AMOUNT_INPUT, LINK_BUTTON } from './styles'

interface InvoiceRef {
  invoiceId: string
  invoiceNumber: string
}

export interface ChecklistBadge {
  text: string
  tone: 'due' | 'info' | 'muted'
}

export interface ChecklistRow {
  key: string
  name: string
  /** The fee type; rows are grouped under it, groups in the order they first appear. */
  group: string
  /** "Quarterly", "Monthly · bills one month". */
  meta: string
  amount: number
  checked: boolean
  /** Can't be ticked: already billed. */
  locked?: { text: string; invoice?: InvoiceRef }
  badges?: ReadonlyArray<ChecklistBadge>
  /** Ticked: what it bills after any discount and VAT, when known. */
  total?: number
  /** Ticked: a discount the server applies, e.g. a sibling rule. */
  serverNote?: string
  /** Batch: who it reaches, when not everyone. */
  coverage?: string
  /** Batch: this fee exists more than once in Fee Structures. */
  copiesNote?: string
  /** Ticked, but it can't be billed as it stands. */
  flag?: { text: string; invoice?: InvoiceRef }
}

interface FeeChecklistProps {
  title: string
  /** "3 of 11 fees". */
  countLabel: string
  headerRight?: ReactNode
  /** Notices between the header and the list. */
  notice?: ReactNode
  rows: ReadonlyArray<ChecklistRow>
  onToggle: (key: string, checked: boolean) => void
  /** "Tick all due (3)". */
  bulkAction?: { label: string; onClick: () => void }
  /** One student only. */
  discount?: {
    values: Readonly<Record<string, { amount: string; reason: string }>>
    onChange: (key: string, value: { amount: string; reason: string }) => void
    overDiscounted: ReadonlySet<string>
  }
  customLines: ReadonlyArray<CustomLine>
  onCustomLinesChange: (lines: CustomLine[]) => void
  addOneOffLabel: string
  /** Fees that apply to nobody here, named once at the end. */
  notApplicable?: { label: string; names: ReadonlyArray<string> }
  /** Shown in place of the list while there is nothing to list. */
  emptyText?: string
  /** Ticking is off (e.g. nobody picked yet); the rows still show. */
  disabled?: boolean
  /** Status lines under the list. */
  footer?: ReactNode
  format: (amount: number) => string
}

/** Above this many fees, a box narrows the list. */
const FILTER_ABOVE = 12

const BADGE_TONE: Record<ChecklistBadge['tone'], string> = {
  due: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
  info: 'bg-[rgb(var(--state-info-bg))] text-[rgb(var(--state-info-fg))]',
  muted: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

export function FeeChecklist(props: FeeChecklistProps) {
  const { t } = useTranslation('payments')
  const [query, setQuery] = useState('')
  const { rows, customLines } = props
  const q = query.trim().normalize('NFC').toLowerCase()
  const visible = q ? rows.filter((r) => r.checked || r.name.normalize('NFC').toLowerCase().includes(q)) : rows
  const groups: Array<{ label: string; rows: ChecklistRow[] }> = []
  for (const row of visible) {
    const group = groups.find((g) => g.label === row.group)
    if (group) group.rows.push(row)
    else groups.push({ label: row.group, rows: [row] })
  }
  const updateLine = (id: string, patch: Partial<CustomLine>) =>
    props.onCustomLinesChange(customLines.map((line) => (line.id === id ? { ...line, ...patch } : line)))
  const addLine = () =>
    props.onCustomLinesChange([
      ...customLines,
      { id: `line-${Date.now().toString(36)}-${customLines.length}`, name: '', amount: '', feeType: 'miscellaneous' },
    ])

  return (
    <section
      aria-label={props.title}
      className="rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-[rgb(var(--border-primary))] px-4 py-3 text-[rgb(var(--text-tertiary))]">
        <h2 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{props.title}</h2>
        <span className="text-sm">{props.countLabel}</span>
        {props.headerRight}
      </div>

      {props.notice}

      {rows.length > FILTER_ABOVE || props.bulkAction ? (
        <div className="flex flex-wrap items-center gap-3 border-b border-[rgb(var(--border-primary))] px-4 py-2.5">
          {rows.length > FILTER_ABOVE && (
            <Input
              type="search"
              size="sm"
              className="min-w-56 flex-1"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t('generateInvoices.checklist.filter')}
              placeholder={t('generateInvoices.checklist.filter')}
              prefix={<Search className="h-4 w-4 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />}
            />
          )}
          {props.bulkAction && (
            <button type="button" onClick={props.bulkAction.onClick} className={cn(LINK_BUTTON, 'ml-auto')}>
              {props.bulkAction.label}
            </button>
          )}
        </div>
      ) : null}

      {rows.length === 0 && customLines.length === 0 && props.emptyText ? (
        <p className="px-4 py-5 text-sm text-[rgb(var(--text-tertiary))]">{props.emptyText}</p>
      ) : (
        <>
          {groups.map((group) => (
            <div key={group.label}>
              <p className="border-b border-[rgb(var(--border-primary)/0.6)] bg-[rgb(var(--background-secondary)/0.6)] px-4 py-1.5 text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
                {group.label}
              </p>
              <ul>
                {group.rows.map((row) => (
                  <FeeRow key={row.key} row={row} props={props} />
                ))}
              </ul>
            </div>
          ))}
          {q && groups.length === 0 && (
            <p className="px-4 py-4 text-sm text-[rgb(var(--text-tertiary))]">{t('generateInvoices.checklist.noMatch', { query })}</p>
          )}
          {customLines.length > 0 && (
            <div>
              <p className="border-b border-[rgb(var(--border-primary)/0.6)] bg-[rgb(var(--background-secondary)/0.6)] px-4 py-1.5 text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
                {t('generateInvoices.checklist.oneOffs')}
              </p>
              <ul>
                {customLines.map((line) => {
                  const label = line.name || t('generateInvoices.charges.oneOffFallback')
                  return (
                    <li key={line.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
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
                      <button
                        type="button"
                        onClick={() => props.onCustomLinesChange(customLines.filter((l) => l.id !== line.id))}
                        aria-label={t('generateInvoices.lines.remove', { name: label })}
                        className="grid h-8 w-8 flex-none place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-secondary))] hover:text-[rgb(var(--text-primary))]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </>
      )}

      {props.notApplicable && props.notApplicable.names.length > 0 && (
        <p className="border-b border-[rgb(var(--border-primary))] px-4 py-2.5 text-xs text-[rgb(var(--text-tertiary))]">
          {props.notApplicable.label} {props.notApplicable.names.join(', ')}
        </p>
      )}

      <div className="space-y-3 px-4 pb-4 pt-3">
        <button type="button" onClick={addLine} disabled={customLines.length >= MAX_CUSTOM_LINES} className={LINK_BUTTON}>
          <Plus className="h-3.5 w-3.5" />
          {props.addOneOffLabel}
        </button>
        {props.footer}
      </div>
    </section>
  )
}

function FeeRow({ row, props }: { row: ChecklistRow; props: FeeChecklistProps }) {
  const { t } = useTranslation('payments')
  const id = useId()
  const discount = props.discount?.values[row.key] ?? { amount: '', reason: '' }
  const [open, setOpen] = useState(!!discount.amount)
  const over = props.discount?.overDiscounted.has(row.key) ?? false
  const discounted = row.checked && Number(discount.amount) > 0
  const lockedOff = !!row.locked && !row.checked

  return (
    <li className={cn('border-b border-[rgb(var(--border-primary))] px-4 py-2.5', row.checked && 'bg-[rgb(var(--state-success-bg)/0.25)]')}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {/* Native: @edforge/ui's Checkbox paints its box over the input, so the box itself takes no click. */}
        <input
          id={id}
          type="checkbox"
          checked={row.checked}
          disabled={lockedOff || (props.disabled && !row.checked)}
          onChange={(e) => props.onToggle(row.key, e.target.checked)}
          className="h-4 w-4 flex-none cursor-pointer accent-[rgb(var(--action-primary-bg))] disabled:cursor-not-allowed"
        />
        <label htmlFor={id} className={cn('min-w-56 flex-1', lockedOff ? 'cursor-not-allowed' : 'cursor-pointer')}>
          <span className={cn('block text-sm font-medium', lockedOff ? 'text-[rgb(var(--text-tertiary))]' : 'text-[rgb(var(--text-primary))]')}>
            {row.name}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[rgb(var(--text-tertiary))]">
            <span>{row.meta}</span>
            {row.badges?.map((b) => (
              <span key={b.text} className={cn('whitespace-nowrap rounded-full px-2 py-px text-2xs font-medium', BADGE_TONE[b.tone])}>
                {b.text}
              </span>
            ))}
            {row.checked && row.coverage && <span className="text-[rgb(var(--state-warning-fg))]">{row.coverage}</span>}
          </span>
        </label>
        {row.checked && props.discount && !open && (
          <button
            type="button"
            aria-expanded={false}
            onClick={() => setOpen(true)}
            className="text-sm font-medium text-[rgb(var(--state-success-fg))] hover:underline"
          >
            {t('generateInvoices.lines.addDiscount')}
          </button>
        )}
        <span
          className={cn(
            'w-32 text-right font-mono text-sm tabular-nums',
            row.checked ? 'font-semibold text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-tertiary))]',
          )}
        >
          {discounted && (
            <span className="block text-xs font-normal text-[rgb(var(--text-tertiary))]">
              {t('generateInvoices.lines.beforeDiscount', { amount: props.format(row.amount) })}
            </span>
          )}
          {props.format(row.checked ? row.total ?? row.amount : row.amount)}
        </span>
      </div>

      {lockedOff && row.locked && (
        <p className="mt-1 pl-7 text-xs text-[rgb(var(--text-tertiary))]">
          {row.locked.text}
          {row.locked.invoice && (
            <>
              {' '}
              <Link to="/invoices/$invoiceId" params={{ invoiceId: row.locked.invoice.invoiceId }} className="font-mono underline">
                {row.locked.invoice.invoiceNumber}
              </Link>
            </>
          )}
        </p>
      )}

      {row.checked && (row.serverNote || row.copiesNote) && (
        <p className="mt-1 space-x-2 pl-7 text-xs">
          {row.serverNote && <span className="text-[rgb(var(--state-success-fg))]">{row.serverNote}</span>}
          {row.copiesNote && <span className="text-[rgb(var(--text-tertiary))]">{row.copiesNote}</span>}
        </p>
      )}

      {row.checked && props.discount && open && (
        <div className="mt-2 flex flex-wrap items-center gap-2 pl-7 text-sm text-[rgb(var(--text-secondary))]">
          <span>{t('generateInvoices.charges.discount')}</span>
          <input
            type="text"
            inputMode="decimal"
            value={discount.amount}
            onChange={(e) => props.discount!.onChange(row.key, { ...discount, amount: sanitizeAmountInput(e.target.value, discount.amount) })}
            aria-label={t('generateInvoices.charges.discountFor', { name: row.name })}
            aria-invalid={over || undefined}
            placeholder="0.00"
            className={cn(AMOUNT_INPUT, over ? 'border-[rgb(var(--state-danger-border))]' : 'border-[rgb(var(--border-primary))]')}
          />
          <Input
            size="sm"
            className="min-w-48 flex-1"
            value={discount.reason}
            onChange={(e) => props.discount!.onChange(row.key, { ...discount, reason: e.target.value })}
            maxLength={200}
            aria-label={t('generateInvoices.lines.discountReason', { name: row.name })}
            placeholder={t('generateInvoices.lines.discountReasonPlaceholder')}
          />
          {over && (
            <span role="alert" className="w-full text-xs text-[rgb(var(--state-danger-fg))]">
              {t('generateInvoices.charges.discountTooLarge')}
            </span>
          )}
        </div>
      )}

      {row.flag && (
        <p role="alert" className="mt-2 flex items-start gap-1.5 pl-7 text-xs text-[rgb(var(--state-danger-fg))]">
          <AlertTriangle className="mt-px h-3.5 w-3.5 flex-none" />
          <span>
            {row.flag.text}
            {row.flag.invoice && (
              <>
                {' '}
                <Link to="/invoices/$invoiceId" params={{ invoiceId: row.flag.invoice.invoiceId }} className="font-mono underline">
                  {row.flag.invoice.invoiceNumber}
                </Link>
              </>
            )}
          </span>
        </p>
      )}
    </li>
  )
}
