/**
 * Generate invoices — Batch. Who, the fees every invoice draws from, and the
 * server's check on the left; due date, totals and the action on the right.
 * A batch always creates drafts; the result screen issues them.
 *
 * The check is the server's own resolution per student (grade, enrollment
 * type, agreements, sibling discounts, VAT, duplicates), one request per
 * grade. A grade without per-student lines (an older backend, or one over the
 * server's limit) falls back to the page's estimate, on its own.
 *
 * Whole grades need no student list when the server counts them; the full
 * roster loads only to pick students by hand, or from a backend that can't
 * count.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { AlertTriangle, FileStack, Loader2 } from 'lucide-react'
import { Button, Modal, ModalFooter, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import {
  useAcademicYears,
  useAsyncBulkJob,
  useBulkGenerateInvoices,
  useBulkPreviewByGrade,
  useEnrolledStudents,
  useFeeStructures,
  useGradeCounts,
  type BulkGenerateInvoiceDto,
  type BulkGenerateResult,
  type GradePreviewRequest,
  type StudentSearchResult,
} from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { formatDate } from '../../../utils/format-date'
import { AsyncJobProgress } from '../AsyncJobProgress'
import { BatchCheck } from './BatchCheck'
import { BatchResult, type BatchOutcome } from './BatchResult'
import { BatchWho, type WhoMode } from './BatchWho'
import { FeeChecklist, type ChecklistBadge, type ChecklistRow } from './FeeChecklist'
import { InvoiceSettingsFields } from './InvoiceSettingsFields'
import { PeriodControl } from './PeriodControl'
import { collapseFees, type CatalogFee } from './catalog'
import { feeApplies, isBillableFee, resolveCustomLineItems } from './compute'
import { rowMeta, sortForList, typeLabel } from './fee-views'
import {
  buildBatchDto,
  combineGrades,
  serverGradeCheck,
  summarizeBatchCheck,
  type BatchTarget,
  type GradeCheck,
} from './generate-dto'
import { gradeLabelOf, usableAcademicYears } from './labels'
import { bucketByGrade, compareGrades, UNKNOWN_GRADE } from './selection'
import { CARD, CARD_HEAD, CARD_TITLE } from './styles'
import { TERM_OPTIONS, defaultAcademicYear, defaultSettings, emptySelection, type CustomLine, type InvoiceSettings, type SelectionState } from './types'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { localDateOf } from '../../../utils/school-date'
import { useDebouncedValue } from './use-debounced'
import { keepsIdempotencyKey } from '../../../lib/api-validation-errors'
import { financeErrorMessage } from '../../../lib/finance-error-messages'

/** Above this many students the server runs the batch in the background. */
const RUNS_IN_BACKGROUND_ABOVE = 25
/** Above this many students the operator confirms before generating. */
export const BATCH_CONFIRM_THRESHOLD = 100
const CHECK_DEBOUNCE_MS = 400
const TERM_KEYS = ['termFirst', 'termSecond', 'termThird', 'termFourth'] as const

interface WhoGroup {
  grade: string
  /** The page's list of the grade's chosen students; empty when the server counts them instead. */
  students: StudentSearchResult[]
  count: number
}

/** Stand-ins for a grade the page only has a count for, so its estimate can be priced. */
const unnamedStudents = (grade: string, count: number): StudentSearchResult[] =>
  Array.from({ length: count }, (_, i) => ({
    studentId: `${grade}#${i}`,
    firstName: '',
    lastName: '',
    fullName: '',
    currentGradeLevel: grade,
    status: 'active',
  }))

const isRecurring = (row: CatalogFee) => row.fee.frequency === 'monthly' || row.fee.frequency === 'quarterly'

