import { z } from 'zod'

/** A plain `?grade=4` arrives as a number, so every key is read as text; old tab links land on the list. */
export interface StudentsModuleSearch {
  q?: string
  sel?: string
  page?: string
  size?: string
  sort?: string
  show?: 'review' | 'new' | 'left' | 'today' | 'absent' | 'tofix'
  grade?: string
  class?: string
  view?: 'list' | 'cards'
  selecting?: '1'
  /** Still linked by the student record's phone page until that page is rebuilt to design 2; the list reads neither. */
  tab?: 'families'
  family?: string
}

const opt = <T extends z.ZodTypeAny>(schema: T, value: unknown) => schema.optional().catch(undefined).parse(value) as z.infer<T> | undefined
const text = (max: number) => z.coerce.string().trim().min(1).max(max)

export function parseStudentsSearch(search: Record<string, unknown>): StudentsModuleSearch {
  return {
    q: opt(text(100), search.q),
    sel: opt(z.string().uuid(), search.sel),
    page: opt(z.coerce.string().regex(/^\d{1,5}$/), search.page),
    size: opt(z.coerce.string().regex(/^\d{1,3}$/), search.size),
    sort: opt(text(40), search.sort),
    show: opt(z.enum(['review', 'new', 'left', 'today', 'absent', 'tofix']), search.show),
    grade: opt(text(20), search.grade),
    class: opt(z.string().uuid(), search.class),
    view: opt(z.enum(['list', 'cards']), search.view),
    selecting: opt(z.literal('1'), search.selecting),
  }
}
