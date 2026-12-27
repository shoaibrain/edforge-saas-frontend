/** Course: what the school teaches, and the offering of it in a term. */
import type { CourseFilterDto, CourseOfferingCopyRequest, CourseOfferingCopyResponse, CourseListResponseDto, CourseOfferingListResponseDto, CourseResponseDto, CourseUsageResponseDto, CreateCourseDto, UpdateCourseDto } from '@aibrains/shared-types'
import { apiDelete, apiGet, apiPatch, apiPost } from '../../index'
import { asStaff, given, seg, useKindPages, useKindRead, useKindWrite, withSchool, type Access, type Id } from './read'
import { useSettledQuery } from '../../settled-term'

const BASE = '/academics/courses'

export type CourseListQuery = Pick<CourseFilterDto, 'gradeLevel' | 'departmentId' | 'subjectArea' | 'archived'> & { search?: string; limit?: number }

export const courseKindKeys = {
  list: (schoolId: Id, query: CourseListQuery) => ['courses', 'pages', schoolId, query] as const,
  record: (schoolId: Id, courseId: Id) => ['courses', 'record', schoolId, courseId] as const,
  usage: (schoolId: Id, academicYearId: Id) => ['courses', 'usage-read', schoolId, academicYearId] as const,
  offerings: (schoolId: Id, query: OfferingQuery) => ['courses', 'offerings', schoolId, query] as const,
}

export interface OfferingQuery {
  courseId?: string
  academicSessionId?: string
}

const touched = [['courses'], ['sections']]

export function useCourseList(schoolId: Id, query: CourseListQuery = {}, { canRead }: Access = {}) {
  const { query: asked, hold } = useSettledQuery(query)
  return useKindPages({
    queryKey: courseKindKeys.list(schoolId, asked),
    fetch: (cursor) => apiGet<CourseListResponseDto>(BASE, given({ schoolId, ...asked, cursor }), asStaff),
    ready: !!schoolId && !hold, canRead,
  })
}

export function useCourseRecord(schoolId: Id, courseId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: courseKindKeys.record(schoolId, courseId),
    fetch: () => apiGet<CourseResponseDto>(`${BASE}/${seg(courseId ?? '')}`, { schoolId }, asStaff),
    ready: !!schoolId && !!courseId, canRead,
  })
}

/** How many classes and students each course has this year. */
export function useCourseUsage(schoolId: Id, academicYearId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: courseKindKeys.usage(schoolId, academicYearId),
    fetch: () => apiGet<CourseUsageResponseDto>(`${BASE}/usage`, { schoolId, academicYearId }, asStaff),
    ready: !!schoolId && !!academicYearId, canRead,
  })
}

export function useCourseOfferings(schoolId: Id, query: OfferingQuery = {}, { canRead }: Access = {}) {
  return useKindPages({
    queryKey: courseKindKeys.offerings(schoolId, query),
    fetch: (cursor) => apiGet<CourseOfferingListResponseDto>('/academics/course-offerings', given({ schoolId, ...query, cursor }), asStaff),
    ready: !!schoolId, canRead,
  })
}

export function useCreateCourse() {
  return useKindWrite((body: CreateCourseDto) => apiPost<CourseResponseDto>(BASE, body, asStaff), touched)
}

export function useSaveCourse(schoolId: Id) {
  return useKindWrite(({ courseId, ...body }: UpdateCourseDto & { courseId: string }) => apiPatch<CourseResponseDto>(withSchool(`${BASE}/${seg(courseId)}`, schoolId ?? ''), body, asStaff), touched)
}

/** Retires a course. Its past classes and grades stay. */
export function useRetireCourse(schoolId: Id) {
  return useKindWrite(({ courseId }: { courseId: string }) => apiDelete<void>(withSchool(`${BASE}/${seg(courseId)}`, schoolId ?? ''), asStaff), touched)
}

/** Offers a grade's courses again in another term. `dryRun: true` changes nothing and says what would be copied and what skipped. */
export function useCopyOfferings(schoolId: Id) {
  return useKindWrite((body: Required<Omit<CourseOfferingCopyRequest, 'schoolId'>>) => apiPost<CourseOfferingCopyResponse>('/academics/course-offerings/copy', { ...body, schoolId }, asStaff), touched)
}
