/**
 * New agreement · Fees and amounts, Term and payment plan, Name and notes.
 *
 * Each fee type shows the school's standard rate for the chosen students'
 * grades (from Fee Structures), so the operator sees what the deal replaces;
 * a taxed fee type cannot be covered and says why. A fixed total splits
 * evenly in one click and shows what is left to split; per-student amounts
 * are a student × fee type grid with totals. Dates are picked in the school's
 * calendar, echoed in both, and a BS year typed as AD is offered converted.
 */

import { Check } from 'lucide-react'
import { Button, Checkbox, DateInput, Field, Input, Textarea, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useCurrency } from '@edforge/types/use-currency'
import type { AgreementType, FeeFrequency, FeeStructure, FeeType } from '@edforge/types'
import type { AcademicYearOption } from '@edforge/finance-services'
import { bsToGregorian } from '@edforge/date-utils'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { FEE_TYPES, feeTypeLabel } from '../../shared/fee-types'
import { sanitizeAmountInput } from '../../../utils/amount'
import { formatDate } from '../../../utils/format-date'
import { SectionHead, sectionClass } from './AgreementStudentsSection'
import { looksLikeBsYear, splitEvenly, standardRate } from './fee-rates'
import {
  AMOUNT_SUM_TOLERANCE,
  BILLING_FREQUENCIES,
  MAX_NOTES_LENGTH,
  MAX_TITLE_LENGTH,
  agreementDateEcho,
  cellKey,
  parseAmount,
  termDays,
  type WizardState,
} from './wizard-types'

type Patch = (patch: Partial<WizardState>) => void

const PLAN_ORDER: FeeFrequency[] = ['monthly', 'quarterly', 'annual', 'one_time']

function amountString(n: number): string {
  return n.toFixed(2)
}

// ============================================================================
// 3 · FEES AND AMOUNTS
// ============================================================================

