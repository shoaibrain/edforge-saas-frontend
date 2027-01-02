/**
 * Billing many students: the server's check per grade for the first picked
 * label (`bulk-preview?detail=lines`), how many students each fee reaches,
 * and making each label's drafts with bulk-generate (a large run is a
 * background job, waited on).
 */
import { useMemo, useRef } from 'react'
import { useTranslation } from '@edforge/i18n'
import { getInvoiceGenerateJob, useBulkGenerateInvoices, useBulkPreviewByGrade, type BulkPreviewResponse, type GradePreviewRequest } from '@edforge/finance-services'
import { bulkReach, chunkIds, cycleOf, type PeriodKind, type ResolvedWho } from '../../../lib/finance'
import { keepsIdempotencyKey } from '../../../lib/api-validation-errors'
import type { CatalogFee } from '../generate-invoice/catalog'
import { feeApplies, resolveCustomLineItems } from '../generate-invoice/compute'
import { buildBatchDto, serverGradeCheck, type GradeCheck } from '../generate-invoice/generate-dto'
import type { CustomLine, InvoiceSettings } from '../generate-invoice/types'
import { useDebouncedValue } from '../generate-invoice/use-debounced'
import { PartialRunError, waitForJob } from './bill-run'

type PreviewRow = NonNullable<BulkPreviewResponse['students']>[number]
export interface BillSample {
  studentId: string
  grade: string
  lines: NonNullable<PreviewRow['lines']>
  total: number
}

/** The server answers a run of up to 25 students at once; more go to a background job. */
const SYNC_GROUP = 25
import type { BillChoices, BillSide, SideRow } from './bill-side'

