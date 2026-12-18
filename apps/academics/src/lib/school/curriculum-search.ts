import { z } from 'zod'
import { GRADE_BANDS, type GradeBand, type GradeFocus } from './curriculum'

/**
 * The Curriculum module's URL state (/curriculum?…). Courses is the default
 * tab, so it has no `tab`. Anything that does not parse is dropped.
 */
export interface CurriculumModuleSearch {
  tab?: 'courses' | 'grade-levels' | 'standards'
  band?: GradeBand
  gfocus?: GradeFocus
  who?: 'students'
  grade?: string
}

const opt = <T extends z.ZodTypeAny>(schema: T, value: unknown) => schema.optional().catch(undefined).parse(value) as z.infer<T> | undefined

export function parseCurriculumSearch(search: Record<string, unknown>): CurriculumModuleSearch {
  return {
    tab: opt(z.enum(['courses', 'grade-levels', 'standards']), search.tab),
    band: opt(z.enum(GRADE_BANDS as unknown as [GradeBand, ...GradeBand[]]), search.band),
    gfocus: opt(z.enum(['nocourse', 'gap', 'empty']), search.gfocus),
    who: opt(z.enum(['students']), search.who),
    // A plain ?grade=4 reaches here as the number 4.
    grade: opt(z.coerce.string().min(1).max(20), search.grade),
  }
}
