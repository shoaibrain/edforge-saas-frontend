/**
 * Everything the Students tabs show: every student in the school (all pages,
 * every status, in the server's name order) with the server's count of them,
 * today's marks, family links when families are on, and the server's duplicate
 * candidates for those who may add students. Checks always cover the whole
 * roster.
 *
 * A1 (edforge#1615): each row comes with this year's classrooms and its
 * term-to-date attendance rate (`include=sections,attendanceRate`, with the
 * current year and term), so the list makes no roster or trend reads, and the
 * low-attendance count is counted from the rows (Q7). A reader without
 * `attendance:view` asks for the classrooms alone and sees no attendance.
 *
 * The list carries `hasPhone` for each guardian instead of the phone, which is
 * what the no-phone check reads.
 *
 * NET-2/NET-5 (#752): the families come with their member student ids in the
 * one list read (`includeMembers=true`), not one members read per family; a
 * family the list gives without them (an older server) is still read on its
 * own. The reads stay fresh for 5 minutes and carry React Query's signal, so
 * leaving the page cancels what is still in flight.
 */
import { useEffect, useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { usePermission, useResourcePermissions } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import type { StudentListInclude, StudentListItemDto, StudentResponseDto } from '@aibrains/shared-types'
import { flattenStudentPages, getTotalFromPages, useDuplicateCandidates, useStudents } from '../../../hooks/useStudents'
import { useAllSchoolSections, useBulkSectionRosters } from '../../../hooks/useSections'
import { useCurrentAcademicYear, useGradingPeriods } from '../../../hooks/useSchool'
import { useAcademicsOverview } from '../../../hooks/useAcademicsOverview'
import { useYearFileLabel, useYearLabel } from '../../../hooks/useYearLabel'
import { familyKeys, useCanListFamilies, useFamilies } from '../../../hooks/useFamily'
import { getFamilyMembers, type StudentListView } from '../../../services/academics.service'
import { dayMarks } from '../../../lib/school/attendance'
import {
  LOW_ATTENDANCE_THRESHOLD,
  duplicateIndex,
  statusGroup,
  studentChecks,
  type DuplicateMatch,
  type FamilyRef,
  type StudentCheck,
} from '../../../lib/school/students'
import { duplicatePairs, type DuplicatePair } from '../../../lib/school/merge'
import { pickTerm, type ProgressPeriod } from '../../../lib/progress'
import { schoolToday } from '@edforge/date-utils'

export interface TodayMarks {
  present: number
  absent: number
  late: number
  marked: number
  total: number
}

export interface ClassroomRef {
  sectionId: string
  title: string
}

export interface FamilyEntry {
  familyId: string
  name: string
  contact: { name: string; phone?: string }
  studentIds: string[]
}

export interface StudentsData {
  students: StudentResponseDto[]
  /** The server's count of student records, every status; null until the first page arrives. */
  total: number | null
  today: string
  yearId: string | null
  /** The year as captions show it ("2083"), not its generated name. */
  yearLabel: string | null
  /** The same year in ASCII digits, for the export file name. */
  yearFileLabel: string | null
  /** Term-to-date attendance by active student; a student with no recorded day has none. */
  rates: ReadonlyMap<string, number>
  /** False for a reader without `attendance:view`: the list shows no attendance at all. */
  attendanceOn: boolean
  classrooms: ReadonlyMap<string, number> | null
  /** This year's classrooms by student, and every classroom of the year, by title. */
  classroomsOf: ReadonlyMap<string, ClassroomRef[]>
  sections: ClassroomRef[]
  duplicates: ReadonlyMap<string, DuplicateMatch>
  /** The server's candidate pairs to review; empty for a reader who can't add students. */
  duplicatePairs: DuplicatePair[]
  duplicatesFailed: boolean
  retryDuplicates: () => void
  familyOf: ReadonlyMap<string, FamilyRef>
  /** Linked families with their primary contact and member student IDs (empty when families are off). */
  families: FamilyEntry[]
  familiesOn: boolean
  checksOf: (s: StudentResponseDto) => StudentCheck[]
  todayMarks: TodayMarks | null
  /** The list read failed (the shared error envelope); the tab says so and offers a retry. */
  rosterError: unknown
  retryRoster: () => void
  loading: { roster: boolean; rates: boolean; classrooms: boolean; families: boolean; duplicates: boolean }
}

/** NET-5: how long the Students reads stay fresh before a revisit reads again. */
export const STUDENTS_STALE_MS = 5 * 60 * 1000

/**
 * Every student in the school (all pages, every status, in name order), from
 * the same cache entry the Students tabs read. The Reports page needs only
 * this, not the rates, families and checks (NET-5).
 */
export function useAllStudents(
  schoolId: string,
  view?: StudentListView,
  enabled = true,
): { students: StudentResponseDto[]; total: number | null; loading: boolean; today: string; error: unknown; retry: () => void } {
  const today = schoolToday(getSchoolContext().resolvedSettings?.timezone)
  const roster = useStudents({ schoolId, limit: 200, sort: 'name', staleTime: STUDENTS_STALE_MS, view, enabled })
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = roster
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !roster.isFetchNextPageError) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, roster.isFetchNextPageError])
  const students = useMemo(() => flattenStudentPages(roster.data) as StudentResponseDto[], [roster.data])
  const loading = !enabled || roster.isLoading || (!!hasNextPage && !roster.isError)
  return { students, total: getTotalFromPages(roster.data) ?? null, loading, today, error: roster.error, retry: () => void roster.refetch() }
}