export function useBillMany(args: {
  schoolId: string
  who: ResolvedWho
  catalog: readonly CatalogFee[]
  labels: readonly string[]
  periodKind: PeriodKind
  choices: BillChoices
  settings: Omit<InvoiceSettings, 'billingPeriod'>
  enabled: boolean
}): BillSide & { grades: GradeCheck[]; unavailable: number; /** Students who already have a draft for the label; null when the preview does not say. */ draftStudents: number | null; /** What each billed student's invoice holds, from the server's check. */ samples: BillSample[]; /** Students who still owe from before; null when the preview does not say. */ owing: number | null; /** The check could not be read: nothing is priced, so nothing may be made. */ failed: boolean; /** What goes out is asked for and not known yet, so there is no count or total to show. */ unanswered: boolean; /** The check of what is on screen, or of the choice before it, is in. */ priced: boolean; retry: () => void } {
  const { schoolId, who, catalog, labels, periodKind, choices, settings, enabled } = args
  const { t } = useTranslation('payments')
  const generate = useBulkGenerateInvoices(schoolId)
  const gradeKeys = [...who.byGrade.keys()]
  const studentsOf = (grade: string) => who.students.filter((s) => (s.grade ?? '') === grade).map((s) => s.studentId)
  const countOf = (grade: string) => who.byGrade.get(grade) ?? 0
  const appliesIn = (row: CatalogFee) => gradeKeys.filter((g) => feeApplies(row.fee, { currentGradeLevel: g })).reduce((n, g) => n + countOf(g), 0)

  const ticked = catalog.filter((r) => choices.ticked.has(r.key))
  const fallbackName = t('bill.fees.oneOff')
  const requests = useMemo<GradePreviewRequest[]>(
    () =>
      gradeKeys.map((grade) => {
        const forGrade = ticked.filter((r) => feeApplies(r.fee, { currentGradeLevel: grade })).map((r) => r.fee.id)
        const feeStructureIds = forGrade.length > 0 ? forGrade : ticked.map((r) => r.fee.id)
        return who.target?.kind === 'grades' ? { grade, feeStructureIds } : { grade, studentIds: studentsOf(grade), feeStructureIds }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by value below
    [JSON.stringify([gradeKeys, ticked.map((r) => r.key), who.target, who.studentIds])],
  )
  const inputs = JSON.stringify({ requests, label: labels[0] ?? '', year: settings.academicYear, oneOffs: resolveCustomLineItems(choices.oneOffs as CustomLine[], fallbackName) })
  const settled = useDebouncedValue(inputs, 500)
  const parsed = JSON.parse(settled) as { requests: GradePreviewRequest[]; label: string; year: string; oneOffs: ReturnType<typeof resolveCustomLineItems> }
  const ready = enabled && requests.length > 0 && (ticked.length > 0 || choices.oneOffs.length > 0) && !!labels[0] && !who.pending
  const preview = useBulkPreviewByGrade(schoolId, parsed.requests, { billingPeriod: parsed.label, academicYear: parsed.year, customLineItems: parsed.oneOffs, detail: 'lines' }, { enabled: ready && settled === inputs })

  const grades = useMemo(
    () =>
      (preview.data ?? [])
        .map((p) => serverGradeCheck({ grade: p.grade, students: [], rosterCount: countOf(p.grade), preview: p.preview }))
        .filter((g): g is GradeCheck => !!g),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- countOf reads who
    [preview.data, who.byGrade],
  )
  const reach = useMemo(() => bulkReach((preview.data ?? []).flatMap((p) => (p.preview.students ?? []).map((s) => ({ studentId: s.studentId, status: s.status, lines: s.lines })))), [preview.data])
  // Students who already have a draft for the label: the preview says which invoice bills each of them and
  // its status. Null when any of those invoices comes with no status, so the page never counts a part as all.
  const draftStudents = useMemo(() => manyDrafts((preview.data ?? []).map((p) => p.preview)), [preview.data])
  const have = (feeId: string) =>
    (preview.data ?? []).flatMap((p) => p.preview.students ?? []).filter((s) => s.status === 'duplicate' && (s.lines ?? []).some((l) => l.feeStructureId === feeId)).length

  const rows: SideRow[] = catalog.map((row) => {
    const n = appliesIn(row)
    const cycle = cycleOf(row.fee.frequency)
    const group = n === 0 ? 'not_applicable' : cycle === 'once' ? 'once' : cycle === periodKind ? 'due' : periodKind === 'month' ? 'other_cycle' : 'inside'
    const total = who.count
    const reached = reach.byFee.get(row.fee.id)
    const optIn = row.fee.assignmentMode === 'opt_in'
    const text =
      choices.ticked.has(row.key) && reached !== undefined
        ? [t('bill.fees.reachOf', { count: reached, total }), have(row.fee.id) > 0 ? t('bill.fees.have', { count: have(row.fee.id) }) : ''].filter(Boolean).join(' · ')
        : optIn
          ? t('bill.fees.optInEach')
          : n === total
            ? t('bill.fees.reachAll', { total })
            : t('bill.fees.reachOf', { count: n, total })
    // A route fee billed by grade has no riders recorded; an opt-in fee bills the students assigned to it.
    return { row, group, reach: text, blocked: row.fee.feeType === 'transport' && !optIn ? t('bill.fees.noRiders') : undefined }
  })

  const keys = useRef(new Map<string, string>())
  /** One group of students: answered at once by the server (25 or fewer never go to the background). */
  const makeGroup = async (label: string, studentIds: string[]) => {
    const dto = buildBatchDto({ target: { kind: 'students', studentIds }, feeStructureIds: ticked.map((r) => r.fee.id), customLines: choices.oneOffs as CustomLine[], settings: { ...settings, billingPeriod: label }, fallbackName })
    const signature = JSON.stringify(dto)
    if (!keys.current.has(signature)) keys.current.set(signature, crypto.randomUUID())
    try {
      const result = await generate.mutateAsync({ data: dto, options: { idempotencyKey: keys.current.get(signature)! } })
      keys.current.delete(signature)
      if (result.mode === 'sync') {
        const failed = Array.isArray(result.errors) ? result.errors.length : 0
        return { created: result.generated, skipped: result.skipped, failed, invoiceIds: result.invoiceIds ?? [] }
      }
      let job: Awaited<ReturnType<typeof getInvoiceGenerateJob>>
      try {
        job = await waitForJob(() => getInvoiceGenerateJob(result.jobId), undefined, 2000, 60)
      } catch {
        // The run was accepted and goes on on the server; only its progress could not be read.
        throw new Error(t('bill.done.backgroundUnknown', { label }))
      }
      if (job.status !== 'succeeded') throw new Error(t('bill.done.failed'))
      return { created: job.succeeded, skipped: job.skipped, failed: job.failed, invoiceIds: job.invoiceIds ?? [] }
    } catch (err) {
      if (!keepsIdempotencyKey(err)) keys.current.delete(signature)
      throw err
    }
  }

  /**
   * A label for everyone picked, in groups of SYNC_GROUP students. The server
   * moves a larger run to a background job, and those jobs don't start on
   * the current backend, so the page never asks for one. A failed group
   * keeps what the groups before it made.
   */
  const make = async (label: string) => {
    if (who.studentIds.length === 0) throw new Error(t('bill.done.noStudents'))
    const made = { created: 0, skipped: 0, failed: 0, invoiceIds: [] as string[] }
    for (const group of chunkIds(who.studentIds, SYNC_GROUP)) {
      try {
        const r = await makeGroup(label, group)
        made.created += r.created
        made.skipped += r.skipped
        made.failed += r.failed
        made.invoiceIds.push(...r.invoiceIds)
      } catch (err) {
        throw new PartialRunError(made, err)
      }
    }
    return made
  }

  const unavailable = reach.unavailable.length
  const samples = (preview.data ?? []).flatMap((p) =>
    (p.preview.students ?? [])
      .filter((s) => s.status === 'billable' && !!s.lines?.length)
      .map((s) => ({ studentId: s.studentId, grade: p.grade, lines: (s.lines ?? []).filter((l) => !l.suppressed), total: s.total ?? 0 })),
  )
  const balances = (preview.data ?? []).map((p) => p.preview.studentsWithBalance)
  const owing = balances.length > 0 && balances.every((n) => n !== undefined) ? balances.reduce<number>((a, n) => a + (n ?? 0), 0) : null
  return {
    rows,
    loading: false,
    checking: ready && (settled !== inputs || preview.isFetching),
    total: grades.reduce((n, g) => n + g.total, 0),
    lines: [],
    blocked: null,
    make,
    grades,
    unavailable,
    draftStudents,
    samples,
    owing,
    failed: ready && preview.isError && preview.data === undefined,
    unanswered: ready && !preview.isError && preview.data === undefined,
    priced: preview.data !== undefined,
    retry: () => void preview.refetch(),
  }
}

/** How many students the previews say already have a draft; null when a duplicate's invoice status is not given. */
export function manyDrafts(previews: readonly Pick<BulkPreviewResponse, 'duplicates' | 'students'>[]): number | null {
  const status = new Map<string, string | undefined>()
  for (const p of previews) {
    for (const d of p.duplicates ?? []) status.set(d.studentId, d.status ?? status.get(d.studentId))
    for (const s of p.students ?? []) if (s.status === 'duplicate' || s.duplicateInvoice) status.set(s.studentId, s.duplicateInvoice?.status ?? status.get(s.studentId))
  }
  if ([...status.values()].some((s) => s === undefined)) return null
  return [...status.values()].filter((s) => s === 'draft').length
}
