/**
 * Readiness rules for the exam form rail and the lifecycle sheets (plan §5.2,
 * §5.3.1). Each check is an i18n key under `examModule.checks` plus values;
 * `error` blocks the step, `warn` informs, `pending` is still to do.
 */
import { insideTerm, type Term } from './dates'
import { gradesWithoutPaper, papersOutsideGrades, paperErrors, type PaperDraft } from './papers'

export type CheckState = 'ok' | 'warn' | 'error' | 'pending'

export interface Check {
  id: string
  status: CheckState
  key: string
  values?: Record<string, unknown>
}

export interface ExamDraft {
  name: string
  type: string
  termId: string
  grades: string[]
  startDate: string
  endDate: string
  papers: PaperDraft[]
}

export interface FormContext {
  term?: Term
  pattern: readonly string[]
  hasDefaultPolicy: boolean
  /** Another exam this year has the same name: a warning, never a block (#1201 EX-003). */
  duplicateName?: boolean
}

export type DateProblem = 'missing' | 'order' | 'outside' | null

export function dateProblem(d: Pick<ExamDraft, 'startDate' | 'endDate'>, term: Term | undefined): DateProblem {
  if (!d.startDate || !d.endDate) return 'missing'
  if (d.endDate < d.startDate) return 'order'
  if (term && !insideTerm(d.startDate, d.endDate, term)) return 'outside'
  return null
}

export interface FormRules {
  checks: Check[]
  /** Saving a draft is blocked: a field the server would refuse. */
  saveBlocked: boolean
  /** Scheduling is blocked: saving works, but the exam is not ready to leave Draft. */
  scheduleBlocked: boolean
  /** The first rule that blocks scheduling, for the button's aria-describedby. */
  firstBlocking?: Check
}

export function formRules(d: ExamDraft, ctx: FormContext): FormRules {
  const nameOk = d.name.trim().length >= 2 && d.name.trim().length <= 200
  const typeOk = !!d.type && ctx.pattern.includes(d.type)
  const gradesOk = d.grades.length > 0
  const dp = dateProblem(d, ctx.term)
  const uncovered = gradesWithoutPaper(d.papers, d.grades)
  const badParts = d.papers.filter((p) => paperErrors(p, d).length > 0)
  const outside = papersOutsideGrades(d.papers, d.grades)
  const checks: Check[] = [
    { id: 'name', status: nameOk ? 'ok' : 'error', key: 'name' },
    ...(ctx.duplicateName ? [{ id: 'duplicate', status: 'warn' as const, key: 'duplicateName' }] : []),
    { id: 'type', status: typeOk ? 'ok' : 'error', key: 'type' },
    { id: 'grades', status: gradesOk ? 'ok' : 'error', key: 'grades' },
    { id: 'dates', status: dp ? 'error' : 'ok', key: 'dates', values: { term: ctx.term?.name ?? '' } },
    {
      id: 'papers',
      status: !gradesOk ? 'pending' : d.papers.length === 0 ? 'pending' : uncovered.length ? 'pending' : 'ok',
      key: d.papers.length === 0 ? 'papersNone' : uncovered.length ? 'papersMissing' : 'papers',
      values: { count: uncovered.length },
    },
    { id: 'parts', status: badParts.length || outside.length ? 'error' : 'ok', key: outside.length ? 'papersOutside' : 'parts', values: { count: outside.length || badParts.length } },
    { id: 'policy', status: ctx.hasDefaultPolicy ? 'ok' : 'error', key: 'policy' },
  ]
  const saveBlocked = !nameOk || !typeOk || !gradesOk || !!dp || !d.termId || badParts.length > 0 || outside.length > 0
  const blockingIds = new Set(['name', 'type', 'grades', 'dates', 'papers', 'parts', 'policy'])
  const firstBlocking = checks.find((c) => blockingIds.has(c.id) && c.status !== 'ok')
  return { checks, saveBlocked, scheduleBlocked: saveBlocked || !!firstBlocking, firstBlocking }
}

