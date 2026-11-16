/**
 * New agreement: one page in five sections (Students, Payer, Fees and
 * amounts, Term and payment plan, Name and notes) beside a live summary that
 * carries the checks the server runs, so a refusal on Save is rare. Saving
 * creates a draft and opens its page; a tenant admin activates it there.
 *
 * Validation and the request body come from wizard-types (the client mirror
 * of the server's rules). Errors show once a field has something in it or
 * after Save is pressed, never on an empty form. The server's refusals map
 * back to the field they concern: dates to the date fields, an overlap to the
 * students, anything else to the summary.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useQueries } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Check, Circle, Loader2, X } from 'lucide-react'
import { Button, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { useCurrency } from '@edforge/types/use-currency'
import type { AgreementDetail, FeeFrequency, FeeType, StudentAgreementSummary } from '@edforge/types'
import {
  agreementKeys,
  getStudentAgreementSummary,
  useCreateAgreement,
  useAgreement,
  useCurrentAcademicYear,
  useFeeStructures,
} from '@edforge/finance-services'
import { AGREEMENT_MAX_TERM_DAYS, agreementDateRefusal } from '@aibrains/shared-types'
import { extractApiErrorCode, extractApiMessage, extractValidationErrors } from '../../../lib/api-validation-errors'
import { AGREEMENT_DATE_REFUSAL_KEYS, AGREEMENT_DATE_WARNING, agreementDateRefusalFromError } from '../../../lib/agreement-errors'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { schoolIsoDate } from '../../../utils/school-date'
import { formatDate } from '../../../utils/format-date'
import { feeTypeLabel } from '../../shared/fee-types'
import { AgreementPayerSection, AgreementStudentsSection, type MemberConflict } from './AgreementStudentsSection'
import { AgreementFeesSection, AgreementNameSection, AgreementTermSection } from './AgreementTermsSections'
import { standardRate } from './fee-rates'
import {
  AMOUNT_SUM_TOLERANCE,
  buildCreateDto,
  cellKey,
  dateWarningApplies,
  initialWizardState,
  parseAmount,
  pruneCells,
  suggestTitle,
  termDays,
  validateStep1,
  validateStep2,
  type WizardState,
} from './wizard-types'

type DateField = 'effectiveFrom' | 'effectiveTo'

export interface AgreementCreateFormProps {
  schoolId: string
  /** "New agreement for these students": start from this agreement's students, payer, family, fees and plan. */
  fromAgreementId?: string
  onComplete: (agreementId: string) => void
  cancelTo?: string
}

function errorStatus(err: unknown): number | undefined {
  return (err as { response?: { status?: number } } | undefined)?.response?.status
}

/** Two date ranges share a day. */
function overlaps(aFrom: string, aTo: string, bFrom: string, bTo: string): boolean {
  return aFrom <= bTo && bFrom <= aTo
}

