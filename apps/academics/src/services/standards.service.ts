/**
 * Learning standards (standards module of the academics service): the
 * school's frameworks and their standards, coverage per course for a year,
 * the framework import and the move of copied course standards onto
 * catalogue ids. Every route is school-scoped by `?schoolId=`.
 */
import { apiGet, apiPost } from '../lib/api'
import type {
  ContentStandard,
  ContentStandardList,
  CourseStandardsMigrationBody,
  CourseStandardsMigrationResult,
  CreateContentStandardBody,
  LearningStandardImportBody,
  LearningStandardImportResult,
  LearningStandardList,
  StandardsCoverageResponse,
} from '../types/wave1'

/** GET /academics/content-standards?schoolId= */
export async function getContentStandards(schoolId: string): Promise<ContentStandardList> {
  return apiGet<ContentStandardList>('/academics/content-standards', { schoolId })
}

/** GET /academics/learning-standards?schoolId= — every standard of every framework, sorted by code. */
export async function getLearningStandards(schoolId: string): Promise<LearningStandardList> {
  return apiGet<LearningStandardList>('/academics/learning-standards', { schoolId })
}

/** GET /academics/learning-standards/coverage?schoolId=&academicYearId=[&courseId=] — staff only. */
export async function getStandardsCoverage(schoolId: string, academicYearId: string, courseId?: string): Promise<StandardsCoverageResponse> {
  return apiGet<StandardsCoverageResponse>('/academics/learning-standards/coverage', { schoolId, academicYearId, ...(courseId ? { courseId } : {}) })
}

/** POST /academics/content-standards?schoolId= — refused while `acadStandards` is off. */
export async function createContentStandard(schoolId: string, body: CreateContentStandardBody): Promise<ContentStandard> {
  return apiPost<ContentStandard>(`/academics/content-standards?schoolId=${schoolId}`, body)
}

/** POST /academics/content-standards/:id/import?schoolId= — a dry run is always allowed; applying waits for `acadStandards`. */
export async function importLearningStandards(schoolId: string, contentStandardId: string, body: LearningStandardImportBody): Promise<LearningStandardImportResult> {
  return apiPost<LearningStandardImportResult>(`/academics/content-standards/${contentStandardId}/import?schoolId=${schoolId}`, body)
}

/** POST /academics/courses/standards/migrate?schoolId= — a dry run unless `confirm`; applying waits for `acadStandards`. */
export async function migrateCourseStandards(schoolId: string, body: CourseStandardsMigrationBody): Promise<CourseStandardsMigrationResult> {
  return apiPost<CourseStandardsMigrationResult>(`/academics/courses/standards/migrate?schoolId=${schoolId}`, body)
}
