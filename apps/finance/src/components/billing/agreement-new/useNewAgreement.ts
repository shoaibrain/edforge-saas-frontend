/**
 * The New agreement page's state: who (the Bill students Who tokens; a family
 * brings its children), the payer, the wizard state the request is built
 * from, the clash check against other agreements, and Save as draft or
 * Approve and start (create, then activate; a TenantAdmin only).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useIsTenantAdmin, usePermission } from '@edforge/abac'
import type { AgreementDetail, FeeFrequency, FeeType, StudentAgreementSummary } from '@edforge/types'
import {
  agreementKeys,
  getStudentAgreementSummary,
  useActivateAgreement,
  useAgreement,
  useCreateAgreement,
  useCurrentAcademicYear,
  useFeeStructures,
  useGradingPeriods,
  useFamily,
  useStudentFamily,
} from '@edforge/finance-services'
import { AGREEMENT_MAX_TERM_DAYS, agreementDateRefusal } from '@aibrains/shared-types'
import { calendarKind, looksLikeTest, termsOf, type WhoToken } from '../../../lib/finance'
import { extractApiErrorCode, extractApiMessage, extractValidationErrors } from '../../../lib/api-validation-errors'
import { AGREEMENT_DATE_REFUSAL_KEYS, AGREEMENT_DATE_WARNING, agreementDateRefusalFromError } from '../../../lib/agreement-errors'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { useFinanceSettings, useSchoolCurrency } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { formatDate } from '../../../utils/format-date'
import { useBillWho } from '../bill/useBillWho'
import { standardRate } from '../agreements/fee-rates'
import {
  buildCreateDto,
  dateWarningApplies,
  initialWizardState,
  pruneCells,
  validateStep1,
  validateStep2,
  type WizardMember,
  type WizardState,
} from '../agreements/wizard-types'
import { nameFor, priceView, splitTotal, termChoices, type SplitMode } from './new-model'

export type DateField = 'effectiveFrom' | 'effectiveTo'
/** Another agreement in force, or a draft, that covers a child for these dates. */
export interface MemberConflict { agreementId: string; title: string; effectiveTo: string }
export interface PayerOption { id: string; name: string; phone?: string; email?: string; family: string }

function overlaps(aFrom: string, aTo: string, bFrom: string, bTo: string): boolean {
  return aFrom <= bTo && bFrom <= aTo
}

