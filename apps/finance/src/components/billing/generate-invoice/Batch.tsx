/**
 * Generate invoices — Batch. Who, the fees every invoice draws from, and the
 * server's check on the left; due date, totals and the action on the right.
 * A batch always creates drafts; the result screen issues them.
 *
 * The check is the server's own resolution per student (grade, enrollment
 * type, agreements, sibling discounts, VAT, duplicates), one request per
 * grade. A backend without per-student lines falls back to the page's
 * projection.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { AlertTriangle, FileStack, Loader2, Plus } from 'lucide-react'
import { Button, Modal, ModalFooter, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import {
  useAcademicYears,
  useAsyncBulkJob,
  useBulkGenerateInvoices,
  useBulkPreviewByGrade,
  useEnrolledStudents,
  useFeeStructures,
  type BulkGenerateInvoiceDto,
  type BulkGenerateResult,
  type GradePreviewRequest,
} from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { formatDate } from '../../../utils/format-date'
import { AsyncJobProgress } from '../AsyncJobProgress'
import { BatchCheck } from './BatchCheck'
import { BatchResult, type BatchOutcome } from './BatchResult'
import { BatchWho, type WhoMode } from './BatchWho'
import { FeePicker } from './FeePicker'
import { InvoiceLines, type FeeLineView } from './InvoiceLines'
import { InvoiceSettingsFields } from './InvoiceSettingsFields'
import { PeriodControl } from './PeriodControl'
import { collapseFees, type CatalogFee } from './catalog'
import { coverageOf, feeApplies, isBillableFee, resolveCustomLineItems } from './compute'
import { lineMeta, pickerGroups } from './fee-views'
import { buildBatchDto, summarizeBatchCheck, summarizeServerCheck, type BatchTarget } from './generate-dto'
import { gradeLabelOf, usableAcademicYears } from './labels'
import { bucketByGrade, UNKNOWN_GRADE } from './selection'
import { CARD, CARD_HEAD, CARD_TITLE, LINK_BUTTON } from './styles'
import { TERM_OPTIONS, defaultAcademicYear, defaultSettings, emptySelection, type CustomLine, type InvoiceSettings, type SelectionState } from './types'
import { useDebouncedValue } from './use-debounced'

/** Above this many students the server runs the batch in the background. */
const RUNS_IN_BACKGROUND_ABOVE = 25
/** Above this many students the operator confirms before generating. */
export const BATCH_CONFIRM_THRESHOLD = 100
const CHECK_DEBOUNCE_MS = 400
const TERM_KEYS = ['termFirst', 'termSecond', 'termThird', 'termFourth'] as const

