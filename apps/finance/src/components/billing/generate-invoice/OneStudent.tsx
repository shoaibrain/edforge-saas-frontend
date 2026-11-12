/**
 * Generate invoices — One student. The student, then the invoice itself
 * ("On this invoice": what will be billed, added from what's due or from the
 * fee list); the due date, totals and action on the right.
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
import { AlertTriangle, ArrowRight, CheckCircle2, FileText, Loader2, Plus, Search, Users } from 'lucide-react'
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
import { extractApiMessage, extractValidationErrors } from '../../../lib/api-validation-errors'
import { parseAgreementActive, type AgreementActiveError } from '../../../lib/agreement-errors'
import { AgreementActiveDialog } from '../AgreementActiveDialog'
import { StudentSearchInput, type SelectedStudent } from '../StudentSearchInput'
import { FeePicker } from './FeePicker'
import { InvoiceLines, type FeeLineView } from './InvoiceLines'
import { InvoiceSettingsFields } from './InvoiceSettingsFields'
import { PeriodControl } from './PeriodControl'
import { billedFor, collapseFees, isDueEachPeriod, serverVerdict, type CatalogFee } from './catalog'
import { feeApplies, isBillableFee } from './compute'
import { lineMeta, pickerGroups } from './fee-views'
import { buildSingleDto, parseMoney, singleInvoiceTotals } from './generate-dto'
import { gradeLabelOf, usableAcademicYears } from './labels'
import { CARD, CARD_HEAD, CARD_TITLE, LINK_BUTTON } from './styles'
import { TERM_OPTIONS, defaultAcademicYear, defaultSettings, type CustomLine, type InvoiceSettings } from './types'
import { useDebouncedValue } from './use-debounced'

interface OneStudentProps {
  schoolId: string
  /** From `?studentId=&studentName=`: the student to open on, once. */
  initialStudent?: { studentId: string; studentName?: string }
  /** Called once the deep link has been used, so the page can drop it. */
  onDeepLinkUsed?: () => void
  onSwitchToBatch: () => void
}

const START_STEPS = [
  ['generateInvoices.start.step1Title', 'generateInvoices.start.step1Body'],
  ['generateInvoices.start.step2Title', 'generateInvoices.start.step2Body'],
  ['generateInvoices.start.step3Title', 'generateInvoices.start.step3Body'],
] as const

const TERM_KEYS = ['termFirst', 'termSecond', 'termThird', 'termFourth'] as const
const PREVIEW_DEBOUNCE_MS = 400
const LINE_BLOCKERS = new Set<InvoicePreviewBlocker['code']>(['DUPLICATE_PERIOD', 'DUPLICATE_ONE_TIME', 'NOT_APPLICABLE'])

interface Verdict {
  applies: boolean
  notApplicable?: 'grade' | 'enrollment_type'
  billed?: { invoiceId: string; invoiceNumber: string }
  auto: boolean
}