/** The include a reader may ask for: the attendance rate only with `attendance:view`. */
export function studentListInclude(canViewAttendance: boolean): StudentListInclude[] {
  return canViewAttendance ? ['sections', 'attendanceRate'] : ['sections']
}

/**
 * This year's classrooms and who is in each, by student. `enabled: false`
 * reads nothing (the Reports page reads them only for a list by classroom).
 */
export function useStudentClassrooms(
  schoolId: string,
  yearId: string | null,
  enabled = true,
): { sections: ClassroomRef[]; classroomsOf: ReadonlyMap<string, ClassroomRef[]>; classrooms: ReadonlyMap<string, number> | null; loading: boolean } {
  const { sections, isLoading: sectionsLoading } = useAllSchoolSections(schoolId, enabled ? yearId ?? undefined : undefined)
  const sectionIds = useMemo(() => (enabled ? sections.map((s) => s.sectionId) : []), [enabled, sections])
  const rosters = useBulkSectionRosters(sectionIds, schoolId)
  const rostersStamp = rosters.map((r) => r.dataUpdatedAt).join(',')
  const rostersLoading = rosters.some((r) => r.isLoading)
  const sectionRefs = useMemo<ClassroomRef[]>(
    () =>
      sections
        .map((x) => ({ sectionId: x.sectionId, title: x.sectionName || `${x.courseName || x.courseCode || ''} ${x.sectionNumber ?? ''}`.trim() }))
        .sort((a, b) => a.title.localeCompare(b.title)),
    [sections],
  )
  const classroomsOf = useMemo(() => {
    const map = new Map<string, ClassroomRef[]>()
    rosters.forEach((r, i) => {
      const ref = sectionRefs.find((x) => x.sectionId === sectionIds.at(i))
      if (!ref) return
      for (const st of r.data?.students ?? []) map.set(st.studentId, [...(map.get(st.studentId) ?? []), ref])
    })
    return map
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionRefs, rostersStamp])
  const classrooms = useMemo(() => {
    if (!enabled || !yearId || sectionsLoading || rostersLoading) return null
    return new Map([...classroomsOf].map(([id, list]) => [id, list.length]))
  }, [enabled, yearId, sectionsLoading, rostersLoading, classroomsOf])
  return { sections: sectionRefs, classroomsOf, classrooms, loading: enabled && !!yearId && (sectionsLoading || rostersLoading) }
}

