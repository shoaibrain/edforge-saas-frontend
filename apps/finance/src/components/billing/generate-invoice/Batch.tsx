/**
 * Generate invoices — Batch. Who, what to charge and the server's check on
 * the left; the batch's settings, totals and the action on the right. A
 * batch always creates drafts; the result screen issues them.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { AlertTriangle, FileStack, Loader2 } from 'lucide-react'
import { Button, Modal, ModalFooter } from '@edforge/ui'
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
import type { FeeStructure } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { formatDate } from '../../../utils/format-date'
import { AsyncJobProgress } from '../AsyncJobProgress'
import { BatchCheck } from './BatchCheck'
import { BatchResult, type BatchOutcome } from './BatchResult'
import { BatchWho, type WhoMode } from './BatchWho'
import { ChargesTable } from './ChargesTable'
import { InvoiceSettingsFields } from './InvoiceSettingsFields'
import { coverageOf, isBillableFee } from './compute'
import { buildBatchDto, summarizeBatchCheck, type BatchTarget } from './generate-dto'
import { usableAcademicYears } from './labels'
import { bucketByGrade, UNKNOWN_GRADE } from './selection'
import { CARD, CARD_HEAD, CARD_TITLE } from './styles'
import {
  defaultAcademicYear,
  defaultSettings,
  emptySelection,
  type CustomLine,
  type InvoiceSettings,
  type SelectedFeesMap,
  type SelectionState,
} from './types'

/** Above this many students the server runs the batch in the background. */
const RUNS_IN_BACKGROUND_ABOVE = 25
/** Above this many students the operator confirms before generating. */
export const BATCH_CONFIRM_THRESHOLD = 100
const CHECK_DEBOUNCE_MS = 400

