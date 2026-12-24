/**
 * Section, shown as "class": a course taught to a group of students in a term.
 * Its roster is its own list of links, so a class and its students are two reads.
 */
import { useMemo } from 'react'
import type {
  ClassTeachersResponse,
  BatchEnrollStudentsInSectionDto,
  CloseSectionDto,
  CloseSectionResponseDto,
  CreateLessonDto,
  CreateSectionDto,
  DiaryEntryResponseDto,
  DiaryListDto,
  LessonListDto,
  LessonResponseDto,
  MoveStudentBetweenSectionsDto,
  ReopenSectionDto,
  SaveDiaryEntryDto,
  SectionBatchEnrollResponseDto,
  SectionListResponseDto,
  SectionMoveResponseDto,
  SectionResponseDto,
  SectionRosterResponseDto,
  SectionsSummaryResponseDto,
  SectionStatus,
  UpdateLessonDto,
  UpdateSectionDto,
} from '@aibrains/shared-types'
import { apiGet, apiPatch, apiPost, apiPut } from '../../index'
import { asStaff, given, metaFor, seg, SLOW_MS, useKindPages, useKindRead, useKindWrite, withSchool, type Access, type Id } from './read'
import type { LessonCoverage, LessonPlan } from './unpublished'

const BASE = '/academics/sections'
const quiet = metaFor()

export interface SectionListQuery {
  search?: string
  status?: SectionStatus
  courseId?: string
  teacherId?: string
  academicYearId?: string
  limit?: number
}

export interface SectionsSummaryQuery {
  /** Only the classes the signed-in person teaches. */
  mine?: boolean
  date?: string
  termId?: string
  academicYearId?: string
}

export interface ClassTeacherQuery {
  /** One person's classes; everyone's when left out. */
  staffId?: string
  academicYearId?: string
}

export const sectionKindKeys = {
  classTeachers: (schoolId: Id, query: ClassTeacherQuery) => ['sections', 'class-teachers', schoolId, query] as const,
  coverage: (schoolId: Id, academicYearId: Id) => ['sections', 'lesson-coverage', schoolId, academicYearId] as const,
  list: (schoolId: Id, query: SectionListQuery, role?: string) => ['sections', 'pages', schoolId, query, role ?? null] as const,
  summary: (schoolId: Id, query: SectionsSummaryQuery) => ['sections', 'summary-read', schoolId, query] as const,
  record: (schoolId: Id, sectionId: Id, part: string, role?: string) => ['sections', 'record', schoolId, sectionId, part, role ?? null] as const,
}

const touched = [['sections'], ['students'], ['courses']]

export function useSectionList(schoolId: Id, query: SectionListQuery = {}, { canRead, role }: Access = {}) {
  return useKindPages({
    queryKey: sectionKindKeys.list(schoolId, query, role),
    fetch: (cursor) => apiGet<SectionListResponseDto>(BASE, given({ schoolId, ...query, cursor }), metaFor(role)),
    ready: !!schoolId, canRead,
  })
}

/** Each class with its teacher, how many students it has and whether today's attendance is in. */
export function useSectionsSummary(schoolId: Id, { mine, ...query }: SectionsSummaryQuery = {}, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: sectionKindKeys.summary(schoolId, { mine, ...query }),
    fetch: () => apiGet<SectionsSummaryResponseDto>(`${BASE}/summary`, given({ schoolId, ...query, teacher: mine ? 'me' : undefined }), quiet),
    ready: !!schoolId, canRead,
  })
}

const sectionPath = (sectionId: Id, rest = '') => `${BASE}/${seg(sectionId ?? '')}${rest}`

export function useSectionRecord(schoolId: Id, sectionId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: sectionKindKeys.record(schoolId, sectionId, 'section', role),
    fetch: () => apiGet<SectionResponseDto>(sectionPath(sectionId), { schoolId }, metaFor(role)),
    ready: !!schoolId && !!sectionId, canRead,
  })
}

/** Who is in the class now, or on `date`. */
export function useSectionRoster(schoolId: Id, sectionId: Id, { date, canRead, role }: Access & { date?: string } = {}) {
  return useKindRead({
    queryKey: sectionKindKeys.record(schoolId, sectionId, `roster:${date ?? ''}`, role),
    fetch: () => apiGet<SectionRosterResponseDto>(sectionPath(sectionId, '/students'), given({ schoolId, date }), metaFor(role)),
    ready: !!schoolId && !!sectionId, canRead,
  })
}

/** What was taught and what is planned. */
export function useLessons(schoolId: Id, sectionId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: sectionKindKeys.record(schoolId, sectionId, 'lessons', role),
    fetch: () => apiGet<LessonListDto>(sectionPath(sectionId, '/lessons'), { schoolId }, metaFor(role)),
    ready: !!schoolId && !!sectionId, feature: 'acadLessonLog', canRead,
  })
}

/**
 * A class's lessons on one day, for staff. A lesson counts on the day it was marked taught, or the day it is
 * planned for until then. Empty when the teacher planned nothing. The server keeps a lesson by day and not by
 * period, so a class that meets twice has the same answer for both.
 */
export function useLessonsOn(schoolId: Id, sectionId: Id, day: string, access: Access = {}) {
  const { data, ...read } = useLessons(schoolId, sectionId, access)
  return { ...read, data: useMemo(() => data?.items.filter((l) => (l.coveredOn ?? l.plannedOn) === day), [data, day]) }
}

