/**
 * The grades a person's calendar is about: a teacher's classes, a student's
 * own, a parent's children. Null for whoever sees every grade.
 */
import type { SectionsSummaryResponseDto } from '@aibrains/shared-types'
import type { QueryClient } from '@tanstack/react-query'
import { apiGet } from '../../../lib/api'
import { roleRequest } from '../../../lib/portal-role'
import { isFor, LEADERS } from './who-sees'

const TEN_MINUTES = 10 * 60 * 1000

interface Graded {
  items: { currentGradeLevel?: string }[]
}

export async function ownGrades(client: QueryClient, schoolId: string, personas: readonly string[]): Promise<string[] | null> {
  if (isFor(personas, LEADERS)) return null
  const reads: Promise<(string | undefined)[]>[] = []
  if (personas.includes('teacher'))
    reads.push(client.fetchQuery({ queryKey: ['calendar', 'grades-taught', schoolId], queryFn: async ({ signal }) => (await apiGet<SectionsSummaryResponseDto>('/academics/sections/summary', { schoolId, teacher: 'me' }, { signal })).items.map((section) => section.gradeLevel), staleTime: TEN_MINUTES }))
  // The page already reads both of these, so they are asked for once (useParentChildren, useStudentIdentity).
  if (personas.includes('parent'))
    reads.push(client.fetchQuery({ queryKey: ['parent-children', schoolId], queryFn: async () => (await apiGet<Graded>('/academics/students', { schoolId, limit: 50 }, roleRequest('Parent'))).items ?? [], staleTime: TEN_MINUTES }).then((children) => children.map((child) => child.currentGradeLevel)))
  if (personas.includes('student')) {
    const own = client.fetchQuery({ queryKey: ['student-identity', schoolId], queryFn: async () => (await apiGet<Graded>('/academics/students', { schoolId, limit: 1 }, roleRequest('Student'))).items?.[0] ?? null, staleTime: TEN_MINUTES })
    reads.push(own.then((student) => [student?.currentGradeLevel]))
  }
  if (reads.length === 0) return null
  return [...new Set((await Promise.all(reads)).flat().flatMap((grade) => grade ?? []))]
}
