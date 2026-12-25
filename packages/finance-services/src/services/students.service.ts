/**
 * Students Service
 *
 * API client for searching students via the Academics microservice.
 * Used by the Finance MFE for student lookups during invoice generation.
 */

import { apiGet } from '@edforge/api-client'
import type { StudentFamily } from '@edforge/types'
import { drainPages } from '../utils/drain-pages'
import { isUnsupportedRoute } from './billing-resolution.service'
import { normalizeFinanceListResponse } from '../utils/normalize-finance-list-response'

// Minimal student search result (subset of full StudentResponseDto)
export interface StudentSearchResult {
  studentId: string
  firstName: string
  lastName: string
  fullName: string
  studentNumber?: string
  currentGradeLevel: string
  status: string
}

interface StudentSearchResponse {
  items: StudentSearchResult[]
  hasMore: boolean
  lastEvaluatedKey?: string
}

export async function searchStudents(
  schoolId: string,
  search?: string,
  limit: number = 20,
  /** Cancels the read when a newer search replaces it (S13-14). */
  signal?: AbortSignal,
): Promise<StudentSearchResult[]> {
  const params = {
    schoolId,
    ...(search ? { search } : {}),
    status: 'active',
    limit,
  }
  const response = signal
    ? await apiGet<StudentSearchResponse | StudentSearchResult[]>('/academics/students', params, { signal })
    : await apiGet<StudentSearchResponse | StudentSearchResult[]>('/academics/students', params)
  if (Array.isArray(response)) return response
  return response?.items ?? []
}

const ROSTER_PAGE_SIZE = 500
const ROSTER_MAX_PAGES = 40

/** Every student at the school with the given status, across all pages. */
export async function listAllStudents(
  schoolId: string,
  { status }: { status: string },
): Promise<StudentSearchResult[]> {
  return drainPages(
    async (cursor) =>
      normalizeFinanceListResponse(
        await apiGet<StudentSearchResponse | StudentSearchResult[]>('/academics/students', {
          schoolId,
          status,
          limit: ROSTER_PAGE_SIZE,
          ...(cursor ? { cursor } : {}),
        }),
      ),
    { maxPages: ROSTER_MAX_PAGES, keyOf: (student) => student.studentId },
  )
}

export interface GradeCount {
  gradeLevel: string
  count: number
}

/**
 * Active students per grade, counted by the server. `null` from a backend
 * without the route: the caller counts from the full roster instead.
 */
export async function getGradeCounts(schoolId: string): Promise<GradeCount[] | null> {
  try {
    const result = await apiGet<{ counts?: GradeCount[] }>(
      '/academics/students/grade-counts',
      { schoolId, status: 'active' },
      { meta: { gracefulDegradation: true } },
    )
    return Array.isArray(result?.counts) ? result.counts : null
  } catch (err) {
    if (isUnsupportedRoute(err)) return null
    throw err
  }
}

export interface StudentRecord {
  studentId: string
  firstName?: string
  lastName?: string
  fullName?: string
  currentGradeLevel?: string
}

/**
 * One student of this school. The server answers 404 for an id that is no
 * student here, and 403 to a reader without students:view, so a missing
 * permission never reads as a missing student.
 * GET /academics/students/:studentId?schoolId=
 */
export async function getStudent(studentId: string, schoolId: string): Promise<StudentRecord> {
  return apiGet<StudentRecord>(`/academics/students/${studentId}`, { schoolId }, { meta: { gracefulDegradation: true } })
}

/**
 * Family-billing (FB) — resolve a student's family group (or null when the
 * student is unaffiliated) plus the sibling set. Cross-domain read against
 * the academics service, mirroring `searchStudents` above.
 *
 * `schoolId` is REQUIRED by the backend (families.controller.ts throws
 * BadRequestException('Missing required parameter: schoolId') without it).
 * GET /academics/students/:studentId/family?schoolId=
 */
export async function getStudentFamily(
  studentId: string,
  schoolId: string,
): Promise<StudentFamily> {
  return apiGet<StudentFamily>(`/academics/students/${studentId}/family`, {
    schoolId,
  })
}