export function AgreementCreateForm({ schoolId, fromAgreementId, onComplete, cancelTo = '/agreements' }: AgreementCreateFormProps) {
  const { t } = useTranslation('payments')
  const canManage = usePermission('manage', 'billing', schoolId)
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)
  const today = schoolIsoDate(settings.timezone)
  const createMutation = useCreateAgreement(schoolId)
  const { data: structures } = useFeeStructures(schoolId)
  const { data: academicYear } = useCurrentAcademicYear(schoolId)

  const [state, setState] = useState<WizardState>(() => ({ ...initialWizardState(), billingFrequency: 'annual' }))
  const [tried, setTried] = useState(false)
  const [serverErrors, setServerErrors] = useState<string[]>([])
  const [serverDateError, setServerDateError] = useState<{ field: DateField; message: string } | undefined>()
  const [serverDateWarning, setServerDateWarning] = useState(false)

  const patch = (p: Partial<WizardState>) => {
    if (p.effectiveFrom !== undefined || p.effectiveTo !== undefined) {
      setServerDateError(undefined)
      setServerDateWarning(false)
    }
    setServerErrors([])
    setState((prev) => {
      const next = { ...prev, ...p }
      if (p.members !== undefined || p.coveredFeeTypes !== undefined) {
        next.cells = pruneCells(next.cells, next.members, next.coveredFeeTypes)
      }
      return next
    })
  }

  // "New agreement for these students": start from that agreement once it loads.
  const { data: source } = useAgreement(schoolId, fromAgreementId ?? '')
  const prefilled = useRef(false)
  useEffect(() => {
    if (prefilled.current || !fromAgreementId || !source) return
    prefilled.current = true
    const detail = source as AgreementDetail
    const named = new Map((detail.students ?? []).map((st) => [st.studentId, st]))
    patch({
      members: detail.studentIds.flatMap((id) => {
        const st = named.get(id)
        return st?.resolved && st.name
          ? [{ studentId: id, studentName: st.name, ...(st.gradeLevel && { gradeLevel: st.gradeLevel }), ...(st.studentNumber && { studentNumber: st.studentNumber }) }]
          : []
      }),
      payerName: detail.payer.name,
      payerPhone: detail.payer.phone ?? '',
      payerEmail: detail.payer.email ?? '',
      familyId: detail.familyId ?? '',
      coveredFeeTypes: detail.coveredFeeTypes as FeeType[],
      billingFrequency: detail.billingFrequency as FeeFrequency,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source])

  // A student already on an agreement in force, or a draft, for these dates.
  const summaries = useQueries({
    queries: state.members.map((m) => ({
      queryKey: agreementKeys.studentSummary(schoolId, m.studentId),
      queryFn: () => getStudentAgreementSummary(m.studentId, schoolId),
      enabled: !!schoolId,
      staleTime: 30 * 1000,
    })),
  })
  const conflicts = useMemo(() => {
    const out = new Map<string, MemberConflict>()
    state.members.forEach((m, i) => {
      const items = (summaries[i]?.data as StudentAgreementSummary | undefined)?.items ?? []
      const from = state.effectiveFrom || today
      const to = state.effectiveTo || '9999-12-31'
      const clash = items.find((a) => (a.status === 'active' || a.status === 'draft') && a.effectiveTo >= today && overlaps(from, to, a.effectiveFrom, a.effectiveTo))
      if (clash) out.set(m.studentId, { agreementId: clash.agreementId, title: clash.title, effectiveTo: formatDate(clash.effectiveTo, settings) })
    })
    return out
  }, [summaries, state.members, state.effectiveFrom, state.effectiveTo, today, settings])
  const conflictsLoading = summaries.some((q) => q.isLoading)

  const step1 = useMemo(() => validateStep1(state), [state])
  const step2 = useMemo(() => validateStep2(state, today, serverDateWarning), [state, today, serverDateWarning])
  const dateWarning = serverDateWarning || dateWarningApplies(state, today)

  // A date refusal shows as soon as both dates are in.
  const dateErrors: Partial<Record<DateField, string>> = {}
  if (state.effectiveFrom && state.effectiveTo) {
    const refusal = agreementDateRefusal({ effectiveFrom: state.effectiveFrom, effectiveTo: state.effectiveTo }, today)
    if (refusal) {
      const key = AGREEMENT_DATE_REFUSAL_KEYS[refusal.code]
      dateErrors[refusal.field] = refusal.code === 'AGREEMENT_TERM_TOO_LONG' ? t(key, { max: AGREEMENT_MAX_TERM_DAYS }) : t(key)
    }
  } else if (tried) {
    if (!state.effectiveFrom) dateErrors.effectiveFrom = t('agreement.form.term.required')
    if (!state.effectiveTo) dateErrors.effectiveTo = t('agreement.form.term.required')
  }
  if (serverDateError) dateErrors[serverDateError.field] = serverDateError.message

  // The server refuses a fee type any active fee structure taxes; a prefill can bring one in.
  const taxedFees = state.coveredFeeTypes.filter((ft) => standardRate(structures ?? [], ft, []).taxed)
  const errors = [
    ...[...step1.errors, ...step2.errors].map((e) => t(e.key, e.params)),
    ...(taxedFees.length > 0 ? [t('agreement.form.summary.taxedError', { fees: taxedFees.map((ft) => feeTypeLabel(t, ft)).join(', '), count: taxedFees.length })] : []),
  ]
  const canSave = step1.ok && step2.ok && conflicts.size === 0 && !serverDateError && taxedFees.length === 0

  const submit = async () => {
    setTried(true)
    if (!canSave || !canManage) return
    setServerErrors([])
    try {
      const created = await createMutation.mutateAsync(buildCreateDto(state, settings.currency))
      toast.success(t('agreement.created'))
      onComplete(created.id)
    } catch (err) {
      const code = extractApiErrorCode(err)
      const refusal = agreementDateRefusalFromError(err)
      if (refusal) {
        setServerDateError({
          field: refusal.field,
          message: refusal.key.endsWith('termTooLong') ? t(refusal.key, { max: AGREEMENT_MAX_TERM_DAYS }) : t(refusal.key),
        })
        return
      }
      if (code === AGREEMENT_DATE_WARNING) {
        setServerDateWarning(true)
        return
      }
      const validation = extractValidationErrors(err)
      if (validation.length > 0) {
        setServerErrors(validation.map((e) => e.message))
        return
      }
      if (code === 'AGREEMENT_OVERLAP') {
        const message = extractApiMessage(err)
        setServerErrors([t('agreement.wizard.overlapConflict'), ...(message ? [message] : [])])
        return
      }
      const message = extractApiMessage(err)
      if (message && errorStatus(err) === 400) {
        setServerErrors([message])
        return
      }
      toast.error(message ?? t('agreement.wizard.createFailed'))
    }
  }

  const suggestion = suggestTitle(state.members, academicYear?.name, state.familyName)

  return (
    <div className="flex flex-wrap items-start gap-5">
      <form
        className="flex min-w-0 flex-[999_1_560px] flex-col gap-4"
        aria-label={t('agreement.wizard.title')}
        // Save is the summary's button; Enter in a field (the student search) must not save.
        onSubmit={(e) => e.preventDefault()}
      >
        <AgreementStudentsSection schoolId={schoolId} state={state} conflicts={conflicts} showErrors={tried} onChange={patch} />
        <AgreementPayerSection state={state} showErrors={tried} onChange={patch} />
        <AgreementFeesSection state={state} structures={structures ?? []} showErrors={tried} onChange={patch} />
        <AgreementTermSection state={state} today={today} academicYear={academicYear ?? undefined} dateWarning={dateWarning} dateErrors={dateErrors} onChange={patch} />
        <AgreementNameSection state={state} suggestion={suggestion} showErrors={tried} onChange={patch} />
      </form>

      <aside aria-label={t('agreement.form.summary.title')} className="flex max-w-full flex-[1_1_320px] flex-col gap-3 lg:sticky lg:top-4">
        <AgreementCreateSummary
          state={state}
          suggestion={suggestion}
          format={format}
          conflicts={conflicts}
          conflictsLoading={conflictsLoading}
          dateErrors={dateErrors}
          taxedFees={taxedFees}
          tried={tried}
          errors={[...errors, ...serverErrors, ...(conflicts.size > 0 ? [t('agreement.form.summary.clashError', { count: conflicts.size })] : [])]}
          saving={createMutation.isPending}
          canManage={canManage}
          cancelTo={cancelTo}
          onSave={() => void submit()}
        />
      </aside>
    </div>
  )
}

function AgreementCreateSummary({
  state,
  suggestion,
  format,
  conflicts,
  conflictsLoading,
  dateErrors,
  taxedFees,
  tried,
  errors,
  saving,
  canManage,
  cancelTo,
  onSave,
}: {
  state: WizardState
  suggestion: string
  format: (n: number, o?: { decimals?: number }) => string
  conflicts: Map<string, MemberConflict>
  conflictsLoading: boolean
  dateErrors: Partial<Record<DateField, string>>
  taxedFees: FeeType[]
  tried: boolean
  errors: string[]
  saving: boolean
  canManage: boolean
  cancelTo: string
  onSave: () => void
}) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  const { members, coveredFeeTypes } = state
  // Paisa when there are any: 1,000.50 + 1,000.50 must not read as 1,001 + 1,001.
  const money = (n: number) => format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 })
  const fixed = state.agreementType === 'fixed_total'
  const share = (id: string) =>
    fixed ? parseAmount(state.allocation[id]) : coveredFeeTypes.reduce((s, ft) => s + parseAmount(state.cells[cellKey(id, ft)]), 0)
  const total = fixed ? parseAmount(state.totalAmount) : members.reduce((s, m) => s + share(m.studentId), 0)
  const allocated = members.reduce((s, m) => s + share(m.studentId), 0)
  const amountsOk = members.length > 0 && total > 0 && (fixed
    ? Math.abs(allocated - total) <= AMOUNT_SUM_TOLERANCE && members.every((m) => share(m.studentId) > 0)
    : members.every((m) => coveredFeeTypes.every((ft) => parseAmount(state.cells[cellKey(m.studentId, ft)]) > 0)))
  const datesIn = !!state.effectiveFrom && !!state.effectiveTo
  const termOk = datesIn && !dateErrors.effectiveFrom && !dateErrors.effectiveTo
  const fees = coveredFeeTypes.map((ft) => feeTypeLabel(t, ft)).join(', ')

  const checks: Array<{ ok: boolean; label: string }> = [
    { ok: members.length > 0, label: members.length > 0 ? t('agreement.form.summary.students', { count: members.length }) : t('agreement.form.summary.noStudents') },
    { ok: amountsOk, label: fixed ? t('agreement.form.summary.sharesAddUp', { total: money(total) }) : t('agreement.form.summary.everyPrice') },
    { ok: termOk, label: termOk ? t('agreement.form.summary.term', { count: termDays(state.effectiveFrom, state.effectiveTo), max: AGREEMENT_MAX_TERM_DAYS }) : t('agreement.form.summary.termPending') },
    { ok: members.length > 0 && !conflictsLoading && conflicts.size === 0, label: t('agreement.form.summary.noClash') },
    {
      ok: coveredFeeTypes.length > 0 && taxedFees.length === 0,
      label: taxedFees.length > 0
        ? t('agreement.form.summary.taxedError', { fees: taxedFees.map((ft) => feeTypeLabel(t, ft)).join(', '), count: taxedFees.length })
        : coveredFeeTypes.length > 0 ? t('agreement.form.summary.noTax', { fees, count: coveredFeeTypes.length }) : t('agreement.form.summary.noFees'),
    },
  ]

  return (
    <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
      <div className="border-b border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-3.5">
        <div className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('agreement.form.summary.title')}</div>
        <div className="mt-1 text-base font-semibold text-[rgb(var(--text-primary))]">{state.title.trim() || suggestion || t('agreement.form.summary.untitled')}</div>
        {state.payerName.trim() && <div className="text-xs text-[rgb(var(--text-tertiary))]">{t('agreement.page.paidBy', { name: state.payerName.trim() })}</div>}
      </div>
      <div className="px-4 pb-1.5 pt-3.5">
        <div className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{money(total)}</div>
        <div className="text-xs text-[rgb(var(--text-tertiary))]">
          {fees ? t('agreement.page.figures.agreedSub', { fees, count: members.length }) : t('agreement.form.summary.noFees')}
        </div>
      </div>
      {members.length > 0 && (
        <dl className="mt-2 border-t border-[rgb(var(--border-primary))] py-1">
          {members.map((m) => (
            <div key={m.studentId} className="flex justify-between gap-3 px-4 py-1.5 text-sm">
              <dt className="min-w-0 text-[rgb(var(--text-secondary))]">
                <span className="block truncate">{m.studentName}</span>
                {m.studentNumber && <span className="block font-mono text-xs text-[rgb(var(--text-tertiary))]">{m.studentNumber}</span>}
              </dt>
              <dd className="font-medium tabular-nums text-[rgb(var(--text-primary))]">{money(share(m.studentId))}</dd>
            </div>
          ))}
        </dl>
      )}
      <dl className="border-t border-[rgb(var(--border-primary))] py-1 text-sm">
        <div className="flex justify-between gap-3 px-4 py-1.5">
          <dt className="text-[rgb(var(--text-tertiary))]">{t('agreement.form.summary.termLabel')}</dt>
          <dd className="text-right font-medium">{datesIn ? `${formatDate(state.effectiveFrom, settings)} – ${formatDate(state.effectiveTo, settings)}` : '—'}</dd>
        </div>
        <div className="flex justify-between gap-3 px-4 py-1.5">
          <dt className="text-[rgb(var(--text-tertiary))]">{t('agreement.page.terms.paymentPlan')}</dt>
          <dd className="font-medium">{t(`agreement.wizard.frequency.${state.billingFrequency}`)}</dd>
        </div>
      </dl>
      <ul className="border-t border-[rgb(var(--border-primary))] py-2" aria-label={t('agreement.form.summary.checks')}>
        {checks.map((c) => (
          <li key={c.label} className="flex items-start gap-2.5 px-4 py-1.5 text-sm">
            <span
              className={cn(
                'mt-0.5 grid h-4 w-4 flex-none place-items-center rounded-full',
                c.ok ? 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]' : 'text-[rgb(var(--text-disabled))]',
              )}
              aria-hidden="true"
            >
              {c.ok ? <Check className="h-3 w-3" /> : <Circle className="h-3.5 w-3.5" />}
            </span>
            <span className={c.ok ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-tertiary))]'}>{c.label}</span>
          </li>
        ))}
      </ul>
      <div className="space-y-2 border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-3.5">
        {tried && errors.length > 0 && (
          <div role="alert" className="rounded-lg bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]">
            <p className="font-semibold">{t('agreement.form.summary.fix', { count: errors.length })}</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {errors.map((e) => <li key={e}>{e}</li>)}
            </ul>
          </div>
        )}
        <Button type="button" className="w-full" onClick={onSave} disabled={saving || !canManage}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {t('agreement.form.summary.save')}
        </Button>
        <Link to={cancelTo} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg text-sm font-semibold text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]">
          <X className="h-4 w-4" aria-hidden="true" />
          {t('agreement.wizard.footer.cancel')}
        </Link>
        <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('agreement.form.summary.note')}</p>
      </div>
    </section>
  )
}
