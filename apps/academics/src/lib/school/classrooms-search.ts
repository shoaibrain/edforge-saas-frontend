import { z } from 'zod'

/**
 * The Classrooms module's URL state (/classrooms?…). The Classrooms tab is
 * the default, so it has no `tab`; old `?tab=overview` and `?tab=my-classes`
 * links land on it. Anything that does not parse is dropped.
 */
export interface ClassroomsModuleSearch {
  tab?: 'gradebook' | 'policies' | 'attendance' | 'grading'
  /** The table is the default (`list` is its older name); `cards` shows a card per classroom. */
  view?: 'list' | 'cards'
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
  from?: 'settings'
  policy?: string
  date?: string
  tgroup?: 'grade' | 'teacher'
  month?: string
  rview?: 'students'
  /** The phone list's search and filters (`encodeFilters`); the desktop list's search too. */
  q?: string
  filters?: string
  /** The desktop list (S8-06): teacher, status (`active` is the default), today's preset, sort, page and size. */
  teacher?: string
  state?: 'closed' | 'all'
  /** The Classes presets (not, marked, tofix, nowork); not_marked is the older Classrooms tab's. */
  today?: 'not_marked' | 'marked' | 'not' | 'tofix' | 'nowork'
  sort?: string
  page?: number
  size?: 50 | 100
}

const opt = <T extends z.ZodTypeAny>(schema: T, value: unknown) => schema.optional().catch(undefined).parse(value) as z.infer<T> | undefined

export function parseClassroomsSearch(search: Record<string, unknown>): ClassroomsModuleSearch {
  return {
    tab: opt(z.enum(['gradebook', 'policies', 'attendance', 'grading']), search.tab),
    view: opt(z.enum(['list', 'cards']), search.view),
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
    // The policy editor opened from the Grading settings page returns there.
    from: opt(z.enum(['settings']), search.from),
    policy: opt(z.string().min(1).max(64), search.policy),
    date: opt(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), search.date),
    tgroup: opt(z.enum(['grade', 'teacher']), search.tgroup),
    month: opt(z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), search.month),
    rview: opt(z.enum(['students']), search.rview),
    q: opt(z.coerce.string().trim().min(1).max(100), search.q),
    filters: opt(z.string().min(1).max(500), search.filters),
    teacher: opt(z.string().min(1).max(64), search.teacher),
    state: opt(z.enum(['closed', 'all']), search.state),
    today: opt(z.enum(['not_marked', 'marked', 'not', 'tofix', 'nowork']), search.today),
    sort: opt(z.string().regex(/^-?(grade|attention|fullest|emptiest|teacher)$/), search.sort),
    page: opt(z.coerce.number().int().min(2), search.page),
    size: opt(z.coerce.number().pipe(z.union([z.literal(50), z.literal(100)])), search.size),
  }
}