export function OneStudent({ schoolId, initialStudent, onDeepLinkUsed, onSwitchToBatch }: OneStudentProps) {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)

  const feesQuery = useFeeStructures(schoolId)
  const yearsQuery = useAcademicYears(schoolId)
  const generate = useGenerateInvoice(schoolId)
  const fees = useMemo(() => (Array.isArray(feesQuery.data) ? feesQuery.data : []), [feesQuery.data])
  const academicYears = useMemo(() => usableAcademicYears(yearsQuery.data), [yearsQuery.data])

  const [student, setStudent] = useState<SelectedStudent | null>(null)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [discounts, setDiscounts] = useState<Record<string, { amount: string; reason: string }>>({})
  const [customLines, setCustomLines] = useState<CustomLine[]>([])
  const [invoice, setInvoice] = useState<InvoiceSettings>(() => defaultSettings())
  const [removedNotice, setRemovedNotice] = useState<number>(0)
  const [showErrors, setShowErrors] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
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
    billingPeriod: period || undefined,
  })
  const server = billableQuery.data
  const historyLoading = !!student && (payablesQuery.isLoading || billableQuery.isLoading)
  const historyFailed = !!student && (payablesQuery.isError || billableQuery.isError)
  const grade = student?.currentGradeLevel ?? server?.gradeLevel ?? ''
  const gradeLabel = grade ? gradeLabelOf(grade, t) : t('generateInvoices.unknownGrade')

  const verdictOf = (row: CatalogFee): Verdict => {
    const fromServer = server ? serverVerdict(row, server) : undefined
    if (fromServer) {
      return {
        applies: fromServer.applies,
        notApplicable: fromServer.notApplicableReason,
        billed: fromServer.billed,
        auto: fromServer.autoAppliedAtEnrollment,
      }
    }
    const billed = billedFor(row, payablesQuery.data?.billedFees ?? [], fees, invoice.academicYear, period)
    return {
      applies: feeApplies(row.fee, { currentGradeLevel: grade }),
      billed: billed ? { invoiceId: billed.invoiceId, invoiceNumber: billed.invoiceNumber } : undefined,
      auto: !!row.fee.autoApplyOnEnrollment,
    }
  }
  const notApplicableText = (v: Verdict) =>
    v.notApplicable === 'enrollment_type'
      ? t('generateInvoices.picker.notForEnrollment')
      : t('generateInvoices.picker.notForGrade', { grade: gradeLabel })

  // ── Choices ──────────────────────────────────────────────────────────────
  const add = (key: string) => setSelectedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]))
  const remove = (key: string) => {
    setSelectedKeys((prev) => prev.filter((k) => k !== key))
    setDiscounts((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }
  const changeStudent = (next: SelectedStudent | null) => {
    deepLinkUsed.current = true
    setStudent(next)
    setSubmitError(null)
    if (!next) {
      setSelectedKeys([])
      setDiscounts({})
    }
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

  // ── Lines ───────────────────────────────────────────────────────────────
  const lineViews: FeeLineView[] = selectedRows.map((row) => {
    const v = verdictOf(row)
    const serverLine = fresh ? fresh.lines.find((l) => l.feeStructureId === row.fee.id) : undefined
    const blocker = lineBlockers.find((b) => b.feeStructureIds?.includes(row.fee.id))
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
    const discount = parseMoney(discounts[row.key]?.amount)
    return {
      key: row.key,
      name: row.fee.name,
      meta: lineMeta(row.fee, t),
      amount: Number(row.fee.amount) || 0,
      total: serverLine ? serverLine.total : Math.max(0, (Number(row.fee.amount) || 0) - discount),
      serverNote:
        serverLine?.discountSource === 'sibling_rule' && serverLine.discount > 0
          ? t('generateInvoices.lines.siblingDiscount', { amount: format(serverLine.discount) })
          : serverLine?.suppressed
            ? t('generateInvoices.lines.agreementReplaces')
            : undefined,
      flag,
    }
  })
  const flagged = lineViews.some((l) => l.flag)

  // ── Picker and suggestions ──────────────────────────────────────────────
  const verdicts = new Map(catalog.map((row) => [row.key, verdictOf(row)]))
  const applicable = catalog.filter((row) => verdicts.get(row.key)!.applies)
  const groups = pickerGroups(
    applicable.map((row) => {
      const v = verdicts.get(row.key)!
      return {
        row,
        disabledReason: selectedKeys.includes(row.key)
          ? t('generateInvoices.picker.onInvoice')
          : v.billed
            ? t('generateInvoices.picker.billedOn', { invoiceNumber: v.billed.invoiceNumber })
            : undefined,
        meta: v.auto ? t('generateInvoices.picker.atEnrollment') : undefined,
      }
    }),
    t,
  )
  const due = period
    ? applicable.filter((row) => {
        const v = verdicts.get(row.key)!
        return isDueEachPeriod(row.fee) && !v.billed && !v.auto && !selectedKeys.includes(row.key)
      })
    : []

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
  const overdueCount = (payablesQuery.data?.openInvoices ?? []).filter((inv) => daysPastDue(inv.dueDate) > 0).length
  const periodLabel = (() => {
    const i = (TERM_OPTIONS as readonly string[]).indexOf(period)
    return i >= 0 ? t(`generateInvoices.settings.${TERM_KEYS[i]}`) : period
  })()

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

  const submit = async (issue: boolean, overrideAgreement = false) => {
    if (!student || !dto) {
      setShowErrors(true)
      return
    }
    if (blockedReason && !overrideAgreement) {
      setShowErrors(true)
      return
    }
    setSubmitError(null)
    setPendingIssue(issue)
    setLastIssue(issue)
    const body = { ...dto, ...(issue ? { autoIssue: true } : {}) }
    try {
      const created = await generate.mutateAsync(overrideAgreement ? { data: body, overrideAgreement: true } : { data: body })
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
      if (!overrideAgreement) {
        const conflict = parseAgreementActive(err)
        if (conflict) {
          setAgreementConflict(conflict)
          return
        }
      }
      const message =
        extractValidationErrors(err)[0]?.message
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
              onChange={changeStudent}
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
          <ol className="space-y-4 px-4 py-5">
            {START_STEPS.map(([title, body], i) => (
              <li key={title} className="flex gap-3">
                <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-[rgb(var(--state-success-bg))] text-sm font-bold text-[rgb(var(--state-success-fg))]">
                  {i + 1}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-[rgb(var(--text-primary))]">{t(title)}</span>
                  <span className="mt-0.5 block text-sm text-[rgb(var(--text-tertiary))]">{t(body)}</span>
                </span>
              </li>
            ))}
          </ol>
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

  return (
    <>
      <section
        aria-label={t('generateInvoices.student.region')}
        className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-4 py-3.5"
      >
        <Avatar name={student.studentName} size="md" className="flex-none" />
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
        <Button variant="outline" size="sm" onClick={() => changeStudent(null)}>
          <Search className="mr-1.5 h-3.5 w-3.5" />
          {t('generateInvoices.student.change')}
        </Button>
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
            <InvoiceLines
              title={t('generateInvoices.lines.oneTitle')}
              count={selectedRows.length + customLines.length}
              headerRight={
                <PeriodControl
                  billingPeriod={invoice.billingPeriod}
                  onBillingPeriodChange={(billingPeriod) => setInvoice((s) => ({ ...s, billingPeriod }))}
                  academicYear={invoice.academicYear}
                  onAcademicYearChange={changeYear}
                  academicYears={academicYears}
                  showErrors={showErrors}
                />
              }
              before={
                <>
                  {removedNotice > 0 && (
                    <p role="status" className="border-b border-[rgb(var(--border-primary))] bg-[rgb(var(--state-warning-bg)/0.5)] px-4 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">
                      {t('generateInvoices.lines.removedForYear', { count: removedNotice, year: invoice.academicYear })}
                    </p>
                  )}
                  {due.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 border-b border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary)/0.6)] px-4 py-3">
                      <span className="text-sm text-[rgb(var(--text-tertiary))]">{t('generateInvoices.suggest.dueOne', { period: periodLabel })}</span>
                      {due.map((row) => (
                        <button
                          key={row.key}
                          type="button"
                          onClick={() => add(row.key)}
                          aria-label={t('generateInvoices.suggest.add', { name: row.fee.name })}
                          className="inline-flex h-8 items-center gap-2 rounded-full border border-dashed border-[rgb(var(--state-success-fg)/0.5)] bg-[rgb(var(--state-success-bg)/0.5)] px-3 text-sm text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--state-success-bg))]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {row.fee.name}
                          <span className="font-mono text-xs text-[rgb(var(--text-tertiary))]">{format(Number(row.fee.amount) || 0)}</span>
                        </button>
                      ))}
                      {due.length > 1 && (
                        <button type="button" onClick={() => due.forEach((row) => add(row.key))} className={LINK_BUTTON}>
                          {t('generateInvoices.suggest.addAll', { count: due.length })}
                        </button>
                      )}
                    </div>
                  )}
                </>
              }
              after={
                <div className="space-y-3">
                  <FeePicker
                    groups={groups}
                    notApplicable={{
                      label: t('generateInvoices.picker.notForGroup', { grade: gradeLabel }),
                      names: catalog.filter((row) => !verdicts.get(row.key)!.applies).map((row) => row.fee.name),
                    }}
                    onAdd={add}
                    format={format}
                    disabled={historyLoading || feesQuery.isLoading}
                    disabledMessage={t('generateInvoices.one.checkingHistory')}
                  />
                  {historyFailed && (
                    <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
                      {t('generateInvoices.one.historyFailed')}{' '}
                      <button type="button" className="underline" onClick={() => { payablesQuery.refetch(); billableQuery.refetch() }}>
                        {t('actions.retry')}
                      </button>
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => setCustomLines((prev) => [...prev, { id: `line-${Date.now().toString(36)}-${prev.length}`, name: '', amount: '', feeType: 'miscellaneous' }])}
                    disabled={customLines.length >= 10}
                    className={LINK_BUTTON}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t('generateInvoices.charges.addOneOff')}
                  </button>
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
                </div>
              }
              fees={lineViews}
              onRemoveFee={remove}
              discount={{
                values: discounts,
                onChange: (key, value) => setDiscounts((prev) => ({ ...prev, [key]: value })),
                overDiscounted,
              }}
              customLines={customLines}
              onCustomLinesChange={setCustomLines}
              emptyText={period ? t('generateInvoices.lines.emptyOne') : t('generateInvoices.lines.choosePeriod')}
              format={format}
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
                <span className="font-mono text-xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{format(totals.total)}</span>
              </div>
              {totals.total > 0 && <p className="text-xs text-[rgb(var(--text-tertiary))]">{amountInWords(totals.total)}</p>}
              {!serverPreviews && <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('generateInvoices.one.fallbackNote')}</p>}
              {agreementBlocker && (
                <p className="rounded-lg bg-[rgb(var(--state-info-bg))] px-3 py-2 text-xs text-[rgb(var(--state-info-fg))]">{agreementBlocker.message}</p>
              )}
              {submitError && (
                <p role="alert" className="rounded-lg bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-xs text-[rgb(var(--state-danger-fg))]">{submitError}</p>
              )}
              <Button
                className={cn('mt-1.5 h-12 w-full text-base', blockedReason && 'opacity-60')}
                aria-disabled={!!blockedReason || generate.isPending}
                aria-describedby={blockedReason ? 'one-blocked-reason' : undefined}
                onClick={() => !generate.isPending && submit(true)}
              >
                {pendingIssue === true && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {pendingIssue === true
                  ? t('generateInvoices.one.working')
                  : period && totals.total > 0
                    ? t('generateInvoices.one.issuePeriod', { period: periodLabel, amount: format(totals.total) })
                    : t('generateInvoices.one.issueShort')}
              </Button>
              <Button
                variant="outline"
                className={cn('w-full', blockedReason && 'opacity-60')}
                aria-disabled={!!blockedReason || generate.isPending}
                onClick={() => !generate.isPending && submit(false)}
              >
                {pendingIssue === false && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {period ? t('generateInvoices.one.draftPeriod', { period: periodLabel }) : t('generateInvoices.one.draft')}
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
            onOverride={() => submit(lastIssue, true)}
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
