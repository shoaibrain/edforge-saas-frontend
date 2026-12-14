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
  mode?: 'add' | 'roster' | 'rolls' | 'close' | 'attendance' | 'marks' | 'finalize' | 'new' | 'edit'
  term?: string
  lens?: 'register'
  date?: string
  assessment?: string
  item?: string
  type?: 'assignment' | 'quiz' | 'question' | 'material'
}

const opt = <T extends z.ZodTypeAny>(schema: T, value: unknown) => schema.optional().catch(undefined).parse(value) as z.infer<T> | undefined

export function parseClassroomSearch(search: Record<string, unknown>): ClassroomSearch {
  const rawTab = opt(z.enum(['classwork', 'people', 'progress', 'grades', 'attendance']), search.tab)
  const view = opt(z.enum(['overview', 'gradebook', 'attendance']), search.view)
  let mode = opt(z.enum(['add', 'roster', 'rolls', 'close', 'attendance', 'marks', 'finalize', 'new', 'edit']), search.mode)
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
    lens: lens === 'register' ? 'register' : undefined,
    date: opt(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), search.date),
    assessment: opt(z.string().max(80), search.assessment),
    item: opt(z.string().uuid(), search.item),
    type: opt(z.enum(['assignment', 'quiz', 'question', 'material']), search.type),
  }
}

/** The Add classroom page's URL state: the grade the classroom is for, from a grade's Add first class link. */
export interface ClassroomCreateSearch {
  grade?: string
}

export function parseClassroomCreateSearch(search: Record<string, unknown>): ClassroomCreateSearch {
  const grade = opt(z.string().regex(/^[A-Za-z0-9-]{1,8}$/), search.grade)
  return grade ? { grade } : {}
}