export function AgreementFeesSection({
  state,
  structures,
  showErrors,
  onChange,
}: {
  state: WizardState
  structures: FeeStructure[]
  showErrors: boolean
  onChange: Patch
}) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)
  const grades = [...new Set(state.members.map((m) => m.gradeLevel).filter((g): g is string => !!g))]
  const { members, coveredFeeTypes } = state

  const toggle = (feeType: FeeType) =>
    onChange({
      coveredFeeTypes: coveredFeeTypes.includes(feeType)
        ? coveredFeeTypes.filter((f) => f !== feeType)
        : [...coveredFeeTypes, feeType],
    })

  const rateText = (feeType: FeeType): { text: string; taxed: boolean } => {
    const rate = standardRate(structures, feeType, grades)
    if (rate.taxed) return { text: t('agreement.form.fees.taxed'), taxed: true }
    if (rate.amounts.length === 0) return { text: t('agreement.form.fees.noRate'), taxed: false }
    const amount = rate.amounts.length === 1
      ? format(rate.amounts[0], { decimals: 0 })
      : `${format(rate.amounts[0], { decimals: 0 })}–${format(rate.amounts[rate.amounts.length - 1], { decimals: 0 })}`
    return {
      text: rate.frequency
        ? t('agreement.form.fees.rate', { amount, plan: t(`agreement.wizard.frequency.${rate.frequency}`, { defaultValue: rate.frequency }) })
        : t('agreement.form.fees.rateNoPlan', { amount }),
      taxed: false,
    }
  }

  const total = parseAmount(state.totalAmount)
  const allocated = members.reduce((sum, m) => sum + parseAmount(state.allocation[m.studentId]), 0)
  const left = Math.round((total - allocated) * 100) / 100
  const splitOk = total > 0 && Math.abs(left) <= AMOUNT_SUM_TOLERANCE

  return (
    <section className={sectionClass}>
      <SectionHead n={3} title={t('agreement.form.fees.title')} hint={t('agreement.form.fees.hint')} />
      <div className="space-y-5 px-4 py-4 sm:px-5">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('agreement.form.fees.replaces')}</legend>
          <div className="flex flex-wrap gap-2" data-testid="finance-wizard-feetypes">
            {FEE_TYPES.map((feeType) => {
              const on = coveredFeeTypes.includes(feeType)
              const { text, taxed } = rateText(feeType)
              return (
                <button
                  key={feeType}
                  type="button"
                  aria-pressed={on}
                  disabled={taxed && !on}
                  onClick={() => toggle(feeType)}
                  className={cn(
                    'flex min-h-14 flex-[1_1_160px] flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-left transition-colors',
                    on
                      ? 'border-[rgb(var(--action-primary-bg))] bg-[rgb(var(--state-success-bg))] ring-1 ring-inset ring-[rgb(var(--action-primary-bg))]'
                      : 'border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] hover:bg-[rgb(var(--background-tertiary))]',
                    taxed && !on && 'cursor-not-allowed bg-[rgb(var(--background-secondary))] opacity-80 hover:bg-[rgb(var(--background-secondary))]',
                  )}
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-[rgb(var(--text-primary))]">
                    {on && <Check className="h-3.5 w-3.5 text-[rgb(var(--action-primary-bg))]" aria-hidden="true" />}
                    {feeTypeLabel(t, feeType)}
                  </span>
                  <span className="text-xs text-[rgb(var(--text-tertiary))]">{text}</span>
                </button>
              )
            })}
          </div>
          <p className={cn('mt-2 text-xs', showErrors && coveredFeeTypes.length === 0 ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-tertiary))]')}>
            {showErrors && coveredFeeTypes.length === 0 ? t('agreement.wizard.validation.feeTypesRequired') : t('agreement.form.fees.ratesFrom')}
          </p>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('agreement.form.fees.how')}</legend>
          <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={t('agreement.form.fees.how')}>
            {(['fixed_total', 'per_student'] as AgreementType[]).map((type) => {
              const on = state.agreementType === type
              return (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => onChange({ agreementType: type })}
                  className={cn(
                    'flex flex-[1_1_240px] items-start gap-3 rounded-lg border px-3.5 py-3 text-left',
                    on
                      ? 'border-[rgb(var(--action-primary-bg))] bg-[rgb(var(--state-success-bg))] ring-1 ring-inset ring-[rgb(var(--action-primary-bg))]'
                      : 'border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] hover:bg-[rgb(var(--background-tertiary))]',
                  )}
                >
                  <span className={cn('mt-0.5 grid h-4 w-4 flex-none place-items-center rounded-full border-[1.5px]', on ? 'border-[rgb(var(--action-primary-bg))]' : 'border-[rgb(var(--text-disabled))]')} aria-hidden="true">
                    {on && <span className="h-2.5 w-2.5 rounded-full bg-[rgb(var(--action-primary-bg))]" />}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-[rgb(var(--text-primary))]">{t(`agreement.form.fees.${type}`)}</span>
                    <span className="mt-0.5 block text-xs text-[rgb(var(--text-tertiary))]">{t(`agreement.form.fees.${type}Hint`)}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </fieldset>

        {state.agreementType === 'fixed_total' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <Field
                className="w-full max-w-72"
                controlId="new-agreement-total"
                label={t('agreement.form.fees.total')}
                required
                error={showErrors && !(total > 0) ? t('agreement.wizard.validation.totalRequired') : undefined}
              >
                <Input
                  inputMode="decimal"
                  prefix={settings.currency}
                  value={state.totalAmount}
                  onChange={(e) => onChange({ totalAmount: sanitizeAmountInput(e.target.value, state.totalAmount) })}
                />
              </Field>
              <p className="pb-2.5 text-xs text-[rgb(var(--text-tertiary))]">{t('agreement.form.fees.totalHint')}</p>
            </div>

            {members.length > 0 && (
              <div>
                <div className="flex flex-wrap items-center gap-2 pb-1.5">
                  <span className="text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('agreement.form.fees.split')}</span>
                  <span className="flex-1" />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!(total > 0)}
                    onClick={() => {
                      const shares = splitEvenly(total, members.length)
                      onChange({ allocation: Object.fromEntries(members.map((m, i) => [m.studentId, amountString(shares[i])])) })
                    }}
                  >
                    {t('agreement.form.fees.splitEvenly')}
                  </Button>
                </div>
                <ul>
                  {members.map((m) => {
                    const share = parseAmount(state.allocation[m.studentId])
                    return (
                      <li key={m.studentId} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[rgb(var(--border-primary))] py-2">
                        <label htmlFor={`share-${m.studentId}`} className="min-w-0 flex-[1_1_200px] text-sm font-medium text-[rgb(var(--text-primary))]">
                          {m.studentName}
                          {m.gradeLevel && <span className="font-normal text-[rgb(var(--text-tertiary))]"> · {t('studentAccount.page.grade', { grade: m.gradeLevel })}</span>}
                          {m.studentNumber && <span className="block font-mono text-xs font-normal text-[rgb(var(--text-tertiary))]">{m.studentNumber}</span>}
                        </label>
                        <span className="w-12 text-right text-xs tabular-nums text-[rgb(var(--text-tertiary))]">
                          {total > 0 && share > 0 ? `${Math.round((share / total) * 100)}%` : ''}
                        </span>
                        <div className="w-44">
                          <Input
                            id={`share-${m.studentId}`}
                            inputMode="decimal"
                            prefix={settings.currency}
                            className="text-right"
                            value={state.allocation[m.studentId] ?? ''}
                            onChange={(e) => onChange({ allocation: { ...state.allocation, [m.studentId]: sanitizeAmountInput(e.target.value, state.allocation[m.studentId] ?? '') } })}
                          />
                        </div>
                      </li>
                    )
                  })}
                </ul>
                {total > 0 && (
                  <div
                    role="status"
                    className={cn(
                      'mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm',
                      splitOk ? 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]' : 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
                    )}
                  >
                    {splitOk && <Check className="h-4 w-4" aria-hidden="true" />}
                    <span className="flex-1">{t(splitOk ? 'agreement.form.fees.splitOk' : left > 0 ? 'agreement.form.fees.splitShort' : 'agreement.form.fees.splitOver')}</span>
                    <span className="font-semibold tabular-nums">{left < 0 ? t('agreement.form.fees.over', { amount: format(-left) }) : t('agreement.form.fees.left', { amount: format(left) })}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : coveredFeeTypes.length === 0 || members.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[rgb(var(--border-primary))] px-3 py-5 text-center text-sm text-[rgb(var(--text-tertiary))]">
            {t('agreement.form.fees.gridEmpty')}
          </p>
        ) : (
          <PerStudentGrid state={state} showErrors={showErrors} onChange={onChange} />
        )}
      </div>
    </section>
  )
}

function PerStudentGrid({ state, showErrors, onChange }: { state: WizardState; showErrors: boolean; onChange: Patch }) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)
  const { members, coveredFeeTypes, cells } = state
  const value = (studentId: string, ft: FeeType) => cells[cellKey(studentId, ft)] ?? ''
  const th = 'whitespace-nowrap bg-[rgb(var(--background-secondary))] px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
  return (
    <div>
      <p className="mb-2 text-xs text-[rgb(var(--text-tertiary))]">{t('agreement.wizard.terms.matrixHint')}</p>
      <div className="overflow-x-auto rounded-lg border border-[rgb(var(--border-primary))]">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left">
              <th className={th}>{t('agreement.detail.student')}</th>
              {coveredFeeTypes.map((ft) => <th key={ft} className={cn(th, 'text-right')}>{feeTypeLabel(t, ft)}</th>)}
              <th className={cn(th, 'text-right')}>{t('agreement.form.fees.studentTotal')}</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.studentId} className="border-t border-[rgb(var(--border-primary))]">
                <td className="px-3 py-2 font-medium text-[rgb(var(--text-primary))]">
                  {m.studentName}
                  <span className="block text-xs font-normal text-[rgb(var(--text-tertiary))]">
                    {[m.gradeLevel && t('studentAccount.page.grade', { grade: m.gradeLevel }), m.studentNumber].filter(Boolean).join(' · ')}
                  </span>
                </td>
                {coveredFeeTypes.map((ft) => {
                  const missing = showErrors && !(parseAmount(value(m.studentId, ft)) > 0)
                  return (
                    <td key={ft} className="w-40 px-3 py-2">
                      <Input
                        inputMode="decimal"
                        aria-label={`${m.studentName} · ${feeTypeLabel(t, ft)}`}
                        className="text-right"
                        invalid={missing}
                        value={value(m.studentId, ft)}
                        onChange={(e) => onChange({ cells: { ...cells, [cellKey(m.studentId, ft)]: sanitizeAmountInput(e.target.value, value(m.studentId, ft)) } })}
                      />
                    </td>
                  )
                })}
                <td className="px-3 py-2 text-right font-semibold tabular-nums">
                  {format(coveredFeeTypes.reduce((s, ft) => s + parseAmount(value(m.studentId, ft)), 0))}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] font-semibold">
              <td className="px-3 py-2">{t('agreement.form.fees.termTotal')}</td>
              {coveredFeeTypes.map((ft) => (
                <td key={ft} className="px-3 py-2 text-right tabular-nums">{format(members.reduce((s, m) => s + parseAmount(value(m.studentId, ft)), 0))}</td>
              ))}
              <td className="px-3 py-2 text-right tabular-nums">
                {format(members.reduce((s, m) => s + coveredFeeTypes.reduce((x, ft) => x + parseAmount(value(m.studentId, ft)), 0), 0))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-2 text-xs text-[rgb(var(--text-tertiary))]">{t('agreement.form.fees.gridNote')}</p>
    </div>
  )
}

