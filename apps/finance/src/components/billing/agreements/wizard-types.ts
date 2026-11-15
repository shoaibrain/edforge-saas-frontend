/**
 * AgreementCreateWizard — shared state shape + client-side invariant checks.
 *
 * The validation mirrors the backend `createBillingAgreementSchema`
 * superRefine (shared-types finance/billing-agreement.schema.ts) so operators
 * get immediate feedback before the 400:
 *   - fixed_total: allocations strictly positive, sum == total (±0.01 — the
 *     backend tolerance), every member allocated
 *   - per_student: a strictly-positive line for EVERY (member × covered
 *     feeType) pair — the F1 completeness invariant — capped at 300 lines
 *   - ≤30 students, ≥1 covered fee type
 *   - the AG-D8 date rules: both dates convert to BS, effectiveFrom <
 *     effectiveTo, a term of at most 400 days, a term that has not already
 *     ended; a date more than 2 years from today is a warning the operator
 *     acknowledges (sent as `acknowledgeDateWarning`)
 */

import type {
  AgreementType,
  CreateAgreementDto,
  AgreementTerms,
  FeeType,
  FeeFrequency,
} from '@edforge/types'
import { adToBS, toBSString } from '@edforge/date-utils'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { parseAmountInput } from '../../../utils/amount'
import { formatDate } from '../../../utils/format-date'

/** Max students an agreement may cover (backend invariant). */
export const MAX_AGREEMENT_STUDENTS = 30
/** Max per_student lines (backend invariant: 30 students × 10 fee types). */
export const MAX_AGREEMENT_LINES = 300
/** Allocation-sum tolerance — matches the backend's ±0.01 (SPEC-14). */
export const AMOUNT_SUM_TOLERANCE = 0.01
export const MAX_TITLE_LENGTH = 160
export const MAX_PAYER_NAME_LENGTH = 120
export const MAX_PAYER_PHONE_LENGTH = 20
export const MAX_NOTES_LENGTH = 500
/** Longest agreement term in days, both ends counted (AG-D8: fees are re-approved yearly). */
export const MAX_TERM_DAYS = 400
/** A date further than this from the school's today needs an acknowledgement. */
export const DATE_WARNING_YEARS = 2

/** The backend feeFrequencyEnum, monthly-first for the operator default. */
export const BILLING_FREQUENCIES: FeeFrequency[] = [
  'monthly',
  'quarterly',
  'annual',
  'one_time',
]

export type WizardStep = 0 | 1 | 2

export interface WizardMember {
  studentId: string
  studentName: string
}

export interface WizardState {
  // Step 1 — family & members
  title: string
  familyId: string
  payerName: string
  payerPhone: string
  payerEmail: string
  members: WizardMember[]
  // Step 2 — terms
  agreementType: AgreementType
  coveredFeeTypes: FeeType[]
  billingFrequency: FeeFrequency
  totalAmount: string
  /** studentId → amount string (fixed_total allocation). */
  allocation: Record<string, string>
  /**
   * `${studentId}|${feeType}` → amount string (per_student matrix). The
   * backend F1 invariant requires a line per (member × coveredFeeType) pair,
   * so the editor is a full matrix, not one line per student.
   */
  cells: Record<string, string>
  effectiveFrom: string
  effectiveTo: string
  notes: string
  /** The operator acknowledged the far-from-today date warning. */
  acknowledgeDateWarning: boolean
}

export function initialWizardState(): WizardState {
  return {
    title: '',
    familyId: '',
    payerName: '',
    payerPhone: '',
    payerEmail: '',
    members: [],
    agreementType: 'fixed_total',
    coveredFeeTypes: [],
    billingFrequency: 'monthly',
    totalAmount: '',
    allocation: {},
    cells: {},
    effectiveFrom: '',
    effectiveTo: '',
    notes: '',
    acknowledgeDateWarning: false,
  }
}

export function cellKey(studentId: string, feeType: string): string {
  return `${studentId}|${feeType}`
}

/**
 * Re-key the per_student matrix after members / coveredFeeTypes change:
 * stale cells are dropped, new pairs start empty, surviving values persist.
 */
export function pruneCells(
  cells: Record<string, string>,
  members: WizardMember[],
  coveredFeeTypes: FeeType[],
): Record<string, string> {
  const next: Record<string, string> = {}
  for (const member of members) {
    for (const feeType of coveredFeeTypes) {
      const key = cellKey(member.studentId, feeType)
      next[key] = cells[key] ?? ''
    }
  }
  return next
}

