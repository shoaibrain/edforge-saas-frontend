/**
 * Student: the roster, one student, and the student's family. The person and
 * their enrollment are two records; the server joins them on these reads.
 */
import type {
  CreateStudentLoginDto,
  HistoricalStudentDto,
  StudentAttendanceSummaryDto,
  StudentDescriptorPatchDto,
  StudentFamilyViewDto,
  StudentGradesResponseDto,
  StudentListInclude,
  StudentListResponseDto,
  StudentListSort,
  StudentLoginResultDto,
  StudentProfileResponseDto,
  StudentResponseDto,
  StudentSectionResponseDto,
  UpdateStudentDto,
} from '@aibrains/shared-types'
import { apiGet, apiPatch, apiPost } from '../../index'
import { asStaff, given, metaFor, seg, useKindPages, useKindRead, useKindWrite, withSchool, type Access, type Id, type ListPage } from './read'
import type { DuplicateGroup } from './unpublished'

const BASE = '/academics/students'

export interface StudentListQuery {
  search?: string
  gradeLevel?: string
  status?: string
  sectionId?: string
  absentToday?: boolean
  backToday?: boolean
  feeOverdue?: boolean
  tagId?: string
  groupId?: string
  sort?: StudentListSort
  include?: StudentListInclude[]
  /** Year or term that `include` answers for. */
  academicYearId?: string
  termId?: string
  limit?: number
}

export const studentKindKeys = {
  duplicates: (schoolId: Id) => ['students', 'duplicates', schoolId] as const,
  list: (schoolId: Id, query: StudentListQuery, role?: string) => ['students', 'pages', schoolId, query, role ?? null] as const,
  record: (schoolId: Id, studentId: Id, part: string, role?: string) => ['students', 'record', schoolId, studentId, part, role ?? null] as const,
}

const touched = [['students'], ['enrollments'], ['families'], ['sections']]

/** The roster, searched and filtered by the server. `total` counts every match, not the rows read so far. */
export function useStudentList(schoolId: Id, query: StudentListQuery = {}, { canRead, role }: Access = {}) {
  const { include, ...rest } = query
  return useKindPages({
    queryKey: studentKindKeys.list(schoolId, query, role),
    fetch: (cursor) => apiGet<StudentListResponseDto>(BASE, given({ schoolId, ...rest, include: include?.join(','), total: true, cursor }), metaFor(role)),
    ready: !!schoolId, canRead,
  })
}

function useStudentPart<T>(schoolId: Id, studentId: Id, part: string, path: string, params: object, { canRead, role }: Access) {
  return useKindRead({
    queryKey: studentKindKeys.record(schoolId, studentId, part, role),
    fetch: () => apiGet<T>(`${BASE}/${seg(studentId ?? '')}${path}`, given({ schoolId, ...params }), metaFor(role)),
    ready: !!schoolId && !!studentId, canRead,
  })
}

/** The student. Someone who has left the school comes back as the shorter historical record. */
export function useStudentRecord(schoolId: Id, studentId: Id, access: Access = {}) {
  return useStudentPart<StudentResponseDto | HistoricalStudentDto>(schoolId, studentId, 'student', '', {}, access)
}

/** The record page's first read: the student with enrollment, attendance and grades beside them. */
export function useStudentProfile(schoolId: Id, studentId: Id, access: Access = {}) {
  return useStudentPart<StudentProfileResponseDto>(schoolId, studentId, 'profile', '/profile', {}, access)
}

/** The student's family and the brothers and sisters at the school. */
export function useStudentFamilyView(schoolId: Id, studentId: Id, access: Access = {}) {
  return useStudentPart<StudentFamilyViewDto>(schoolId, studentId, 'family', '/family', {}, access)
}

export function useStudentClasses(schoolId: Id, studentId: Id, academicYearId?: string, access: Access = {}) {
  return useStudentPart<StudentSectionResponseDto[]>(schoolId, studentId, `sections:${academicYearId ?? ''}`, '/sections', { academicYearId }, access)
}

/** One student's days present, absent and late over a year. */
export function useStudentAttendanceSummary(schoolId: Id, studentId: Id, academicYearId: Id, access: Access = {}) {
  return useKindRead({
    queryKey: studentKindKeys.record(schoolId, studentId, `attendance:${academicYearId ?? ''}`, access.role),
    fetch: () => apiGet<StudentAttendanceSummaryDto>(`${BASE}/${seg(studentId ?? '')}/attendance/summary`, { schoolId, academicYearId }, metaFor(access.role)),
    ready: !!schoolId && !!studentId && !!academicYearId, canRead: access.canRead,
  })
}

/**
 * One student's term grades, subject by subject. The server sends a family the
 * grades still being worked on too, so for a family only the final ones are kept.
 */
export function useStudentGrades(schoolId: Id, studentId: Id, { academicYearId, termId }: { academicYearId: Id; termId?: string }, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: studentKindKeys.record(schoolId, studentId, `grades:${academicYearId ?? ''}:${termId ?? ''}`, role),
    fetch: async () => {
      const answer = await apiGet<StudentGradesResponseDto>(`${BASE}/${seg(studentId ?? '')}/grades`, given({ schoolId, academicYearId, termId }), metaFor(role))
      const family = role === 'Parent' || role === 'Student'
      return family ? { ...answer, grades: answer.grades.filter((grade) => grade.isFinal), gpa: null } : answer
    },
    ready: !!schoolId && !!studentId && !!academicYearId, canRead,
  })
}

type StudentRef = { studentId: string }
const recordPath = (schoolId: Id, { studentId }: StudentRef, action = '') => withSchool(`${BASE}/${seg(studentId)}${action}`, schoolId ?? '')

export function useSaveStudent(schoolId: Id) {
  return useKindWrite(({ studentId, ...body }: UpdateStudentDto & StudentRef) => apiPatch<StudentResponseDto>(recordPath(schoolId, { studentId }), body, metaFor()), touched)
}

/** The Ed-Fi descriptors on a student: language, sex, race and the like. */
export function useSaveStudentDescriptors(schoolId: Id) {
  return useKindWrite(({ studentId, ...body }: StudentDescriptorPatchDto & StudentRef) => apiPatch<StudentResponseDto>(recordPath(schoolId, { studentId }, '/descriptors'), body, metaFor()), touched)
}

export function useGiveStudentLogin(schoolId: Id) {
  return useKindWrite(({ studentId, ...body }: CreateStudentLoginDto & StudentRef) => apiPost<StudentLoginResultDto>(recordPath(schoolId, { studentId }, '/account'), body, metaFor()), touched)
}

/** Pairs on the roster that may be the same student. */
export function useDuplicateStudents(schoolId: Id, { canRead }: Access = {}) {
  return useKindPages({
    queryKey: studentKindKeys.duplicates(schoolId),
    fetch: (cursor) => apiGet<ListPage<DuplicateGroup>>(`${BASE}/duplicate-candidates`, given({ schoolId, cursor }), asStaff),
    ready: !!schoolId, canRead,
  })
}

/** "Not the same student": the pair is not suggested again. For school leaders. */
export function useDismissDuplicate(schoolId: Id) {
  return useKindWrite((studentIds: [string, string]) => apiPost<{ dismissedAt: string }>(`${BASE}/duplicate-candidates/dismiss`, { schoolId, studentIds }, asStaff), [studentKindKeys.duplicates(schoolId)])
}
