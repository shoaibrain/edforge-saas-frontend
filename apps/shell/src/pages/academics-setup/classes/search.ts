/**
 * URL state of Grades and classes (`/academics/setup/classes`): the grade
 * form open on a grade code, or on `new` to add one. Kept out of the page so
 * the router can import it without loading the page.
 */

export interface ClassesSearch {
  grade?: string
  /** The planner itself, opened from the drawn settings page. */
  manage?: true
}

export const NEW_GRADE = 'new'

export function validateClassesSearch(search: Record<string, unknown>): ClassesSearch {
  const out: ClassesSearch = {}
  if (typeof search.grade === 'string' && /^[A-Za-z0-9-]{1,8}$/.test(search.grade)) out.grade = search.grade
  if (search.manage) out.manage = true
  return out
}
