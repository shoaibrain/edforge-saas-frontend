import { z } from 'zod'
import { STATUS_FILTERS, STUDENT_CHECKS, type StatusFilter, type StudentCheck } from './students'

/**
 * The Students module's URL state (/students?…). The Students tab is the
 * default, so it has no `tab`. A plain `?grade=4` reaches here as the number
 * 4, so grade is read as a string. Anything that does not parse is dropped.
 */
export interface StudentsModuleSearch {
  tab?: 'families' | 'guardians' | 'enrollments'
  grade?: string
  check?: StudentCheck
  group?: 'family'
  status?: Exclude<StatusFilter, 'active_pending'>
  sel?: string
  stage?: 'pending' | 'enrolled' | 'left' | 'finished' | 'noshow'
  year?: string
}

const opt = <T extends z.ZodTypeAny>(schema: T, value: unknown) => schema.optional().catch(undefined).parse(value) as z.infer<T> | undefined

export function parseStudentsSearch(search: Record<string, unknown>): StudentsModuleSearch {
  return {
    tab: opt(z.enum(['families', 'guardians', 'enrollments']), search.tab),
    grade: opt(z.coerce.string().min(1).max(20), search.grade),
    check: opt(z.enum(STUDENT_CHECKS as unknown as [StudentCheck, ...StudentCheck[]]), search.check),
    group: opt(z.enum(['family']), search.group),
    status: opt(z.enum(STATUS_FILTERS.filter((x) => x !== 'active_pending') as [Exclude<StatusFilter, 'active_pending'>, ...Exclude<StatusFilter, 'active_pending'>[]]), search.status),
    sel: opt(z.string().uuid(), search.sel),
    stage: opt(z.enum(['pending', 'enrolled', 'left', 'finished', 'noshow']), search.stage),
    year: opt(z.string().min(1).max(64), search.year),
  }
}
