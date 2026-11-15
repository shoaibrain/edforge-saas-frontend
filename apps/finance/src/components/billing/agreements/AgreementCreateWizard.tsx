/**
 * AgreementCreateWizard (FB-2.9)
 *
 * 3-step wizard for creating a family-billing agreement draft:
 *   0 — family & members (title, payer, student picker)
 *   1 — terms (type, covered fee types, per-member amounts, effective dates)
 *   2 — review → create draft
 *
 * Step gating mirrors the BulkGenerateWizard state machine (step/maxReached,
 * canAdvance, goNext/goBack/gotoStep, inline Stepper, footer Back/Next/Submit).
 * The step-2 validation enforces the backend superRefine invariants
 * (allocation sums, per-member coverage, ≤30 students) and the AG-D8 date
 * rules client-side so the operator sees the failing invariants before the
 * 400. The backend's date codes map back to the same translated messages.
 *
 * On submit the created draft's id is passed to onComplete, which navigates to
 * the detail page. The wizard submit is additionally disabled for callers
 * without billing:manage (nav already hides the entry point, but the direct
 * URL is defended here too).
 */

import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ChevronLeft, ChevronRight, X, Check, Loader2, CheckCircle2 } from 'lucide-react'
import { Button } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { useCreateAgreement } from '@edforge/finance-services'
import {
  extractValidationErrors,
  extractApiMessage,
  type ApiValidationError,
  extractApiErrorCode,
} from '../../../lib/api-validation-errors'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { schoolIsoDate } from '../../../utils/school-date'
import { Step1FamilyMembers } from './Step1FamilyMembers'
import { Step2Terms } from './Step2Terms'
import { Step3Review } from './Step3Review'
import {
  initialWizardState,
  validateStep1,
  validateStep2,
  buildCreateDto,
  dateWarningApplies,
  pruneCells,
  MAX_TERM_DAYS,
  type WizardStep,
  type WizardState,
} from './wizard-types'

const STEP_LABEL_KEYS = [
  'agreement.wizard.steps.family',
  'agreement.wizard.steps.terms',
  'agreement.wizard.steps.review',
] as const

// Where a backend-validation path root lives in the wizard, so a 400 can
// send the operator back to the first offending step.
const STEP0_FIELDS = new Set(['title', 'payer', 'studentIds', 'familyId'])

function stepForValidationPath(path: string): WizardStep {
  const root = path.split('.')[0]
  return STEP0_FIELDS.has(root) ? 0 : 1
}

/** The backend's AG-D8 date refusals, as the wizard's own messages. */
const DATE_ERROR_KEYS: Record<string, string> = {
  AGREEMENT_DATE_OUT_OF_RANGE: 'agreement.wizard.validation.dateOutOfRange',
  AGREEMENT_DATE_ORDER: 'agreement.wizard.validation.dateOrder',
  AGREEMENT_TERM_TOO_LONG: 'agreement.wizard.validation.termTooLong',
  AGREEMENT_ALREADY_ENDED: 'agreement.wizard.validation.alreadyEnded',
}
/** The backend wants the far-date warning acknowledged (`acknowledgeDateWarning`). */
const DATE_WARNING_CODE = 'AGREEMENT_DATE_WARNING'

export interface AgreementCreateWizardProps {
  schoolId: string
  onComplete: (agreementId: string) => void
  onCancel: () => void
}

