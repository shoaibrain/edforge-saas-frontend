/**
 * Step 2 — Terms.
 *
 * Agreement type (fixed_total / per_student), covered fee types (multi-select
 * over the backend feeTypeEnum — freeform entry is impossible), billing
 * frequency, effective dates, notes, and the amounts. The dates are picked in
 * the school's calendar (BS for a bikram_sambat school), echoed in both AD and
 * BS, and always sent as ISO AD. For fixed_total the
 * allocation sum is shown live against the total; for per_student the editor
 * is the full (member × covered feeType) matrix the backend F1 invariant
 * requires.
 */

import { Checkbox, DateInput, Select } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useCurrency } from '@edforge/types/use-currency'
import type { AgreementType, FeeType, FeeFrequency } from '@edforge/types'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { UuidBadge } from '@edforge/archetype'
import { FEE_TYPES, feeTypeLabel } from '../../shared/fee-types'
import {
  BILLING_FREQUENCIES,
  AMOUNT_SUM_TOLERANCE,
  MAX_NOTES_LENGTH,
  agreementDateEcho,
  cellKey,
  isoDaysBetween,
  parseAmount,
  type WizardMember,
} from './wizard-types'
import { sanitizeAmountInput } from '../../../utils/amount'

interface Step2Props {
  members: WizardMember[]
  agreementType: AgreementType
  coveredFeeTypes: FeeType[]
  billingFrequency: FeeFrequency
  totalAmount: string
  allocation: Record<string, string>
  cells: Record<string, string>
  effectiveFrom: string
  effectiveTo: string
  notes: string
  acknowledgeDateWarning: boolean
  /** The school's calendar day; the BS picker opens on it. */
  today: string
  /** A date is far enough from today that the operator must acknowledge it. */
  dateWarning: boolean
  /** A date error the server returned, shown under the dates. */
  dateError?: string
  onChange: (
    patch: Partial<{
      agreementType: AgreementType
      coveredFeeTypes: FeeType[]
      billingFrequency: FeeFrequency
      totalAmount: string
      allocation: Record<string, string>
      cells: Record<string, string>
      effectiveFrom: string
      effectiveTo: string
      notes: string
      acknowledgeDateWarning: boolean
    }>,
  ) => void
}

const inputClass =
  'w-full rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-3 py-2 text-sm text-[rgb(var(--text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]'
// Amount inputs sit next to a flexible label column — fixed width, never
// w-full, so the student/fee-type label cannot collapse under the input.
const amountInputClass =
  'w-32 flex-none rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-3 py-2 text-sm text-[rgb(var(--text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]'
const labelClass =
  'mb-1 block text-sm font-medium text-[rgb(var(--text-secondary))]'

