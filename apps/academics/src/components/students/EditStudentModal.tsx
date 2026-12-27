/**
 * EditStudentModal Component
 *
 * Modal for editing student demographic and contact information.
 * Uses react-hook-form + zodResolver,
 * @edforge/ui Modal, dirty form guard, field error mapping.
 *
 * Sprint 8 - EDIT-01
 *
 * Pilot Onboarding Hardening PD.3.4 — adds a Financial section gated
 * on the student's BillingAccount existing (accounts are lazy-created
 * on first invoice). Operator may set / revise the opening balance
 * (previous dues) inline; revisions trigger an explicit confirmation
 * because they emit an adjustment ledger entry that survives in the
 * audit trail.
 */

import { useEffect, useRef, useMemo, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2, Save, Wallet } from 'lucide-react'
import { Modal, ModalFooter, Button, Field, Input, NativeSelect, DateInput, bsYearsBefore, isVersionConflict } from '@edforge/ui'
import {
  useStudentAccounts,
  getStudentAccounts,
  useSetOpeningBalance,
} from '@edforge/finance-services'
import type { StudentAccount } from '@edforge/types'
import { useIsConcessionApprover } from '@edforge/abac'
import { getSchoolContext, onSchoolChange } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { useCurrency } from '@edforge/types/use-currency'
import { useTranslation } from '@edforge/i18n'
import { toast } from 'sonner'
import { useUpdateStudent } from '../../hooks'
import { versionOf } from '../../lib/school/guardians-now'
import { leftOutOf } from '../../lib/school/not-saved'
import { getStudent, parseApiError } from '../../services/academics.service'
import { useActiveSchoolId } from '../../stores/app.store'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { GRADE_LEVEL_OPTIONS } from '../../schemas/course.form'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { schoolToday } from '@edforge/date-utils'
import { requireSchool } from '../../lib/school/require-school'

/** The refusal the opening-balance PUT answered with, if any. */
function refusalOf(error: unknown): { code?: string; params?: Record<string, unknown> } {
  const data = (error as { response?: { data?: { code?: string; params?: Record<string, unknown> } } } | null)?.response?.data
  return { code: data?.code, params: data?.params }
}

// ============================================================================
// TYPES
// ============================================================================

export interface EditStudentModalProps {
  open: boolean
  onClose: () => void
  student: StudentProfileResponseDto
}

// ============================================================================
// FORM SCHEMA
// ============================================================================

const editStudentFormSchema = z.object({
  firstName: z.string().min(2, 'First name must be at least 2 characters').max(50),
  lastName: z.string().min(2, 'Last name must be at least 2 characters').max(50),
  middleName: z.string().max(50).optional().or(z.literal('')),
  dateOfBirth: z.string().min(1, 'Date of birth is required'),
  gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say']),
  currentGradeLevel: z.string().min(1, 'Grade level is required'),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  phone: z.string().max(20).optional().or(z.literal('')),
  // PD.3.4 — opening balance (previous dues). All three fields are
  // optional; the financial section is only submitted to the backend if
  // the operator changed at least one of them AND a BillingAccount
  // exists for this student.
  openingBalance: z.preprocess(
    (v) => (v === '' || v === null || (typeof v === 'number' && Number.isNaN(v)) ? undefined : v),
    z
      .number({ invalid_type_error: 'Amount must be a number' })
      .nonnegative('Amount must be ≥ 0')
      .optional(),
  ),
  openingBalanceAsOf: z.string().optional().or(z.literal('')),
  openingBalanceNote: z
    .string()
    .max(500, 'Note must be at most 500 characters')
    .optional()
    .or(z.literal('')),
})

type EditStudentFormData = z.infer<typeof editStudentFormSchema>

// ============================================================================
// OPTIONS
// ============================================================================

const GENDER_OPTIONS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
] as const

// ============================================================================
// HELPERS
// ============================================================================

/** Find the BillingAccount belonging to `studentId` within the loaded
 *  search result. The list endpoint does not filter by studentId
 *  (see invoices.service comment B-2), so we search by name and
 *  resolve by studentId on the client. */
function pickAccountForStudent(
  items: StudentAccount[] | undefined,
  studentId: string,
): StudentAccount | null {
  if (!items) return null
  return items.find(a => a.studentId === studentId) ?? null
}

/** Fields saved by the student PATCH; the previous-dues fields go to the finance PUT. */
const PROFILE_FIELDS = ['firstName', 'lastName', 'middleName', 'dateOfBirth', 'gender', 'currentGradeLevel', 'email', 'phone'] as const

