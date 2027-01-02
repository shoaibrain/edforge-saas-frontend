/**
 * Student leave (acadStudentLeave, #2200 handoff 1.2). A family or the school
 * asks; a leader or the child's class teacher decides. Approved leave writes
 * no attendance: the register shows a hint and the teacher marks excused.
 */
import type {
  CreateStudentLeaveDto,
  StudentLeaveListDto,
  StudentLeaveResponseDto,
  StudentLeaveStatus,
  UpdateStudentLeaveDto,
} from '@aibrains/shared-types'
import { apiGet, apiPatch, apiPost, type RoleContext } from '../index'

export type StudentLeave = StudentLeaveResponseDto

export interface StudentLeaveQueueQuery {
  schoolId: string
  status?: StudentLeaveStatus
  from?: string
  to?: string
}

export const studentLeaveKeys = {
  all: ['student-leave'] as const,
  forStudent: (schoolId: string, studentId: string) => ['student-leave', 'student', schoolId, studentId] as const,
  queue: (q: StudentLeaveQueueQuery) => ['student-leave', 'queue', q.schoolId, q.status ?? null, q.from ?? null, q.to ?? null] as const,
}

const base = (studentId: string) => `/academics/students/${encodeURIComponent(studentId)}/leave-requests`

export function listStudentLeave(schoolId: string, studentId: string, roleContext?: RoleContext): Promise<StudentLeaveListDto> {
  return apiGet<StudentLeaveListDto>(base(studentId), { schoolId }, { meta: { roleContext } })
}

export function listLeaveQueue(q: StudentLeaveQueueQuery): Promise<StudentLeaveListDto> {
  return apiGet<StudentLeaveListDto>('/academics/leave-requests', { ...q }, { meta: { roleContext: 'Staff' } })
}

/** A family page says why a request was refused itself, so the app-wide refusal notice stays quiet for it. */
const writeMeta = (roleContext?: RoleContext) => ({ roleContext, gracefulDegradation: roleContext === 'Parent' })

export function askStudentLeave(
  schoolId: string,
  studentId: string,
  body: CreateStudentLeaveDto,
  roleContext?: RoleContext,
): Promise<StudentLeave> {
  return apiPost<StudentLeave, CreateStudentLeaveDto>(`${base(studentId)}?schoolId=${encodeURIComponent(schoolId)}`, body, {
    meta: writeMeta(roleContext),
  })
}

export function decideStudentLeave(
  schoolId: string,
  studentId: string,
  leaveId: string,
  body: UpdateStudentLeaveDto,
  roleContext?: RoleContext,
): Promise<StudentLeave> {
  return apiPatch<StudentLeave, UpdateStudentLeaveDto>(
    `${base(studentId)}/${encodeURIComponent(leaveId)}?schoolId=${encodeURIComponent(schoolId)}`,
    body,
    { meta: writeMeta(roleContext) },
  )
}
