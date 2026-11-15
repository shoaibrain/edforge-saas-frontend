/**
 * Generate invoices — One student. The student, then the invoice itself: every
 * fee that can be billed to them, ticked when it is on the invoice, as soon as
 * the student is picked; the due date, totals and action on the right.
 *
 * The server decides what applies and what is already billed (billable
 * fees), and dry-runs the invoice so lines, sibling discounts, VAT and the
 * total are the ones that will be billed. A backend without those routes
 * falls back to the page's own rules.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { Link, useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { AlertTriangle, ArrowRight, CheckCircle2, FileText, Loader2, Search, Users } from 'lucide-react'
import { Avatar, Button, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import {
  useAcademicYears,
  useFeeStructures,
  useGenerateInvoice,
  useInvoicePreview,
  useSearchStudents,
  useStudentBillableFees,
  useStudentPayables,
  type InvoicePreviewBlocker,
} from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { amountInWords } from '../../../utils/amount-in-words'
import { daysPastDue } from '../../../routes/billing/payments/payment-allocation'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { localDateOf, utcDayStart } from '../../../utils/school-date'
import { extractApiErrorBody, extractApiErrorCode, extractApiMessage, extractValidationErrors, keepsIdempotencyKey } from '../../../lib/api-validation-errors'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { feePricedByAgreementInvoice, parseAgreementActive, type AgreementActiveError } from '../../../lib/agreement-errors'
import { AgreementActiveDialog } from '../AgreementActiveDialog'
import { StudentSearchInput, type SelectedStudent } from '../StudentSearchInput'
import { FeeChecklist, type ChecklistBadge, type ChecklistRow } from './FeeChecklist'
import { InvoiceSettingsFields } from './InvoiceSettingsFields'
import { PeriodControl } from './PeriodControl'
import { billedFor, collapseFees, isDueEachPeriod, serverVerdict, type CatalogFee } from './catalog'
import { feeApplies, isBillableFee } from './compute'
import { rowMeta, sortForList, typeLabel } from './fee-views'
import { buildSingleDto, parseMoney, singleInvoiceTotals } from './generate-dto'
import { gradeLabelOf, usableAcademicYears } from './labels'
import { CARD, CARD_HEAD, CARD_TITLE, LINK_BUTTON } from './styles'
import { TERM_OPTIONS, defaultAcademicYear, defaultSettings, type CustomLine, type InvoiceSettings } from './types'
import { useDebouncedValue } from './use-debounced'
import { avatarUrl } from '@edforge/ui/avatar'

interface OneStudentProps {
  schoolId: string
  /** From `?studentId=&studentName=`: the student to open on, once. */
  initialStudent?: { studentId: string; studentName?: string }
  /** Called once the deep link has been used, so the page can drop it. */
  onDeepLinkUsed?: () => void
  onSwitchToBatch: () => void
}

const TERM_KEYS = ['termFirst', 'termSecond', 'termThird', 'termFourth'] as const
const PREVIEW_DEBOUNCE_MS = 400
const LINE_BLOCKERS = new Set<InvoicePreviewBlocker['code']>(['DUPLICATE_PERIOD', 'DUPLICATE_ONE_TIME', 'NOT_APPLICABLE', 'DISCOUNT_EXCEEDS_LINE', 'FEE_PRICED_BY_AGREEMENT'])

interface Verdict {
  applies: boolean
  notApplicable?: 'grade' | 'enrollment_type'
  billed?: { invoiceId: string; invoiceNumber: string }
  auto: boolean
  agreementCovered: boolean
}

/** Billed once per period, so "already billed" waits for the period. */
const billedPerPeriod = (row: CatalogFee) => row.fee.frequency === 'monthly' || row.fee.frequency === 'quarterly'