export function useNewAgreement(schoolId: string, fromAgreementId: string | undefined, onDone: (agreementId: string) => void) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  const currency = useSchoolCurrency()
  const today = useSchoolToday()
  const kind = calendarKind(settings.calendarSystem)
  const canManage = usePermission('manage', 'billing', schoolId)
  const isTenantAdmin = useIsTenantAdmin()
  const createMutation = useCreateAgreement(schoolId)
  const activateMutation = useActivateAgreement(schoolId)
  const structures = useFeeStructures(schoolId).data ?? []
  const year = useCurrentAcademicYear(schoolId).data ?? undefined
  const termsQuery = useGradingPeriods(schoolId, year?.yearId)

  const who = useBillWho(schoolId)
  const [state, setState] = useState<WizardState>(() => ({ ...initialWizardState(), billingFrequency: 'annual' as FeeFrequency }))
  const [split, setSplit] = useState<SplitMode>('standard')
  const [payerId, setPayerId] = useState<string | null>(null)
  const [termId, setTermId] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const [serverErrors, setServerErrors] = useState<string[]>([])
  const [serverDateError, setServerDateError] = useState<{ field: DateField; message: string } | undefined>()
  const [serverDateWarning, setServerDateWarning] = useState(false)

  // Who decides the members; one family token links that family.
  const members: WizardMember[] = useMemo(
    () => who.resolved.students.map((s) => ({ studentId: s.studentId, studentName: s.name, ...(s.grade && { gradeLevel: s.grade }) })),
    [who.resolved.students],
  )
  const familyTokens = who.tokens.filter((tk): tk is Extract<WhoToken, { kind: 'family' }> => tk.kind === 'family')
  const anchor = members[0]?.studentId ?? null
  const pickedFamily = useFamily(schoolId, familyTokens.length === 1 ? familyTokens[0]!.familyId : null)
  const studentFamily = useStudentFamily(schoolId, familyTokens.length === 0 ? anchor : null).data
  const family = familyTokens.length === 1
    ? pickedFamily.data ?? null
    : familyTokens.length === 0 ? studentFamily?.family ?? null : null
  const siblings = familyTokens.length === 0
    ? (studentFamily?.siblings ?? []).filter((s) => !members.some((m) => m.studentId === s.studentId) && (!s.status || s.status === 'active'))
    : []

  const payers: PayerOption[] = family?.primaryContact?.name
    ? [{ id: `family:${family.id}`, name: family.primaryContact.name, phone: family.primaryContact.phone, email: family.primaryContact.email, family: family.name }]
    : []

  const full: WizardState = useMemo(() => {
    const next = { ...state, members, familyId: family?.id ?? '', familyName: family?.name }
    return { ...next, cells: pruneCells(next.cells, members, next.coveredFeeTypes) }
  }, [state, members, family?.id, family?.name])

  const patch = (p: Partial<WizardState>) => {
    if (p.effectiveFrom !== undefined || p.effectiveTo !== undefined) {
      setServerDateError(undefined)
      setServerDateWarning(false)
    }
    setServerErrors([])
    setState((prev) => ({ ...prev, ...p }))
  }

  // The family's contact is the payer until someone picks otherwise.
  const firstPayer = payers[0]
  useEffect(() => {
    if (payerId !== null || !firstPayer) return
    setPayerId(firstPayer.id)
    patch({ payerName: firstPayer.name, payerPhone: firstPayer.phone ?? '', payerEmail: firstPayer.email ?? '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstPayer?.id])
  const pickPayer = (id: string) => {
    setPayerId(id)
    const p = payers.find((x) => x.id === id)
    patch(p ? { payerName: p.name, payerPhone: p.phone ?? '', payerEmail: p.email ?? '' } : { payerName: '', payerPhone: '', payerEmail: '' })
  }

  // "New agreement for these students": start from that agreement.
  const { data: source } = useAgreement(schoolId, fromAgreementId ?? '')
  const prefilled = useRef(false)
  useEffect(() => {
    if (prefilled.current || !fromAgreementId || !source) return
    prefilled.current = true
    const detail = source as AgreementDetail
    const named = new Map((detail.students ?? []).map((st) => [st.studentId, st]))
    who.setTokens(detail.studentIds.flatMap((id) => {
      const st = named.get(id)
      return st?.resolved && st.name ? [{ kind: 'student' as const, studentId: id, name: st.name, grade: st.gradeLevel, studentNumber: st.studentNumber }] : []
    }))
    setPayerId('other')
    patch({
      payerName: detail.payer.name,
      payerPhone: detail.payer.phone ?? '',
      payerEmail: detail.payer.email ?? '',
      coveredFeeTypes: detail.coveredFeeTypes as FeeType[],
      agreementType: detail.agreementType,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source])

  const terms = useMemo(
    () => termsOf(termsQuery.data ?? [], looksLikeTest).map((p) => ({ id: p.termId ?? p.periodId ?? p.name, name: p.name, startDate: p.startDate.slice(0, 10), endDate: p.endDate.slice(0, 10) })),
    [termsQuery.data],
  )
  const choices = useMemo(() => termChoices(year, terms, today), [year, terms, today])
  const pickTerm = (id: string) => {
    setTermId(id)
    const c = choices.find((x) => x.id === id)
    if (c) patch({ effectiveFrom: c.from, effectiveTo: c.to, acknowledgeDateWarning: false })
  }
  const setDate = (field: DateField, iso: string) => {
    setTermId(null)
    patch({ [field]: iso, acknowledgeDateWarning: false } as Partial<WizardState>)
  }

  // A student already on an agreement in force, or a draft, for these dates.
  const summaries = useQueries({
    queries: members.map((m) => ({
      queryKey: agreementKeys.studentSummary(schoolId, m.studentId),
      queryFn: () => getStudentAgreementSummary(m.studentId, schoolId),
      enabled: !!schoolId,
      staleTime: 30 * 1000,
    })),
  })
  const conflicts = useMemo(() => {
    const out = new Map<string, MemberConflict>()
    members.forEach((m, i) => {
      const items = (summaries[i]?.data as StudentAgreementSummary | undefined)?.items ?? []
      const from = full.effectiveFrom || today
      const to = full.effectiveTo || '9999-12-31'
      const clash = items.find((a) => (a.status === 'active' || a.status === 'draft') && a.effectiveTo >= today && overlaps(from, to, a.effectiveFrom, a.effectiveTo))
      if (clash) out.set(m.studentId, { agreementId: clash.agreementId, title: clash.title, effectiveTo: formatDate(clash.effectiveTo, settings) })
    })
    return out
  }, [summaries, members, full.effectiveFrom, full.effectiveTo, today, settings])
  const conflictsLoading = summaries.some((q) => q.isLoading)

  const price = priceView(full, structures, kind)
  const suggestion = nameFor(members, year?.name, family?.name)
  const named: WizardState = { ...full, title: full.title.trim() || suggestion }

  // A family total follows the split as the total or the children change.
  const standards = price.children.map((c) => c.standard).join(',')
  useEffect(() => {
    if (full.agreementType !== 'fixed_total' || split === 'hand') return
    const shares = splitTotal(Number(full.totalAmount.replace(/,/g, '')) || 0, price.children.map((c) => c.standard), split)
    const allocation = Object.fromEntries(members.map((m, i) => [m.studentId, shares[i] ? String(shares[i]) : '']))
    if (JSON.stringify(allocation) !== JSON.stringify(full.allocation)) setState((prev) => ({ ...prev, allocation }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full.totalAmount, full.agreementType, split, standards, members.map((m) => m.studentId).join(',')])

  const step1 = validateStep1(named)
  const step2 = validateStep2(named, today, serverDateWarning)
  const dateWarning = serverDateWarning || dateWarningApplies(named, today)

  const dateErrors: Partial<Record<DateField, string>> = {}
  if (full.effectiveFrom && full.effectiveTo) {
    const refusal = agreementDateRefusal({ effectiveFrom: full.effectiveFrom, effectiveTo: full.effectiveTo }, today)
    if (refusal) {
      const key = AGREEMENT_DATE_REFUSAL_KEYS[refusal.code]
      dateErrors[refusal.field] = refusal.code === 'AGREEMENT_TERM_TOO_LONG' ? t(key, { max: AGREEMENT_MAX_TERM_DAYS }) : t(key)
    }
  } else if (tried) {
    if (!full.effectiveFrom) dateErrors.effectiveFrom = t('agreement.form.term.required')
    if (!full.effectiveTo) dateErrors.effectiveTo = t('agreement.form.term.required')
  }
  if (serverDateError) dateErrors[serverDateError.field] = serverDateError.message

  const taxedFees = full.coveredFeeTypes.filter((ft) => standardRate(structures, ft, []).taxed)
  const errors = [
    ...[...step1.errors, ...step2.errors].map((e) => t(e.key, e.params)),
    ...serverErrors,
    ...(conflicts.size > 0 ? [t('agreement.form.summary.clashError', { count: conflicts.size })] : []),
  ]
  const canSave = step1.ok && step2.ok && conflicts.size === 0 && !serverDateError && taxedFees.length === 0 && !who.loading

  const save = async (approve: boolean) => {
    setTried(true)
    if (!canSave || !canManage || (approve && !isTenantAdmin)) return
    setServerErrors([])
    let id: string
    try {
      const created = await createMutation.mutateAsync(buildCreateDto(named, currency))
      id = created.id
      if (!approve) {
        toast.success(t('agreement.created'))
        onDone(id)
        return
      }
      try {
        await activateMutation.mutateAsync({ agreementId: id, data: { version: created.version } })
        toast.success(t('agreementNew.started'))
      } catch (err) {
        // The page's Approve and start handles open invoices and date warnings.
        toast.error(financeErrorMessage(err, t) ?? extractApiMessage(err) ?? t('agreementNew.savedNotStarted'))
      }
      onDone(id)
    } catch (err) {
      const code = extractApiErrorCode(err)
      const refusal = agreementDateRefusalFromError(err)
      if (refusal) {
        setServerDateError({ field: refusal.field, message: refusal.key.endsWith('termTooLong') ? t(refusal.key, { max: AGREEMENT_MAX_TERM_DAYS }) : t(refusal.key) })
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
      const known = financeErrorMessage(err, t)
      if (known) {
        setServerErrors([known])
        return
      }
      const message = extractApiMessage(err)
      if (message && (err as { response?: { status?: number } } | undefined)?.response?.status === 400) {
        setServerErrors([message])
        return
      }
      toast.error(message ?? t('agreement.wizard.createFailed'))
    }
  }

  return {
    who,
    members,
    family,
    siblings,
    state: full,
    patch,
    payers,
    payerId,
    pickPayer,
    year,
    choices,
    termId,
    pickTerm,
    setDate,
    split,
    setSplit,
    structures,
    price,
    suggestion,
    conflicts,
    conflictsLoading,
    dateErrors,
    dateWarning,
    taxedFees,
    errors,
    tried,
    canSave,
    canManage,
    isTenantAdmin,
    saving: createMutation.isPending || activateMutation.isPending,
    save: (approve: boolean) => void save(approve),
    today,
    kind,
  }
}

export type NewAgreement = ReturnType<typeof useNewAgreement>