// ============================================================================
// 4 · TERM AND PAYMENT PLAN
// ============================================================================

export function AgreementTermSection({
  state,
  today,
  academicYear,
  dateWarning,
  dateErrors,
  onChange,
}: {
  state: WizardState
  today: string
  academicYear?: AcademicYearOption
  dateWarning: boolean
  /** The message per date field, for a refusal the operator should see now. */
  dateErrors: Partial<Record<'effectiveFrom' | 'effectiveTo', string>>
  onChange: Patch
}) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  const { effectiveFrom, effectiveTo } = state
  const setDates = (from: string, to: string) => onChange({ effectiveFrom: from, effectiveTo: to, acknowledgeDateWarning: false })
  const restStart = academicYear && today > academicYear.startDate && today < academicYear.endDate ? today : undefined

  return (
    <section className={sectionClass}>
      <SectionHead n={4} title={t('agreement.form.term.title')} hint={t('agreement.form.term.hint')} />
      <div className="space-y-4 px-4 py-4 sm:px-5">
        {academicYear && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[rgb(var(--text-tertiary))]">{t('agreement.form.term.quickPick')}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => setDates(academicYear.startDate.slice(0, 10), academicYear.endDate.slice(0, 10))}>
              {t('agreement.form.term.academicYear', {
                name: academicYear.name,
                from: formatDate(academicYear.startDate, settings),
                to: formatDate(academicYear.endDate, settings),
              })}
            </Button>
            {restStart && (
              <Button type="button" size="sm" variant="outline" onClick={() => setDates(restStart, academicYear.endDate.slice(0, 10))}>
                {t('agreement.form.term.restOfYear')}
              </Button>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          {(['effectiveFrom', 'effectiveTo'] as const).map((field) => {
            const value = state[field]
            const error = dateErrors[field]
            return (
              <div key={field} className="min-w-0 flex-[1_1_220px]">
                <DateInput
                  id={`agreement-${field}`}
                  label={t(field === 'effectiveFrom' ? 'agreement.form.term.starts' : 'agreement.form.term.ends')}
                  value={value}
                  onChange={(iso) => onChange(field === 'effectiveFrom' ? { effectiveFrom: iso, acknowledgeDateWarning: false } : { effectiveTo: iso, acknowledgeDateWarning: false })}
                  calendarSystem={settings.calendarSystem}
                  today={today}
                  error={error}
                />
                {value && !error && (
                  <p data-testid={`agreement-${field}-echo`} className="mt-1 text-xs tabular-nums text-[rgb(var(--text-tertiary))]">
                    {agreementDateEcho(t, value, settings)}
                  </p>
                )}
                {value && error && looksLikeBsYear(value) && (
                  <BsYearFix iso={value} onUse={(ad) => onChange(field === 'effectiveFrom' ? { effectiveFrom: ad } : { effectiveTo: ad })} />
                )}
              </div>
            )
          })}
        </div>
        {effectiveFrom && effectiveTo && effectiveTo > effectiveFrom && !dateErrors.effectiveTo && (
          <p className="text-xs text-[rgb(var(--text-secondary))]">{t('agreement.wizard.terms.termLength', { count: termDays(effectiveFrom, effectiveTo) })}</p>
        )}
        {dateWarning && (
          <div className="rounded-lg bg-[rgb(var(--state-warning-bg))] px-3 py-2 text-sm text-[rgb(var(--state-warning-fg))]">
            <p>{t('agreement.wizard.terms.dateWarning')}</p>
            <Checkbox
              size="sm"
              className="mt-1.5"
              checked={state.acknowledgeDateWarning}
              onChange={(e) => onChange({ acknowledgeDateWarning: e.target.checked })}
              label={t('agreement.wizard.terms.acknowledgeDateWarning')}
            />
          </div>
        )}

        <fieldset>
          <legend className="text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('agreement.form.term.plan')}</legend>
          <p className="mb-2 mt-0.5 text-xs text-[rgb(var(--text-tertiary))]">{t('agreement.form.term.planHint')}</p>
          <div role="radiogroup" aria-label={t('agreement.form.term.plan')} className="inline-flex flex-wrap gap-0.5 rounded-lg bg-[rgb(var(--background-tertiary))] p-0.5">
            {PLAN_ORDER.filter((f) => BILLING_FREQUENCIES.includes(f)).map((f) => {
              const on = state.billingFrequency === f
              return (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => onChange({ billingFrequency: f })}
                  className={cn(
                    'h-9 rounded-md px-3.5 text-sm',
                    on ? 'bg-[rgb(var(--background-primary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'text-[rgb(var(--text-secondary))]',
                  )}
                >
                  {t(`agreement.wizard.frequency.${f}`)}
                </button>
              )
            })}
          </div>
        </fieldset>
      </div>
    </section>
  )
}

/** "That year is in Bikram Sambat" with a one-click conversion to AD. */
function BsYearFix({ iso, onUse }: { iso: string; onUse: (ad: string) => void }) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  let ad: string | null = null
  try {
    const [y, m, d] = iso.split('-').map(Number)
    ad = bsToGregorian(y, m, d).slice(0, 10)
  } catch {
    ad = null
  }
  if (!ad) return null
  return (
    <Button type="button" size="sm" variant="outline" className="mt-1.5" onClick={() => onUse(ad!)}>
      {t('agreement.form.term.useAd', { ad: formatDate(ad, settings), bs: iso.replace(/-/g, '/') })}
    </Button>
  )
}