export function AgreementCreateWizard({
  schoolId,
  onComplete,
  onCancel,
}: AgreementCreateWizardProps) {
  const { t } = useTranslation('payments')
  const canManage = usePermission('manage', 'billing', schoolId)
  const settings = useFinanceSettings()
  const createMutation = useCreateAgreement(schoolId)

  const [step, setStep] = useState<WizardStep>(0)
  const [maxReached, setMaxReached] = useState<WizardStep>(0)
  const [state, setState] = useState<WizardState>(initialWizardState)
  const [serverErrors, setServerErrors] = useState<ApiValidationError[]>([])
  const [dateError, setDateError] = useState<string | undefined>()
  const [serverDateWarning, setServerDateWarning] = useState(false)
  const today = schoolIsoDate(settings.timezone)

  const patch = (p: Partial<WizardState>) => {
    if (p.effectiveFrom !== undefined || p.effectiveTo !== undefined) {
      setDateError(undefined)
      setServerDateWarning(false)
    }
    setState((prev) => {
      const next = { ...prev, ...p }
      // Member/fee-type changes re-key the per_student matrix: stale cells
      // are pruned, new (member × feeType) pairs start empty.
      if (p.members !== undefined || p.coveredFeeTypes !== undefined) {
        next.cells = pruneCells(next.cells, next.members, next.coveredFeeTypes)
      }
      return next
    })
  }

  const step1 = useMemo(() => validateStep1(state), [state])
  const step2 = useMemo(
    () => validateStep2(state, today, serverDateWarning),
    [state, today, serverDateWarning],
  )
  const dateWarning = serverDateWarning || dateWarningApplies(state, today)

  const canAdvance: Record<WizardStep, boolean> = {
    0: step1.ok,
    1: step2.ok,
    2: true,
  }
  const currentErrors =
    step === 0 ? step1.errors : step === 1 ? step2.errors : []

  const goNext = () => {
    if (!canAdvance[step]) return
    const next = Math.min(2, step + 1) as WizardStep
    setStep(next)
    if (next > maxReached) setMaxReached(next)
  }
  const goBack = () => setStep((s) => (s === 0 ? 0 : ((s - 1) as WizardStep)))
  const gotoStep = (n: WizardStep) => {
    if (n <= maxReached) setStep(n)
  }

  const submit = async () => {
    if (!step1.ok || !step2.ok || !canManage) return
    setServerErrors([])
    setDateError(undefined)
    try {
      const created = await createMutation.mutateAsync(
        buildCreateDto(state, settings.currency),
      )
      toast.success(t('agreement.created'))
      onComplete(created.id)
    } catch (err) {
      const code = extractApiErrorCode(err)
      const dateErrorKey = code ? DATE_ERROR_KEYS[code] : undefined
      if (dateErrorKey) {
        setDateError(t(dateErrorKey, { max: MAX_TERM_DAYS }))
        setStep(1)
        return
      }
      if (code === DATE_WARNING_CODE) {
        setServerDateWarning(true)
        setStep(1)
        return
      }
      const validationErrors = extractValidationErrors(err)
      if (validationErrors.length > 0) {
        // Jump to the first step a rejected field belongs to and surface the
        // backend-authored messages inline.
        const firstStep = validationErrors.reduce<WizardStep>(
          (min, e) => Math.min(min, stepForValidationPath(e.path)) as WizardStep,
          1,
        )
        setServerErrors(validationErrors)
        setStep(firstStep)
        return
      }
      if (code === 'AGREEMENT_OVERLAP') {
        // Draft-create overlap: a member already has a draft/active agreement
        // in this window. The backend message names the student, so it
        // belongs on the members step alongside the translated explanation.
        const backendMessage = extractApiMessage(err)
        setServerErrors([
          { path: 'studentIds', message: t('agreement.wizard.overlapConflict') },
          ...(backendMessage ? [{ path: 'studentIds', message: backendMessage }] : []),
        ])
        setStep(0)
        return
      }
      const message = extractApiMessage(err)
      if (message && errorStatus(err) === 400) {
        // An unrecognised refusal still says why, beside the step it concerns.
        setServerErrors([{ path: '', message }])
        return
      }
      toast.error(message ?? t('agreement.wizard.createFailed'))
    }
  }

  return (
    <div className="space-y-6">
      <Stepper step={step} maxReached={maxReached} onGoto={gotoStep} />

      <div className="min-h-96">
        {step === 0 && (
          <Step1FamilyMembers
            schoolId={schoolId}
            title={state.title}
            familyId={state.familyId}
            payerName={state.payerName}
            payerPhone={state.payerPhone}
            payerEmail={state.payerEmail}
            members={state.members}
            onChange={patch}
          />
        )}
        {step === 1 && (
          <Step2Terms
            members={state.members}
            agreementType={state.agreementType}
            coveredFeeTypes={state.coveredFeeTypes}
            billingFrequency={state.billingFrequency}
            totalAmount={state.totalAmount}
            allocation={state.allocation}
            cells={state.cells}
            effectiveFrom={state.effectiveFrom}
            effectiveTo={state.effectiveTo}
            notes={state.notes}
            acknowledgeDateWarning={state.acknowledgeDateWarning}
            today={today}
            dateWarning={dateWarning}
            dateError={dateError}
            onChange={patch}
          />
        )}
        {step === 2 && <Step3Review state={state} />}
      </div>

      {/* Inline validation for the active step */}
      {(currentErrors.length > 0 || serverErrors.length > 0) && (
        <div className="space-y-2">
          {serverErrors.length > 0 && (
            <div className="rounded-lg border border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg)/0.12)] px-3 py-2">
              <p className="text-xs font-semibold text-[rgb(var(--state-danger-fg))]">
                {t('agreement.wizard.serverValidation')}
              </p>
              <ul className="mt-1 space-y-1 text-xs text-[rgb(var(--text-secondary))]">
                {serverErrors.map((e, i) => (
                  <li key={`${e.path}-${i}`}>{e.message}</li>
                ))}
              </ul>
            </div>
          )}
          {currentErrors.length > 0 && (
            <ul className="space-y-1 rounded-lg border border-[rgb(var(--state-warning-border))] bg-[rgb(var(--state-warning-bg)/0.12)] px-3 py-2 text-xs text-[rgb(var(--text-secondary))]">
              {currentErrors.map((e) => (
                <li key={e.key}>{t(e.key, e.params)}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-[rgb(var(--border-primary))] pt-4">
        {step === 0 ? (
          <Button variant="ghost" onClick={onCancel}>
            <X className="mr-1 h-4 w-4" /> {t('agreement.wizard.footer.cancel')}
          </Button>
        ) : (
          <Button variant="outline" onClick={goBack}>
            <ChevronLeft className="mr-1 h-4 w-4" />{' '}
            {t('agreement.wizard.footer.back')}
          </Button>
        )}

        {step < 2 ? (
          <Button onClick={goNext} disabled={!canAdvance[step]}>
            {t('agreement.wizard.footer.next')}{' '}
            <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        ) : (
          <Button
            onClick={() => void submit()}
            disabled={createMutation.isPending || !canManage || !step2.ok}
          >
            {createMutation.isPending ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
            ) : (
              <Check className="mr-1 h-4 w-4" />
            )}
            {t('agreement.wizard.review.createDraft')}
          </Button>
        )}
      </div>
    </div>
  )
}

function errorStatus(err: unknown): number | undefined {
  return (err as { response?: { status?: number } } | null | undefined)?.response?.status
}

// ---------------------------------------------------------------------------
// Stepper (mirrors BulkGenerateWizard's inline stepper)
// ---------------------------------------------------------------------------

function Stepper({
  step,
  maxReached,
  onGoto,
}: {
  step: WizardStep
  maxReached: WizardStep
  onGoto: (n: WizardStep) => void
}) {
  const { t } = useTranslation('payments')
  return (
    <div className="flex items-center gap-2 text-xs">
      {STEP_LABEL_KEYS.map((labelKey, i) => {
        const idx = i as WizardStep
        const label = t(labelKey)
        const isDone = i < step || (maxReached > i && step !== i)
        const isCurrent = step === i
        const reachable = i <= maxReached
        return (
          <div key={label} className="flex flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => reachable && onGoto(idx)}
              disabled={!reachable}
              className={[
                'flex items-center gap-2 rounded-md px-2 py-1 transition-colors',
                isCurrent
                  ? 'bg-[rgb(var(--accent-soft))] font-semibold text-[rgb(var(--accent-strong))]'
                  : isDone
                    ? 'text-[rgb(var(--accent-strong))]'
                    : 'text-[rgb(var(--text-tertiary))]',
                reachable && !isCurrent
                  ? 'hover:bg-[rgb(var(--background-secondary))]'
                  : '',
              ].join(' ')}
            >
              <span
                className={[
                  'inline-flex h-6 w-6 items-center justify-center rounded-full text-xs',
                  isDone || isCurrent
                    ? 'bg-[rgb(var(--accent-strong))] text-[rgb(var(--action-primary-fg))]'
                    : 'bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-tertiary))]',
                ].join(' ')}
              >
                {isDone ? <CheckCircle2 className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span className="truncate">{label}</span>
            </button>
            {i < STEP_LABEL_KEYS.length - 1 && (
              <span
                className={[
                  'h-px flex-1',
                  isDone
                    ? 'bg-[rgb(var(--accent-strong))]'
                    : 'bg-[rgb(var(--border-primary))]',
                ].join(' ')}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}
