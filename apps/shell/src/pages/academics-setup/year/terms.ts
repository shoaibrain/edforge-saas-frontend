/**
 * A term's writes on the planner (S5-01, P-8 "Edit a term and its exam
 * week"): a term is a grading period, and it carries its exam week
 * (`examStartDate` / `examEndDate`). Create is POST, edit is PUT with the
 * fields that changed, delete is DELETE, which the server refuses (409
 * GRADING_PERIOD_IN_USE) while the term has exams or marks: the term then
 * stays. Dates are the school's calendar days as
 * YYYY-MM-DD, never instants, so the school's time zone is all that
 * decides them (#779, CAL-6/8).
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { isCode, isRefusal, readApiError } from '@edforge/api-client'
import { isUnansweredWrite, readDomainCode } from '@edforge/api-client/errors'
import { tenantService, type CreateGradingPeriodDto, type UpdateGradingPeriodDto } from '@/services/tenant.service'
import { calendarKeys } from '@/hooks/useCalendar'
import { REFUSAL_SHOWN } from '@/hooks/useWriteErrorToast'
import type { PlanTerm, PlanYear } from './plan'

const gradingPeriodsKey = (schoolId: string, yearId: string) => ['grading-periods', schoolId, yearId] as const

export interface TermDraft {
  name: string
  start: string
  end: string
  examStart: string
  examEnd: string
}

export type TermProblem =
  | { field: 'name'; key: 'nameRequired' }
  | { field: 'dates'; key: 'datesRequired' | 'datesOrder' | 'outsideYear' }
  | { field: 'dates'; key: 'overlap'; term: string }
  | { field: 'exam'; key: 'examBoth' | 'examOrder' | 'examOutside' }

export function draftOf(term: PlanTerm | null): TermDraft {
  return { name: term?.name ?? '', start: term?.start ?? '', end: term?.end ?? '', examStart: term?.examStart ?? '', examEnd: term?.examEnd ?? '' }
}

/** What stops a term from saving: a name, dates inside the year, no overlap with another term, an exam week inside the term. */
export function termProblems(draft: TermDraft, others: readonly PlanTerm[], year: Pick<PlanYear, 'startDate' | 'endDate'>): TermProblem[] {
  const problems: TermProblem[] = []
  if (!draft.name.trim()) problems.push({ field: 'name', key: 'nameRequired' })
  if (!draft.start || !draft.end) problems.push({ field: 'dates', key: 'datesRequired' })
  else if (draft.end < draft.start) problems.push({ field: 'dates', key: 'datesOrder' })
  else if (draft.start < year.startDate.slice(0, 10) || draft.end > year.endDate.slice(0, 10)) problems.push({ field: 'dates', key: 'outsideYear' })
  else {
    const clash = others.find((o) => draft.start <= o.end && o.start <= draft.end)
    if (clash) problems.push({ field: 'dates', key: 'overlap', term: clash.name })
  }
  if (!!draft.examStart !== !!draft.examEnd) problems.push({ field: 'exam', key: 'examBoth' })
  else if (draft.examStart && draft.examEnd) {
    if (draft.examEnd < draft.examStart) problems.push({ field: 'exam', key: 'examOrder' })
    else if (draft.start && draft.end && (draft.examStart < draft.start || draft.examEnd > draft.end)) problems.push({ field: 'exam', key: 'examOutside' })
  }
  return problems
}

type TermType = CreateGradingPeriodDto['termType']
const TERM_TYPES: readonly TermType[] = ['semester', 'quarter', 'trimester', 'year']
/** The year's term type: the one its terms already have, else by how many terms it will have. */
function termTypeFor(terms: readonly PlanTerm[]): TermType {
  const known = terms.find((t) => t.termType && (TERM_TYPES as readonly string[]).includes(t.termType))?.termType as TermType | undefined
  if (known) return known
  const count = terms.length + 1
  return count === 1 ? 'year' : count === 2 ? 'semester' : count === 3 ? 'trimester' : 'quarter'
}

/** POST body for a new term: after the last term's sequence. */
function createTermBody(draft: TermDraft, terms: readonly PlanTerm[]): CreateGradingPeriodDto {
  const sequence = terms.reduce((max, t, i) => Math.max(max, t.sequence ?? i + 1), 0) + 1
  return {
    name: draft.name.trim(),
    termType: termTypeFor(terms),
    sequence,
    startDate: draft.start,
    endDate: draft.end,
    ...(draft.examStart && draft.examEnd ? { examStartDate: draft.examStart, examEndDate: draft.examEnd } : {}),
  }
}

/** PUT body for an edit: only what changed; a cleared exam week is sent as null. */
function updateTermBody(draft: TermDraft, term: PlanTerm): UpdateGradingPeriodDto {
  const body: UpdateGradingPeriodDto = {}
  if (draft.name.trim() !== term.name) body.name = draft.name.trim()
  if (draft.start !== term.start) body.startDate = draft.start
  if (draft.end !== term.end) body.endDate = draft.end
  if ((draft.examStart || undefined) !== term.examStart || (draft.examEnd || undefined) !== term.examEnd) {
    body.examStartDate = draft.examStart || null
    body.examEndDate = draft.examEnd || null
  }
  return body
}

/** A refused, conflicting or failed write, in words for the panel: the server's own message for a 409. */
export function writeErrorKey(err: unknown): { key: 'refused' | 'conflict' | 'stale' | 'unanswered' | 'failed'; message?: string } {
  if (isUnansweredWrite(err)) return { key: 'unanswered' }
  if (isRefusal(err)) return { key: 'refused' }
  if (readDomainCode(err) === 'BLOCK_VERSION_CONFLICT') return { key: 'stale' }
  const info = readApiError(err)
  if (info.status === 409) return { key: 'conflict', message: info.message }
  return { key: 'failed', message: info.status && info.status < 500 ? info.message : undefined }
}

/**
 * Why a delete was refused because the term is in use: it has exams or
 * marks (`inUse`), or the server could not check that it has none
 * (`unchecked`). Null for any other answer.
 */
export function termInUse(err: unknown): 'inUse' | 'unchecked' | null {
  if (!isCode(err, 'GRADING_PERIOD_IN_USE')) return null
  const meta = readApiError(err).payload.meta as { verified?: boolean } | undefined
  return meta?.verified === false ? 'unchecked' : 'inUse'
}

export function useTermWrites(schoolId: string, yearId: string) {
  const queryClient = useQueryClient()
  const settle = () => {
    void queryClient.invalidateQueries({ queryKey: gradingPeriodsKey(schoolId, yearId) })
    // The server keeps the exam week's calendar dates in step with the term.
    void queryClient.invalidateQueries({ queryKey: calendarKeys.dates(schoolId) })
  }
  const save = useMutation({
    mutationFn: ({ term, draft, terms }: { term: PlanTerm | null; draft: TermDraft; terms: readonly PlanTerm[] }) =>
      term
        ? tenantService.updateGradingPeriod(schoolId, yearId, term.id, updateTermBody(draft, term), REFUSAL_SHOWN)
        : tenantService.createGradingPeriod(schoolId, yearId, createTermBody(draft, terms), REFUSAL_SHOWN),
    onSettled: settle,
  })
  const remove = useMutation({
    mutationFn: (term: PlanTerm) => tenantService.deleteGradingPeriod(schoolId, yearId, term.id, REFUSAL_SHOWN),
    onSettled: settle,
  })
  return { save, remove }
}