export function OneStudent({ schoolId, initialStudent, onDeepLinkUsed, onSwitchToBatch }: OneStudentProps) {
  const { t, i18n } = useTranslation('payments')
  const wordsLocale = i18n.language === 'ne' ? 'ne' : 'en'
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)

  const feesQuery = useFeeStructures(schoolId)
  const yearsQuery = useAcademicYears(schoolId)
  const generate = useGenerateInvoice(schoolId)
  const fees = useMemo(() => (Array.isArray(feesQuery.data) ? feesQuery.data : []), [feesQuery.data])
  const academicYears = useMemo(() => usableAcademicYears(yearsQuery.data), [yearsQuery.data])

  const [student, setStudent] = useState<SelectedStudent | null>(null)
  const [changingStudent, setChangingStudent] = useState(false)
  const [discountsCleared, setDiscountsCleared] = useState(false)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [discounts, setDiscounts] = useState<Record<string, { amount: string; reason: string }>>({})
  const [customLines, setCustomLines] = useState<CustomLine[]>([])
  const schoolToday = useSchoolToday()
  const [invoice, setInvoice] = useState<InvoiceSettings>(() => defaultSettings(localDateOf(schoolToday)))
  const [removedNotice, setRemovedNotice] = useState<number>(0)
  const [showErrors, setShowErrors] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  // FIN-AG.8 — the agreement invoice a FEE_PRICED_BY_AGREEMENT refusal names.
  const [submitErrorInvoice, setSubmitErrorInvoice] = useState<{ invoiceId: string; invoiceNumber?: string } | null>(null)
  const [pendingIssue, setPendingIssue] = useState<boolean | null>(null)
  // The agreement override retries with the button the operator pressed.
  const [lastIssue, setLastIssue] = useState(true)
  const [agreementConflict, setAgreementConflict] = useState<AgreementActiveError | null>(null)

  if (!invoice.academicYear && academicYears.length > 0) {
    setInvoice((s) => ({ ...s, academicYear: defaultAcademicYear(academicYears) }))
  }

  // ── Deep link: resolved once. Its grade decides the fees, so the student is
  // found by name and matched on id; a link without a name can't be.
  const deepLinkUsed = useRef(false)
  const deepLinkName = !deepLinkUsed.current && !student ? initialStudent?.studentName ?? '' : ''
  const { data: deepLinkMatches } = useSearchStudents(schoolId, deepLinkName)
  useEffect(() => {
    if (deepLinkUsed.current || !initialStudent) return
    const match = deepLinkMatches?.find((s) => s.studentId === initialStudent.studentId)
    if (match) {
      deepLinkUsed.current = true
      setStudent({
        studentId: match.studentId,
        studentName: match.fullName,
        currentGradeLevel: match.currentGradeLevel,
        studentNumber: match.studentNumber,
      })
      onDeepLinkUsed?.()
    }
  }, [deepLinkMatches, initialStudent, onDeepLinkUsed])
  const deepLinkUnresolvable = !!initialStudent && !initialStudent.studentName && !deepLinkUsed.current && !student

  // ── What applies, and what is already billed ─────────────────────────────
  const period = invoice.billingPeriod.trim()
  // A typed "Other" period asks the server once typing pauses.
  const checkedPeriod = useDebouncedValue(period, PREVIEW_DEBOUNCE_MS)
  const year = { id: academicYears.find((y) => y.name === invoice.academicYear)?.yearId, name: invoice.academicYear }
  const yearFees = useMemo(
    () => fees.filter((fee) => isBillableFee(fee, { id: year.id, name: year.name })),
    [fees, year.id, year.name],
  )
  const catalog = useMemo(() => collapseFees(yearFees, invoice.dueDate), [yearFees, invoice.dueDate])
  const byKey = useMemo(() => new Map(catalog.map((row) => [row.key, row])), [catalog])

  const payablesQuery = useStudentPayables(schoolId, student?.studentId ?? null)
  const billableQuery = useStudentBillableFees(schoolId, student?.studentId ?? null, {
    academicYear: invoice.academicYear,
    billingPeriod: checkedPeriod || undefined,
  })
  const server = billableQuery.data
  const historyLoading = !!student && (payablesQuery.isLoading || billableQuery.isLoading)
  const historyFailed = !!student && (payablesQuery.isError || billableQuery.isError)
  const grade = student?.currentGradeLevel ?? server?.gradeLevel ?? ''
  const gradeLabel = grade ? gradeLabelOf(grade, t) : t('generateInvoices.unknownGrade')

  const verdictOf = (row: CatalogFee): Verdict => {
    // The page's own check covers every copy and earlier version of a fee,
    // which a server without fee families does not; either one billing it is
    // enough.
    const own = billedFor(row, payablesQuery.data?.billedFees ?? [], fees, invoice.academicYear, period)
    const ownBilled = own ? { invoiceId: own.invoiceId, invoiceNumber: own.invoiceNumber } : undefined
    const fromServer = server ? serverVerdict(row, server) : undefined
    if (fromServer) {
      return {
        applies: fromServer.applies,
        notApplicable: fromServer.notApplicableReason,
        billed: fromServer.billed ?? ownBilled,
        auto: fromServer.autoAppliedAtEnrollment,
        agreementCovered: !!fromServer.agreementCovered,
      }
    }
    return {
      applies: feeApplies(row.fee, { currentGradeLevel: grade }),
      billed: ownBilled,
      auto: !!row.fee.autoApplyOnEnrollment,
      agreementCovered: false,
    }
  }
  const notApplicableText = (v: Verdict) =>
    v.notApplicable === 'enrollment_type'
      ? t('generateInvoices.picker.notForEnrollment')
      : t('generateInvoices.picker.notForGrade', { grade: gradeLabel })

  // ── Choices ──────────────────────────────────────────────────────────────
  const toggle = (key: string, on: boolean) => {
    if (on) {
      setSelectedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]))
      return
    }
    setSelectedKeys((prev) => prev.filter((k) => k !== key))
    setDiscounts((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }
  const pickStudent = (next: SelectedStudent | null) => {
    deepLinkUsed.current = true
    setStudent(next)
    setSubmitError(null)
    if (!next) {
      setSelectedKeys([])
      setDiscounts({})
    }
  }
  /** Another student keeps the fees and one-offs; the server judges them afresh. */
  const switchStudent = (next: SelectedStudent) => {
    deepLinkUsed.current = true
    setChangingStudent(false)
    if (next.studentId === student?.studentId) return
    setStudent(next)
    setSubmitError(null)
    setDiscountsCleared(Object.values(discounts).some((d) => d.amount || d.reason))
    setDiscounts({})
  }
  const changeYear = (yearName: string) => {
    const nextYear = { id: academicYears.find((y) => y.name === yearName)?.yearId, name: yearName }
    const nextKeys = new Set(collapseFees(fees.filter((f) => isBillableFee(f, nextYear)), invoice.dueDate).map((r) => r.key))
    const kept = selectedKeys.filter((k) => nextKeys.has(k))
    setRemovedNotice(selectedKeys.length - kept.length)
    setSelectedKeys(kept)
    setInvoice((s) => ({ ...s, academicYear: yearName }))
  }

  const selectedRows = selectedKeys.map((k) => byKey.get(k)).filter((r): r is CatalogFee => !!r)
  const feeIdOf = (row: CatalogFee) => row.fee.id
  const discountsById = Object.fromEntries(selectedRows.map((r) => [feeIdOf(r), discounts[r.key]?.amount ?? '']))
  const reasonsById = Object.fromEntries(selectedRows.map((r) => [feeIdOf(r), discounts[r.key]?.reason ?? '']))
  const fallbackName = t('generateInvoices.charges.oneOffFallback')
  const clientTotals = singleInvoiceTotals(selectedRows.map((r) => r.fee), discountsById, customLines, fallbackName)
  const overDiscounted = new Set(selectedRows.filter((r) => clientTotals.overDiscounted.includes(r.fee.id)).map((r) => r.key))

  // ── The server's dry run ─────────────────────────────────────────────────
  const dto =
    student && selectedRows.length > 0 && period && invoice.dueDate && invoice.academicYear && overDiscounted.size === 0
      ? buildSingleDto({
          studentId: student.studentId,
          gradeLevel: server?.gradeLevel || grade || undefined,
          feeStructureIds: selectedRows.map(feeIdOf),
          discounts: discountsById,
          discountReasons: reasonsById,
          customLines,
          settings: invoice,
          issue: false,
          fallbackName,
        })
      : null
  const dtoKey = dto ? JSON.stringify(dto) : ''
  const debouncedKey = useDebouncedValue(dtoKey, PREVIEW_DEBOUNCE_MS)
  const previewQuery = useInvoicePreview(schoolId, debouncedKey ? JSON.parse(debouncedKey) : null)
  const preview = previewQuery.data
  // A backend without the route answers null; one that fails is not waited on
  // either: the server still enforces every rule when generating.
  const serverPreviews = preview !== null && !previewQuery.isError
  // The dry run that answers exactly what is on screen now, or nothing.
  const fresh =
    dto && preview && debouncedKey === dtoKey && !previewQuery.isFetching && !previewQuery.isPlaceholderData
      ? preview
      : null
  const blockers = fresh ? fresh.blockers : []
  const agreementBlocker = blockers.find((b) => b.code === 'AGREEMENT_ACTIVE')
  const lineBlockers = blockers.filter((b) => LINE_BLOCKERS.has(b.code))
  // Waiting for the server's price of exactly what is on screen.
  const priceChecking = !!dto && serverPreviews && !fresh

  // ── The list: every fee for the student, ticked when on the invoice ──────
  const verdicts = new Map(catalog.map((row) => [row.key, verdictOf(row)]))
  const applicableCount = catalog.filter((row) => verdicts.get(row.key)!.applies).length
  // A ticked fee that stopped applying (another student, grade) stays, flagged.
  const listed = sortForList(catalog.filter((row) => verdicts.get(row.key)!.applies || selectedKeys.includes(row.key)))
  const periodLabel = (() => {
    const i = (TERM_OPTIONS as readonly string[]).indexOf(period)
    return i >= 0 ? t(`generateInvoices.settings.${TERM_KEYS[i]}`) : period
  })()
  const isDue = (row: CatalogFee, v: Verdict) => !!period && isDueEachPeriod(row.fee) && !v.billed && !v.auto
  const due = listed.filter((row) => !selectedKeys.includes(row.key) && verdicts.get(row.key)!.applies && isDue(row, verdicts.get(row.key)!))

  const placedBlockers = new Set<InvoicePreviewBlocker>()
  const rows: ChecklistRow[] = listed.map((row) => {
    const v = verdicts.get(row.key)!
    const checked = selectedKeys.includes(row.key)
    const amount = Number(row.fee.amount) || 0
    const badges: ChecklistBadge[] = []
    if (isDue(row, v)) badges.push({ text: t('generateInvoices.checklist.due', { period: periodLabel }), tone: 'due' })
    if (v.auto) badges.push({ text: t('generateInvoices.picker.atEnrollment'), tone: 'muted' })
    if (v.agreementCovered) badges.push({ text: t('generateInvoices.checklist.agreementCovered'), tone: 'info' })
    if (!period && billedPerPeriod(row) && !v.billed) badges.push({ text: t('generateInvoices.checklist.checkedWithPeriod'), tone: 'muted' })

    if (!checked) {
      return {
        key: row.key,
        name: row.fee.name,
        group: typeLabel(row.fee, t),
        meta: rowMeta(row.fee, t),
        amount,
        checked,
        badges,
        locked: v.billed ? { text: t('generateInvoices.checklist.billedOn'), invoice: v.billed } : undefined,
      }
    }
    const serverLine = fresh ? fresh.lines.find((l) => l.feeStructureId === row.fee.id) : undefined
    const blocker = lineBlockers.find((b) => b.feeStructureIds?.includes(row.fee.id))
    if (blocker) placedBlockers.add(blocker)
    const flag = !v.applies
      ? { text: notApplicableText(v) }
      : v.billed
        ? { text: t('generateInvoices.lines.billedOn', { period: period || invoice.academicYear }), invoice: v.billed }
        : blocker
          ? {
              text: blocker.message,
              invoice: blocker.invoiceId && blocker.invoiceNumber ? { invoiceId: blocker.invoiceId, invoiceNumber: blocker.invoiceNumber } : undefined,
            }
          : undefined
    return {
      key: row.key,
      name: row.fee.name,
      group: typeLabel(row.fee, t),
      meta: rowMeta(row.fee, t),
      amount,
      checked,
      badges,
      total: serverLine ? serverLine.total : Math.max(0, amount - parseMoney(discounts[row.key]?.amount)),
      serverNote:
        serverLine?.discountSource === 'sibling_rule' && serverLine.discount > 0
          ? t('generateInvoices.lines.siblingDiscount', { amount: format(serverLine.discount) })
          : serverLine?.suppressed
            ? t('generateInvoices.lines.agreementReplaces')
            : undefined,
      flag,
    }
  })
  // A refusal the server names but no ticked line shows (e.g. a pro-rating
  // refusal for the whole invoice) is said in the panel and blocks too.
  const otherBlockers = blockers.filter((b) => b.code !== 'AGREEMENT_ACTIVE' && !placedBlockers.has(b))
  const flagged = rows.some((r) => r.flag) || otherBlockers.length > 0

  // ── Totals ──────────────────────────────────────────────────────────────
  const totals = fresh
    ? {
        fees: fresh.subtotal,
        discount: fresh.discountTotal,
        tax: fresh.taxTotal,
        total: fresh.total,
      }
    : {
        fees: clientTotals.feesSubtotal + clientTotals.oneOffSubtotal,
        discount: clientTotals.discountTotal,
        tax: clientTotals.taxTotal,
        total: clientTotals.total,
      }
  const owedNow =
    (payablesQuery.data?.openInvoices ?? []).reduce((sum, inv) => sum + inv.amountDue, 0)
    + (payablesQuery.data?.previousBalanceRemaining ?? 0)
  const overdueCount = (payablesQuery.data?.openInvoices ?? []).filter((inv) => daysPastDue(inv.dueDate, utcDayStart(schoolToday)) > 0).length

  // ── Why the action can't run yet (shown, never a dead button) ───────────
  const blockedReason =
    selectedRows.length === 0
      ? t('generateInvoices.charges.needFee')
      : !period
        ? t('generateInvoices.settings.billingPeriodRequired')
        : !invoice.dueDate
          ? t('generateInvoices.settings.dueRequired')
          : overDiscounted.size > 0
            ? t('generateInvoices.charges.discountTooLarge')
            : historyLoading
              ? t('generateInvoices.one.checkingHistory')
              : flagged
                ? t('generateInvoices.one.resolveFlags')
                : serverPreviews && !fresh
                  ? t('generateInvoices.one.checkingInvoice')
                  : null

  // One key per submission: a double click, or a retry after an answer that
  // never arrived, sends the same key and the server creates one invoice. Any
  // answer from the server ends the key, because the server keeps a failed
  // attempt's key claimed and would refuse its reuse.
  const idempotency = useRef<{ signature: string; key: string } | null>(null)
  const keyFor = (signature: string) => {
    if (idempotency.current?.signature !== signature) {
      idempotency.current = { signature, key: crypto.randomUUID() }
    }
    return idempotency.current.key
  }

  const submit = async (issue: boolean, overrideAgreement = false, overrideReason?: string) => {
    if (!student || !dto) {
      setShowErrors(true)
      return
    }
    if (blockedReason && !overrideAgreement) {
      setShowErrors(true)
      return
    }
    setSubmitError(null)
    setSubmitErrorInvoice(null)
    setPendingIssue(issue)
    setLastIssue(issue)
    const body = { ...dto, ...(issue ? { autoIssue: true } : {}) }
    const idempotencyKey = keyFor(JSON.stringify({ body, overrideAgreement, overrideReason }))
    try {
      const created = await generate.mutateAsync(
        overrideAgreement ? { data: body, overrideAgreement: true, overrideReason, idempotencyKey } : { data: body, idempotencyKey },
      )
      idempotency.current = null
      setAgreementConflict(null)
      toast.success(
        overrideAgreement
          ? t('agreement.overrideSuccess')
          : t(issue ? 'generateInvoices.one.issuedToast' : 'generateInvoices.one.draftToast'),
      )
      navigate({
        to: '/invoices/$invoiceId',
        params: { invoiceId: created.id },
        search: { generated: issue ? 'issued' : 'draft' },
      })
    } catch (err) {
      const response = (err as { response?: { data?: { code?: string } } })?.response
      if (response?.data?.code === 'IDEMPOTENCY_REQUEST_IN_FLIGHT') {
        const message = t('generateInvoices.batch.inFlight')
        setSubmitError(message)
        toast.error(message)
        return
      }
      if (!keepsIdempotencyKey(err)) idempotency.current = null
      if (!overrideAgreement) {
        const conflict = parseAgreementActive(err)
        if (conflict) {
          setAgreementConflict(conflict)
          return
        }
      }
      // FIN-AG.6 — the term was priced between the 409 and the override: no override is possible.
      if (overrideAgreement && extractApiErrorCode(err) === 'AGREEMENT_ALREADY_PRICED') {
        const existingInvoiceId = extractApiErrorBody(err)?.existingInvoiceId
        if (agreementConflict && typeof existingInvoiceId === 'string') {
          setAgreementConflict({ ...agreementConflict, existingInvoiceId })
        }
        const message = t('agreement.alreadyPricedError')
        setSubmitError(message)
        toast.error(message)
        return
      }
      const pricedBy = feePricedByAgreementInvoice(err)
      if (pricedBy) {
        const message = pricedBy.invoiceNumber
          ? t('agreement.feePricedByAgreementInvoice', { invoice: pricedBy.invoiceNumber })
          : t('financeErrors.feePricedByAgreement')
        setSubmitError(message)
        setSubmitErrorInvoice(pricedBy)
        toast.error(message)
        return
      }
      const message =
        financeErrorMessage(err, t)
        ?? extractValidationErrors(err)[0]?.message
        ?? extractApiMessage(err)
        ?? t(overrideAgreement ? 'agreement.overrideFailed' : 'generateInvoices.one.failed')
      setSubmitError(message)
      toast.error(message)
    } finally {
      setPendingIssue(null)
    }
  }

  // ── Before a student is picked ──────────────────────────────────────────
  if (!student) {
    return (
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div className="min-w-0 space-y-4">
          <section className="rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] p-5">
            <h2 className="text-lg font-semibold text-[rgb(var(--text-primary))]">{t('generateInvoices.start.who')}</h2>
            <p className="mb-4 mt-1 text-sm text-[rgb(var(--text-tertiary))]">{t('generateInvoices.start.whoHint')}</p>
            {deepLinkUnresolvable && (
              <p role="status" className="mb-3 text-sm text-[rgb(var(--state-warning-fg))]">{t('generateInvoices.start.linkWithoutName')}</p>
            )}
            <StudentSearchInput
              schoolId={schoolId}
              value={null}
              onChange={pickStudent}
              placeholder={t('generateInvoices.start.searchPlaceholder')}
            />
          </section>
          <button
            type="button"
            onClick={onSwitchToBatch}
            className="flex w-full items-center gap-3.5 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-3.5 text-left hover:border-[rgb(var(--border-secondary))]"
          >
            <span className="grid h-9 w-9 flex-none place-items-center rounded-lg bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]">
              <Users className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-[rgb(var(--text-primary))]">{t('generateInvoices.start.batchTitle')}</span>
              <span className="mt-0.5 block text-sm text-[rgb(var(--text-tertiary))]">{t('generateInvoices.start.batchBody')}</span>
            </span>
            <span className="text-sm font-semibold text-[rgb(var(--state-success-fg))]">{t('generateInvoices.start.batchAction')}</span>
          </button>
        </div>

        <section className={CARD}>
          <div className={CARD_HEAD}>
            <FileText className="h-4 w-4" />
            <h2 className={CARD_TITLE}>{t('generateInvoices.start.panelTitle')}</h2>
          </div>
          <p className="px-4 py-5 text-sm text-[rgb(var(--text-tertiary))]">{t('generateInvoices.start.panelHint')}</p>
        </section>
      </div>
    )
  }

  const firstName = student.studentName.split(' ')[0] || student.studentName
  const broughtForwardHint =
    owedNow > 0 && invoice.includeBalanceBroughtForward
      ? t('generateInvoices.settings.broughtForwardOwes', { name: firstName, owed: format(owedNow), total: format(owedNow + totals.total) })
      : undefined
  const agreementLines = !!fresh && fresh.lines.some((l) => l.kind === 'agreement')
  const issueLabel = period ? t('generateInvoices.one.issuePeriod', { period: periodLabel }) : t('generateInvoices.one.issueShort')
  const draftLabel = period ? t('generateInvoices.one.draftPeriod', { period: periodLabel }) : t('generateInvoices.one.draft')
  const countLabel = [
    t('generateInvoices.checklist.count', { selected: selectedRows.length, total: applicableCount }),
    ...(customLines.length > 0 ? [t('generateInvoices.checklist.oneOffCount', { count: customLines.length })] : []),
  ].join(' · ')

  return (
    <>
      <section
        aria-label={t('generateInvoices.student.region')}
        className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-4 py-3.5"
      >
        {changingStudent ? (
          <>
            <div className="min-w-60 flex-1">
              <StudentSearchInput
                schoolId={schoolId}
                value={null}
                onChange={(next) => next && switchStudent(next)}
                placeholder={t('generateInvoices.start.searchPlaceholder')}
                autoFocus
              />
            </div>
            <Button variant="outline" size="sm" onClick={() => setChangingStudent(false)}>
              {t('actions.cancel')}
            </Button>
          </>
        ) : (
          <>
            <Avatar name={student.studentName} src={avatarUrl('student', student.studentId)} size="md" className="flex-none" />
            <div className="min-w-48 flex-1">
              <p className="text-base font-semibold text-[rgb(var(--text-primary))]">{student.studentName}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-tertiary))]">
                <span>{gradeLabel}</span>
                {student.studentNumber && <span className="font-mono text-xs">· {student.studentNumber}</span>}
                <Link to="/accounts" className="inline-flex items-center gap-1 font-medium text-[rgb(var(--state-success-fg))] hover:underline">
                  · {t('generateInvoices.student.viewAccount')}
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </p>
            </div>
            {payablesQuery.data && (
              <div className="flex items-center gap-4">
                <span className="text-right">
                  <span className="block text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{t('generateInvoices.student.owesNow')}</span>
                  <span className="block font-mono text-base font-semibold tabular-nums text-[rgb(var(--text-primary))]">{format(owedNow)}</span>
                </span>
                {overdueCount > 0 && (
                  <span className="rounded-full bg-[rgb(var(--state-danger-bg))] px-2 py-0.5 text-xs font-medium text-[rgb(var(--state-danger-fg))]">
                    {t('generateInvoices.student.overdue', { count: overdueCount })}
                  </span>
                )}
              </div>
            )}
            <Button variant="outline" size="sm" onClick={() => setChangingStudent(true)}>
              <Search className="mr-1.5 h-3.5 w-3.5" />
              {t('generateInvoices.student.change')}
            </Button>
          </>
        )}
      </section>

      {!grade && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-[rgb(var(--state-warning-border)/0.4)] bg-[rgb(var(--state-warning-bg)/0.5)] px-4 py-3 text-sm text-[rgb(var(--state-warning-fg))]">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
          {t('generateInvoices.student.gradeUnknown')}
        </p>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div className="min-w-0">
          {feesQuery.isError ? (
            <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-[rgb(var(--border-primary))] px-4 py-6 text-sm text-[rgb(var(--text-secondary))]">
              {t('generateInvoices.charges.loadFailed')}
              <Button variant="outline" size="sm" onClick={() => feesQuery.refetch()}>{t('actions.retry')}</Button>
            </div>
          ) : (
            <FeeChecklist
              title={t('generateInvoices.lines.oneTitle')}
              countLabel={countLabel}
              headerRight={
                <PeriodControl
                  billingPeriod={invoice.billingPeriod}
                  onBillingPeriodChange={(billingPeriod) => setInvoice((s) => ({ ...s, billingPeriod }))}
                  academicYear={invoice.academicYear}
                  onAcademicYearChange={changeYear}
                  academicYears={academicYears}
                  showErrors={showErrors}
                  perPeriodFees={selectedRows.some(billedPerPeriod)}
                />
              }
              notice={
                <>
                  {removedNotice > 0 && (
                    <p role="status" className="border-b border-[rgb(var(--border-primary))] bg-[rgb(var(--state-warning-bg)/0.5)] px-4 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">
                      {t('generateInvoices.lines.removedForYear', { count: removedNotice, year: invoice.academicYear })}
                    </p>
                  )}
                  {discountsCleared && (
                    <p role="status" className="border-b border-[rgb(var(--border-primary))] bg-[rgb(var(--state-info-bg)/0.6)] px-4 py-2.5 text-sm text-[rgb(var(--state-info-fg))]">
                      {t('generateInvoices.checklist.discountsCleared', { name: firstName })}
                    </p>
                  )}
                </>
              }
              rows={rows}
              onToggle={toggle}
              bulkAction={
                due.length > 1
                  ? { label: t('generateInvoices.checklist.tickAllDue', { count: due.length }), onClick: () => due.forEach((row) => toggle(row.key, true)) }
                  : undefined
              }
              discount={{
                values: discounts,
                onChange: (key, value) => {
                  setDiscountsCleared(false)
                  setDiscounts((prev) => ({ ...prev, [key]: value }))
                },
                overDiscounted,
              }}
              customLines={customLines}
              onCustomLinesChange={setCustomLines}
              addOneOffLabel={t('generateInvoices.charges.addOneOff')}
              notApplicable={{
                label: t('generateInvoices.picker.notForGroup', { grade: gradeLabel }),
                names: catalog.filter((row) => !verdicts.get(row.key)!.applies && !selectedKeys.includes(row.key)).map((row) => row.fee.name),
              }}
              emptyText={feesQuery.isLoading ? t('generateInvoices.loading') : t('generateInvoices.checklist.noFees', { year: invoice.academicYear })}
              format={format}
              footer={
                <>
                  {historyLoading && (
                    <p role="status" className="flex items-center gap-2 text-sm text-[rgb(var(--text-tertiary))]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {t('generateInvoices.one.checkingHistory')}
                    </p>
                  )}
                  {historyFailed && (
                    <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
                      {t('generateInvoices.one.historyFailed')}{' '}
                      <button type="button" className="underline" onClick={() => { payablesQuery.refetch(); billableQuery.refetch() }}>
                        {t('actions.retry')}
                      </button>
                    </p>
                  )}
                  {fresh && (
                    <p role="status" className="flex items-start gap-2 rounded-lg bg-[rgb(var(--state-success-bg)/0.6)] px-3 py-2 text-sm text-[rgb(var(--text-secondary))]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--state-success-fg))]" />
                      {lineBlockers.length > 0
                        ? t('generateInvoices.one.checkedBlocked')
                        : agreementLines
                          ? t('generateInvoices.one.checkedAgreement', { name: firstName })
                          : t('generateInvoices.one.checkedOk', { name: firstName, period: periodLabel })}
                    </p>
                  )}
                </>
              }
            />
          )}
        </div>

        <aside aria-label={t('generateInvoices.one.panelRegion')} className="min-w-0 xl:sticky xl:top-4">
          <section className={CARD}>
            <div className={CARD_HEAD}>
              <FileText className="h-4 w-4" />
              <h2 className={CARD_TITLE}>{t('generateInvoices.one.panelRegion')}</h2>
            </div>
            <div className="p-4">
              <InvoiceSettingsFields
                variant="one"
                value={invoice}
                onChange={setInvoice}
                settings={settings}
                broughtForwardHint={broughtForwardHint}
                showErrors={showErrors}
              />
            </div>
            <div className="space-y-2 border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 pb-4 pt-3.5 text-sm">
              <Line label={t('generateInvoices.one.chargesLine')} value={format(totals.fees)} />
              {totals.discount > 0 && <Line label={t('generateInvoices.one.discounts')} value={`− ${format(totals.discount)}`} />}
              <Line label={t('generateInvoices.one.tax')} value={format(totals.tax)} />
              <div className="flex items-baseline justify-between gap-3 border-t border-[rgb(var(--border-primary))] pt-2">
                <span className="font-semibold text-[rgb(var(--text-primary))]">{t('generateInvoices.one.total')}</span>
                <span
                  aria-busy={priceChecking || undefined}
                  className={cn(
                    'font-mono text-xl font-bold tabular-nums text-[rgb(var(--text-primary))]',
                    priceChecking && 'opacity-50',
                  )}
                >
                  {format(totals.total)}
                </span>
              </div>
              {fresh && totals.total > 0 && <p className="text-xs text-[rgb(var(--text-tertiary))]">{amountInWords(totals.total, wordsLocale)}</p>}
              {priceChecking && <p role="status" className="text-xs text-[rgb(var(--text-tertiary))]">{t('generateInvoices.one.priceChecking')}</p>}
              {!serverPreviews && (
                <p className="text-xs text-[rgb(var(--text-tertiary))]">
                  {t('generateInvoices.one.fallbackNote')}{' '}
                  {previewQuery.isError && (
                    <button type="button" className={LINK_BUTTON} onClick={() => void previewQuery.refetch()}>
                      {t('generateInvoices.one.checkPriceAgain')}
                    </button>
                  )}
                </p>
              )}
              {otherBlockers.map((b) => (
                <p key={`${b.code}:${b.message}`} role="alert" className="rounded-lg bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-xs text-[rgb(var(--state-danger-fg))]">
                  {b.message}
                </p>
              ))}
              {agreementBlocker && (
                <p className="rounded-lg bg-[rgb(var(--state-info-bg))] px-3 py-2 text-xs text-[rgb(var(--state-info-fg))]">{agreementBlocker.message}</p>
              )}
              {fresh?.notices?.some((n) => n.code === 'ALREADY_PRICED_BY_AGREEMENT') && (
                <p role="status" className="rounded-lg bg-[rgb(var(--state-info-bg))] px-3 py-2 text-xs text-[rgb(var(--state-info-fg))]">
                  {t('agreement.alreadyPricedNotice')}
                </p>
              )}
              {submitError && (
                <p role="alert" className="rounded-lg bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-xs text-[rgb(var(--state-danger-fg))]">
                  {submitError}
                  {submitErrorInvoice && (
                    <>
                      {' '}
                      <Link to="/invoices/$invoiceId" params={{ invoiceId: submitErrorInvoice.invoiceId }} className="font-medium underline underline-offset-2">
                        {t('agreement.viewExistingInvoice')}
                      </Link>
                    </>
                  )}
                </p>
              )}
              <Button
                className={cn('mt-1.5 h-12 w-full text-base', blockedReason && 'opacity-60')}
                aria-disabled={!!blockedReason || generate.isPending}
                aria-describedby={blockedReason ? 'one-blocked-reason' : undefined}
                title={issueLabel}
                onClick={() => !generate.isPending && submit(true)}
              >
                {pendingIssue === true && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                <span className="min-w-0 truncate">{pendingIssue === true ? t('generateInvoices.one.working') : issueLabel}</span>
              </Button>
              <Button
                variant="outline"
                className={cn('w-full', blockedReason && 'opacity-60')}
                aria-disabled={!!blockedReason || generate.isPending}
                title={draftLabel}
                onClick={() => !generate.isPending && submit(false)}
              >
                {pendingIssue === false && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                <span className="min-w-0 truncate">{draftLabel}</span>
              </Button>
              {blockedReason ? (
                <p id="one-blocked-reason" className="text-xs text-[rgb(var(--state-warning-fg))]">{blockedReason}</p>
              ) : (
                <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('generateInvoices.one.issueHelp')}</p>
              )}
            </div>
          </section>
        </aside>
      </div>

      <AnimatePresence>
        {agreementConflict && (
          <AgreementActiveDialog
            schoolId={schoolId}
            agreementId={agreementConflict.agreementId}
            existingInvoiceId={agreementConflict.existingInvoiceId}
            coveredFeeTypes={agreementConflict.coveredFeeTypes ?? []}
            onOverride={(reason) => submit(lastIssue, true, reason)}
            isOverriding={generate.isPending}
            onClose={() => setAgreementConflict(null)}
          />
        )}
      </AnimatePresence>
    </>
  )
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 text-[rgb(var(--text-secondary))]">
      <span>{label}</span>
      <span className="font-mono tabular-nums">{value}</span>
    </div>
  )
}