function formatNpr(amount: number | undefined): string {
  if (amount === undefined || amount === null) return 'NPR 0'
  return `NPR ${amount.toLocaleString('en-NP', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function EditStudentModal({
  open,
  onClose,
  student,
}: EditStudentModalProps) {
  const firstInputRef = useRef<HTMLInputElement>(null)
  const updateMutation = useUpdateStudent()
  const schoolId = useActiveSchoolId()
  const { options: filteredGradeOptions } = useSchoolEnabledGradeOptions(schoolId)

  // Resolve THIS student's BillingAccount by studentId — a keyed lookup the
  // backend answers with a single GetItem.
  //
  // This used to search by `${firstName} ${lastName}` and narrow the returned
  // page client-side, which silently broke above one page of accounts: the
  // backend applies `searchTerm` only to the rows it already fetched, so any
  // student outside the alphabetically-first 50 came back empty and the
  // Financial section below concluded "no account" for most of the roll.
  // Keying by studentId also sidesteps name drift — the account's
  // `studentName` snapshot omits middle names, so it would stop matching the
  // moment that snapshot is corrected.
  //
  // Disabled until the modal is open + schoolId is known so we don't
  // pre-fetch for every row in a closed list.
  const accountsQuery = useStudentAccounts(
    schoolId ?? '',
    open && schoolId ? { studentId: student.studentId } : undefined,
  )
  const billingAccount = useMemo(
    () => pickAccountForStudent(accountsQuery.data, student.studentId),
    [accountsQuery.data, student.studentId],
  )
  const accountId = billingAccount?.id ?? null
  // A failed lookup is NOT evidence that the account is missing — treat it as
  // "couldn't check" so a transport error stops rendering as "no account".
  const accountLookupFailed = Boolean(accountsQuery.error)
  const accountReady = !accountsQuery.isLoading && !accountLookupFailed
  const hasAccount = Boolean(billingAccount)

  const setOpeningBalanceMutation = useSetOpeningBalance(schoolId ?? '')
  const { t, i18n } = useTranslation('academics')
  // Confirmations use the app Modal: styled, translated, focus-trapped, Escape cancels.
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string
    message: string
    confirmLabel: string
    resolve: (ok: boolean) => void
  } | null>(null)
  const askConfirm = (title: string, message: string, confirmLabel: string) =>
    new Promise<boolean>((resolve) => setPendingConfirm({ title, message, confirmLabel, resolve }))
  const settleConfirm = (ok: boolean) => {
    pendingConfirm?.resolve(ok)
    setPendingConfirm(null)
  }
  const approver = useIsConcessionApprover(schoolId)
  // Settings can arrive after mount; follow the shell's school context.
  const [regional, setRegional] = useState(() => getSchoolContext().resolvedSettings)
  useEffect(() => onSchoolChange((ctx) => setRegional(ctx.resolvedSettings)), [])
  const today = schoolToday(regional?.timezone)
  // Refusal amounts read in the person's language (#473): Nepali digits under ne.
  const currencySettings = useMemo(() => ({ ...SYSTEM_DEFAULTS, ...regional }), [regional])
  const { formatWhole } = useCurrency(currencySettings, { platformLanguage: i18n.language })
  // FIN-6.6: one Idempotency-Key per previous-balance request. A retry of the
  // same body reuses it; an edited body gets a new key (the PUT sets an
  // absolute amount, so a fresh key is safe), and so does a key the server
  // reports as reused.
  const openingKeyRef = useRef<{ signature: string; key: string } | null>(null)
  // The server said the account already has invoices or payments (409).
  const [historyConfirm, setHistoryConfirm] = useState(false)
  const [openingError, setOpeningError] = useState<string | null>(null)

  // Include student's current grade even if outside school range
  const gradeOptions = useMemo(() => {
    const currentGrade = student.currentGradeLevel
    if (!currentGrade) return filteredGradeOptions
    if (filteredGradeOptions.some((o) => o.value === currentGrade)) return filteredGradeOptions
    const extraOpt = GRADE_LEVEL_OPTIONS.find((o) => o.value === currentGrade)
    return extraOpt ? [...filteredGradeOptions, extraOpt] : filteredGradeOptions
  }, [filteredGradeOptions, student.currentGradeLevel])

  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    resetField,
    formState: { errors, isSubmitting, isDirty, dirtyFields, defaultValues },
  } = useForm<EditStudentFormData>({
    resolver: zodResolver(editStudentFormSchema),
  })

  // Reset the form when the modal opens, the student changes, or the billing
  // account first resolves (to prefill the financial fields). A refetch of the
  // same student or account must not reset: it would wipe what the operator
  // typed, the field errors, the history warning and the idempotency key.
  const formOf = (record: typeof student): Partial<EditStudentFormData> => ({
      firstName: record.firstName,
      lastName: record.lastName,
      middleName: record.middleName || '',
      dateOfBirth: record.dateOfBirth || '',
      gender: record.gender as EditStudentFormData['gender'],
      currentGradeLevel: record.currentGradeLevel || '',
      email: record.contactInfo?.email || '',
      phone: record.contactInfo?.phone || '',
      openingBalance: billingAccount?.openingBalance,
      // The account's own as-of (a date-only edit updates it, not the old
      // ledger entry). Blank means the school's today, at submit.
      openingBalanceAsOf: billingAccount?.openingBalanceAsOf || '',
      openingBalanceNote: billingAccount?.openingBalanceNote || '',
    })
  const loadedVersion = useRef<number | undefined>(undefined)
  const resetKey = open ? `${student?.studentId ?? ''}|${billingAccount?.id ?? ''}` : null
  const lastResetKey = useRef<string | null>(null)
  useEffect(() => {
    if (resetKey === lastResetKey.current) return
    lastResetKey.current = resetKey
    if (open && student) {
      reset(formOf(student))
      loadedVersion.current = versionOf(student)
      openingKeyRef.current = null
      setHistoryConfirm(false)
      setOpeningError(null)
    }
    // Keyed on resetKey on purpose: the student and account objects change on every refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey])

  // Auto-focus first input when modal opens
  useEffect(() => {
    if (open) {
      setTimeout(() => firstInputRef.current?.focus(), 100)
    }
  }, [open])

  const handleClose = async () => {
    if (pendingConfirm) return
    if (isDirty) {
      const confirmed = await askConfirm(
        t('studentsModule.editStudent.unsavedTitle'),
        t('studentsModule.editStudent.unsavedMessage'),
        t('studentsModule.editStudent.discard'),
      )
      if (!confirmed) return
    }
    onClose()
  }

  // PD.3.4 — detect a financial mutation. Comparing against the
  // prefilled BillingAccount values (NOT the local form's isDirty,
  // which fires on any field touch including non-financial).
  const [partialSaveNotice, setPartialSaveNotice] = useState<string | null>(null)

  // Only what was changed here is saved: the record may have moved since the form opened.
  const onSubmit = handleSubmit(async (data) => {
    const typed = typeof data.openingBalance === 'number' && !Number.isNaN(data.openingBalance) ? data.openingBalance : undefined
    const financialChanged = hasAccount && !!((dirtyFields.openingBalance && typed !== undefined) || dirtyFields.openingBalanceAsOf || dirtyFields.openingBalanceNote)
    setOpeningError(null)
    setPartialSaveNotice(null)
    let account = billingAccount
    if (financialChanged) {
      const read = await getStudentAccounts(schoolId ?? '', { studentId: student.studentId }).catch(() => null)
      account = read ? pickAccountForStudent(read.items, student.studentId) : null
      if (!account) {
        setOpeningError(t('studentsModule.previousDues.refused.failed'))
        return
      }
      if (dirtyFields.openingBalance && account.openingBalance !== defaultValues?.openingBalance) {
        resetField('openingBalance', { defaultValue: account.openingBalance })
        setError('openingBalance', { message: t('studentsModule.previousDues.refused.changed') })
        return
      }
    }
    const newAmount = (dirtyFields.openingBalance ? typed : undefined) ?? account?.openingBalance ?? 0
    // FIN-6.2: lowering a previous balance is a concession.
    if (
      financialChanged &&
      !approver &&
      account?.openingBalance !== undefined &&
      newAmount < account.openingBalance
    ) {
      setError('openingBalance', { message: t('studentsModule.previousDues.refused.approverRequired') })
      return
    }
    if (financialChanged && historyConfirm && !data.openingBalanceNote?.trim()) {
      setError('openingBalanceNote', { message: t('studentsModule.previousDues.refused.hasHistory') })
      return
    }
    const isRevision =
      financialChanged &&
      account?.openingBalance !== undefined &&
      newAmount !== account.openingBalance

    // PD.3.4 revision confirmation — gated on the AMOUNT changing
    // (not just the note or asOf). Operators expect a hard checkpoint
    // when money is being adjusted; a typo in the note shouldn't trip
    // the same dialog.
    // The confirmed resend after a history warning was already confirmed.
    if (isRevision && !historyConfirm) {
      const ok = await askConfirm(
        t('studentsModule.previousDues.reviseTitle'),
        t('studentsModule.previousDues.reviseMessage', {
          from: formatNpr(account?.openingBalance ?? 0),
          to: formatNpr(newAmount),
        }),
        t('studentsModule.previousDues.revise'),
      )
      if (!ok) return
    }

    const profileChanged = PROFILE_FIELDS.some((f) => dirtyFields[f])
    let profileSaved = false
    let leftOut = false
    try {
      if (profileChanged) {
        const changed: Record<string, unknown> = {}
        if (dirtyFields.firstName) changed.firstName = data.firstName
        if (dirtyFields.lastName) changed.lastName = data.lastName
        // A cleared name goes as '' (the server removes it).
        if (dirtyFields.middleName) changed.middleName = data.middleName?.trim() || (student.middleName ? '' : undefined)
        if (dirtyFields.dateOfBirth) changed.dateOfBirth = data.dateOfBirth
        if (dirtyFields.gender) changed.gender = data.gender
        if (dirtyFields.currentGradeLevel) changed.currentGradeLevel = data.currentGradeLevel
        // Contact details are stored as one block, so the other half is read again first.
        if (dirtyFields.email || dirtyFields.phone) {
          const now = (await getStudent(student.studentId, requireSchool(schoolId))).contactInfo
          changed.contactInfo = {
            email: (dirtyFields.email ? data.email : now?.email) || undefined,
            phone: (dirtyFields.phone ? data.phone : now?.phone) || undefined,
          }
        }
        const reply = await updateMutation.mutateAsync({
          studentId: student.studentId,
          silent: true,
          data: { ...changed, expectedVersion: loadedVersion.current },
        })
        loadedVersion.current = versionOf(reply)
        leftOut = leftOutOf(reply).length > 0
        profileSaved = true
      }

      // Run the opening-balance PUT only when financial fields actually
      // changed AND we have an accountId resolved. Sequential — student
      // update first (the visible "Save Changes" intent), then the
      // finance write.
      if (financialChanged && accountId) {
        const payload = {
          amount: newAmount,
          asOf: (dirtyFields.openingBalanceAsOf ? data.openingBalanceAsOf : account?.openingBalanceAsOf) || today,
          note: (dirtyFields.openingBalanceNote ? data.openingBalanceNote : account?.openingBalanceNote)?.trim() || undefined,
          ...(historyConfirm && { confirmExistingHistory: true }),
        }
        const signature = JSON.stringify([accountId, payload])
        if (openingKeyRef.current?.signature !== signature) {
          openingKeyRef.current = { signature, key: crypto.randomUUID() }
        }
        try {
          await setOpeningBalanceMutation.mutateAsync({ accountId, idempotencyKey: openingKeyRef.current.key, payload })
        } catch (error) {
          const { code, params } = refusalOf(error)
          // The profile part (if any) did save; say so inside the dialog and keep it open.
          if (profileSaved) {
            const msg = t('studentsModule.previousDues.profileSavedBalanceNot')
            setPartialSaveNotice(msg)
            toast.warning(msg)
          }
          switch (code) {
            case 'IDEMPOTENCY_KEY_REUSED':
              openingKeyRef.current = null
              setOpeningError(t('studentsModule.previousDues.refused.failed'))
              return
            case 'OPENING_BALANCE_HAS_HISTORY':
              setHistoryConfirm(true)
              if (!data.openingBalanceNote?.trim()) {
                setError('openingBalanceNote', { message: t('studentsModule.previousDues.refused.hasHistory') })
              }
              return
            case 'OPENING_BALANCE_NOTE_REQUIRED':
              setHistoryConfirm(true)
              setError('openingBalanceNote', { message: t('studentsModule.previousDues.refused.noteRequired') })
              return
            case 'OPENING_BALANCE_BELOW_SETTLED': {
              const message = t('studentsModule.previousDues.refused.belowSettled', { amount: formatWhole(Number(params?.settled ?? 0)) })
              setError('openingBalance', { message })
              setOpeningError(message)
              return
            }
            case 'APPROVER_REQUIRED':
              setError('openingBalance', { message: t('studentsModule.previousDues.refused.approverRequired') })
              return
            case 'OPENING_BALANCE_ASOF_FUTURE':
              setError('openingBalanceAsOf', { message: t('studentsModule.previousDues.refused.asofFuture') })
              return
          }
          setOpeningError(t('studentsModule.previousDues.refused.failed'))
          return
        }
        openingKeyRef.current = null
      }
      if (!leftOut && (profileSaved || financialChanged)) toast.success(t('studentsModule.editStudent.saved'))
      onClose()
    } catch (error) {
      if (isVersionConflict(error)) {
        // Untouched fields take the newer values; what was typed stays for the next save.
        const latest = await getStudent(student.studentId, requireSchool(schoolId))
        reset(formOf(latest), { keepDirtyValues: true })
        loadedVersion.current = versionOf(latest)
        return
      }
      const parsed = parseApiError(error as Error)
      if (parsed.fieldErrors) {
        Object.entries(parsed.fieldErrors).forEach(([field, message]) => {
          setError(field as keyof EditStudentFormData, { message })
        })
      } else {
        setPartialSaveNotice(parsed.message)
      }
    }
  })

  return (
    <Modal presentation="panel"
      open={open}
      onClose={handleClose}
      title="Edit Student"
      description={`Update information for ${student.fullName}`}
      size="2xl"
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {partialSaveNotice && (
          <p
            role="alert"
            className="rounded-lg border border-[rgb(var(--state-warning-border))] bg-[rgb(var(--state-warning-bg)/0.18)] px-3 py-2 text-sm text-text-primary"
          >
            {partialSaveNotice}
          </p>
        )}
        {/* Student Number (read-only) */}
        {student.studentNumber && (
          <div>
            <label className="block text-sm font-medium text-text-primary mb-1.5">
              Student Number
            </label>
            <div className="px-3 py-2 rounded-lg border border-border-secondary bg-surface-tertiary text-text-secondary">
              {student.studentNumber}
            </div>
            <p className="mt-1 text-xs text-text-tertiary">
              Student number cannot be changed
            </p>
          </div>
        )}

        {/* Name Row */}
        <div className="grid grid-cols-3 gap-4">
          <Field label="First Name" required error={errors.firstName?.message}>
            <Input
              {...register('firstName')}
              ref={(e) => {
                register('firstName').ref(e)
                if (e) firstInputRef.current = e
              }}
              placeholder="First name"
              disabled={isSubmitting}
            />
          </Field>
          <Field label="Middle Name" optionalText={null} error={errors.middleName?.message}>
            <Input
              {...register('middleName')}
              placeholder="Middle name"
              disabled={isSubmitting}
            />
          </Field>
          <Field label="Last Name" required error={errors.lastName?.message}>
            <Input
              {...register('lastName')}
              placeholder="Last name"
              disabled={isSubmitting}
            />
          </Field>
        </div>

        {/* DOB + Gender */}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Date of Birth" required error={errors.dateOfBirth?.message} controlId="edit-student-dob">
            <Controller
              name="dateOfBirth"
              control={control}
              render={({ field }) => (
                <DateInput
                  id="edit-student-dob"
                  value={field.value || undefined}
                  onChange={field.onChange}
                  disabled={isSubmitting}
                  max={today}
                  today={today}
                  // CAL-10: a BS calendar opens about 10 years back, not on this month; a date can be typed.
                  defaultYear={bsYearsBefore(today, 10)}
                  calendarSystem={regional?.calendarSystem ?? 'bikram_sambat'}
                />
              )}
            />
          </Field>
          <Controller
            name="gender"
            control={control}
            render={({ field, fieldState }) => (
              <NativeSelect
                label="Gender"
                required
                value={field.value}
                onChange={field.onChange}
                disabled={isSubmitting}
                error={fieldState.error?.message}
                options={GENDER_OPTIONS}
              />
            )}
          />
        </div>

        {/* Grade Level */}
        <Controller
          name="currentGradeLevel"
          control={control}
          render={({ field, fieldState }) => (
            <NativeSelect
              label="Grade Level"
              required
              value={field.value ?? ''}
              onChange={field.onChange}
              disabled={isSubmitting}
              error={fieldState.error?.message}
              placeholder="Select grade..."
              options={gradeOptions}
            />
          )}
        />

        {/* Contact Info */}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Email" optionalText={null} error={errors.email?.message}>
            <Input type="email" {...register('email')} placeholder="student@example.com" disabled={isSubmitting} />
          </Field>
          <Field label="Phone" optionalText={null} error={errors.phone?.message}>
            <Input type="tel" {...register('phone')} placeholder="+1 (555) 123-4567" disabled={isSubmitting} />
          </Field>
        </div>

        {/* PD.3.4 — Financial Section. Renders only when a BillingAccount
            already exists for this student (lazy-created on first invoice).
            Pre-account state shows a small advisory note instead. */}
        <div className="border-t border-border-secondary pt-4 mt-4">
          <div className="flex items-center gap-2 mb-3">
            <Wallet className="w-4 h-4 text-text-secondary" />
            <h3 className="text-sm font-semibold text-text-primary">{t('studentsModule.previousDues.title')}</h3>
          </div>

          {!accountReady && !accountLookupFailed && (
            <p className="text-xs text-text-tertiary">Loading billing account…</p>
          )}

          {accountLookupFailed && (
            <p className="text-xs text-text-tertiary">
              Couldn&apos;t load this student&apos;s billing account. Close and
              reopen to try again — previous dues are unchanged.
            </p>
          )}

          {accountReady && !hasAccount && (
            <p className="text-xs text-text-tertiary">
              This student has no billing account yet. One is created when they
              are enrolled, or when their first invoice is generated. Previous
              dues become editable here after that.
            </p>
          )}

          {accountReady && hasAccount && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-4">
                <Field
                  label={t('studentsModule.previousDues.amount')}
                  optionalText={null}
                  error={errors.openingBalance?.message}
                >
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0"
                    disabled={isSubmitting}
                    {...register('openingBalance', {
                      setValueAs: (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
                    })}
                  />
                </Field>
                <Controller
                  name="openingBalanceAsOf"
                  control={control}
                  render={({ field }) => (
                    <DateInput
                      label="As of"
                      value={field.value || undefined}
                      onChange={field.onChange}
                      disabled={isSubmitting}
                      max={today}
                      today={today}
                      placeholder="Today"
                      calendarSystem={regional?.calendarSystem ?? 'bikram_sambat'}
                      error={errors.openingBalanceAsOf?.message}
                    />
                  )}
                />
              </div>
              {historyConfirm && (
                <p
                  role="alert"
                  className="rounded-lg border border-[rgb(var(--state-warning-border))] bg-[rgb(var(--state-warning-bg)/0.18)] px-3 py-2 text-sm text-text-primary"
                >
                  This account already has invoices or payments in EdForge. Make sure the previous balance does not
                  include any of them, add a note, and save again to confirm.
                </p>
              )}
              {openingError && (
                <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
                  {openingError}
                </p>
              )}
              {!approver && billingAccount?.openingBalance !== undefined && (
                <p className="text-xs text-text-tertiary">
                  {t('studentsModule.previousDues.refused.approverRequired')}
                </p>
              )}
              <Field
                label={historyConfirm ? 'Note (required)' : 'Note'}
                optionalText={null}
                error={errors.openingBalanceNote?.message}
              >
                <Input
                  type="text"
                  placeholder="e.g. BS 2082 carry-forward"
                  disabled={isSubmitting}
                  {...register('openingBalanceNote')}
                />
              </Field>
              {billingAccount?.openingBalanceLastSetAt && (
                <p className="text-xs text-text-tertiary">
                  Last set: {new Date(billingAccount.openingBalanceLastSetAt).toLocaleString()}
                  {billingAccount.openingBalanceLastSetBy
                    ? ` by ${billingAccount.openingBalanceLastSetBy}`
                    : ''}
                </p>
              )}
              {billingAccount?.openingBalanceRemaining !== undefined && (
                <p className="text-xs text-text-secondary">
                  Remaining unsettled: {formatNpr(billingAccount.openingBalanceRemaining)}
                </p>
              )}
            </div>
          )}
        </div>

        {isDirty && (
          <p className="text-sm text-[rgb(var(--state-warning-fg))]">
            You have unsaved changes
          </p>
        )}

        <ModalFooter>
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isSubmitting || !isDirty}
            className="min-w-24"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Save Changes
              </>
            )}
          </Button>
        </ModalFooter>
      </form>
      <Modal presentation="auto"
        open={pendingConfirm !== null}
        onClose={() => settleConfirm(false)}
        title={pendingConfirm?.title ?? ''}
        description={pendingConfirm?.message}
        size="sm"
      >
        <ModalFooter>
          <Button type="button" variant="outline" onClick={() => settleConfirm(false)}>
            {t('studentsModule.editStudent.cancel')}
          </Button>
          <Button type="button" onClick={() => settleConfirm(true)} data-autofocus>
            {pendingConfirm?.confirmLabel}
          </Button>
        </ModalFooter>
      </Modal>
    </Modal>
  )
}
