/**
 * A course's grade levels: a classroom's grade is its course's. Read every
 * page once, because the section list only carries the course id.
 */
import { apiGet } from '@/lib/api'

export interface CourseGrades {
  courseId: string
  gradeLevels?: string[]
}

export async function getCourseGrades(schoolId: string): Promise<CourseGrades[]> {
  const all: CourseGrades[] = []
  let cursor: string | undefined
  for (let i = 0; i < 20; i++) {
    const page = await apiGet<{ items: CourseGrades[]; hasMore?: boolean; lastEvaluatedKey?: string }>('/academics/courses', {
      schoolId,
      limit: 200,
      ...(cursor ? { cursor } : {}),
    })
    all.push(...page.items.map((c) => ({ courseId: c.courseId, gradeLevels: c.gradeLevels })))
    cursor = page.hasMore ? page.lastEvaluatedKey : undefined
    if (!cursor) break
  }
  return all
}