export interface StepChecks {
  checks: Check[]
  blocked: boolean
  /** Key under `examModule.hero.blocked` for the reason under a disabled primary. */
  reasonKey?: string
}

export function scheduleChecks(p: { papers: number; uncoveredGrades: number; datesInTerm: boolean; hasDefaultPolicy: boolean }): StepChecks {
  const checks: Check[] = [
    { id: 'papers', status: p.papers > 0 ? 'ok' : 'error', key: 'schedulePapers', values: { count: p.papers } },
    { id: 'grades', status: p.uncoveredGrades === 0 ? 'ok' : 'error', key: 'scheduleGrades', values: { count: p.uncoveredGrades } },
    { id: 'dates', status: p.datesInTerm ? 'ok' : 'error', key: 'scheduleDates' },
    { id: 'policy', status: p.hasDefaultPolicy ? 'ok' : 'error', key: 'policy' },
  ]
  const reasonKey = p.papers === 0 ? 'noPapers' : p.uncoveredGrades > 0 ? 'gradeWithoutPaper' : !p.datesInTerm ? 'datesOutside' : !p.hasDefaultPolicy ? 'noPolicy' : undefined
  return { checks, blocked: !!reasonKey, reasonKey }
}

export function startChecks(p: { students: number | null; today: string; startDate: string }): StepChecks {
  const checks: Check[] = []
  if (p.students !== null) checks.push({ id: 'students', status: p.students > 0 ? 'ok' : 'warn', key: 'startStudents', values: { count: p.students } })
  checks.push({ id: 'day', status: p.today >= p.startDate ? 'ok' : 'warn', key: p.today >= p.startDate ? 'startDay' : 'startEarly', values: { date: p.startDate } })
  return { checks, blocked: false }
}

export function backToScheduledChecks(p: { marks: number | null }): StepChecks {
  return { checks: p.marks === null ? [] : [{ id: 'marks', status: p.marks > 0 ? 'warn' : 'ok', key: 'backMarks', values: { count: p.marks } }], blocked: false }
}

export function closeChecks(p: {
  unmarkedPapers: number | null
  hasDefaultPolicy: boolean
  papers: number
}): StepChecks {
  const checks: Check[] = []
  if (p.unmarkedPapers !== null) checks.push({ id: 'unmarked', status: p.unmarkedPapers > 0 ? 'warn' : 'ok', key: p.unmarkedPapers > 0 ? 'closeUnmarked' : 'closeAllMarked', values: { count: p.unmarkedPapers } })
  checks.push({ id: 'policy', status: p.hasDefaultPolicy ? 'ok' : 'error', key: 'policy' })
  checks.push({ id: 'optional', status: 'warn', key: 'closeOptional' })
  const reasonKey = p.papers === 0 ? 'noPapers' : !p.hasDefaultPolicy ? 'noPolicy' : undefined
  return { checks, blocked: !!reasonKey, reasonKey }
}

export function publishChecks(p: {
  generation: 'pending' | 'generated' | 'failed' | undefined
  draftCards: number | null
  withNg: number | null
  isFinal: boolean
}): StepChecks {
  const checks: Check[] = [{ id: 'locked', status: 'ok', key: 'publishLocked' }]
  checks.push({ id: 'cards', status: p.generation === 'generated' ? 'ok' : 'error', key: 'publishCards', values: { count: p.draftCards ?? 0 } })
  if (p.withNg !== null && p.withNg > 0) checks.push({ id: 'ng', status: 'warn', key: 'publishNg', values: { count: p.withNg } })
  if (p.isFinal) checks.push({ id: 'final', status: 'error', key: 'publishFinal' })
  const reasonKey = p.generation === 'pending' || p.generation === undefined ? 'waitingCards' : p.generation === 'failed' ? 'resultsFailed' : p.isFinal ? 'finalWaits' : undefined
  return { checks, blocked: !!reasonKey, reasonKey }
}
