import { useCallback, useMemo, useState } from 'react'
import { usePermission, useResourcePermissions } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { schoolDayOf, schoolToday } from '@edforge/date-utils'
import { useIsPhone } from '@edforge/ui'
import type { StudentListInclude, StudentListItemDto, StudentResponseDto } from '@aibrains/shared-types'
import { useDuplicateCandidates } from '../../../hooks/useStudents'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { useCurrentAcademicYear, useGradingPeriods } from '../../../hooks/useSchool'
import { useMovements, useEnrollmentSummary } from '../../../hooks/useEnrollments'
import type { StudentListView } from '../../../services/academics.service'
import { pickTerm, periodId, type ProgressPeriod } from '../../../lib/progress'
import { duplicateIndex } from '../../../lib/school/students'
import { defaultKeep, duplicatePairs, type DuplicatePair } from '../../../lib/school/merge'
import {
  classSections,
  joinedDay,
  registerSectionOf,
  rollEntryDay,
  reviewReasons,
  sectionsPerGrade,
  termAttendance,
  type ClassSection,
  type EntrySource,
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
  /** The day a student admitted this year started ("2026-08-24"); null for anyone here before the year began, or entered with the school's roll. */
  joined: string | null
  /** The day this record was made, in the school's calendar: what a second record is told apart by. */
  added: string | null
  /** In the To fix preset: the pair this record belongs to, and whether it is the record kept. */
  pair: { key: string; kept: boolean } | null
}

export interface StudentPair extends DuplicatePair {
  keptId: string
}

export interface StudentsList {
  rows: StudentRow[]
  /** The server's count, ahead of the pages still on their way. */
  total: number | null
  perGrade: ReadonlyMap<string, number>
  sections: ReadonlyMap<string, ClassSection>
  termName: string | null
  yearId: string | null
  /** Students enrolled this year, as Academics and Today count them: null while it loads, undefined when it can't be read (the list then counts its own active rows). */
  enrolled: number | null | undefined
  attendanceOn: boolean
  loading: boolean
  error: unknown
  retry: () => void
  /** The list came from this device's cache while a read failed. */
  stale: boolean
  updatedAt: number
  /** Records that may be the same child, strongest first; empty for a reader who can't edit students. */
  pairs: StudentPair[]
  /** Read the year's exits now (a phone waits until "Left" is asked for). */
  loadExits: () => void
}

function studentDisplayName(s: Pick<StudentResponseDto, 'firstName' | 'lastName' | 'preferredName' | 'fullName'>): string {
  return s.fullName || [s.preferredName || s.firstName, s.lastName].filter(Boolean).join(' ')
}

export function useStudentsList(schoolId: string): StudentsList {
  const timezone = getSchoolContext().resolvedSettings?.timezone
  const today = schoolToday(timezone)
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

  // Possible duplicates are read and dismissed with students:edit (edforge #2450), which the vice principal holds too.
  const canFix = !!useResourcePermissions('students').edit
  const candidates = useDuplicateCandidates(schoolId, canFix)
  const duplicates = useMemo(() => duplicateIndex(candidates.groups), [candidates.groups])
  const pairs = useMemo<StudentPair[]>(() => {
    const seen = new Set<string>()
    const out: StudentPair[] = []
    for (const p of duplicatePairs(candidates.groups)) {
      if (p.students.some((s) => seen.has(s.studentId))) continue
      p.students.forEach((s) => seen.add(s.studentId))
      out.push({ ...p, keptId: defaultKeep(p.students) })
    }
    return out
  }, [candidates.groups])
  const pairOf = useMemo(() => {
    const m = new Map<string, { key: string; kept: boolean }>()
    for (const p of pairs) for (const s of p.students) m.set(s.studentId, { key: p.key, kept: s.studentId === p.keptId })
    return m
  }, [pairs])

  const yearStart = year.data?.startDate?.slice(0, 10) ?? ''
  const yearEnd = year.data?.endDate?.slice(0, 10) ?? ''
  const movesTo = yearEnd && yearEnd < today ? yearEnd : today
  const canSeeMovements = !!useResourcePermissions('enrollment').view
  // The one enrolled figure Academics and Today show: enrollment records, not the status on each student record.
  const summary = useEnrollmentSummary({ schoolId, yearId: yearId ?? '', enabled: canSeeMovements })
  // A phone reads the year's exits only once "Left" is asked for (its request budget); until then "Left" has no count.
  const phone = useIsPhone()
  const [exitsAsked, setExitsAsked] = useState(false)
  const loadExits = useCallback(() => setExitsAsked(true), [])
  const moves = useMovements(schoolId, yearStart, movesTo, canSeeMovements && (!phone || exitsAsked) && !!yearStart && yearStart <= movesTo)
  const exits = useMemo(() => (moves.isLoading || moves.error ? null : new Set(moves.items.filter((m) => m.kind === 'exit').map((m) => m.studentId))), [moves.items, moves.isLoading, moves.error])

  const rows = useMemo<StudentRow[]>(() => {
    const items = roster.students as unknown as StudentListItemDto[]
    const rollDay = rollEntryDay(items.map((i) => (i as unknown as StudentResponseDto).enrollmentDate?.slice(0, 10)))
    return items.map((item) => {
      const entered = (item as unknown as StudentResponseDto).enrollmentDate?.slice(0, 10)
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
        joined: joinedDay(entered, (item as { entrySource?: EntrySource }).entrySource, yearStart, rollDay),
        added: schoolDayOf(s.createdAt, timezone),
        pair: pairOf.get(s.studentId) ?? null,
      }
    })
  }, [roster.students, sections, duplicates, pairOf, attendanceOn, schedulingOn, yearId, yearStart, exits, timezone])

  return {
    rows,
    total: roster.total,
    enrolled: canSeeMovements && !summary.error ? (summary.data?.totalEnrolled ?? null) : undefined,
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
    pairs,
    loadExits,
  }
}