/** Parse a form amount string to a number (empty/NaN → 0). */
export function parseAmount(v: string | undefined): number {
  return parseAmountInput(v?.trim())
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface StepValidation {
  ok: boolean
  /** i18n keys (payments namespace) for each failing invariant. */
  errors: Array<{ key: string; params?: Record<string, unknown> }>
}

export function validateStep1(state: WizardState): StepValidation {
  const errors: StepValidation['errors'] = []
  if (!state.title.trim()) errors.push({ key: 'agreement.wizard.validation.titleRequired' })
  else if (state.title.trim().length > MAX_TITLE_LENGTH)
    errors.push({ key: 'agreement.wizard.validation.titleMax' })
  if (!state.payerName.trim())
    errors.push({ key: 'agreement.wizard.validation.payerRequired' })
  else if (state.payerName.trim().length > MAX_PAYER_NAME_LENGTH)
    errors.push({ key: 'agreement.wizard.validation.payerNameMax' })
  if (state.payerPhone.trim().length > MAX_PAYER_PHONE_LENGTH)
    errors.push({ key: 'agreement.wizard.validation.payerPhoneMax' })
  if (state.payerEmail.trim() && !EMAIL_PATTERN.test(state.payerEmail.trim()))
    errors.push({ key: 'agreement.wizard.validation.payerEmailInvalid' })
  if (state.familyId.trim() && !UUID_PATTERN.test(state.familyId.trim()))
    errors.push({ key: 'agreement.wizard.validation.familyIdInvalid' })
  if (state.members.length === 0)
    errors.push({ key: 'agreement.wizard.validation.membersRequired' })
  if (state.members.length > MAX_AGREEMENT_STUDENTS)
    errors.push({ key: 'agreement.wizard.validation.tooManyStudents' })
  return { ok: errors.length === 0, errors }
}

const DAY_MS = 86_400_000

/** A real `YYYY-MM-DD` calendar day as its UTC midnight; undefined otherwise. */
function utcDay(iso: string): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined
  const [y, m, d] = iso.split('-').map(Number)
  const t = Date.UTC(y, m - 1, d)
  const back = new Date(t)
  return back.getUTCFullYear() === y && back.getUTCMonth() === m - 1 && back.getUTCDate() === d
    ? t
    : undefined
}

/** A term's length with both ends counted, as the backend's `termDays`. */
export function termDays(from: string, to: string): number {
  return (utcDay(to)! - utcDay(from)!) / DAY_MS + 1
}

function shiftIsoYears(iso: string, years: number): string {
  const t = new Date(utcDay(iso)!)
  t.setUTCFullYear(t.getUTCFullYear() + years)
  return t.toISOString().slice(0, 10)
}

/** An agreement date in both calendars, whatever the school's calendar: "AD … · BS …". */
export function agreementDateEcho(
  t: (key: string, params?: Record<string, unknown>) => string,
  iso: string,
  settings: ResolvedSettings,
): string {
  const ad = formatDate(iso, settings)
  const bs = toBSString(iso)
  return bs
    ? t('agreement.wizard.terms.dateEcho', { ad, bs })
    : t('agreement.wizard.terms.dateEchoOutOfRange', { ad, marker: t('dates.outsideBsRange') })
}

/** Whether either date is more than DATE_WARNING_YEARS from the school's today. */
export function dateWarningApplies(state: WizardState, today: string): boolean {
  const earliest = shiftIsoYears(today, -DATE_WARNING_YEARS)
  const latest = shiftIsoYears(today, DATE_WARNING_YEARS)
  return [state.effectiveFrom, state.effectiveTo].some(
    (d) => d !== '' && (d < earliest || d > latest),
  )
}

/**
 * The first AG-D8 hard date rule the term breaks, as an i18n key, in the
 * backend's order (shared-types `agreementDateRefusal`, mirrored until it is
 * published): out of range, order, term length, already ended.
 */
export function validateAgreementDates(
  state: Pick<WizardState, 'effectiveFrom' | 'effectiveTo'>,
  today: string,
): StepValidation['errors'] {
  const { effectiveFrom: from, effectiveTo: to } = state
  if (!from || !to) return [{ key: 'agreement.wizard.validation.datesRequired' }]
  if ([from, to].some((d) => utcDay(d) === undefined || !adToBS(d)))
    return [{ key: 'agreement.wizard.validation.dateOutOfRange' }]
  if (from >= to) return [{ key: 'agreement.wizard.validation.dateOrder' }]
  if (termDays(from, to) > MAX_TERM_DAYS)
    return [{ key: 'agreement.wizard.validation.termTooLong', params: { max: MAX_TERM_DAYS } }]
  if (to < today) return [{ key: 'agreement.wizard.validation.alreadyEnded' }]
  return []
}