// ============================================================================
// 5 · NAME AND NOTES
// ============================================================================

export function AgreementNameSection({
  state,
  suggestion,
  showErrors,
  onChange,
}: {
  state: WizardState
  suggestion: string
  showErrors: boolean
  onChange: Patch
}) {
  const { t } = useTranslation('payments')
  return (
    <section className={sectionClass}>
      <SectionHead n={5} title={t('agreement.form.name.title')} hint={t('agreement.form.name.hint')} />
      <div className="space-y-4 px-4 py-4 sm:px-5">
        <Field
          controlId="new-agreement-title"
          label={t('agreement.form.name.name')}
          required
          error={showErrors && !state.title.trim() ? t('agreement.wizard.validation.titleRequired') : undefined}
          helperText={t('agreement.form.name.onInvoices', {
            line: state.agreementType === 'per_student' && state.coveredFeeTypes.length > 0
              ? t('agreement.form.name.invoiceLinePerFee', { title: state.title.trim() || suggestion || '…', fee: feeTypeLabel(t, state.coveredFeeTypes[0]) })
              : t('agreement.form.name.invoiceLine', { title: state.title.trim() || suggestion || '…' }),
          })}
        >
          <Input value={state.title} maxLength={MAX_TITLE_LENGTH} placeholder={suggestion} onChange={(e) => onChange({ title: e.target.value })} />
        </Field>
        {!state.title.trim() && suggestion && (
          <Button type="button" size="sm" variant="outline" onClick={() => onChange({ title: suggestion })}>
            {t('agreement.form.name.useSuggestion', { title: suggestion })}
          </Button>
        )}
        <Field controlId="new-agreement-notes" label={t('agreement.form.name.notes')} optionalText={t('agreement.form.name.staffOnly')}>
          <Textarea
            rows={3}
            maxLength={MAX_NOTES_LENGTH}
            showCharacterCount
            placeholder={t('agreement.form.name.notesPlaceholder')}
            value={state.notes}
            onChange={(e) => onChange({ notes: e.target.value })}
          />
        </Field>
      </div>
    </section>
  )
}