function useDebouncedValue<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return debounced
}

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
  const [selected, setSelected] = useState<SelectedFeesMap>({})
  const [customLines, setCustomLines] = useState<CustomLine[]>([])
  const [invoice, setInvoice] = useState<InvoiceSettings>(() => defaultSettings())
  const [showErrors, setShowErrors] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [outcome, setOutcome] = useState<BatchOutcome | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<{ invoices: number; total: number } | null>(null)

  if (!invoice.academicYear && academicYears.length > 0) {
    setInvoice((s) => ({ ...s, academicYear: defaultAcademicYear(academicYears) }))
  }

  const yearFees = useMemo(() => {
    const year = { id: academicYears.find((y) => y.name === invoice.academicYear)?.yearId, name: invoice.academicYear }
    return fees.filter((fee) => isBillableFee(fee, year))
  }, [fees, academicYears, invoice.academicYear])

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
  const feeIds = useMemo(
    () => yearFees.filter((fee) => selected[fee.id]).map((fee) => fee.id),
    [yearFees, selected],
  )
  const period = invoice.billingPeriod.trim()

  const previewInputs = useMemo(
    () => ({
      requests: groups.map<GradePreviewRequest>((g) =>
        whoMode === 'grades' ? { grade: g.grade } : { grade: g.grade, studentIds: g.students.map((s) => s.studentId) },
      ),
      feeIds,
      period,
    }),
    [groups, whoMode, feeIds, period],
  )
  const debounced = useDebouncedValue(previewInputs, CHECK_DEBOUNCE_MS)
  const waiting = previewInputs.requests.length === 0 || previewInputs.feeIds.length === 0 || !previewInputs.period
  const previewQuery = useBulkPreviewByGrade(
    schoolId,
    debounced.requests,
    { feeStructureIds: debounced.feeIds, billingPeriod: debounced.period },
    { enabled: !waiting && debounced === previewInputs },
  )
  const previews = useMemo(
    () => new Map((previewQuery.data ?? []).map((p) => [p.grade, p.preview])),
    [previewQuery.data],
  )
  const check = useMemo(
    () =>
      summarizeBatchCheck(
        groups.map((g) => ({ ...g, preview: previews.get(g.grade) })),
        yearFees,
        selected,
        customLines,
        invoice.skipZeroTotal,
      ),
    [groups, previews, yearFees, selected, customLines, invoice.skipZeroTotal],
  )
  const checking = !waiting && (debounced !== previewInputs || previewQuery.isFetching)

  // ── Who ────────────────────────────────────────────────────────────────
  const changeWhoMode = (mode: WhoMode) => {
    // Picking starts from the whole grades already chosen, so leaving one
    // student out is a single untick.
    if (mode === 'students' && whoMode === 'grades' && selection.selectedIds.size === 0) {
      setSelection({ selectedIds: new Set(groups.flatMap((g) => g.students.map((s) => s.studentId))) })
    }
    setWhoMode(mode)
  }

  // ── Charges ────────────────────────────────────────────────────────────
  const coverage = (fee: FeeStructure) => coverageOf(fee, chosen)
  const applies = (fee: FeeStructure) => chosen.length === 0 || coverage(fee) > 0
  const toggleFee = (id: string) =>
    setSelected((prev) => {
      const next = { ...prev }
      if (next[id]) delete next[id]
      else next[id] = true
      return next
    })
  const changeInvoice = (next: InvoiceSettings) => {
    if (next.academicYear !== invoice.academicYear) {
      // A fee the new year does not offer would vanish from the list but
      // still be billed.
      const nextYear = { id: academicYears.find((y) => y.name === next.academicYear)?.yearId, name: next.academicYear }
      setSelected((prev) =>
        Object.fromEntries(
          Object.keys(prev)
            .filter((id) => {
              const fee = fees.find((f) => f.id === id)
              return !!fee && isBillableFee(fee, nextYear)
            })
            .map((id) => [id, true as const]),
        ),
      )
    }
    setInvoice(next)
  }

  // ── Generate ───────────────────────────────────────────────────────────
  // One Idempotency-Key per distinct submission: pressing Generate twice
  // reuses it; a retry of the failed students (a different payload) gets a
  // new one.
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

  const onResult = (result: BulkGenerateResult) => {
    if (result.mode === 'async') {
      setJobId(result.jobId)
      return
    }
    const failures = (result.errors ?? []).map((e) => (typeof e === 'string' ? { studentId: '', reason: e } : e))
    setOutcome({
      created: result.generated,
      skipped: result.skipped,
      failed: failures.length,
      failures,
      invoiceIds: result.invoiceIds,
      skippedStudents: result.skippedStudents,
    })
  }

  const dispatch = (onlyStudentIds?: string[]) => {
    const dto = buildBatchDto({
      target: onlyStudentIds ? { kind: 'students', studentIds: onlyStudentIds } : target(),
      feeStructureIds: feeIds,
      customLines,
      settings: invoice,
      fallbackName: t('generateInvoices.charges.oneOffFallback'),
    })
    if (!onlyStudentIds) setSubmitted({ invoices: check.invoices, total: check.total })
    generate.mutate(
      { data: dto, options: { idempotencyKey: keyFor(dto) } },
      {
        onSuccess: onResult,
        onError: (err: unknown) => {
          const message =
            (err as { response?: { data?: { message?: string } } })?.response?.data?.message
            ?? t('generateInvoices.batch.failed')
          toast.error(message)
        },
      },
    )
  }

  const ready = chosen.length > 0 && feeIds.length > 0 && !!period && !!invoice.dueDate && !!invoice.academicYear
  const submit = () => {
    if (!ready) {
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
      setOutcome({
        created: job.succeeded,
        skipped: job.skipped,
        failed: job.failed,
        failures: (job.failures ?? []).map((f) => ({ studentId: f.recordId, reason: f.reason })),
        invoiceIds: job.invoiceIds,
        skippedStudents: job.skippedStudents,
      })
      setJobId(null)
    }
  }, [job])

  const startAnother = () => {
    setOutcome(null)
    setJobId(null)
    setSubmitted(null)
    idempotency.current = null
    setSelectedGrades(new Set())
    setSelection(emptySelection())
    setSelected({})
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
        schoolId={schoolId}
        outcome={outcome}
        totalBilled={submitted && submitted.invoices === outcome.created ? submitted.total : undefined}
        period={period}
        academicYear={invoice.academicYear}
        dueLabel={formatDate(invoice.dueDate, settings)}
        nameOf={nameOf}
        onRetryFailed={(ids) => {
          setOutcome(null)
          dispatch(ids)
        }}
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
          <h2 className={CARD_TITLE}>
            {t(stopped ? 'generateInvoices.batch.stoppedTitle' : 'generateInvoices.batch.runningTitle')}
          </h2>
        </div>
        <div className="mx-auto max-w-2xl space-y-5 p-6">
          <p className="text-sm text-[rgb(var(--text-secondary))]">
            {stopped ? job?.error ?? t('generateInvoices.batch.stoppedBody') : t('generateInvoices.batch.runningBody')}
          </p>
          <AsyncJobProgress job={job} verbingNoun={t('generateInvoices.batch.progressVerb')} />
          <div className="flex justify-center">
            {stopped ? (
              <Button variant="outline" onClick={startAnother}>
                {t('generateInvoices.batch.startOver')}
              </Button>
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

        {yearFees.length === 0 ? (
          <p className="rounded-xl border border-[rgb(var(--border-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-tertiary))]">
            {t('generateInvoices.charges.noFees', { year: invoice.academicYear })}
          </p>
        ) : (
          <ChargesTable
            variant="batch"
            fees={yearFees}
            subtitle={t('generateInvoices.charges.forBatch')}
            selected={selected}
            onToggle={toggleFee}
            applies={applies}
            coverage={coverage}
            studentCount={chosen.length}
            customLines={customLines}
            onCustomLinesChange={setCustomLines}
            format={format}
          />
        )}

        <BatchCheck
          check={check}
          period={period}
          waiting={waiting}
          loading={checking}
          failed={previewQuery.isError}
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
            <InvoiceSettingsFields
              variant="batch"
              value={invoice}
              onChange={changeInvoice}
              academicYears={academicYears}
              settings={settings}
              showErrors={showErrors}
            />
          </div>
          <div className="space-y-2 border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 pb-4 pt-3.5 text-sm">
            <div className="flex justify-between gap-3 text-[rgb(var(--text-secondary))]">
              <span>{t('generateInvoices.batch.invoices')}</span>
              <span className="font-mono tabular-nums">{count}</span>
            </div>
            <div className="flex justify-between gap-3 text-[rgb(var(--text-secondary))]">
              <span>{t('generateInvoices.batch.average')}</span>
              <span className="font-mono tabular-nums">{format(check.average)}</span>
            </div>
            <div className="flex items-baseline justify-between gap-3 border-t border-[rgb(var(--border-primary))] pt-2">
              <span className="font-semibold text-[rgb(var(--text-primary))]">{t('generateInvoices.batch.total')}</span>
              <span className="font-mono text-xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{format(check.total)}</span>
            </div>
            {showErrors && chosen.length === 0 && (
              <p role="alert" className="text-xs text-[rgb(var(--state-danger-fg))]">{t('generateInvoices.batch.nobody')}</p>
            )}
            {showErrors && feeIds.length === 0 && (
              <p role="alert" className="text-xs text-[rgb(var(--state-danger-fg))]">{t('generateInvoices.charges.needFee')}</p>
            )}
            <Button className="mt-1.5 h-12 w-full text-base" onClick={submit} disabled={generate.isPending}>
              {generate.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {generate.isPending
                ? t('generateInvoices.batch.generating')
                : count > 0
                  ? t('generateInvoices.batch.generate', { count })
                  : t('generateInvoices.batch.generateShort')}
            </Button>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">
              {background
                ? t('generateInvoices.batch.asyncHelp', { seconds })
                : t('generateInvoices.batch.syncHelp')}
            </p>
          </div>
        </section>
      </aside>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t('generateInvoices.batch.confirmTitle', { count })}
        description={t('generateInvoices.batch.confirmBody', { count, period })}
      >
        <ModalFooter>
          <Button variant="outline" onClick={() => setConfirmOpen(false)}>
            {t('actions.cancel')}
          </Button>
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
