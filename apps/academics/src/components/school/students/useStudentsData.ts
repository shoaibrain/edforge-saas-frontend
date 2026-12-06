/**
 * Everything the Students tabs show: every student in the school (all pages,
 * every status, in the server's name order) with the server's count of them,
 * 30-day attendance for the active ones (50 a call), the low-attendance total,
 * today's marks, how many of this year's classrooms each student is in, family
 * links when families are on, and the server's duplicate candidates for those
 * who may add students. Checks always cover the whole roster.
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
import { useQueries, useQuery } from '@tanstack/react-query'
import { usePermission, useResourcePermissions } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { flattenStudentPages, getTotalFromPages, useDuplicateCandidates, useStudents } from '../../../hooks/useStudents'
import { useAllSchoolSections, useBulkSectionRosters } from '../../../hooks/useSections'
import { useCurrentAcademicYear } from '../../../hooks/useSchool'
import { useAcademicsOverview } from '../../../hooks/useAcademicsOverview'
import { useYearFileLabel, useYearLabel } from '../../../hooks/useYearLabel'
import { familyKeys, useCanListFamilies, useFamilies } from '../../../hooks/useFamily'
import { getAttendanceAlertSummary, getFamilyMembers } from '../../../services/academics.service'
import { dayMarks } from '../../../lib/school/attendance'
import {
  LOW_ATTENDANCE_THRESHOLD,
  LOW_ATTENDANCE_WINDOW_DAYS,
  duplicateIndex,
  statusGroup,
  studentChecks,
  type DuplicateMatch,
  type FamilyRef,
  type StudentCheck,
} from '../../../lib/school/students'
import { duplicatePairs, type DuplicatePair } from '../../../lib/school/merge'
import { useStudentRates } from '../gradebook/useStudentRates'
import { schoolToday, addIsoDays } from '@edforge/date-utils'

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
  rates: ReadonlyMap<string, number>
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
  /** Students under the threshold over the window, from the server's total (alerts list is capped). */
  lowAttendanceTotal: number | null
  todayMarks: TodayMarks | null
  loading: { roster: boolean; rates: boolean; classrooms: boolean; families: boolean; duplicates: boolean }
}

/** NET-5: how long the Students reads stay fresh before a revisit reads again. */
export const STUDENTS_STALE_MS = 5 * 60 * 1000

/**
 * Every student in the school (all pages, every status, in name order), from
 * the same cache entry the Students tabs read. The Reports page needs only
 * this, not the rates, families and checks (NET-5).
 */
export function useAllStudents(schoolId: string): { students: StudentResponseDto[]; total: number | null; loading: boolean; today: string } {
  const today = schoolToday(getSchoolContext().resolvedSettings?.timezone)
  const roster = useStudents({ schoolId, limit: 200, sort: 'name', staleTime: STUDENTS_STALE_MS })
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = roster
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])
  const students = useMemo(() => flattenStudentPages(roster.data) as StudentResponseDto[], [roster.data])
  return { students, total: getTotalFromPages(roster.data) ?? null, loading: roster.isLoading || !!hasNextPage, today }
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
  const { students, total, loading: rosterLoading, today } = useAllStudents(schoolId)
  const from = addIsoDays(today, -LOW_ATTENDANCE_WINDOW_DAYS)

  const { data: year } = useCurrentAcademicYear(schoolId)
  const yearId = year?.yearId ?? null
  const yearLabel = useYearLabel()(year) || null
  const yearFileLabel = useYearFileLabel()(year) || null

  const canViewAttendance = usePermission('view', 'attendance', schoolId)
  const activeIds = useMemo(() => students.filter((s) => statusGroup(s.status) === 'active').map((s) => s.studentId), [students])
  const { rates, isLoading: ratesLoading } = useStudentRates(schoolId, activeIds, from, today, !rosterLoading)

  const alerts = useQuery({
    queryKey: ['attendance', 'alertSummary', schoolId, yearId, LOW_ATTENDANCE_THRESHOLD, from, today],
    queryFn: ({ signal }) => getAttendanceAlertSummary(schoolId, yearId as string, LOW_ATTENDANCE_THRESHOLD, from, today, signal),
    enabled: !!schoolId && !!yearId && canViewAttendance,
    staleTime: STUDENTS_STALE_MS,
  })

  const overview = useAcademicsOverview(schoolId || null, yearId ?? undefined)
  const summary = overview.todayAttendanceSummary
  const todayMarks = useMemo<TodayMarks | null>(() => {
    if (!summary) return null
    const marked = summary.totalRecorded ?? (summary.present ?? 0) + (summary.absent ?? 0) + (summary.excused ?? 0)
    return { ...dayMarks({ present: summary.present ?? 0, absent: summary.absent ?? 0, late: summary.late ?? 0 }), marked, total: summary.totalStudents }
  }, [summary])

  const { sections: sectionRefs, classroomsOf, classrooms } = useStudentClassrooms(schoolId, yearId)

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
    lowAttendanceTotal: alerts.data?.total ?? null,
    todayMarks,
    loading: { roster: rosterLoading, rates: ratesLoading, classrooms: classrooms === null && !!yearId, families: families.isLoading || members.some((m) => m.isLoading), duplicates: canAdd && candidates.isLoading },
  }
}