export function Step2Terms({
  members,
  agreementType,
  coveredFeeTypes,
  billingFrequency,
  totalAmount,
  allocation,
  cells,
  effectiveFrom,
  effectiveTo,
  notes,
  acknowledgeDateWarning,
  today,
  dateWarning,
  dateError,
  onChange,
}: Step2Props) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)

  const toggleFeeType = (feeType: FeeType) =>
    onChange({
      coveredFeeTypes: coveredFeeTypes.includes(feeType)
        ? coveredFeeTypes.filter((f) => f !== feeType)
        : [...coveredFeeTypes, feeType],
    })

  const setAllocation = (studentId: string, amount: string) =>
    onChange({ allocation: { ...allocation, [studentId]: amount } })
  const setCell = (studentId: string, feeType: FeeType, amount: string) =>
    onChange({ cells: { ...cells, [cellKey(studentId, feeType)]: amount } })

  const allocationSum = members.reduce(
    (acc, m) => acc + parseAmount(allocation[m.studentId]),
    0,
  )
  const total = parseAmount(totalAmount)
  const mismatch =
    total > 0 && Math.abs(allocationSum - total) > AMOUNT_SUM_TOLERANCE

  const typeOptions = [
    { value: 'fixed_total', label: t('agreement.type.fixed_total') },
    { value: 'per_student', label: t('agreement.type.per_student') },
  ]
  const freqOptions = BILLING_FREQUENCIES.map((f) => ({
    value: f,
    label: t(`agreement.wizard.frequency.${f}`),
  }))

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <label className={labelClass}>
            {t('agreement.wizard.terms.agreementType')}
          </label>
          <Select
            size="sm"
            options={typeOptions}
            value={agreementType}
            onChange={(v) =>
              onChange({ agreementType: (v ?? 'fixed_total') as AgreementType })
            }
          />
        </div>
        <div>
          <label className={labelClass}>
            {t('agreement.wizard.terms.billingFrequency')}
          </label>
          <Select
            size="sm"
            options={freqOptions}
            value={billingFrequency}
            onChange={(v) =>
              onChange({ billingFrequency: (v ?? 'monthly') as FeeFrequency })
            }
          />
        </div>
      </div>

      {/* Covered fee types — multi-select over the backend enum */}
      <div>
        <label className={labelClass}>
          {t('agreement.wizard.terms.coveredFeeTypes')}
        </label>
        <p className="mb-2 text-xs text-[rgb(var(--text-tertiary))]">
          {t('agreement.wizard.terms.coveredFeeTypesHint')}
        </p>
        <div className="flex flex-wrap gap-1.5" data-testid="finance-wizard-feetypes">
          {FEE_TYPES.map((feeType) => {
            const selected = coveredFeeTypes.includes(feeType)
            return (
              <button
                key={feeType}
                type="button"
                onClick={() => toggleFeeType(feeType)}
                aria-pressed={selected}
                className={[
                  'rounded-full border px-2.5 py-1 text-xs transition-colors',
                  selected
                    ? 'border-[rgb(var(--accent-strong)/0.4)] bg-[rgb(var(--accent-soft))] font-medium text-[rgb(var(--accent-strong))]'
                    : 'border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
                ].join(' ')}
              >
                {feeTypeLabel(t, feeType)}
              </button>
            )
          })}
        </div>
      </div>

      {/* Amounts */}
      {agreementType === 'fixed_total' ? (
        <div className="space-y-3">
          <div className="max-w-xs">
            <label className={labelClass}>
              {t('agreement.wizard.terms.totalAmount')}
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={totalAmount}
              onChange={(e) => onChange({ totalAmount: sanitizeAmountInput(e.target.value, totalAmount) })}
              className={inputClass}
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className={labelClass}>
                {t('agreement.wizard.terms.allocation')}
              </span>
              <span
                className={
                  mismatch
                    ? 'text-xs font-medium text-[rgb(var(--state-danger-fg))]'
                    : 'text-xs text-[rgb(var(--text-tertiary))]'
                }
              >
                {format(allocationSum, { decimals: 0 })} /{' '}
                {format(total, { decimals: 0 })}
              </span>
            </div>
            <p className="mb-2 text-xs text-[rgb(var(--text-tertiary))]">
              {t('agreement.wizard.terms.allocationHint')}
            </p>
            <ul className="space-y-1.5">
              {members.map((m) => (
                <li key={m.studentId} className="flex items-center gap-3">
                  <div className="min-w-32 flex-1">
                    <div className="truncate text-sm text-[rgb(var(--text-primary))]">
                      {m.studentName}
                    </div>
                    <div className="text-2xs text-[rgb(var(--text-tertiary))]">
                      <UuidBadge value={m.studentId} />
                    </div>
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={allocation[m.studentId] ?? ''}
                    onChange={(e) => setAllocation(m.studentId, sanitizeAmountInput(e.target.value, allocation[m.studentId] ?? ''))}
                    className={amountInputClass}
                  />
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <div>
          <span className={labelClass}>{t('agreement.wizard.terms.lines')}</span>
          <p className="mb-2 text-xs text-[rgb(var(--text-tertiary))]">
            {t('agreement.wizard.terms.matrixHint')}
          </p>
          {coveredFeeTypes.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[rgb(var(--border-primary))] px-3 py-6 text-center text-xs text-[rgb(var(--text-tertiary))]">
              {t('agreement.wizard.terms.selectFeeTypesFirst')}
            </p>
          ) : (
            <ul className="space-y-2">
              {members.map((m) => (
                <li
                  key={m.studentId}
                  className="rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] p-3"
                >
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="truncate text-sm font-medium text-[rgb(var(--text-primary))]">
                      {m.studentName}
                    </span>
                    <span className="text-2xs text-[rgb(var(--text-tertiary))]">
                      <UuidBadge value={m.studentId} />
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {coveredFeeTypes.map((feeType) => (
                      <div
                        key={feeType}
                        className="flex items-center justify-between gap-3"
                      >
                        <span className="min-w-24 flex-1 truncate text-sm text-[rgb(var(--text-secondary))]">
                          {feeTypeLabel(t, feeType)}
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={cells[cellKey(m.studentId, feeType)] ?? ''}
                          onChange={(e) =>
                            setCell(
                              m.studentId,
                              feeType,
                              sanitizeAmountInput(e.target.value, cells[cellKey(m.studentId, feeType)] ?? ''),
                            )
                          }
                          aria-label={`${m.studentName} — ${feeTypeLabel(t, feeType)}`}
                          className={amountInputClass}
                        />
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Effective dates */}
      <div className="max-w-xl space-y-2">
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ['effectiveFrom', effectiveFrom],
              ['effectiveTo', effectiveTo],
            ] as const
          ).map(([field, value]) => (
            <div key={field}>
              <DateInput
                id={`agreement-${field}`}
                label={t(`agreement.wizard.terms.${field}`)}
                value={value}
                // A changed date needs a fresh acknowledgement.
                onChange={(iso) =>
                  onChange(
                    field === 'effectiveFrom'
                      ? { effectiveFrom: iso, acknowledgeDateWarning: false }
                      : { effectiveTo: iso, acknowledgeDateWarning: false },
                  )
                }
                calendarSystem={settings.calendarSystem}
                today={today}
              />
              {value && (
                <p
                  data-testid={`agreement-${field}-echo`}
                  className="mt-1 text-xs tabular-nums text-[rgb(var(--text-tertiary))]"
                >
                  {agreementDateEcho(t, value, settings)}
                </p>
              )}
            </div>
          ))}
        </div>
        {effectiveFrom && effectiveTo && effectiveTo > effectiveFrom && (
          <p className="text-xs text-[rgb(var(--text-secondary))]">
            {t('agreement.wizard.terms.termLength', {
              count: isoDaysBetween(effectiveFrom, effectiveTo),
            })}
          </p>
        )}
        {dateError && (
          <p role="alert" className="text-xs text-[rgb(var(--state-danger-fg))]">
            {dateError}
          </p>
        )}
        {dateWarning && (
          <div className="rounded-lg border border-[rgb(var(--state-warning-border))] bg-[rgb(var(--state-warning-bg)/0.12)] px-3 py-2 text-xs text-[rgb(var(--text-secondary))]">
            <p>{t('agreement.wizard.terms.dateWarning')}</p>
            <Checkbox
              size="sm"
              className="mt-1.5"
              checked={acknowledgeDateWarning}
              onChange={(e) => onChange({ acknowledgeDateWarning: e.target.checked })}
              label={t('agreement.wizard.terms.acknowledgeDateWarning')}
            />
          </div>
        )}
      </div>

      {/* Notes (optional, ≤500) */}
      <div>
        <label className={labelClass}>{t('agreement.wizard.terms.notes')}</label>
        <textarea
          value={notes}
          onChange={(e) => onChange({ notes: e.target.value })}
          placeholder={t('agreement.wizard.terms.notesPlaceholder')}
          maxLength={MAX_NOTES_LENGTH}
          rows={3}
          className={`${inputClass} resize-none`}
        />
      </div>
    </div>
  )
}