export function useStudentsData(schoolId: string): StudentsData {
  const today = schoolToday(getSchoolContext().resolvedSettings?.timezone)
  const { data: year, isLoading: yearLoading } = useCurrentAcademicYear(schoolId)
  const yearId = year?.yearId ?? null
  const yearLabel = useYearLabel()(year) || null
  const yearFileLabel = useYearFileLabel()(year) || null
  const periods = useGradingPeriods(schoolId, yearId ?? '', !!yearId)
  const termId = periods.data?.length ? pickTerm(periods.data as unknown as ProgressPeriod[], today) : null

  // One list read, asked once the year and term are known so its cache entry is stable.
  const canViewAttendance = usePermission('view', 'attendance', schoolId)
  const viewReady = !!schoolId && !yearLoading && (!yearId || !periods.isLoading)
  const view = useMemo<StudentListView>(
    () => ({ include: studentListInclude(canViewAttendance), academicYearId: yearId ?? undefined, termId: termId ?? undefined }),
    [canViewAttendance, yearId, termId],
  )
  const roster = useAllStudents(schoolId, view, viewReady)
  const { students, total, loading: rosterLoading } = roster
  const rows = students as unknown as StudentListItemDto[]

  const rates = useMemo(() => {
    const map = new Map<string, number>()
    if (!canViewAttendance) return map
    for (const r of rows) {
      const rate = r.attendanceRate?.rate
      if (rate !== null && rate !== undefined && statusGroup(r.status) === 'active') map.set(r.studentId, Math.min(100, rate))
    }
    return map
  }, [rows, canViewAttendance])
  const classroomsOf = useMemo(() => {
    const map = new Map<string, ClassroomRef[]>()
    for (const r of rows) {
      if (r.sections?.length) map.set(r.studentId, r.sections.map((x) => ({ sectionId: x.sectionId, title: x.sectionName || x.sectionNumber })))
    }
    return map
  }, [rows])
  const classrooms = useMemo(() => {
    if (!yearId || rosterLoading) return null
    return new Map(rows.map((r) => [r.studentId, r.sections?.length ?? 0]))
  }, [yearId, rosterLoading, rows])

  const overview = useAcademicsOverview(schoolId || null, yearId ?? undefined)
  const summary = overview.todayAttendanceSummary
  const todayMarks = useMemo<TodayMarks | null>(() => {
    if (!summary) return null
    const marked = summary.totalRecorded ?? (summary.present ?? 0) + (summary.absent ?? 0) + (summary.excused ?? 0)
    return { ...dayMarks({ present: summary.present ?? 0, absent: summary.absent ?? 0, late: summary.late ?? 0 }), marked, total: summary.totalStudents }
  }, [summary])

  // This year's classrooms by title, for "Put in a classroom" (one read; the rows carry who is in which).
  const { sections: yearSections } = useAllSchoolSections(schoolId, yearId ?? undefined)
  const sectionRefs = useMemo<ClassroomRef[]>(
    () =>
      yearSections
        .map((x) => ({ sectionId: x.sectionId, title: x.sectionName || `${x.courseName || x.courseCode || ''} ${x.sectionNumber ?? ''}`.trim() }))
        .sort((a, b) => a.title.localeCompare(b.title)),
    [yearSections],
  )

  const families = useFamilies(schoolId, { limit: 200, includeMembers: true }, { enabled: !!schoolId, staleTime: STUDENTS_STALE_MS })
  const familiesOn = useCanListFamilies(schoolId) && !families.isError
  const familyList = useMemo(() => families.data?.items ?? [], [families.data])
  // Only a family listed without its member ids is read on its own.
  const unlisted = useMemo(() => familyList.filter((f) => !Array.isArray(f.memberStudentIds)), [familyList])
  const members = useQueries({
    queries: unlisted.map((f) => ({
      queryKey: familyKeys.members(schoolId, f.id),
      queryFn: ({ signal }: { signal: AbortSignal }) => getFamilyMembers(schoolId, f.id, signal),
      staleTime: STUDENTS_STALE_MS,
    })),
  })
  const membersStamp = members.map((m) => m.dataUpdatedAt).join(',')
  const familyEntries = useMemo<FamilyEntry[]>(() => {
    const read = new Map(unlisted.map((f, i) => [f.id, (members.at(i)?.data?.items ?? []).map((m) => m.studentId)]))
    return familyList.map((f) => ({
      familyId: f.id,
      name: f.name,
      contact: { name: f.primaryContact.name, phone: f.primaryContact.phone },
      studentIds: f.memberStudentIds ?? read.get(f.id) ?? [],
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [familyList, unlisted, membersStamp])
  const familyOf = useMemo(() => {
    const map = new Map<string, FamilyRef>()
    for (const f of familyEntries) for (const id of f.studentIds) map.set(id, { familyId: f.familyId, name: f.name })
    return map
  }, [familyEntries])

  const canAdd = !!useResourcePermissions('students').create
  const candidates = useDuplicateCandidates(schoolId, canAdd)
  const duplicates = useMemo(() => duplicateIndex(candidates.groups), [candidates.groups])
  const pairs = useMemo(() => duplicatePairs(candidates.groups), [candidates.groups])
  const checksOf = useMemo(() => {
    const cache = new Map<string, StudentCheck[]>()
    return (s: StudentResponseDto) => {
      let c = cache.get(s.studentId)
      if (!c) {
        c = studentChecks(s, { rates, classrooms, duplicates, threshold: LOW_ATTENDANCE_THRESHOLD })
        cache.set(s.studentId, c)
      }
      return c
    }
  }, [rates, classrooms, duplicates])

  return {
    students,
    total,
    today,
    yearId,
    yearLabel,
    yearFileLabel,
    rates,
    attendanceOn: canViewAttendance,
    classrooms,
    classroomsOf,
    sections: sectionRefs,
    duplicates,
    duplicatePairs: pairs,
    duplicatesFailed: canAdd && candidates.isError,
    retryDuplicates: () => void candidates.refetch(),
    familyOf,
    families: familyEntries,
    familiesOn,
    checksOf,
    todayMarks,
    rosterError: roster.error,
    retryRoster: roster.retry,
    loading: { roster: rosterLoading, rates: rosterLoading && canViewAttendance, classrooms: classrooms === null && !!yearId, families: families.isLoading || members.some((m) => m.isLoading), duplicates: canAdd && candidates.isLoading },
  }
}
