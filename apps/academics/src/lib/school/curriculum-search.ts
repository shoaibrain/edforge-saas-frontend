import { z } from 'zod'
import { GRADE_BANDS, type CourseCheck, type GradeBand } from './curriculum'

/**
 * The Curriculum module's URL state (/curriculum?…). Courses is the default
 * tab, so it has no `tab`. Anything that does not parse is dropped.
 */
export interface CurriculumModuleSearch {
  tab?: 'courses' | 'grade-levels' | 'standards'
  band?: GradeBand
  check?: CourseCheck
}

const opt = <T extends z.ZodTypeAny>(schema: T, value: unknown) => schema.optional().catch(undefined).parse(value) as z.infer<T> | undefined

export function parseCurriculumSearch(search: Record<string, unknown>): CurriculumModuleSearch {
  return {
    tab: opt(z.enum(['courses', 'grade-levels', 'standards']), search.tab),
    band: opt(z.enum(GRADE_BANDS as unknown as [GradeBand, ...GradeBand[]]), search.band),
    check: opt(z.enum(['no_subject', 'outside_grades', 'duplicate', 'test']), search.check),
  }
}
