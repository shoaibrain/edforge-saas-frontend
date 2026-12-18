import { useCallback, useMemo, useState } from 'react'
import { usePermission, useResourcePermissions } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { schoolToday } from '@edforge/date-utils'
import { useIsPhone } from '@edforge/ui'
import type { StudentListInclude, StudentListItemDto, StudentResponseDto } from '@aibrains/shared-types'
import { useDuplicateCandidates } from '../../../hooks/useStudents'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { useCurrentAcademicYear, useGradingPeriods } from '../../../hooks/useSchool'
import { useMovements } from '../../../hooks/useEnrollments'
import type { StudentListView } from '../../../services/academics.service'
import { pickTerm, periodId, type ProgressPeriod } from '../../../lib/progress'
import { duplicateIndex } from '../../../lib/school/students'
import {
  classSections,
  registerSectionOf,
  reviewReasons,
  sectionsPerGrade,
  termAttendance,
  type ClassSection,
  type ReviewReason,
  type TermAttendance,
} from '../../../lib/school/students-list'
import { useAllStudents } from './useStudentsData'

export interface StudentRow {
  id: string
  student: StudentResponseDto
  name: string
  grade: string
  section: ClassSection | null
  attendance: TermAttendance | null
  review: ReviewReason[]
  /** Null while the year's exits are unknown. */
  leftThisYear: boolean | null
  duplicateOf: string | null
}

export interface StudentsList {
  rows: StudentRow[]
  /** The server's count, ahead of the pages still on their way. */
  total: number | null
  perGrade: ReadonlyMap<string, number>
  sections: ReadonlyMap<string, ClassSection>
  termName: string | null
  yearId: string | null
  attendanceOn: boolean
  loading: boolean
  error: unknown
  retry: () => void
  /** The list came from this device's cache while a read failed. */
  stale: boolean
  updatedAt: number
  /** Read the year's exits now (a phone waits until "Left" is asked for). */
  loadExits: () => void
}

function studentDisplayName(s: Pick<StudentResponseDto, 'firstName' | 'lastName' | 'preferredName' | 'fullName'>): string {
  return s.fullName || [s.preferredName || s.firstName, s.lastName].filter(Boolean).join(' ')
}

export function useStudentsList(schoolId: string): StudentsList {
  const today = schoolToday(getSchoolContext().resolvedSettings?.timezone)
  const year = useCurrentAcademicYear(schoolId)
  const yearId = year.data?.yearId ?? null
  const periods = useGradingPeriods(schoolId, yearId ?? '', !!yearId)
  const periodList = (periods.data ?? []) as unknown as ProgressPeriod[]
  const termId = periodList.length ? pickTerm(periodList, today) : null
  const termName = periodList.find((p) => periodId(p) === termId)?.name ?? null

  const attendanceOn = usePermission('view', 'attendance', schoolId)
  const schedulingOn = usePermission('view', 'scheduling', schoolId)
  const viewReady = !!schoolId && !year.isLoading && (!yearId || !periods.isLoading)
  const view = useMemo<StudentListView>(() => {
    const include: StudentListInclude[] = []
    if (schedulingOn) include.push('sections')
    if (attendanceOn) include.push('attendanceRate')
    return { include, academicYearId: yearId ?? undefined, termId: termId ?? undefined }
  }, [attendanceOn, schedulingOn, yearId, termId])
  const roster = useAllStudents(schoolId, view, viewReady)

  const { sections: yearSections, isLoading: sectionsLoading } = useAllSchoolSections(schoolId, schedulingOn ? yearId ?? undefined : undefined)
  const sections = useMemo(() => classSections(yearSections), [yearSections])
  const perGrade = useMemo(() => sectionsPerGrade(sections.values()), [sections])

  const canAdd = !!useResourcePermissions('students').create
  const candidates = useDuplicateCandidates(schoolId, canAdd)
  const duplicates = useMemo(() => duplicateIndex(candidates.groups), [candidates.groups])

  const yearStart = year.data?.startDate?.slice(0, 10) ?? ''
  const yearEnd = year.data?.endDate?.slice(0, 10) ?? ''
  const movesTo = yearEnd && yearEnd < today ? yearEnd : today
  const canSeeMovements = !!useResourcePermissions('enrollment').view
  // A phone reads the year's exits only once "Left" is asked for (its request budget); until then "Left" has no count.
  const phone = useIsPhone()
  const [exitsAsked, setExitsAsked] = useState(false)
  const loadExits = useCallback(() => setExitsAsked(true), [])
  const moves = useMovements(schoolId, yearStart, movesTo, canSeeMovements && (!phone || exitsAsked) && !!yearStart && yearStart <= movesTo)
  const exits = useMemo(() => (moves.isLoading || moves.error ? null : new Set(moves.items.filter((m) => m.kind === 'exit').map((m) => m.studentId))), [moves.items, moves.isLoading, moves.error])

  const rows = useMemo<StudentRow[]>(() => {
    const items = roster.students as unknown as StudentListItemDto[]
    return items.map((item) => {
      const s = item as unknown as StudentResponseDto
      const sectionIds = item.sections?.map((x) => x.sectionId) ?? []
      const section = registerSectionOf(sectionIds, s.currentGradeLevel, sections)
      const dup = duplicates.get(s.studentId)
      return {
        id: s.studentId,
        student: s,
        name: studentDisplayName(s),
        grade: s.currentGradeLevel,
        section,
        attendance: attendanceOn ? termAttendance(item.attendanceRate) : null,
        review: reviewReasons(s, { hasClass: schedulingOn && yearId && item.sections ? sectionIds.length > 0 : null, duplicate: !!dup }),
        leftThisYear: exits ? exits.has(s.studentId) : null,
        duplicateOf: dup?.otherIds.at(0) ?? null,
      }
    })
  }, [roster.students, sections, duplicates, attendanceOn, schedulingOn, yearId, exits])

  return {
    rows,
    total: roster.total,
    perGrade,
    sections,
    termName,
    yearId,
    attendanceOn,
    loading: roster.loading || (schedulingOn && !!yearId && sectionsLoading),
    error: roster.error,
    retry: () => {
      if (year.error) void year.refetch()
      if (periods.error) void periods.refetch()
      roster.retry()
    },
    stale: roster.error != null && roster.students.length > 0,
    updatedAt: roster.updatedAt,
    loadExits,
  }
}
