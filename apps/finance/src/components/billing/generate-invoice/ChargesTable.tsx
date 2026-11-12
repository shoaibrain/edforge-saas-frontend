/**
 * What to charge: this year's active fees grouped by type, then one-off
 * charges. One student adds a discount per fee; Batch shows how many of the
 * chosen students each fee applies to. Fees that apply to nobody here sit
 * behind a disclosure instead of crowding the list.
 */

import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronDown, ChevronRight, FileText, Plus, Search, X } from 'lucide-react'
import { Input, Select, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { FeeStructure } from '@edforge/types'
import { sanitizeAmountInput } from '../../../routes/billing/payments/payment-allocation'
import { AD_HOC_FEE_TYPES, MAX_CUSTOM_LINES, type AdHocFeeType, type CustomLine, type SelectedFeesMap } from './types'
import { AMOUNT_INPUT, CARD, CARD_HEAD, CARD_TITLE, CELL, HEAD, LINK_BUTTON, MONEY, STEP_BADGE } from './styles'

const FEE_TYPE_ORDER = [...AD_HOC_FEE_TYPES, 'custom'] as const

interface CommonProps {
  fees: ReadonlyArray<FeeStructure>
  /** Header line under the title, e.g. "Fees for Grade 1 in 2083-academic-year". */
  subtitle: string
  selected: SelectedFeesMap
  onToggle: (feeId: string) => void
  /** Whether a fee can be billed to anyone here. */
  applies: (fee: FeeStructure) => boolean
  customLines: ReadonlyArray<CustomLine>
  onCustomLinesChange: (lines: CustomLine[]) => void
  format: (amount: number) => string
}

interface OneProps extends CommonProps {
  variant: 'one'
  /** Label for the student's grade, for the "not for Grade 1" disclosure. */
  gradeLabel: string
  /** A one-time fee already on one of the student's invoices this year. */
  billedOn: (fee: FeeStructure) => { invoiceId: string; invoiceNumber: string } | undefined
  discounts: Readonly<Record<string, string>>
  onDiscountChange: (feeId: string, value: string) => void
  overDiscounted: ReadonlyArray<string>
}

interface BatchProps extends CommonProps {
  variant: 'batch'
  /** How many of the chosen students each fee applies to. */
  coverage: (fee: FeeStructure) => number
  studentCount: number
}

export type ChargesTableProps = OneProps | BatchProps

let lineSeq = 0
const newLineId = () => `line-${Date.now().toString(36)}-${(lineSeq++).toString(36)}`

export function ChargesTable(props: ChargesTableProps) {
  const { t } = useTranslation('payments')
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const { fees, selected, applies, customLines, onCustomLinesChange, format } = props

  const q = query.trim().toLowerCase()
  const matching = useMemo(
    () =>
      fees.filter(
        (fee) =>
          !q
          || fee.name.toLowerCase().includes(q)
          || (fee.description ?? '').toLowerCase().includes(q),
      ),
    [fees, q],
  )
  const notApplicable = fees.filter((fee) => !applies(fee))
  const visible = matching.filter((fee) => showAll || applies(fee) || selected[fee.id])
  const groups = FEE_TYPE_ORDER.map((type) => ({
    type,
    fees: visible.filter((fee) => (fee.feeType ?? 'custom') === type),
  })).filter((g) => g.fees.length > 0)

  const columns = props.variant === 'one' ? 6 : 5
  const selectedCount = fees.filter((fee) => selected[fee.id]).length
  const applicableCount = fees.length - notApplicable.length

  const updateLine = (id: string, patch: Partial<CustomLine>) =>
    onCustomLinesChange(customLines.map((line) => (line.id === id ? { ...line, ...patch } : line)))
  const addLine = () =>
    onCustomLinesChange([...customLines, { id: newLineId(), name: '', amount: '', feeType: 'miscellaneous' }])
  const removeLine = (id: string) => onCustomLinesChange(customLines.filter((line) => line.id !== id))

  return (
    <section aria-label={t('generateInvoices.charges.title')} className={CARD}>
      <div className={CARD_HEAD}>
        {props.variant === 'batch' && <span className={STEP_BADGE}>2</span>}
        {props.variant === 'one' && <FileText className="h-4 w-4" />}
        <h2 className={CARD_TITLE}>{t('generateInvoices.charges.title')}</h2>
        <span className="text-sm">{props.subtitle}</span>
        <Input
          size="sm"
          type="search"
          className="ml-auto w-56"
          prefix={<Search className="h-3.5 w-3.5" aria-hidden="true" />}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t('generateInvoices.charges.filter')}
          placeholder={t('generateInvoices.charges.filter')}
        />
      </div>

      {fees.length === 0 ? null : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-max border-collapse text-sm">
            <thead>
              <tr>
                <th className={cn(HEAD, 'w-10')}>
                  <span className="sr-only">{t('generateInvoices.charges.include')}</span>
                </th>
                <th className={HEAD}>{t('generateInvoices.charges.fee')}</th>
                <th className={HEAD}>{t('generateInvoices.charges.billed')}</th>
                {props.variant === 'batch' && <th className={HEAD}>{t('generateInvoices.charges.appliesTo')}</th>}
                <th className={cn(HEAD, 'text-right')}>{t('generateInvoices.charges.amount')}</th>
                {props.variant === 'one' && (
                  <>
                    <th className={cn(HEAD, 'text-right')}>{t('generateInvoices.charges.discount')}</th>
                    <th className={cn(HEAD, 'text-right')}>{t('generateInvoices.charges.onInvoice')}</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => [
                <tr key={`${group.type}-head`}>
                  <td
                    colSpan={columns}
                    className="border-b border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary)/0.6)] px-2.5 py-1.5 text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]"
                  >
                    {t(`feeStructure.types.${group.type}`, { defaultValue: group.type })}
                  </td>
                </tr>,
                ...group.fees.map((fee) => (
                  <FeeRow key={fee.id} fee={fee} props={props} />
                )),
              ])}
              {q && visible.length === 0 && (
                <tr>
                  <td colSpan={columns} className={cn(CELL, 'text-center text-[rgb(var(--text-tertiary))]')}>
                    {t('generateInvoices.charges.noMatch', { query })}
                  </td>
                </tr>
              )}
              {customLines.length > 0 && (
                <tr>
                  <td
                    colSpan={columns}
                    className="border-b border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary)/0.6)] px-2.5 py-1.5 text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]"
                  >
                    {t('generateInvoices.charges.oneOffGroup')}
                  </td>
                </tr>
              )}
              {customLines.map((line) => {
                const label = line.name || t('generateInvoices.charges.oneOffFallback')
                return (
                  <tr key={line.id} className="bg-[rgb(var(--state-success-bg)/0.25)]">
                    <td className={CELL}>
                      <button
                        type="button"
                        onClick={() => removeLine(line.id)}
                        aria-label={t('generateInvoices.charges.removeOneOff', { name: label })}
                        className="grid h-7 w-7 place-items-center rounded-md text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-secondary))] hover:text-[rgb(var(--text-primary))]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </td>
                    <td className={CELL}>
                      <Input
                        size="sm"
                        className="max-w-64"
                        value={line.name}
                        onChange={(e) => updateLine(line.id, { name: e.target.value })}
                        maxLength={120}
                        aria-label={t('generateInvoices.charges.oneOffName')}
                        placeholder={t('generateInvoices.charges.oneOffNamePlaceholder')}
                      />
                    </td>
                    <td className={CELL}>
                      <Select
                        size="sm"
                        className="w-40"
                        value={line.feeType}
                        onChange={(type) => type && updateLine(line.id, { feeType: type as AdHocFeeType })}
                        aria-label={t('generateInvoices.charges.oneOffType', { name: label })}
                        options={AD_HOC_FEE_TYPES.map((type) => ({ value: type, label: t(`feeStructure.types.${type}`) }))}
                      />
                    </td>
                    {props.variant === 'batch' && (
                      <td className={cn(CELL, 'text-xs text-[rgb(var(--text-tertiary))]')}>
                        {t('generateInvoices.charges.appliesAll', { count: props.studentCount })}
                      </td>
                    )}
                    <td className={cn(CELL, 'text-right')}>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={line.amount}
                        onChange={(e) => updateLine(line.id, { amount: sanitizeAmountInput(e.target.value, line.amount) })}
                        aria-label={t('generateInvoices.charges.oneOffAmount', { name: label })}
                        placeholder="0.00"
                        className={cn(AMOUNT_INPUT, 'border-[rgb(var(--border-primary))]')}
                      />
                    </td>
                    {props.variant === 'one' && (
                      <>
                        <td className={cn(CELL, 'text-right text-[rgb(var(--text-disabled))]')}>—</td>
                        <td className={cn(CELL, MONEY, 'text-right font-semibold text-[rgb(var(--text-primary))]')}>
                          {format(Number(line.amount) || 0)}
                        </td>
                      </>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary)/0.6)] px-4 py-2.5 text-sm">
        <button type="button" onClick={addLine} disabled={customLines.length >= MAX_CUSTOM_LINES} className={LINK_BUTTON}>
          <Plus className="h-3.5 w-3.5" />
          {t(props.variant === 'batch' ? 'generateInvoices.charges.addOneOffBatch' : 'generateInvoices.charges.addOneOff')}
        </button>
        {customLines.length >= MAX_CUSTOM_LINES && (
          <span className="text-xs text-[rgb(var(--text-tertiary))]">
            {t('generateInvoices.charges.oneOffLimit', { count: MAX_CUSTOM_LINES })}
          </span>
        )}
        {notApplicable.length > 0 && (
          <button
            type="button"
            aria-expanded={showAll}
            onClick={() => setShowAll((v) => !v)}
            className="inline-flex items-center gap-1.5 text-sm text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-primary))]"
          >
            {showAll ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            {showAll
              ? t('generateInvoices.charges.hideNotApplicable')
              : props.variant === 'one'
                ? t('generateInvoices.charges.notForGrade', { count: notApplicable.length, grade: props.gradeLabel })
                : t('generateInvoices.charges.notForBatch', { count: notApplicable.length })}
          </button>
        )}
        {props.variant === 'batch' && (
          <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('generateInvoices.charges.discountsOnOne')}</span>
        )}
        <span className="ml-auto text-[rgb(var(--text-tertiary))]">
          {t('generateInvoices.charges.included', { count: selectedCount, total: applicableCount })}
        </span>
      </div>
    </section>
  )
}

function FeeRow({ fee, props }: { fee: FeeStructure; props: ChargesTableProps }) {
  const { t } = useTranslation('payments')
  const { selected, onToggle, applies, format } = props
  const isApplicable = applies(fee)
  const billed = props.variant === 'one' ? props.billedOn(fee) : undefined
  const isOn = !!selected[fee.id]
  const disabled = (!isApplicable || !!billed) && !isOn
  const amount = Number(fee.amount) || 0
  const discount = props.variant === 'one' ? props.discounts[fee.id] ?? '' : ''
  const overDiscounted = props.variant === 'one' && props.overDiscounted.includes(fee.id)
  const onInvoice = Math.max(0, amount - (Number(discount) || 0))
  const muted = disabled ? 'text-[rgb(var(--text-tertiary))]' : 'text-[rgb(var(--text-primary))]'

  return (
    <tr className={cn(isOn && 'bg-[rgb(var(--state-success-bg)/0.25)]')}>
      <td className={CELL}>
        <input
          type="checkbox"
          checked={isOn}
          disabled={disabled}
          onChange={() => onToggle(fee.id)}
          aria-label={t('generateInvoices.charges.includeFee', { name: fee.name })}
          className="h-4 w-4 rounded border-[rgb(var(--border-primary))] accent-[rgb(var(--action-primary-bg))] disabled:cursor-not-allowed"
        />
      </td>
      <td className={cn(CELL, 'max-w-80')}>
        <span className={cn('block truncate font-medium', muted)}>{fee.name}</span>
        {billed ? (
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[rgb(var(--text-tertiary))]">
            <span className="rounded-full bg-[rgb(var(--state-success-bg))] px-2 py-0.5 text-2xs font-medium text-[rgb(var(--state-success-fg))]">
              {t('generateInvoices.charges.alreadyBilled')}
            </span>
            <Link
              to="/invoices/$invoiceId"
              params={{ invoiceId: billed.invoiceId }}
              className="font-mono text-[rgb(var(--state-success-fg))] hover:underline"
            >
              {t('generateInvoices.charges.alreadyBilledOn', { invoiceNumber: billed.invoiceNumber })}
            </Link>
          </span>
        ) : !isApplicable ? (
          <span className="mt-0.5 block text-xs text-[rgb(var(--text-tertiary))]">
            {t('generateInvoices.charges.gradesList', { grades: fee.gradeLevels.join(', ') })}
          </span>
        ) : fee.description ? (
          <span className="mt-0.5 block truncate text-xs text-[rgb(var(--text-tertiary))]">{fee.description}</span>
        ) : null}
      </td>
      <td className={CELL}>
        <span className="whitespace-nowrap rounded-full bg-[rgb(var(--background-tertiary))] px-2 py-0.5 text-xs font-medium text-[rgb(var(--text-secondary))]">
          {t(`feeStructure.frequencies.${fee.frequency}`, { defaultValue: fee.frequency })}
        </span>
      </td>
      {props.variant === 'batch' && (
        <td className={CELL}>
          <Coverage covered={props.coverage(fee)} total={props.studentCount} />
        </td>
      )}
      <td className={cn(CELL, MONEY, 'text-right', muted)}>{format(amount)}</td>
      {props.variant === 'one' && (
        <>
          <td className={cn(CELL, 'text-right')}>
            {isOn ? (
              <span className="inline-flex flex-col items-end">
                <input
                  type="text"
                  inputMode="decimal"
                  value={discount}
                  onChange={(e) => props.onDiscountChange(fee.id, sanitizeAmountInput(e.target.value, discount))}
                  aria-label={t('generateInvoices.charges.discountFor', { name: fee.name })}
                  aria-invalid={overDiscounted || undefined}
                  placeholder="0.00"
                  className={cn(
                    AMOUNT_INPUT,
                    overDiscounted
                      ? 'border-[rgb(var(--state-danger-border))]'
                      : 'border-[rgb(var(--border-primary))]',
                  )}
                />
                {overDiscounted && (
                  <span role="alert" className="mt-1 text-2xs text-[rgb(var(--state-danger-fg))]">
                    {t('generateInvoices.charges.discountTooLarge')}
                  </span>
                )}
              </span>
            ) : (
              <span className="text-[rgb(var(--text-disabled))]">—</span>
            )}
          </td>
          <td className={cn(CELL, MONEY, 'text-right')}>
            {isOn ? (
              <span className="font-semibold text-[rgb(var(--text-primary))]">{format(onInvoice)}</span>
            ) : (
              <span className="text-[rgb(var(--text-disabled))]">—</span>
            )}
          </td>
        </>
      )}
    </tr>
  )
}

function Coverage({ covered, total }: { covered: number; total: number }) {
  const { t } = useTranslation('payments')
  const share = total > 0 ? Math.round((covered / total) * 100) : 0
  return (
    <span className="flex items-center gap-2">
      <span className="block h-1.5 w-20 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]" aria-hidden="true">
        <span className="block h-full rounded-full bg-[rgb(var(--state-success-fg))]" style={{ width: `${share}%` }} />
      </span>
      <span className="whitespace-nowrap text-xs text-[rgb(var(--text-secondary))]">
        {covered === total
          ? t('generateInvoices.charges.appliesAll', { count: total })
          : t('generateInvoices.charges.appliesSome', { count: covered, total })}
      </span>
    </span>
  )
}