export function Batch({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)

  const [whoMode, setWhoMode] = useState<WhoMode>('grades')
  const [selectedGrades, setSelectedGrades] = useState<Set<string>>(new Set())
  const [selection, setSelection] = useState<SelectionState>(emptySelection)
  const [preselect, setPreselect] = useState<ReadonlySet<string> | null>(null)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [customLines, setCustomLines] = useState<CustomLine[]>([])
  const schoolToday = useSchoolToday()
  const [invoice, setInvoice] = useState<InvoiceSettings>(() => defaultSettings(localDateOf(schoolToday)))
  const [removedNotice, setRemovedNotice] = useState<number>(0)
  const [showErrors, setShowErrors] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [outcome, setOutcome] = useState<BatchOutcome | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  // `fromServer`: whether the total checked at dispatch was the server's pricing.
  // Only then may the result call it "Total billed"; an estimate is not a bill.
  const [submitted, setSubmitted] = useState<{ invoices: number; total: number; fromServer: boolean } | null>(null)
  const [inFlight, setInFlight] = useState(false)

  const countsQuery = useGradeCounts(schoolId)
  const serverCounts = countsQuery.data
  const countsKnown = Array.isArray(serverCounts)
  const rosterNeeded = !countsQuery.isLoading && (!countsKnown || whoMode === 'students')
  const rosterQuery = useEnrolledStudents(schoolId, { enabled: rosterNeeded })
  const feesQuery = useFeeStructures(schoolId)
  const yearsQuery = useAcademicYears(schoolId)
  const generate = useBulkGenerateInvoices(schoolId)

  const students = useMemo(() => rosterQuery.data ?? [], [rosterQuery.data])
  const fees = useMemo(() => (Array.isArray(feesQuery.data) ? feesQuery.data : []), [feesQuery.data])
  const academicYears = useMemo(() => usableAcademicYears(yearsQuery.data), [yearsQuery.data])
  const buckets = useMemo(() => bucketByGrade(students), [students])
  const gradeTiles = useMemo(
    () =>
      countsKnown
        ? serverCounts
            .filter((c) => c.count > 0)
            .map((c) => ({ grade: c.gradeLevel, count: c.count }))
            .sort((a, b) => compareGrades(a.grade, b.grade))
        : buckets.map((b) => ({ grade: b.grade, count: b.students.length })),
    [countsKnown, serverCounts, buckets],
  )

  if (!invoice.academicYear && academicYears.length > 0) {
    setInvoice((s) => ({ ...s, academicYear: defaultAcademicYear(academicYears) }))
  }
  // Picking starts from the whole grades already chosen, once their students are here.
  if (preselect && rosterQuery.data) {
    setSelection({ selectedIds: new Set(buckets.filter((b) => preselect.has(b.grade)).flatMap((b) => b.students.map((s) => s.studentId))) })
    setPreselect(null)
  }

  const catalog = useMemo(() => {
    const year = { id: academicYears.find((y) => y.name === invoice.academicYear)?.yearId, name: invoice.academicYear }
    return collapseFees(fees.filter((fee) => isBillableFee(fee, year)), invoice.dueDate)
  }, [fees, academicYears, invoice.academicYear, invoice.dueDate])
  const byKey = useMemo(() => new Map(catalog.map((row) => [row.key, row])), [catalog])

  // ── Who ────────────────────────────────────────────────────────────────
  const groups = useMemo<WhoGroup[]>(
    () =>
      whoMode === 'grades'
        ? gradeTiles
            .filter((g) => g.grade !== UNKNOWN_GRADE && selectedGrades.has(g.grade))
            .map((g) => ({ grade: g.grade, students: buckets.find((b) => b.grade === g.grade)?.students ?? [], count: g.count }))
        : buckets
            .map((b) => ({ grade: b.grade, students: b.students.filter((s) => selection.selectedIds.has(s.studentId)) }))
            .filter((b) => b.students.length > 0)
            .map((b) => ({ ...b, count: b.students.length })),
    [whoMode, gradeTiles, buckets, selectedGrades, selection],
  )
  const chosenCount = groups.reduce((n, g) => n + g.count, 0)
  const changeWhoMode = (mode: WhoMode) => {
    if (mode === 'students' && whoMode === 'grades' && selection.selectedIds.size === 0 && selectedGrades.size > 0) {
      setPreselect(new Set(selectedGrades))
    }
    setWhoMode(mode)
  }

  // ── Fees ───────────────────────────────────────────────────────────────
  const selectedRows = useMemo(
    () => selectedKeys.map((k) => byKey.get(k)).filter((r): r is CatalogFee => !!r),
    [selectedKeys, byKey],
  )
  const feeIds = useMemo(() => selectedRows.map((r) => r.fee.id), [selectedRows])
  const selectedMap = useMemo(() => Object.fromEntries(feeIds.map((id) => [id, true as const])), [feeIds])
  /** Chosen students this fee applies to, by grade. */
  const reach = (row: CatalogFee) =>
    groups.reduce((n, g) => n + (feeApplies(row.fee, { currentGradeLevel: g.grade }) ? g.count : 0), 0)
  const toggle = (key: string, on: boolean) =>
    setSelectedKeys((prev) => (on ? (prev.includes(key) ? prev : [...prev, key]) : prev.filter((k) => k !== key)))
  const changeYear = (yearName: string) => {
    const nextYear = { id: academicYears.find((y) => y.name === yearName)?.yearId, name: yearName }
    const nextKeys = new Set(collapseFees(fees.filter((f) => isBillableFee(f, nextYear)), invoice.dueDate).map((r) => r.key))
    const kept = selectedKeys.filter((k) => nextKeys.has(k))
    setRemovedNotice(selectedKeys.length - kept.length)
    setSelectedKeys(kept)
    setInvoice((s) => ({ ...s, academicYear: yearName }))
  }

  // ── The server's check, one request per grade with that grade's fees ────
  const period = invoice.billingPeriod.trim()
  const oneOffFallback = t('generateInvoices.charges.oneOffFallback')
  const previewInputs = useMemo(
    () => ({
      requests: groups.map<GradePreviewRequest>((g) => {
        const forGrade =
          g.grade === UNKNOWN_GRADE
            ? feeIds
            : selectedRows.filter((r) => feeApplies(r.fee, { currentGradeLevel: g.grade })).map((r) => r.fee.id)
        const ids = forGrade.length > 0 ? forGrade : feeIds
        return whoMode === 'grades'
          ? { grade: g.grade, feeStructureIds: ids }
          : { grade: g.grade, studentIds: g.students.map((s) => s.studentId), feeStructureIds: ids }
      }),
      period,
      academicYear: invoice.academicYear,
      customLineItems: resolveCustomLineItems(customLines, oneOffFallback),
    }),
    [groups, whoMode, feeIds, selectedRows, period, invoice.academicYear, customLines, oneOffFallback],
  )
  // Compared by value: a refetch that returns the same roster or fees must
  // not restart the check.
  const inputsKey = JSON.stringify(previewInputs)
  const debouncedKey = useDebouncedValue(inputsKey, CHECK_DEBOUNCE_MS)
  const debounced = useMemo(() => JSON.parse(debouncedKey) as typeof previewInputs, [debouncedKey])
  const settled = debouncedKey === inputsKey
  const waiting = groups.length === 0 || feeIds.length === 0 || !period || !invoice.academicYear
  const previewQuery = useBulkPreviewByGrade(
    schoolId,
    debounced.requests,
    {
      billingPeriod: debounced.period,
      academicYear: debounced.academicYear,
      customLineItems: debounced.customLineItems,
      detail: 'lines',
    },
    { enabled: !waiting && settled },
  )
  const previews = useMemo(() => new Map((previewQuery.data ?? []).map((p) => [p.grade, p.preview])), [previewQuery.data])
  const gradeChecks = useMemo(
    () =>
      groups.map((g): { check: GradeCheck; server: boolean } => {
        const preview = previews.get(g.grade)
        const fromServer = serverGradeCheck({ grade: g.grade, students: g.students, rosterCount: g.count, preview })
        if (fromServer) return { check: fromServer, server: true }
        // Priced by the page. A grade it only has a count for is priced on
        // stand-ins, whom it can't name: duplicates come off by count.
        const named = g.students.length === g.count
        const estimate = summarizeBatchCheck(
          [{ grade: g.grade, students: named ? g.students : unnamedStudents(g.grade, g.count), preview: named || !preview ? preview : { ...preview, duplicates: undefined } }],
          selectedRows.map((r) => r.fee),
          selectedMap,
          customLines,
        ).grades[0]
        return { check: named ? estimate : { ...estimate, students: [] }, server: false }
      }),
    [groups, previews, selectedRows, selectedMap, customLines],
  )
  const check = useMemo(() => combineGrades(gradeChecks.map((g) => g.check)), [gradeChecks])
  const fromServer = gradeChecks.length > 0 && gradeChecks.every((g) => g.server)
  const estimatedGrades = gradeChecks.filter((g) => !g.server).map((g) => gradeLabelOf(g.check.grade, t))
  const checking = !waiting && (!settled || previewQuery.isFetching)
  const tuitionMissing = waiting
    ? []
    : groups
        .filter((g) => g.grade !== UNKNOWN_GRADE)
        .filter((g) => !selectedRows.some((r) => r.fee.feeType === 'tuition' && feeApplies(r.fee, { currentGradeLevel: g.grade })))
        .map((g) => gradeLabelOf(g.grade, t))

  // ── The list: every fee these students can be billed, ticked when on ────
  const reachOf = (row: CatalogFee): number => {
    if (!fromServer) return reach(row)
    return check.grades.reduce(
      (n, g) => n + g.students.filter((s) => !s.excluded && s.lines.some((l) => l.feeStructureId === row.fee.id)).length,
      0,
    )
  }
  const periodLabel = (() => {
    const i = (TERM_OPTIONS as readonly string[]).indexOf(period)
    return i >= 0 ? t(`generateInvoices.settings.${TERM_KEYS[i]}`) : period
  })()
  const reachable = chosenCount > 0 ? catalog.filter((row) => reach(row) > 0) : catalog
  const listed = sortForList(chosenCount > 0 ? catalog.filter((row) => reach(row) > 0 || selectedKeys.includes(row.key)) : catalog)
  const isDue = (row: CatalogFee) => !!period && isRecurring(row) && !row.fee.autoApplyOnEnrollment && (chosenCount === 0 || reach(row) > 0)
  const due = listed.filter((row) => isDue(row) && !selectedKeys.includes(row.key))
  const everyone = fromServer ? check.invoices : chosenCount
  const rows: ChecklistRow[] = listed.map((row) => {
    const checked = selectedKeys.includes(row.key)
    const reached = reach(row)
    const badges: ChecklistBadge[] = []
    if (isDue(row)) badges.push({ text: t('generateInvoices.checklist.due', { period: periodLabel }), tone: 'due' })
    if (row.fee.autoApplyOnEnrollment) badges.push({ text: t('generateInvoices.picker.atEnrollment'), tone: 'muted' })
    if (!checked && chosenCount > 0 && reached < chosenCount) {
      badges.push({ text: t('generateInvoices.lines.reach', { count: reached, total: chosenCount }), tone: 'muted' })
    }
    const billed = checked ? reachOf(row) : 0
    return {
      key: row.key,
      name: row.fee.name,
      group: typeLabel(row.fee, t),
      meta: rowMeta(row.fee, t),
      amount: Number(row.fee.amount) || 0,
      checked,
      badges,
      coverage: checked && chosenCount > 0 && billed < everyone ? t('generateInvoices.lines.reach', { count: billed, total: everyone }) : undefined,
      copiesNote: checked && row.copyIds.length > 1 ? t('generateInvoices.lines.copies', { count: row.copyIds.length - 1 }) : undefined,
      flag: checked && chosenCount > 0 && reached === 0 ? { text: t('generateInvoices.lines.reachesNobody') } : undefined,
    }
  })

  // ── Generate ───────────────────────────────────────────────────────────
  // One Idempotency-Key per distinct submission. The server keeps a key
  // "pending" when its run fails, so any answer from the server ends the key;
  // only a request that never got an answer (or one the server says is still
  // running) keeps it for the retry.
  const idempotency = useRef<{ signature: string; key: string } | null>(null)
  const keyFor = (dto: BulkGenerateInvoiceDto) => {
    const signature = JSON.stringify(dto)
    if (idempotency.current?.signature !== signature) {
      idempotency.current = { signature, key: crypto.randomUUID() }
    }
    return idempotency.current.key
  }

  const target = (): BatchTarget =>
    whoMode === 'grades'
      ? { kind: 'grades', gradeLevels: groups.map((g) => g.grade) }
      : { kind: 'students', studentIds: groups.flatMap((g) => g.students.map((s) => s.studentId)) }

  const toOutcome = (result: Extract<BulkGenerateResult, { mode: 'sync' }>): BatchOutcome => {
    const failures = (result.errors ?? []).map((e) =>
      typeof e === 'string' ? { studentId: '', reason: e } : { studentId: e.studentId, reason: e.reason },
    )
    return {
      created: result.generated,
      skipped: result.skipped,
      failed: failures.length,
      failures,
      invoiceIds: result.invoiceIds,
      skippedStudents: result.skippedStudents,
    }
  }

  /** A retry's result joins the first run's: its drafts can still be issued together. */
  const merge = (first: BatchOutcome | null, retry: BatchOutcome): BatchOutcome =>
    first
      ? {
          created: first.created + retry.created,
          skipped: first.skipped + retry.skipped,
          failed: retry.failed,
          failures: retry.failures,
          invoiceIds: first.invoiceIds || retry.invoiceIds ? [...(first.invoiceIds ?? []), ...(retry.invoiceIds ?? [])] : undefined,
          skippedStudents: [...(first.skippedStudents ?? []), ...(retry.skippedStudents ?? [])],
        }
      : retry

  const retryBase = useRef<BatchOutcome | null>(null)

  const dispatch = (onlyStudentIds?: string[]) => {
    const dto = buildBatchDto({
      target: onlyStudentIds ? { kind: 'students', studentIds: onlyStudentIds } : target(),
      feeStructureIds: feeIds,
      customLines,
      settings: invoice,
      fallbackName: t('generateInvoices.charges.oneOffFallback'),
    })
    retryBase.current = onlyStudentIds ? outcome : null
    if (!onlyStudentIds) setSubmitted({ invoices: check.invoices, total: check.total, fromServer: fromServer && !checking })
    setInFlight(false)
    generate.mutate(
      { data: dto, options: { idempotencyKey: keyFor(dto) } },
      {
        onSuccess: (result) => {
          idempotency.current = null
          if (result.mode === 'async') {
            setJobId(result.jobId)
            return
          }
          setOutcome(merge(retryBase.current, toOutcome(result)))
        },
        onError: (err: unknown) => {
          const response = (err as { response?: { data?: { code?: string; message?: string } } })?.response
          if (response?.data?.code === 'IDEMPOTENCY_REQUEST_IN_FLIGHT') {
            setInFlight(true)
            return
          }
          if (!keepsIdempotencyKey(err)) idempotency.current = null
          toast.error(financeErrorMessage(err, t) ?? response?.data?.message ?? t('generateInvoices.batch.failed'))
        },
      },
    )
  }

  const blockedReason =
    chosenCount === 0
      ? t('generateInvoices.batch.nobody')
      : feeIds.length === 0
        ? t('generateInvoices.charges.needFee')
        : !period
          ? t('generateInvoices.settings.billingPeriodRequired')
          : !invoice.dueDate
            ? t('generateInvoices.settings.dueRequired')
            : checking
              ? t('generateInvoices.batch.checking')
              : null

  const submit = () => {
    if (blockedReason || generate.isPending) {
      setShowErrors(true)
      return
    }
    if (Math.max(chosenCount, check.students) > BATCH_CONFIRM_THRESHOLD) {
      setConfirmOpen(true)
      return
    }
    dispatch()
  }

  // ── Background run ─────────────────────────────────────────────────────
  const jobQuery = useAsyncBulkJob(schoolId, 'invoices', jobId)
  const job = jobId ? jobQuery.data : undefined
  useEffect(() => {
    if (job?.status === 'succeeded') {
      setOutcome(
        merge(retryBase.current, {
          created: job.succeeded,
          skipped: job.skipped,
          failed: job.failed,
          failures: (job.failures ?? []).map((f) => ({ studentId: f.recordId, reason: f.reason })),
          invoiceIds: job.invoiceIds,
          skippedStudents: job.skippedStudents,
        }),
      )
      setJobId(null)
    }
  }, [job])

  const startAnother = () => {
    setOutcome(null)
    setJobId(null)
    setSubmitted(null)
    idempotency.current = null
    retryBase.current = null
    setSelectedGrades(new Set())
    setSelection(emptySelection())
    setSelectedKeys([])
    setCustomLines([])
    setRemovedNotice(0)
    setShowErrors(false)
  }

  const nameOf = (studentId: string) =>
    students.find((s) => s.studentId === studentId)?.fullName
    ?? (check.grades.flatMap((g) => g.students).find((s) => s.studentId === studentId)?.studentName || undefined)

  if (feesQuery.isLoading || yearsQuery.isLoading) {
    return (
      <p className="flex items-center gap-2 py-12 text-sm text-[rgb(var(--text-tertiary))]">
        <Loader2 className="h-4 w-4 animate-spin" />
        {t('generateInvoices.loading')}
      </p>
    )
  }

  if (outcome) {
    return (
      <BatchResult
        // A retry that adds drafts starts the issuing step afresh.
        key={outcome.invoiceIds?.length ?? 0}
        schoolId={schoolId}
        outcome={outcome}
        totalBilled={submitted?.fromServer && submitted.invoices === outcome.created ? submitted.total : undefined}
        period={periodLabel}
        academicYear={invoice.academicYear}
        dueLabel={formatDate(invoice.dueDate, settings)}
        nameOf={nameOf}
        onRetryFailed={(ids) => dispatch(ids)}
        retryPending={generate.isPending}
        onStartAnother={startAnother}
        format={format}
      />
    )
  }

  if (jobId) {
    const stopped = job?.status === 'failed'
    return (
      <section className={CARD}>
        <div className={CARD_HEAD}>
          {stopped ? <AlertTriangle className="h-4 w-4 text-[rgb(var(--state-danger-fg))]" /> : <FileStack className="h-4 w-4" />}
          <h2 className={CARD_TITLE}>{t(stopped ? 'generateInvoices.batch.stoppedTitle' : 'generateInvoices.batch.runningTitle')}</h2>
        </div>
        <div className="mx-auto max-w-2xl space-y-5 p-6">
          <p className="text-sm text-[rgb(var(--text-secondary))]">
            {stopped ? job?.error ?? t('generateInvoices.batch.stoppedBody') : t('generateInvoices.batch.runningBody')}
          </p>
          <AsyncJobProgress job={job} verbingNoun={t('generateInvoices.batch.progressVerb')} />
          <div className="flex justify-center">
            {stopped ? (
              <Button variant="outline" onClick={startAnother}>{t('generateInvoices.batch.startOver')}</Button>
            ) : (
              <Button variant="outline" onClick={() => navigate({ to: '/invoices', search: { status: 'draft' } })}>
                {t('generateInvoices.batch.runInBackground')}
              </Button>
            )}
          </div>
        </div>
      </section>
    )
  }

  const count = check.invoices
  const studentCount = Math.max(chosenCount, check.students)
  const background = studentCount > RUNS_IN_BACKGROUND_ABOVE
  const seconds = Math.max(1, Math.ceil(Math.max(count, studentCount) * 0.3))
  const whoLoading = countsQuery.isLoading || (rosterNeeded && rosterQuery.isLoading)
  const whoFailed = rosterNeeded && rosterQuery.isError
  const countLabel = [
    t('generateInvoices.checklist.count', { selected: selectedRows.length, total: reachable.length }),
    ...(customLines.length > 0 ? [t('generateInvoices.checklist.oneOffCount', { count: customLines.length })] : []),
  ].join(' · ')

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
      <div className="min-w-0 space-y-4">
        <BatchWho
          mode={whoMode}
          onModeChange={changeWhoMode}
          gradeTiles={gradeTiles}
          buckets={buckets}
          selectedGrades={selectedGrades}
          onSelectedGradesChange={setSelectedGrades}
          selection={selection}
          onSelectionChange={setSelection}
          chosenCount={chosenCount}
          chosenGradeCount={groups.length}
          rosterLoading={whoLoading}
          rosterFailed={whoFailed}
          onRetryRoster={() => rosterQuery.refetch()}
        />

        <FeeChecklist
          title={t('generateInvoices.lines.batchTitle')}
          countLabel={countLabel}
          headerRight={
            <PeriodControl
              billingPeriod={invoice.billingPeriod}
              onBillingPeriodChange={(billingPeriod) => setInvoice((s) => ({ ...s, billingPeriod }))}
              academicYear={invoice.academicYear}
              onAcademicYearChange={changeYear}
              academicYears={academicYears}
              showErrors={showErrors}
              perPeriodFees={selectedRows.some(isRecurring)}
            />
          }
          notice={
            <>
              {removedNotice > 0 && (
                <p role="status" className="border-b border-[rgb(var(--border-primary))] bg-[rgb(var(--state-warning-bg)/0.5)] px-4 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">
                  {t('generateInvoices.lines.removedForYear', { count: removedNotice, year: invoice.academicYear })}
                </p>
              )}
              {chosenCount === 0 && catalog.length > 0 && (
                <p className="border-b border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm text-[rgb(var(--text-tertiary))]">
                  {t('generateInvoices.picker.pickWhoFirst')}
                </p>
              )}
            </>
          }
          rows={rows}
          onToggle={toggle}
          bulkAction={
            due.length > 1 && chosenCount > 0
              ? { label: t('generateInvoices.checklist.tickAllDue', { count: due.length }), onClick: () => due.forEach((row) => toggle(row.key, true)) }
              : undefined
          }
          disabled={chosenCount === 0}
          customLines={customLines}
          onCustomLinesChange={setCustomLines}
          addOneOffLabel={t('generateInvoices.charges.addOneOffBatch')}
          notApplicable={{
            label: t('generateInvoices.picker.notForChosen'),
            names: chosenCount > 0 ? catalog.filter((row) => reach(row) === 0 && !selectedKeys.includes(row.key)).map((row) => row.fee.name) : [],
          }}
          emptyText={t('generateInvoices.checklist.noFees', { year: invoice.academicYear })}
          format={format}
        />

        <BatchCheck
          check={check}
          period={periodLabel}
          waiting={waiting}
          loading={checking}
          failed={previewQuery.isError}
          fromServer={fromServer}
          estimatedGrades={estimatedGrades}
          tuitionMissing={tuitionMissing}
          format={format}
        />
      </div>

      <aside aria-label={t('generateInvoices.batch.panelRegion')} className="min-w-0 xl:sticky xl:top-4">
        <section className={CARD}>
          <div className={CARD_HEAD}>
            <FileStack className="h-4 w-4" />
            <h2 className={CARD_TITLE}>{t('generateInvoices.batch.panelRegion')}</h2>
          </div>
          <div className="p-4">
            <InvoiceSettingsFields variant="batch" value={invoice} onChange={setInvoice} settings={settings} showErrors={showErrors} />
          </div>
          <div className="space-y-2 border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 pb-4 pt-3.5 text-sm">
            <div className="flex justify-between gap-3 text-[rgb(var(--text-secondary))]">
              <span>{t('generateInvoices.batch.invoices')}</span>
              <span className="font-mono tabular-nums">{count}</span>
            </div>
            <div className="flex items-baseline justify-between gap-3 border-t border-[rgb(var(--border-primary))] pt-2">
              <span className="font-semibold text-[rgb(var(--text-primary))]">{t('generateInvoices.batch.total')}</span>
              <span
                className={cn(
                  'font-mono text-xl font-bold tabular-nums text-[rgb(var(--text-primary))]',
                  checking && 'opacity-50',
                )}
                aria-busy={checking || undefined}
              >
                {format(check.total)}
              </span>
            </div>
            {checking && (
              <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('generateInvoices.batch.totalChecking')}</p>
            )}
            {!waiting && !checking && (
              <p className="text-xs text-[rgb(var(--text-tertiary))]">
                {fromServer ? t('generateInvoices.batch.totalFromServer') : t('generateInvoices.one.fallbackNote')}
              </p>
            )}
            {inFlight && (
              <p role="status" className="rounded-lg bg-[rgb(var(--state-info-bg))] px-3 py-2 text-xs text-[rgb(var(--state-info-fg))]">
                {t('generateInvoices.batch.inFlight')}
              </p>
            )}
            <Button
              className={cn('mt-1.5 h-12 w-full text-base', blockedReason && 'opacity-60')}
              aria-disabled={!!blockedReason || generate.isPending}
              aria-describedby={blockedReason ? 'batch-blocked-reason' : undefined}
              onClick={submit}
            >
              {generate.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <span className="min-w-0 truncate">
                {generate.isPending
                  ? t('generateInvoices.batch.generating')
                  : count > 0 && period
                    ? t('generateInvoices.batch.generatePeriod', { count, period: periodLabel })
                    : t('generateInvoices.batch.generateShort')}
              </span>
            </Button>
            {blockedReason ? (
              <p id="batch-blocked-reason" className="text-xs text-[rgb(var(--state-warning-fg))]">{blockedReason}</p>
            ) : (
              <p className="text-xs text-[rgb(var(--text-tertiary))]">
                {background ? t('generateInvoices.batch.asyncHelp', { seconds }) : t('generateInvoices.batch.syncHelp')}
              </p>
            )}
          </div>
        </section>
      </aside>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t('generateInvoices.batch.confirmTitle', { count })}
        description={t('generateInvoices.batch.confirmBody', { count, period: periodLabel })}
      >
        <ModalFooter>
          <Button variant="outline" onClick={() => setConfirmOpen(false)}>{t('actions.cancel')}</Button>
          <Button
            onClick={() => {
              setConfirmOpen(false)
              dispatch()
            }}
          >
            {t('generateInvoices.batch.confirmAction', { count })}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  )
}
