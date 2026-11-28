/**
 * "To do today" on the academics Overview (plan §5.5): one card per thing to
 * act on, most urgent first, at most six. Each card is one sentence and one
 * action; the component turns `kind` and `values` into copy.
 */
import type { ExamResponseDto } from '@aibrains/shared-types'
import { daysFrom, type Term } from '../exams/dates'
import { mayHaveStopped } from '../exams/list-view'

export type TodoKind = 'examEndsToday' | 'resultsFailed' | 'attendance' | 'publish' | 'atRisk'

export interface TodoItem {
  id: string
  kind: TodoKind
  tone: 'orange' | 'red' | 'blue' | 'violet' | 'gold'
  values: Record<string, unknown>
  examId?: string
}

const RANK: Record<TodoKind, number> = { examEndsToday: 0, resultsFailed: 1, attendance: 2, publish: 3, atRisk: 4 }

export interface TodoInput {
  today: string
  attendance: { recorded: number; total: number } | null
  exams: readonly ExamResponseDto[] | null
  draftCards: ReadonlyMap<string, { drafts: number; capped: boolean } | undefined>
  atRisk: ReadonlyArray<{ studentName: string }> | null
}

export function buildTodoFeed(input: TodoInput, max = 6): TodoItem[] {
  const out: TodoItem[] = []
  for (const e of input.exams ?? []) {
    if (e.status === 'in_progress' && e.endDate <= input.today) out.push({ id: `ends-${e.examId}`, kind: 'examEndsToday', tone: 'orange', examId: e.examId, values: { name: e.examName, late: e.endDate < input.today } })
    if (e.status === 'closed' && (e.resultGenerationStatus === 'failed' || mayHaveStopped(e))) out.push({ id: `failed-${e.examId}`, kind: 'resultsFailed', tone: 'red', examId: e.examId, values: { name: e.examName } })
    if (e.status === 'closed' && e.resultGenerationStatus === 'generated') {
      const c = input.draftCards.get(e.examId)
      if (!c || c.drafts > 0) out.push({ id: `publish-${e.examId}`, kind: 'publish', tone: 'violet', examId: e.examId, values: { name: e.examName, count: c?.drafts ?? null, capped: !!c?.capped } })
    }
  }
  if (input.attendance && input.attendance.total > 0 && input.attendance.recorded < input.attendance.total) {
    out.push({ id: 'attendance', kind: 'attendance', tone: 'blue', values: { recorded: input.attendance.recorded, total: input.attendance.total } })
  }
  if (input.atRisk && input.atRisk.length > 0) {
    const names = input.atRisk.slice(0, 2).map((s) => s.studentName)
    out.push({ id: 'at-risk', kind: 'atRisk', tone: 'gold', values: { names: names.join(', '), more: Math.max(0, input.atRisk.length - 2), count: input.atRisk.length } })
  }
  return out.sort((a, b) => RANK[a.kind] - RANK[b.kind]).slice(0, max)
}

/** Week of the term, counting the term's first day as week 1. */
export function weekOfTerm(term: Pick<Term, 'startDate'>, today: string): number {
  return Math.floor(daysFrom(term.startDate, today) / 7) + 1
}

/** "morning" before noon, "afternoon" until 17:00, "evening" after, in the school's time zone. */
export function partOfDay(timeZone: string | undefined, now: Date = new Date()): 'morning' | 'afternoon' | 'evening' {
  let hour = now.getHours()
  try {
    hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone }).format(now)) % 24
  } catch {
    // keep the browser's hour
  }
  return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'
}
