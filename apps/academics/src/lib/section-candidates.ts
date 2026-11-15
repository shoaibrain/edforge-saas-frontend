/**
 * Pure helpers behind the "Add Students to Section" modal.
 *
 * Eligibility mirrors the backend enroll gate
 * (`section-enrollment.service.ts`): a student needs an annual enrollment
 * (Ed-Fi StudentSchoolAssociation) in the section's school + academic year
 * whose status is enrolled/active/pending and whose exit date is not past.
 */

import type { EnrollmentResponseDto, StudentResponseDto } from '../services/academics.service'

export const ROSTERABLE_ENROLLMENT_STATUSES = new Set(['enrolled', 'active', 'pending'])

export interface PagedResponse<T> {
  items: T[]
  hasMore: boolean
  lastEvaluatedKey?: string
}

export interface AllPagesResult<T> {
  items: T[]
  truncated: boolean
}

/**
 * Read a cursor-paginated list to the end. Filtered DynamoDB pages can be
 * empty while `hasMore` is true, so we keep following the cursor rather than
 * stopping on an empty page.
 */
export async function fetchAllPages<T>(
  fetchPage: (cursor: string | undefined) => Promise<PagedResponse<T>>,
  maxPages = 20
): Promise<AllPagesResult<T>> {
  const items: T[] = []
  let cursor: string | undefined
  for (let page = 0; page < maxPages; page++) {
    const res = await fetchPage(cursor)
    items.push(...res.items)
    if (!res.hasMore || !res.lastEvaluatedKey) return { items, truncated: false }
    cursor = res.lastEvaluatedKey
  }
  return { items, truncated: true }
}

export function isRosterableEnrollment(
  enrollment: Pick<EnrollmentResponseDto, 'status' | 'exitWithdrawDate' | 'withdrawalDate'>,
  today: string
): boolean {
  if (enrollment.status && !ROSTERABLE_ENROLLMENT_STATUSES.has(String(enrollment.status))) {
    return false
  }
  const exit = enrollment.exitWithdrawDate || enrollment.withdrawalDate
  return !exit || String(exit).slice(0, 10) >= today
}

export interface SectionCandidate {
  studentId: string
  firstName: string
  lastName: string
  displayName: string
  studentNumber?: string
  gradeLevel: string
  /** Label of a sibling section (same course + year) the student is already in. */
  otherSection?: string
}

export function buildSectionCandidates({
  enrollments,
  students,
  rosterStudentIds,
  siblingSectionByStudent,
  today,
}: {
  enrollments: EnrollmentResponseDto[]
  students: StudentResponseDto[]
  rosterStudentIds: ReadonlySet<string>
  siblingSectionByStudent: ReadonlyMap<string, string>
  today: string
}): SectionCandidate[] {
  const studentById = new Map(students.map((s) => [s.studentId, s]))
  const seen = new Set<string>()
  const candidates: SectionCandidate[] = []

  for (const enrollment of enrollments) {
    const { studentId } = enrollment
    if (!studentId || seen.has(studentId) || rosterStudentIds.has(studentId)) continue
    if (!isRosterableEnrollment(enrollment, today)) continue
    seen.add(studentId)

    const student = studentById.get(studentId)
    const firstName = student?.firstName ?? ''
    const lastName = student?.lastName ?? ''
    const displayName =
      [firstName, lastName].filter(Boolean).join(' ') || enrollment.studentName || studentId

    candidates.push({
      studentId,
      firstName,
      lastName,
      displayName,
      studentNumber: student?.studentNumber,
      gradeLevel: enrollment.gradeLevel,
      otherSection: siblingSectionByStudent.get(studentId),
    })
  }

  return candidates.sort(
    (a, b) =>
      (a.lastName || a.displayName).localeCompare(b.lastName || b.displayName) ||
      a.firstName.localeCompare(b.firstName)
  )
}

export function filterSectionCandidates(
  candidates: SectionCandidate[],
  grades: ReadonlySet<string> | null,
  search: string
): SectionCandidate[] {
  const term = search.trim().toLowerCase()
  return candidates.filter((c) => {
    if (grades && !grades.has(c.gradeLevel)) return false
    if (!term) return true
    return (
      c.displayName.toLowerCase().includes(term) ||
      (c.studentNumber ?? '').toLowerCase().includes(term)
    )
  })
}

/** The server guards capacity on the section counter; the roster can lag it. */
export function getSpotsRemaining(
  maxEnrollment: number,
  currentEnrollment: number,
  rosterCount: number | undefined
): number {
  return Math.max(0, maxEnrollment - Math.max(currentEnrollment, rosterCount ?? 0))
}

export type BulkEnrollOutcome =
  | { studentId: string; status: 'enrolled' }
  | { studentId: string; status: 'failed'; message: string }
  | { studentId: string; status: 'not_attempted' }

export interface BulkEnrollError {
  statusCode?: number
  message: string
}

/**
 * Enroll students one at a time. Each enroll is a DynamoDB transaction on the
 * section item, so parallel calls would contend. A 409 means the student is
 * already in the section, which is the goal; a capacity error ends the run.
 */
export async function enrollSequentially(
  studentIds: string[],
  enroll: (studentId: string) => Promise<unknown>,
  parseError: (error: unknown) => BulkEnrollError,
  onProgress?: (done: number, total: number) => void
): Promise<BulkEnrollOutcome[]> {
  const outcomes: BulkEnrollOutcome[] = []
  let stopped = false

  for (const [index, studentId] of studentIds.entries()) {
    if (stopped) {
      outcomes.push({ studentId, status: 'not_attempted' })
      continue
    }
    try {
      await enroll(studentId)
      outcomes.push({ studentId, status: 'enrolled' })
    } catch (error) {
      const parsed = parseError(error)
      if (parsed.statusCode === 409) {
        outcomes.push({ studentId, status: 'enrolled' })
      } else {
        outcomes.push({ studentId, status: 'failed', message: parsed.message })
        if (parsed.statusCode === 400 && /capacity/i.test(parsed.message)) stopped = true
      }
    }
    onProgress?.(index + 1, studentIds.length)
  }

  return outcomes
}