/**
 * `today` is the school's calendar day. `serverDateWarning` is set when the
 * backend asked for the date acknowledgement the client did not foresee.
 */
export function validateStep2(
  state: WizardState,
  today: string,
  serverDateWarning = false,
): StepValidation {
  const errors: StepValidation['errors'] = []

  if (state.coveredFeeTypes.length === 0)
    errors.push({ key: 'agreement.wizard.validation.feeTypesRequired' })

  errors.push(...validateAgreementDates(state, today))
  if ((serverDateWarning || dateWarningApplies(state, today)) && !state.acknowledgeDateWarning)
    errors.push({ key: 'agreement.wizard.validation.dateWarningUnacknowledged' })

  if (state.agreementType === 'fixed_total') {
    const total = parseAmount(state.totalAmount)
    if (total <= 0)
      errors.push({ key: 'agreement.wizard.validation.totalRequired' })

    const covered = state.members.every(
      (m) => (state.allocation[m.studentId] ?? '').trim() !== '',
    )
    if (!covered)
      errors.push({ key: 'agreement.wizard.validation.allocationCoverage' })

    // Backend allocation amounts are strictly positive — a zero splits into
    // a 400, so flag it here.
    const allPositive = state.members.every(
      (m) =>
        (state.allocation[m.studentId] ?? '').trim() === '' ||
        parseAmount(state.allocation[m.studentId]) > 0,
    )
    if (!allPositive)
      errors.push({ key: 'agreement.wizard.validation.allocationPositive' })

    const sum = state.members.reduce(
      (acc, m) => acc + parseAmount(state.allocation[m.studentId]),
      0,
    )
    // Only flag a mismatch once a total is set and every member has a value —
    // otherwise the coverage/total errors already tell the operator what to fix.
    if (total > 0 && covered && Math.abs(sum - total) > AMOUNT_SUM_TOLERANCE)
      errors.push({
        key: 'agreement.wizard.validation.allocationSum',
        params: { sum, total },
      })
  } else {
    // F1 completeness: every (member × coveredFeeType) cell must carry a
    // strictly positive amount.
    const complete =
      state.coveredFeeTypes.length > 0 &&
      state.members.every((m) =>
        state.coveredFeeTypes.every(
          (ft) => parseAmount(state.cells[cellKey(m.studentId, ft)]) > 0,
        ),
      )
    if (!complete)
      errors.push({ key: 'agreement.wizard.validation.matrixRequired' })

    if (state.members.length * state.coveredFeeTypes.length > MAX_AGREEMENT_LINES)
      errors.push({ key: 'agreement.wizard.validation.tooManyLines' })
  }

  return { ok: errors.length === 0, errors }
}

/** Build the CreateAgreementDto from a fully-validated wizard state. */
export function buildCreateDto(
  state: WizardState,
  currency: string,
): CreateAgreementDto {
  const studentIds = state.members.map((m) => m.studentId)

  const terms: AgreementTerms =
    state.agreementType === 'fixed_total'
      ? {
          agreementType: 'fixed_total',
          totalAmount: parseAmount(state.totalAmount),
          allocation: state.members.map((m) => ({
            studentId: m.studentId,
            amount: parseAmount(state.allocation[m.studentId]),
          })),
        }
      : {
          agreementType: 'per_student',
          // The full studentIds × coveredFeeTypes matrix (backend F1).
          lines: state.members.flatMap((m) =>
            state.coveredFeeTypes.map((feeType) => ({
              studentId: m.studentId,
              feeType,
              amount: parseAmount(state.cells[cellKey(m.studentId, feeType)]),
            })),
          ),
        }

  return {
    title: state.title.trim(),
    payer: {
      name: state.payerName.trim(),
      ...(state.payerPhone.trim() ? { phone: state.payerPhone.trim() } : {}),
      ...(state.payerEmail.trim() ? { email: state.payerEmail.trim() } : {}),
    },
    studentIds,
    agreementType: state.agreementType,
    terms,
    coveredFeeTypes: state.coveredFeeTypes,
    billingFrequency: state.billingFrequency,
    currency,
    effectiveFrom: state.effectiveFrom,
    effectiveTo: state.effectiveTo,
    ...(state.notes.trim() ? { notes: state.notes.trim() } : {}),
    ...(state.familyId.trim() ? { familyId: state.familyId.trim() } : {}),
    ...(state.acknowledgeDateWarning ? { acknowledgeDateWarning: true } : {}),
  }
}
