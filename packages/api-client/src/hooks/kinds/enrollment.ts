/**
 * Enrollment: a student's entry to the school, their moves and their leaving.
 * A student is admitted, never "created": one write makes the person and the
 * enrollment together.
 */
import type {
  AdmissionDto,
  AdmissionResponseDto,
  EnrollmentListResponseDto,
  EnrollmentResponseDto,
  EnrollmentSummaryDto,
  MarkNoShowDto,
  MovementsResponseDto,
  ReEnrollStudentDto,
  TransferStudentDto,
  WithdrawStudentDto,
} from '@aibrains/shared-types'
import { apiGet, apiPost } from '../../index'
import { countKeys } from '../useCounts'
import { asStaff, given, metaFor, seg, useKindPages, useKindRead, useKindWrite, type Access, type Id } from './read'
import { useSettledQuery } from '../../settled-term'

export interface EnrollmentListQuery {
  search?: string
  gradeLevel?: string
  status?: string
  limit?: number
}

export const enrollmentKindKeys = {
  list: (schoolId: Id, yearId: Id, query: EnrollmentListQuery) => ['enrollments', 'pages', schoolId, yearId, query] as const,
  summary: (schoolId: Id, yearId: Id, since?: string) => (since ? (['enrollments', 'summary-read', schoolId, yearId, since] as const) : countKeys.enrollment(schoolId, yearId)),
  movements: (schoolId: Id, from: string, to: string) => ['enrollments', 'movements', schoolId, from, to] as const,
  student: (schoolId: Id, studentId: Id, role?: string) => ['enrollments', 'student-read', schoolId, studentId, role ?? null] as const,
}

const touched = [['enrollments'], ['students'], ['families'], ['sections'], ['home', 'enrollment-fallback']]
const yearPath = (schoolId: Id, yearId: Id) => `/academics/schools/${seg(schoolId ?? '')}/years/${seg(yearId ?? '')}`

export function useEnrollmentList(schoolId: Id, yearId: Id, query: EnrollmentListQuery = {}, { canRead }: Access = {}) {
  const { query: asked, hold } = useSettledQuery(query)
  return useKindPages({
    queryKey: enrollmentKindKeys.list(schoolId, yearId, asked),
    fetch: (cursor) => apiGet<EnrollmentListResponseDto>(`${yearPath(schoolId, yearId)}/enrollments`, given({ ...asked, cursor }), asStaff),
    ready: !!schoolId && !!yearId && !hold, canRead,
  })
}

/** How many are enrolled, by grade and by status, and how many came or left since a day. */
export function useEnrollmentSummary(schoolId: Id, yearId: Id, { since, canRead }: Access & { since?: string } = {}) {
  return useKindRead({
    queryKey: enrollmentKindKeys.summary(schoolId, yearId, since),
    fetch: () => apiGet<EnrollmentSummaryDto>(`${yearPath(schoolId, yearId)}/enrollments/summary`, given({ since }), asStaff),
    ready: !!schoolId && !!yearId, canRead,
  })
}

/** Who came and who left between two days. */
export function useMovements(schoolId: Id, { from, to }: { from: string; to: string }, { canRead }: Access = {}) {
  return useKindPages({
    queryKey: enrollmentKindKeys.movements(schoolId, from, to),
    fetch: (cursor) => apiGet<MovementsResponseDto>(`/academics/schools/${seg(schoolId ?? '')}/movements`, given({ from, to, cursor }), asStaff),
    ready: !!schoolId, canRead,
  })
}

/** Every year one student has been enrolled. */
export function useStudentEnrollments(schoolId: Id, studentId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: enrollmentKindKeys.student(schoolId, studentId, role),
    fetch: () => apiGet<EnrollmentResponseDto[]>(`/academics/students/${seg(studentId ?? '')}/enrollment`, { schoolId }, metaFor(role)),
    ready: !!schoolId && !!studentId, canRead,
  })
}

/** Admits a student: the person, their family and their place in one write. */
export function useAdmitStudent(schoolId: Id, yearId: Id) {
  return useKindWrite((body: AdmissionDto) => apiPost<AdmissionResponseDto>(`${yearPath(schoolId, yearId)}/admissions`, body, asStaff), [...touched, ['inquiries']])
}

type StudentRef = { studentId: string }
function useMove<Body extends object>(schoolId: Id, yearId: Id, action: string) {
  return useKindWrite(({ studentId, ...body }: Body & StudentRef) => apiPost<EnrollmentResponseDto>(`${yearPath(schoolId, yearId)}/students/${seg(studentId)}/${action}`, body, asStaff), touched)
}

/** The student is leaving the school. The record stays. */
export const useWithdrawStudent = (schoolId: Id, yearId: Id) => useMove<WithdrawStudentDto>(schoolId, yearId, 'withdraw')
export const useTransferStudent = (schoolId: Id, yearId: Id) => useMove<TransferStudentDto>(schoolId, yearId, 'transfer')
export const useReEnrollStudent = (schoolId: Id, yearId: Id) => useMove<ReEnrollStudentDto>(schoolId, yearId, 're-enroll')
/** The student was expected and never came. */
export const useMarkNoShow = (schoolId: Id, yearId: Id) => useMove<MarkNoShowDto>(schoolId, yearId, 'no-show')
