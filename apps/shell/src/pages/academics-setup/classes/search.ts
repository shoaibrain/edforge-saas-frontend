/**
 * URL state of Grades and classes (`/academics/setup/classes`): the grade
 * form open on a grade code, or on `new` to add one. Kept out of the page so
 * the router can import it without loading the page.
 */

export interface ClassesSearch {
  grade?: string
}

export const NEW_GRADE = 'new'

export function validateClassesSearch(search: Record<string, unknown>): ClassesSearch {
  return typeof search.grade === 'string' && /^[A-Za-z0-9-]{1,8}$/.test(search.grade) ? { grade: search.grade } : {}
}
