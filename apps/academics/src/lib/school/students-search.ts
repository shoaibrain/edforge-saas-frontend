import { z } from 'zod'
import { STATUS_FILTERS, STUDENT_CHECKS, type StatusFilter, type StudentCheck } from './students'

/**
 * The Students module's URL state (/students?…). The Students tab is the
 * default, so it has no `tab`. A plain `?grade=4` (or `?q=2083`) reaches here
 * as a number, so grade and the search are read as strings. Anything that
 * does not parse is dropped.
 */
export interface StudentsModuleSearch {
  /** The old Guardians tab (`?tab=guardians`) reads as Families' people view (Round 4, Anchor 4). */
  tab?: 'families' | 'enrollments'
  /** Families' view: households (the default, left out) or the parents and guardians. */
  view?: 'people'
  /** One family on a phone (`?tab=families&family=<id>`). */
  family?: string
  /** The Students tab's search, trimmed. */
  q?: string
  grade?: string
  check?: StudentCheck
  group?: 'family'
  /** Absent means the default scope, active (S3-04). */
  status?: Exclude<StatusFilter, 'active'>
  sel?: string
  stage?: 'pending' | 'enrolled' | 'left' | 'finished' | 'noshow'
  year?: string
  /** The phone list's filters, one parameter (`encodeFilters`). */
  filters?: string
  /** The desktop list's page, from 2 (page 1 is left out). */
  page?: number
  /** Rows a page, 50 or 100 (25 is the default and is left out). */
  size?: 50 | 100
}

const SEARCH_MAX = 100

const opt = <T extends z.ZodTypeAny>(schema: T, value: unknown) => schema.optional().catch(undefined).parse(value) as z.infer<T> | undefined

export function parseStudentsSearch(search: Record<string, unknown>): StudentsModuleSearch {
  const tab = opt(z.enum(['families', 'guardians', 'enrollments']), search.tab)
  return {
    tab: tab === 'guardians' ? 'families' : tab,
    view: tab === 'guardians' ? 'people' : tab === 'families' ? opt(z.enum(['people']), search.view) : undefined,
    family: opt(z.string().min(1).max(64), search.family),
    q: opt(z.coerce.string().trim().min(1).max(SEARCH_MAX), search.q),
    grade: opt(z.coerce.string().min(1).max(20), search.grade),
    check: opt(z.enum(STUDENT_CHECKS as unknown as [StudentCheck, ...StudentCheck[]]), search.check),
    group: opt(z.enum(['family']), search.group),
    status: opt(z.enum(STATUS_FILTERS.filter((x) => x !== 'active') as [Exclude<StatusFilter, 'active'>, ...Exclude<StatusFilter, 'active'>[]]), search.status),
    sel: opt(z.string().uuid(), search.sel),
    stage: opt(z.enum(['pending', 'enrolled', 'left', 'finished', 'noshow']), search.stage),
    year: opt(z.string().min(1).max(64), search.year),
    filters: opt(z.string().min(1).max(500), search.filters),
    page: opt(z.coerce.number().int().min(2).max(10_000), search.page),
    size: opt(z.coerce.number().pipe(z.union([z.literal(50), z.literal(100)])), search.size) as 50 | 100 | undefined,
  }
}
