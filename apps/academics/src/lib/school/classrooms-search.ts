import { z } from 'zod'

/**
 * The Classes list's URL state (/classrooms?…, AC-07): the table's search,
 * preset (`today`), Grade filter, view and the open class (`open`).
 *
 * Two pages without a tab still live at this URL until Settings takes them:
 * `?tab=policies` (grading policies, D4) and `?tab=attendance&mode=report`
 * (the monthly attendance report the Overview links to). Old `?tab=gradebook`
 * links land on the list. Anything that does not parse is dropped.
 */
export interface ClassroomsModuleSearch {
  tab?: 'policies' | 'attendance'
  mode?: 'edit' | 'new' | 'report'
  policy?: string
  year?: string
  month?: string
  rview?: 'students'
  q?: string
  today?: 'marked' | 'not' | 'noteacher'
  grade?: string
  view?: 'list' | 'cards'
  open?: string
}

const opt = <T extends z.ZodTypeAny>(schema: T, value: unknown) => schema.optional().catch(undefined).parse(value) as z.infer<T> | undefined

export function parseClassroomsSearch(search: Record<string, unknown>): ClassroomsModuleSearch {
  return {
    tab: opt(z.enum(['policies', 'attendance']), search.tab),
    mode: opt(z.enum(['edit', 'new', 'report']), search.mode),
    policy: opt(z.string().min(1).max(64), search.policy),
    year: opt(z.string().min(1).max(64), search.year),
    month: opt(z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), search.month),
    rview: opt(z.enum(['students']), search.rview),
    q: opt(z.coerce.string().trim().min(1).max(100), search.q),
    today: opt(z.enum(['marked', 'not', 'noteacher']), search.today),
    // The router reads ?grade=6 as the number 6; a grade code is still a string.
    grade: opt(z.union([z.string(), z.number().int()]).transform(String).pipe(z.string().min(1).max(20)), search.grade),
    view: opt(z.enum(['list', 'cards']), search.view),
    open: opt(z.string().uuid(), search.open),
  }
}
