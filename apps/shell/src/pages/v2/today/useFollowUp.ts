/**
 * The reads behind the vice principal's "Students to follow up": today's
 * records (no guardian contact) and leave requests, then the grade of each student
 * shown, read from their classes: the student record itself carries contacts and medical
 * information, so it is never read here. The day's records are the daily
 * register only, where a late mark on a class sheet counts as present, so how
 * many came late, and whether everyone is marked, come from the day's overview
 * (already read by the page).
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
  /**
   * `certain` false: leave couldn't be read, so only "no reason recorded" can be said.
   * `complete`: every class that takes attendance has marked every student.
   * `listed` is how many of the absent and late are on the daily register, so on the students list.
   * `unlisted`: the day counts more absent than the register names, so nothing is said of them all.
   */
  | { state: 'ready'; day: FollowUpDay; certain: boolean; complete: boolean; listed: number; unlisted?: boolean; shown: { studentId: string; name: string; grade?: string }[] }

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
  if (register.state === 'loading') return { state: 'loading' }
  const overview = register.data?.sectionCompletion && !register.data.sectionCompletion.unavailable ? register.data : undefined
  const sheets = overview?.todaySummary
  // Without it, lateness is only partly known, and "nobody is late" not at all.
  if (!sheets && day.absent === 0) return { state: 'failed', retry: register.refetch }
  const found = {
    ...day,
    absent: Math.max(day.absent, sheets ? sheets.absent + sheets.excused : 0),
    late: sheets ? Math.max(day.late, sheets.late) : 0,
  }
  // "Nobody is out" is said only once some class has taken attendance.
  if (found.absent === 0 && found.late === 0 && overview!.sectionCompletion.sectionsWithAttendance === 0) return { state: 'none-marked' }
  const due = overview?.sectionCompletion.sections.filter((s) => (s.expected ?? s.keepsDailyRegister) !== false) ?? []
  const complete = due.length > 0 && due.every((s) => (s.expected ?? s.keepsDailyRegister) === true && s.recordedCount >= s.studentCount)
  const gradeName = (code: string) => grading.labels[code]?.en ?? grading.options.find((o) => o.value === code)?.label ?? code
  return { state: 'ready', day: found, certain: leave.certain, complete, listed: day.absent + day.late, unlisted: found.absent > day.absent, shown: first.map((s, i) => ({ ...s, grade: grades[i]?.data ? gradeName(grades[i]!.data!) : undefined })) }
}