/** The class's lessons in order: what was taught, what is next and what has slipped. */
export function useLessonPlan(schoolId: Id, sectionId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: sectionKindKeys.record(schoolId, sectionId, 'lesson-plan', role),
    fetch: () => apiGet<LessonPlan>(sectionPath(sectionId, '/lessons/plan'), { schoolId }, metaFor(role)),
    ready: !!schoolId && !!sectionId, feature: 'acadLessonLog', canRead, awaitsRelease: true,
  })
}

/** How far each class is through its plan, for school leaders, a page of classes at a time. Counts only. */
export function useLessonCoverage(schoolId: Id, academicYearId: Id, { canRead }: Access = {}) {
  return useKindPages({
    queryKey: sectionKindKeys.coverage(schoolId, academicYearId),
    fetch: async (cursor) => {
      const { sections, nextCursor } = await apiGet<LessonCoverage>('/academics/lesson-coverage', given({ schoolId, academicYearId, cursor }), asStaff)
      return { items: sections, hasMore: !!nextCursor, lastEvaluatedKey: nextCursor }
    },
    ready: !!schoolId && !!academicYearId, feature: 'acadLessonLog', canRead, awaitsRelease: true,
  })
}

/** Who is class teacher of which classes. Any staff member may ask. */
export function useClassTeachers(schoolId: Id, query: ClassTeacherQuery = {}, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: sectionKindKeys.classTeachers(schoolId, query),
    fetch: () => apiGet<ClassTeachersResponse>(`${BASE}/class-teachers`, given({ schoolId, ...query }), asStaff),
    ready: !!schoolId, canRead, staleTime: SLOW_MS, awaitsRelease: true,
  })
}

/** The class diary between two days. */
export function useDiary(schoolId: Id, sectionId: Id, { from, to }: { from: string; to: string }, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: sectionKindKeys.record(schoolId, sectionId, `diary:${from}:${to}`, role),
    fetch: () => apiGet<DiaryListDto>(sectionPath(sectionId, '/diary'), { schoolId, from, to }, metaFor(role)),
    ready: !!schoolId && !!sectionId, feature: 'acadDiary', canRead,
  })
}

type SectionRef = { sectionId: string }
const writePath = (schoolId: Id, sectionId: string, rest = '') => withSchool(sectionPath(sectionId, rest), schoolId ?? '')

export function useCreateSection() {
  return useKindWrite((body: CreateSectionDto) => apiPost<SectionResponseDto>(BASE, body, quiet), touched)
}

/** Saves a class. Changing the teacher is this write too. */
export function useSaveSection(schoolId: Id) {
  return useKindWrite(({ sectionId, ...body }: UpdateSectionDto & SectionRef) => apiPatch<SectionResponseDto>(writePath(schoolId, sectionId), body, quiet), touched)
}

export function useCloseSection(schoolId: Id) {
  return useKindWrite(({ sectionId, ...body }: CloseSectionDto & SectionRef) => apiPost<CloseSectionResponseDto>(writePath(schoolId, sectionId, '/close'), body, quiet), touched)
}

export function useReopenSection(schoolId: Id) {
  return useKindWrite(({ sectionId, ...body }: ReopenSectionDto & SectionRef) => apiPost<SectionResponseDto>(writePath(schoolId, sectionId, '/reopen'), body, quiet), touched)
}

/** Adds students to a class. The answer says what happened to each one. */
export function useAddStudentsToSection(schoolId: Id) {
  return useKindWrite(({ sectionId, ...body }: BatchEnrollStudentsInSectionDto & SectionRef) => apiPost<SectionBatchEnrollResponseDto>(writePath(schoolId, sectionId, '/students/batch'), body, quiet), touched)
}

export function useMoveStudentToSection(schoolId: Id) {
  return useKindWrite(({ sectionId, studentId, ...body }: MoveStudentBetweenSectionsDto & SectionRef & { studentId: string }) => apiPost<SectionMoveResponseDto>(writePath(schoolId, sectionId, `/students/${seg(studentId)}/move`), body, quiet), touched)
}

export function useAddLesson(schoolId: Id) {
  return useKindWrite(({ sectionId, ...body }: CreateLessonDto & SectionRef) => apiPost<LessonResponseDto>(writePath(schoolId, sectionId, '/lessons'), body, quiet), [['sections']])
}

export function useSaveLesson(schoolId: Id) {
  return useKindWrite(({ sectionId, lessonId, ...body }: UpdateLessonDto & SectionRef & { lessonId: string }) => apiPatch<LessonResponseDto>(writePath(schoolId, sectionId, `/lessons/${seg(lessonId)}`), body, quiet), [['sections']])
}

export function useSaveDiary(schoolId: Id) {
  return useKindWrite(({ sectionId, date, ...body }: SaveDiaryEntryDto & SectionRef & { date: string }) => apiPut<DiaryEntryResponseDto>(writePath(schoolId, sectionId, `/diary/${seg(date)}`), body, quiet), [['sections']])
}

/** Puts the plan in a new order: every lesson once, and the `version` it was read at. */
export function useReorderLessons(schoolId: Id, sectionId: Id) {
  return useKindWrite((body: { version: number; lessonIds: string[] }) => apiPut<LessonPlan>(writePath(schoolId, sectionId ?? '', '/lessons/order'), body, asStaff), touched)
}