export function Batch({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)

  const rosterQuery = useEnrolledStudents(schoolId)
  const feesQuery = useFeeStructures(schoolId)
  const yearsQuery = useAcademicYears(schoolId)
  const generate = useBulkGenerateInvoices(schoolId)

  const students = useMemo(() => rosterQuery.data ?? [], [rosterQuery.data])
  const fees = useMemo(() => (Array.isArray(feesQuery.data) ? feesQuery.data : []), [feesQuery.data])
  const academicYears = useMemo(() => usableAcademicYears(yearsQuery.data), [yearsQuery.data])
  const buckets = useMemo(() => bucketByGrade(students), [students])

  const [whoMode, setWhoMode] = useState<WhoMode>('grades')
  const [selectedGrades, setSelectedGrades] = useState<Set<string>>(new Set())
  const [selection, setSelection] = useState<SelectionState>(emptySelection)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [customLines, setCustomLines] = useState<CustomLine[]>([])
  const [invoice, setInvoice] = useState<InvoiceSettings>(() => defaultSettings())
  const [showErrors, setShowErrors] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [outcome, setOutcome] = useState<BatchOutcome | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<{ invoices: number; total: number } | null>(null)
  const [inFlight, setInFlight] = useState(false)

  if (!invoice.academicYear && academicYears.length > 0) {
    setInvoice((s) => ({ ...s, academicYear: defaultAcademicYear(academicYears) }))
  }

  const catalog = useMemo(() => {
    const year = { id: academicYears.find((y) => y.name === invoice.academicYear)?.yearId, name: invoice.academicYear }
    return collapseFees(fees.filter((fee) => isBillableFee(fee, year)), invoice.dueDate)
  }, [fees, academicYears, invoice.academicYear, invoice.dueDate])
  const byKey = useMemo(() => new Map(catalog.map((row) => [row.key, row])), [catalog])

  // ── Who ────────────────────────────────────────────────────────────────
  const groups = useMemo(
    () =>
      whoMode === 'grades'
        ? buckets.filter((b) => b.grade !== UNKNOWN_GRADE && selectedGrades.has(b.grade))
        : buckets
            .map((b) => ({ grade: b.grade, students: b.students.filter((s) => selection.selectedIds.has(s.studentId)) }))
            .filter((b) => b.students.length > 0),
    [whoMode, buckets, selectedGrades, selection],
  )
  const chosen = useMemo(() => groups.flatMap((g) => g.students), [groups])
  const changeWhoMode = (mode: WhoMode) => {
    // Picking starts from the whole grades already chosen, so leaving one
    // student out is a single untick.
    if (mode === 'students' && whoMode === 'grades' && selection.selectedIds.size === 0) {
      setSelection({ selectedIds: new Set(groups.flatMap((g) => g.students.map((s) => s.studentId))) })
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
  const coverage = (row: CatalogFee) => coverageOf(row.fee, chosen)
  const add = (key: string) => setSelectedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]))
  const changeYear = (yearName: string) => {
    const nextYear = { id: academicYears.find((y) => y.name === yearName)?.yearId, name: yearName }
    const nextKeys = new Set(collapseFees(fees.filter((f) => isBillableFee(f, nextYear)), invoice.dueDate).map((r) => r.key))
    setSelectedKeys((prev) => prev.filter((k) => nextKeys.has(k)))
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
  const checkGroups = useMemo(() => groups.map((g) => ({ ...g, preview: previews.get(g.grade) })), [groups, previews])
  const serverCheck = useMemo(() => summarizeServerCheck(checkGroups), [checkGroups])
  const check = useMemo(
    () => serverCheck ?? summarizeBatchCheck(checkGroups, selectedRows.map((r) => r.fee), selectedMap, customLines),
    [serverCheck, checkGroups, selectedRows, selectedMap, customLines],
  )
  const checking = !waiting && (!settled || previewQuery.isFetching)
  const tuitionMissing = waiting
    ? []
    : groups
        .filter((g) => g.grade !== UNKNOWN_GRADE)
        .filter((g) => !selectedRows.some((r) => r.fee.feeType === 'tuition' && feeApplies(r.fee, { currentGradeLevel: g.grade })))
        .map((g) => gradeLabelOf(g.grade, t))

  // ── Lines, picker, suggestions ─────────────────────────────────────────
  const reachOf = (row: CatalogFee): number => {
    if (!serverCheck) return coverage(row)
    return serverCheck.grades.reduce(
      (n, g) => n + g.students.filter((s) => !s.excluded && s.lines.some((l) => l.feeStructureId === row.fee.id)).length,
      0,
    )
  }
  const lineViews: FeeLineView[] = selectedRows.map((row) => {
    const reach = reachOf(row)
    const everyone = serverCheck ? serverCheck.invoices : chosen.length
    return {
      key: row.key,
      name: row.fee.name,
      meta: lineMeta(row.fee, t),
      amount: Number(row.fee.amount) || 0,
      coverage: chosen.length > 0 && reach < everyone ? t('generateInvoices.lines.reach', { count: reach, total: everyone }) : undefined,
      copiesNote: row.copyIds.length > 1 ? t('generateInvoices.lines.copies', { count: row.copyIds.length - 1 }) : undefined,
      flag: chosen.length > 0 && coverage(row) === 0 ? { text: t('generateInvoices.lines.reachesNobody') } : undefined,
    }
  })
  const reachable = chosen.length > 0 ? catalog.filter((row) => coverage(row) > 0) : []
  const groupsForPicker = pickerGroups(
    reachable.map((row) => ({
      row,
      disabledReason: selectedKeys.includes(row.key) ? t('generateInvoices.picker.onInvoice') : undefined,
      meta: row.fee.autoApplyOnEnrollment ? t('generateInvoices.picker.atEnrollment') : undefined,
    })),
    t,
  )
  const due = period
    ? reachable.filter(
        (row) =>
          (row.fee.frequency === 'monthly' || row.fee.frequency === 'quarterly')
          && !row.fee.autoApplyOnEnrollment
          && !selectedKeys.includes(row.key),
      )
    : []
  const periodLabel = (() => {
    const i = (TERM_OPTIONS as readonly string[]).indexOf(period)
    return i >= 0 ? t(`generateInvoices.settings.${TERM_KEYS[i]}`) : period
  })()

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
      : { kind: 'students', studentIds: chosen.map((s) => s.studentId) }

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
    if (!onlyStudentIds) setSubmitted({ invoices: check.invoices, total: check.total })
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
          if (response) idempotency.current = null
          toast.error(response?.data?.message ?? t('generateInvoices.batch.failed'))
        },
      },
    )
  }

  const blockedReason =
    chosen.length === 0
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
    if (chosen.length > BATCH_CONFIRM_THRESHOLD) {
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
    setShowErrors(false)
  }

  const nameOf = (studentId: string) => students.find((s) => s.studentId === studentId)?.fullName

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
        totalBilled={submitted && submitted.invoices === outcome.created ? submitted.total : undefined}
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
  const background = chosen.length > RUNS_IN_BACKGROUND_ABOVE
  const seconds = Math.max(1, Math.ceil(Math.max(count, chosen.length) * 0.3))

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
      <div className="min-w-0 space-y-4">
        <BatchWho
          mode={whoMode}
          onModeChange={changeWhoMode}
          buckets={buckets}
          selectedGrades={selectedGrades}
          onSelectedGradesChange={setSelectedGrades}
          selection={selection}
          onSelectionChange={setSelection}
          chosenCount={chosen.length}
          chosenGradeCount={groups.length}
          rosterLoading={rosterQuery.isLoading}
          rosterFailed={rosterQuery.isError}
          onRetryRoster={() => rosterQuery.refetch()}
        />

        <InvoiceLines
          title={t('generateInvoices.lines.batchTitle')}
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
            due.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 border-b border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary)/0.6)] px-4 py-3">
                <span className="text-sm text-[rgb(var(--text-tertiary))]">{t('generateInvoices.suggest.dueBatch', { period: periodLabel })}</span>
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
            ) : undefined
          }
          after={
            <div className="space-y-3">
              <FeePicker
                groups={groupsForPicker}
                notApplicable={{
                  label: t('generateInvoices.picker.notForChosen'),
                  names: chosen.length > 0 ? catalog.filter((row) => coverage(row) === 0).map((row) => row.fee.name) : [],
                }}
                onAdd={add}
                format={format}
                disabled={chosen.length === 0}
                disabledMessage={t('generateInvoices.picker.pickWhoFirst')}
              />
              <button
                type="button"
                onClick={() => setCustomLines((prev) => [...prev, { id: `line-${Date.now().toString(36)}-${prev.length}`, name: '', amount: '', feeType: 'miscellaneous' }])}
                disabled={customLines.length >= 10}
                className={LINK_BUTTON}
              >
                <Plus className="h-3.5 w-3.5" />
                {t('generateInvoices.charges.addOneOffBatch')}
              </button>
            </div>
          }
          fees={lineViews}
          onRemoveFee={(key) => setSelectedKeys((prev) => prev.filter((k) => k !== key))}
          customLines={customLines}
          onCustomLinesChange={setCustomLines}
          emptyText={chosen.length === 0 ? t('generateInvoices.picker.pickWhoFirst') : t('generateInvoices.lines.emptyBatch')}
          format={format}
        />

        <BatchCheck
          check={check}
          period={periodLabel}
          waiting={waiting}
          loading={checking}
          failed={previewQuery.isError}
          fromServer={!!serverCheck}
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
              <span className="font-mono text-xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{format(check.total)}</span>
            </div>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">
              {serverCheck ? t('generateInvoices.batch.totalFromServer') : t('generateInvoices.one.fallbackNote')}
            </p>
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
              {generate.isPending
                ? t('generateInvoices.batch.generating')
                : count > 0 && period
                  ? t('generateInvoices.batch.generatePeriod', { count, period: periodLabel })
                  : t('generateInvoices.batch.generateShort')}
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
