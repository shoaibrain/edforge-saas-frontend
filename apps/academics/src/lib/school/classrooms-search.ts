import { z } from 'zod'

/**
 * The Classrooms module's URL state (/classrooms?…). The Classrooms tab is
 * the default, so it has no `tab`; old `?tab=overview` and `?tab=my-classes`
 * links land on it. Anything that does not parse is dropped.
 */
export interface ClassroomsModuleSearch {
  tab?: 'gradebook' | 'policies' | 'attendance'
  view?: 'list'
  group?: 'grade' | 'course' | 'none'
  grade?: string
  focus?: 'full' | 'low'
  sel?: string
  year?: string
  term?: string
  status?: 'not_started' | 'marking' | 'ready' | 'finalized'
  check?: 'blank' | 'zero'
  gview?: 'insights'
  mode?: 'edit' | 'new' | 'report'
  policy?: string
  date?: string
  tgroup?: 'grade' | 'teacher'
  month?: string
  rview?: 'students'
  /** The phone list's search and filters (`encodeFilters`). */
  q?: string
  filters?: string
}

const opt = <T extends z.ZodTypeAny>(schema: T, value: unknown) => schema.optional().catch(undefined).parse(value) as z.infer<T> | undefined

export function parseClassroomsSearch(search: Record<string, unknown>): ClassroomsModuleSearch {
  return {
    tab: opt(z.enum(['gradebook', 'policies', 'attendance']), search.tab),
    view: opt(z.enum(['list']), search.view),
    group: opt(z.enum(['grade', 'course', 'none']), search.group),
    // The router reads ?grade=6 as the number 6; a grade code is still a string.
    grade: opt(z.union([z.string(), z.number().int()]).transform(String).pipe(z.string().min(1).max(20)), search.grade),
    focus: opt(z.enum(['full', 'low']), search.focus),
    sel: opt(z.string().uuid(), search.sel),
    year: opt(z.string().min(1).max(64), search.year),
    term: opt(z.string().min(1).max(64), search.term),
    status: opt(z.enum(['not_started', 'marking', 'ready', 'finalized']), search.status),
    check: opt(z.enum(['blank', 'zero']), search.check),
    gview: opt(z.enum(['insights']), search.gview),
    mode: opt(z.enum(['edit', 'new', 'report']), search.mode),
    policy: opt(z.string().min(1).max(64), search.policy),
    date: opt(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), search.date),
    tgroup: opt(z.enum(['grade', 'teacher']), search.tgroup),
    month: opt(z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), search.month),
    rview: opt(z.enum(['students']), search.rview),
    q: opt(z.coerce.string().trim().min(1).max(100), search.q),
    filters: opt(z.string().min(1).max(500), search.filters),
  }
}
