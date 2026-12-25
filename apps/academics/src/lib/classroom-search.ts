import { z } from 'zod'

/**
 * The classroom detail page's URL state (/classrooms/:id?…). Old Progress
 * links still land: `view=attendance` and `tab=attendance` open Take
 * attendance, `view=gradebook` and `tab=grades` open the Marks lens.
 */
export interface ClassroomSearch {
  tab?: 'classwork' | 'people' | 'progress'
  roster?: 'list'
  focus?: 'today' | 'attendance' | 'marks' | 'grade' | 'blank'
  grade?: string
  student?: string
  mode?: 'add' | 'roster' | 'rolls' | 'close' | 'attendance' | 'marks' | 'finalize' | 'new' | 'edit' | 'post'
  term?: string
  /** The kind a New post opens on. */
  post?: 'homework' | 'notice'
  /** Which table of the scores and register is open; none is the Progress view. */
  lens?: 'marks' | 'register'
  date?: string
  assessment?: string
  item?: string
  type?: 'assignment' | 'quiz' | 'question' | 'material'
}

const opt = <T extends z.ZodTypeAny>(schema: T, value: unknown) => schema.optional().catch(undefined).parse(value) as z.infer<T> | undefined

export function parseClassroomSearch(search: Record<string, unknown>): ClassroomSearch {
  const rawTab = opt(z.enum(['classwork', 'people', 'progress', 'grades', 'attendance']), search.tab)
  const view = opt(z.enum(['overview', 'gradebook', 'attendance']), search.view)
  let mode = opt(z.enum(['add', 'roster', 'rolls', 'close', 'attendance', 'marks', 'finalize', 'new', 'edit', 'post']), search.mode)
  let lens = opt(z.enum(['marks', 'register']), search.lens)
  const legacy = rawTab === 'grades' || rawTab === 'attendance'
  const tab = legacy ? 'progress' : rawTab
  if (tab === 'progress' && !mode && (rawTab === 'attendance' || view === 'attendance')) mode = 'attendance'
  if (rawTab === 'grades' || view === 'gradebook') lens = 'marks'
  return {
    tab,
    roster: opt(z.enum(['list']), search.roster),
    focus: opt(z.enum(['today', 'attendance', 'marks', 'grade', 'blank']), search.focus),
    grade: opt(z.string().max(20), search.grade),
    student: opt(z.string().uuid(), search.student),
    mode,
    term: opt(z.string().max(64), search.term),
    post: opt(z.enum(['homework', 'notice']), search.post),
    lens,
    date: opt(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), search.date),
    assessment: opt(z.string().max(80), search.assessment),
    item: opt(z.string().uuid(), search.item),
    type: opt(z.enum(['assignment', 'quiz', 'question', 'material']), search.type),
  }
}
