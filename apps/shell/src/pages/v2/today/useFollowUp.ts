/**
 * The reads behind the vice principal's "Students to follow up": today's
 * records (no guardian contact) and leave requests, then the grade of each student
 * shown, read from their classes: the student record itself carries contacts and medical
 * information, so it is never read here. The day's
 * overview (already read by the page) says whether any class has taken attendance.
 */
import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { apiGet } from '@edforge/api-client'
import { useSchoolDay, useSchoolOutAndLate, useStudentLeaveToday } from '@edforge/api-client/hooks'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import type { StudentSectionResponseDto } from '@aibrains/shared-types'
import { followUpDay, type FollowUpDay } from './model/follow-up'

const FOLLOW_UP_SHOWN = 3

export type FollowUp =
  | { state: 'off' }
  | { state: 'loading' }
  | { state: 'failed'; retry: () => void }
  /** No class has taken attendance, so nobody is known to be in or out. */
  | { state: 'none-marked' }
  /** `certain` false: leave couldn't be read, so only "no reason recorded" can be said. */
  | { state: 'ready'; day: FollowUpDay; certain: boolean; shown: { studentId: string; name: string; grade?: string }[] }

export function useFollowUp(schoolId: string, today: string, { canRead, yearId }: { canRead: boolean; yearId?: string }): FollowUp {
  const read = useSchoolOutAndLate(schoolId, today, { canRead })
  const register = useSchoolDay(schoolId, yearId, today, { canRead: canRead && !!yearId })
  const grading = useSchoolEnabledGradeOptions(canRead ? schoolId : null)
  const leave = useStudentLeaveToday(schoolId, today, { canRead })
  const day = useMemo(() => (read.data && !leave.loading ? followUpDay(read.data, leave.by) : undefined), [read.data, leave])
  const first = useMemo(() => day?.noWord.slice(0, FOLLOW_UP_SHOWN) ?? [], [day])
  // A grade that can't be read is left off its row; the name still shows.
  const grades = useQueries({
    queries: first.map(({ studentId }) => ({
      queryKey: ['today', 'student-grade', schoolId, yearId, studentId],
      queryFn: async () => (await apiGet<StudentSectionResponseDto[]>(`/academics/students/${studentId}/sections`, { schoolId, academicYearId: yearId })).find((c) => c.currentGradeLevel)?.currentGradeLevel ?? null,
      enabled: !!yearId,
      staleTime: 5 * 60_000,
      retry: false,
    })),
  })

  if (!canRead || read.state === 'off' || read.state === 'missing' || read.state === 'refused') return { state: 'off' }
  if (read.state === 'failed') return { state: 'failed', retry: read.refetch }
  if (!day || grades.some((g) => g.isLoading)) return { state: 'loading' }
  if (day.absent === 0 && day.late === 0) {
    // "Nobody is out" is said only once some class has taken attendance.
    const completion = register.data?.sectionCompletion
    if (register.state === 'loading') return { state: 'loading' }
    if (!completion || completion.unavailable) return { state: 'failed', retry: register.refetch }
    if (completion.sectionsWithAttendance === 0) return { state: 'none-marked' }
  }
  const gradeName = (code: string) => grading.labels[code]?.en ?? grading.options.find((o) => o.value === code)?.label ?? code
  return { state: 'ready', day, certain: leave.certain, shown: first.map((s, i) => ({ ...s, grade: grades[i]?.data ? gradeName(grades[i]!.data!) : undefined })) }
}
